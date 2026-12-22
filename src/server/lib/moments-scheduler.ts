import { selectRows } from '@/server/db/select-rows';
/**
 * Spellful Moments — Daily Lifecycle Email Scheduler
 *
 * Runs once at server boot, then every 24 hours.
 * For each occasion today (birthdays, new/full moons, sabbats, re-engagement),
 * resolves eligible members, checks consent, deduplicates, dispatches email,
 * and records the outcome in moments_email_sends.
 *
 * Safe to run multiple times per day — dedup key prevents double-sends.
 * Configurable pause via moments_scheduler_state.paused = true.
 */

import { db } from '@/server/db/client.js';
import { sql } from 'drizzle-orm';
import { sendEmail } from '@/server/email.js';
import { getEntitlement } from '@/server/lib/plus-entitlement.js';
import { createMomentsToken } from '@/server/lib/moments-tokens.js';
import {
  todayUtcIso,
  currentQuarter,
  isBirthdayToday,
  birthdayDedupKey,
  moonDedupKey,
  sabbatDedupKey,
  reEngagementDedupKey,
  anniversaryDedupKey,
  discoveryDedupKey,
  getOccasionsForDate,
} from '@/server/lib/moments-calendar.js';
import {
  buildBirthdayEmail,
  buildNewMoonEmail,
  buildFullMoonEmail,
  buildSabbatEmail,
  buildReEngagementEmail,
  buildAnniversaryEmail,
  buildDiscoveryEmail,
} from '@/server/lib/moments-templates.js';

// ─── Types ────────────────────────────────────────────────────────────────────

interface EligibleUser {
  id: string;
  name: string | null;
  email: string;
  birthDate: string | null;
  lastLoginAt: Date | null;
  joinedAt: Date | null;
}

interface ConsentRow {
  userId: string;
  category: string;
  consented: boolean;
}

// ─── Consent helper ───────────────────────────────────────────────────────────

/** Returns a map of userId -> Set<category> for all consented rows */
async function loadConsent(userIds: string[]): Promise<Map<string, Set<string>>> {
  if (!db || userIds.length === 0) return new Map();
  const [rows] = await db.execute<ConsentRow>(
    sql`SELECT user_id AS userId, category, consented
        FROM marketing_consent
        WHERE user_id IN ${userIds} AND consented = TRUE`,
  );
  const map = new Map<string, Set<string>>();
  for (const row of selectRows<ConsentRow>(rows)) {
    if (!map.has(row.userId)) map.set(row.userId, new Set());
    map.get(row.userId)!.add(row.category);
  }
  return map;
}

/** Returns true if the user has consented to a given category */
function hasConsent(consentMap: Map<string, Set<string>>, userId: string, category: string): boolean {
  return consentMap.get(userId)?.has(category) ?? false;
}

// ─── Dedup helper ─────────────────────────────────────────────────────────────

/** Returns a set of "userId:dedupKey" strings that have already been reserved */
async function loadSentDedup(userIds: string[], dedupKeys: string[]): Promise<Set<string>> {
  if (!db || userIds.length === 0 || dedupKeys.length === 0) return new Set();
  const [rows] = await db.execute<{ user_id: string; dedup_key: string }>(
    sql`SELECT user_id, dedup_key FROM moments_email_sends
        WHERE user_id IN ${userIds}
          AND dedup_key IN ${dedupKeys}`,
  );
  const set = new Set<string>();
  for (const row of selectRows<{ user_id: string; dedup_key: string }>(rows)) {
    set.add(`${row.user_id}:${row.dedup_key}`);
  }
  return set;
}

