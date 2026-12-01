import { sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { selectRows } from '../db/select-rows.js';

export const ACCOUNT_DELETION_GRACE_MS = 30 * 24 * 60 * 60 * 1000;
const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000;

/** Only accounts whose existing 30-day cancellation period has elapsed qualify. */
export async function purgeDeletedAccounts(now = new Date()) {
  const cutoff = new Date(now.getTime() - ACCOUNT_DELETION_GRACE_MS);
  const outcome = { deleted: 0, skipped: 0, failed: 0 };
  const [rows] = await db.execute(sql`SELECT id FROM \`user\`
    WHERE deletion_requested_at IS NOT NULL AND deletion_requested_at <= ${cutoff}`);

  for (const { id } of selectRows<{ id: string }>(rows)) {
    try {
      const deleted = await db.transaction(async tx => {
        // Recheck under a lock: cancellation, a restarted grace period, and a
        // second hosting process must not act on this worker's stale candidate.
        const [eligible] = await tx.execute(sql`SELECT id FROM \`user\`
          WHERE id = ${id} AND deletion_requested_at IS NOT NULL
            AND deletion_requested_at <= ${cutoff} FOR UPDATE`);
        if (!selectRows<{ id: string }>(eligible).length) return false;

        // Legacy push registrations do not have a user foreign key. Keep all
        // cleanup atomic so a failed delete cannot silently revoke the account.
        await tx.execute(sql`DELETE FROM session WHERE user_id = ${id}`);
        await tx.execute(sql`DELETE FROM push_subscriptions WHERE user_id = ${id}`);
        await tx.execute(sql`DELETE FROM marketing_consent WHERE user_id = ${id}`);
        await tx.execute(sql`DELETE FROM moments_email_sends WHERE user_id = ${id}`);
        await tx.execute(sql`DELETE FROM \`user\` WHERE id = ${id}`);
        return true;
      });
      if (deleted) outcome.deleted++;
      else outcome.skipped++;
    } catch {
      outcome.failed++;
    }
  }

  // audit_events.actor_id requires a real user; a fictitious 'system' actor
  // prevented deletion. Record completion without retaining the deleted user's
  // identity or writing a foreign key that cannot survive account removal.
  if (outcome.deleted) console.info(JSON.stringify({ event: 'account.deletion.purged', count: outcome.deleted }));
  if (outcome.failed) console.error(JSON.stringify({ event: 'account.deletion.failed', count: outcome.failed }));
  return outcome;
}

let initialTimer: ReturnType<typeof setTimeout> | undefined;
let interval: ReturnType<typeof setInterval> | undefined;
let running = false;

/** Called after migrations in both standalone and GoDaddy's Vite server. */
export function startAccountDeletionScheduler(): void {
  if (initialTimer || interval) return;
  const tick = () => {
    if (running) return;
    running = true;
    void purgeDeletedAccounts()
      .catch(() => console.error('account.deletion.scheduler_failed'))
      .finally(() => { running = false; });
  };
  initialTimer = setTimeout(() => {
    initialTimer = undefined;
    interval = setInterval(tick, PURGE_INTERVAL_MS);
    interval.unref();
    tick();
  }, 60_000);
  initialTimer.unref();
}

export function stopAccountDeletionScheduler(): void {
  clearTimeout(initialTimer);
  clearInterval(interval);
  initialTimer = undefined;
  interval = undefined;
}