// Reserve the unique member/occasion before contacting the gateway. If delivery
// is interrupted its outcome can be ambiguous, so the same occasion stays reserved.
async function deliverOnce(opts: {
  userId: string; occasion: string; category: string; dedupKey: string;
  variant: string; includedPlusCta: boolean; scheduledFor: string;
  email: string; template: { subject: string; html: string; text: string };
}): Promise<boolean> {
  const { userId, occasion, category, dedupKey, variant, includedPlusCta, scheduledFor } = opts;
  try {
    const [claim] = await db.execute(sql`INSERT INTO moments_email_sends
      (user_id, occasion, dedup_key, template_variant, status, included_plus_cta, scheduled_for)
      SELECT u.id, ${occasion}, ${dedupKey}, ${variant}, 'queued', ${includedPlusCta}, ${scheduledFor}
      FROM marketing_consent mc JOIN \`user\` u ON u.id = mc.user_id
      WHERE mc.user_id = ${userId} AND mc.category = ${category} AND mc.consented = TRUE
        AND u.email_verified = TRUE AND u.deletion_requested_at IS NULL
        AND u.email = ${opts.email}
        AND NOT EXISTS (SELECT 1 FROM moments_scheduler_state WHERE id = 1 AND paused = TRUE)`);
    if (claim.affectedRows === 0) return false;
  } catch (error) {
    const cause = error instanceof Error ? error.cause : error;
    if ((cause as { code?: string } | undefined)?.code === 'ER_DUP_ENTRY') return false;
    throw error;
  }

  let messageId: string;
  try {
    const { subject, html, text } = opts.template;
    const receipt = await sendEmail({ to: opts.email, subject, html, text, fromName: 'Spellful' });
    messageId = receipt.messageId;
  } catch (error) {
    await db.execute(sql`UPDATE moments_email_sends SET status = 'failed', error_message = 'Gateway delivery unconfirmed'
      WHERE user_id = ${userId} AND dedup_key = ${dedupKey}`);
    throw error;
  }
  await db.execute(sql`UPDATE moments_email_sends SET status = 'sent', message_id = ${messageId}, sent_at = NOW()
    WHERE user_id = ${userId} AND dedup_key = ${dedupKey}`);
  return true;
}

// ─── Variant selector ─────────────────────────────────────────────────────────

/** Deterministic variant selection based on userId hash — same user always gets same variant */
function pickVariant<T extends string>(userId: string, variants: T[]): T {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return variants[hash % variants.length]!;
}

// ─── Main run function ────────────────────────────────────────────────────────

export async function runMomentsScheduler(): Promise<{
  date: string;
  sent: number;
  skipped: number;
  errors: number;
}> {
  if (!db) {
    console.error(JSON.stringify({ event: 'moments.scheduler.no_db' }));
    return { date: todayUtcIso(), sent: 0, skipped: 0, errors: 0 };
  }

  const today = todayUtcIso();
  const year = parseInt(today.slice(0, 4), 10);
  const quarter = currentQuarter();

  // ── Check pause flag and dedup for today ──────────────────────────────────
  await db.execute(sql`INSERT INTO moments_scheduler_state (id) VALUES (1) ON DUPLICATE KEY UPDATE id = 1`);
  const [stateRows] = await db.execute<{
    paused: number;
    last_run_date: string | null;
  }>(sql`SELECT paused, last_run_date FROM moments_scheduler_state WHERE id = 1 LIMIT 1`);

  const state = (selectRows<{ paused: number; last_run_date: string | null }>(stateRows))[0];
  if (state?.paused) {
    console.log(JSON.stringify({ event: 'moments.scheduler.paused', date: today }));
    return { date: today, sent: 0, skipped: 0, errors: 0 };
  }
  if (state?.last_run_date === today) {
    console.log(JSON.stringify({ event: 'moments.scheduler.already_ran', date: today }));
    return { date: today, sent: 0, skipped: 0, errors: 0 };
  }

  let sent = 0;
  let skipped = 0;
  let errors = 0;
  let errorDetail = '';

  try {
    // ── Load all eligible users (email verified, not deleted) ────────────────
    const [userRows] = await db.execute<EligibleUser>(
      sql`SELECT u.id, u.name, u.email, u.birth_date AS birthDate,
                 u.created_at AS joinedAt,
                 (SELECT MAX(s.created_at) FROM session s WHERE s.user_id = u.id) AS lastLoginAt
          FROM \`user\` u
          WHERE u.email_verified = TRUE
            AND u.deletion_requested_at IS NULL`,
    );
    const users = selectRows<EligibleUser>(userRows);
    if (users.length === 0) {
      await updateSchedulerState(today, 0, 0, 0, null);
      return { date: today, sent: 0, skipped: 0, errors: 0 };
    }

    const userIds = users.map(u => u.id);

    // ── Determine today's occasions ──────────────────────────────────────────
    const { moonEvents, sabbats } = getOccasionsForDate(today);
    const birthdayDedupK = birthdayDedupKey(year);
    const reEngageDedupK = reEngagementDedupKey(year, quarter);
    const anniversaryDedupK = anniversaryDedupKey(year);
    const discoveryDedupK = discoveryDedupKey(year, quarter);
    const allDedupKeys = [
      birthdayDedupK,
      reEngageDedupK,
      anniversaryDedupK,
      discoveryDedupK,
      ...moonEvents.map(e => moonDedupKey(e.type, e.date)),
      ...sabbats.map(s => sabbatDedupKey(s.name, year)),
    ];

    // ── Load consent + dedup in parallel ────────────────────────────────────
    const [consentMap, sentDedup] = await Promise.all([
      loadConsent(userIds),
      loadSentDedup(userIds, allDedupKeys),
    ]);

    // ── Process each user ────────────────────────────────────────────────────
    for (const user of users) {
      const userId = user.id;
      const name = user.name ?? user.email.split('@')[0] ?? 'friend';
      const email = user.email;

      if (!consentMap.has(userId)) continue;

      // Generate unsubscribe token once per user (reused across all sends today)
      let token: string;
      try {
        token = await createMomentsToken(userId, 'unsubscribe');
      } catch {
        errors++;
        continue;
      }

      // Check Plus entitlement once per user
      let isPlus = false;
      try {
        const ent = await getEntitlement(userId);
        isPlus = ent.isPlus;
      } catch {
        // Non-fatal — treat as free member
      }

      const plusCtaConsented = hasConsent(consentMap, userId, 'plus_offers');

      async function deliver(occasion: string, category: string, dedupKey: string, variant: string, template: ReturnType<typeof buildBirthdayEmail>) {
        try {
          const delivered = await deliverOnce({
            userId, occasion, category, dedupKey, variant, template, email,
            includedPlusCta: !isPlus && plusCtaConsented, scheduledFor: today,
          });
          if (delivered) sent++;
          else skipped++;
        } catch (error) {
          errors++;
          errorDetail = error instanceof Error ? error.name : 'DeliveryError';
        }
      }

      // ── Birthday ────────────────────────────────────────────────────────
      if (
        user.birthDate &&
        isBirthdayToday(user.birthDate, today) &&
        hasConsent(consentMap, userId, 'birthday') &&
        !sentDedup.has(`${userId}:${birthdayDedupK}`)
      ) {
        const variant = pickVariant(userId, ['a', 'b', 'c'] as const);
        const tpl = buildBirthdayEmail({ name, variant, token, isPlus, plusCtaConsented });
        await deliver('birthday', 'birthday', birthdayDedupK, variant, tpl);
      }

      // ── Moon events ─────────────────────────────────────────────────────
      for (const moonEvent of moonEvents) {
        const dedupK = moonDedupKey(moonEvent.type, moonEvent.date);
        if (
          hasConsent(consentMap, userId, 'moon_seasonal') &&
          !sentDedup.has(`${userId}:${dedupK}`)
        ) {
          const variant = pickVariant(userId, ['a', 'b'] as const);
          const tpl = moonEvent.type === 'new_moon'
            ? buildNewMoonEmail({ name, moonName: moonEvent.name, variant, token, isPlus, plusCtaConsented })
            : buildFullMoonEmail({ name, moonName: moonEvent.name, variant, token, isPlus, plusCtaConsented });
          await deliver(moonEvent.type, 'moon_seasonal', dedupK, variant, tpl);
        } else {
          skipped++;
        }
      }

      // ── Sabbats ─────────────────────────────────────────────────────────
      for (const sabbat of sabbats) {
        const dedupK = sabbatDedupKey(sabbat.name, year);
        if (
          hasConsent(consentMap, userId, 'moon_seasonal') &&
          !sentDedup.has(`${userId}:${dedupK}`)
        ) {
          const variant = pickVariant(userId, ['a', 'b'] as const);
          const tpl = buildSabbatEmail({ name, sabbatName: sabbat.name, sabbatDescription: sabbat.description, variant, token, isPlus, plusCtaConsented });
          await deliver('sabbat', 'moon_seasonal', dedupK, variant, tpl);
        } else {
          skipped++;
        }
      }

      // ── Membership Anniversary (annual, 1+ years) ────────────────────────
      const joined = user.joinedAt ? new Date(user.joinedAt) : null;
      if (joined) {
        const joinedIso = joined.toISOString().slice(0, 10);
        const joinMonth = joinedIso.slice(5, 7);
        const joinDay = joinedIso.slice(8, 10);
        const todayMD = today.slice(5);
        const yearsAsMember = year - parseInt(joinedIso.slice(0, 4), 10);
        if (
          yearsAsMember >= 1 &&
          `${joinMonth}-${joinDay}` === todayMD &&
          hasConsent(consentMap, userId, 'community') &&
          !sentDedup.has(`${userId}:${anniversaryDedupK}`)
        ) {
          const variant = pickVariant(userId, ['a', 'b'] as const);
          const tpl = buildAnniversaryEmail({ name, years: yearsAsMember, variant, token, isPlus, plusCtaConsented });
          await deliver('anniversary', 'community', anniversaryDedupK, variant, tpl);
        }
      }

      // ── Feature Discovery (quarterly, for users joined > 7 days ago) ─────
      if (
        joined &&
        Math.floor((Date.now() - joined.getTime()) / 86_400_000) > 7 &&
        hasConsent(consentMap, userId, 'discovery') &&
        !sentDedup.has(`${userId}:${discoveryDedupK}`)
      ) {
        const variant = pickVariant(userId, ['a', 'b'] as const);
        const tpl = buildDiscoveryEmail({ name, variant, token, isPlus, plusCtaConsented });
        await deliver('discovery', 'discovery', discoveryDedupK, variant, tpl);
      }

      // ── Re-engagement (quarterly, for users inactive > 30 days) ─────────
      const lastLogin = user.lastLoginAt ? new Date(user.lastLoginAt) : null;
      const daysSinceLogin = lastLogin
        ? Math.floor((Date.now() - lastLogin.getTime()) / 86_400_000)
        : 999;
      if (
        daysSinceLogin > 30 &&
        hasConsent(consentMap, userId, 'community') &&
        !sentDedup.has(`${userId}:${reEngageDedupK}`)
      ) {
        const variant = pickVariant(userId, ['a', 'b'] as const);
        const tpl = buildReEngagementEmail({ name, variant, token, isPlus, plusCtaConsented });
        await deliver('re_engagement', 'community', reEngageDedupK, variant, tpl);
      }
    }
  } catch (err) {
    errors++;
    errorDetail = err instanceof Error ? err.name : 'SchedulerError';
    console.error(JSON.stringify({ event: 'moments.scheduler.fatal', error: errorDetail }));
  }

  await updateSchedulerState(today, sent, skipped, errors, errorDetail || null);

  console.log(JSON.stringify({ event: 'moments.scheduler.complete', date: today, sent, skipped, errors }));
  return { date: today, sent, skipped, errors };
}

async function updateSchedulerState(
  date: string,
  sent: number,
  skipped: number,
  errors: number,
  errorDetail: string | null,
): Promise<void> {
  if (!db) return;
  try {
    await db.execute(
      sql`UPDATE moments_scheduler_state SET
            last_run_at = NOW(),
            last_run_date = ${date},
            last_run_sent_count = ${sent},
            last_run_skip_count = ${skipped},
            last_run_error_count = ${errors},
            last_run_error_detail = ${errorDetail},
            consecutive_fail_days = CASE WHEN ${errors} > 0 THEN consecutive_fail_days + 1 ELSE 0 END
          WHERE id = 1`,
    );
  } catch {
    // Non-fatal
  }
}

// ─── Scheduler boot ───────────────────────────────────────────────────────────

const INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours

let schedulerInterval: ReturnType<typeof setInterval> | null = null;

export function startMomentsScheduler(): void {
  // Run immediately at boot (with a short delay to let DB settle)
  setTimeout(() => {
    runMomentsScheduler().catch(err => {
      console.error(JSON.stringify({ event: 'moments.scheduler.boot_error', error: String(err) }));
    });
  }, 10_000);

  // Then every 24 hours
  schedulerInterval = setInterval(() => {
    runMomentsScheduler().catch(err => {
      console.error(JSON.stringify({ event: 'moments.scheduler.interval_error', error: String(err) }));
    });
  }, INTERVAL_MS);
}

export function stopMomentsScheduler(): void {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
  }
}
