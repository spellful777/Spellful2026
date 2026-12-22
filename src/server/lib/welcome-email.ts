/**
 * Welcome email system — replaces the old welcome DM.
 *
 * Sends ONE branded welcome email to every newly verified Spellful member.
 * Idempotent: guarded by a unique (userId, eventType) row in email_events.
 * Never blocks account creation or email verification — all errors are caught.
 *
 * States: queued → sent | failed
 * Retries: up to MAX_ATTEMPTS on transient gateway errors.
 */
import { db } from '../db/client.js';
import { emailEvents, user } from '../db/schema.js';
import { eq, and, sql, isNull } from 'drizzle-orm';
import { selectRows } from '../db/select-rows.js';
import { gatewayFailure } from './email-failure.js';
import { sendEmail } from '../email.js';
import { buildEmailHtml, buildEmailText } from './email-template.js';

const EVENT_TYPE = 'welcome';
const MAX_ATTEMPTS = 3;

const WELCOME_CTA = { label: 'Explore the community', url: 'https://spellful.com/community' };
const WELCOME_COPY = [
  'Your email is verified and your account is ready. We’re glad you’re here.',
  'On Home, you can read public posts from other members. Take a look around at your own pace. There’s no need to introduce yourself.',
];

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildWelcomeHtml(firstName: string): string {
  return buildEmailHtml({
    heading: `Welcome to Spellful, ${escapeHtml(firstName.trim() || 'there')}! ✨`,
    paragraphs: [
      ...WELCOME_COPY.map(escapeHtml),
      'With love, light &amp; a little magic,<br><strong>The High Coven 💜</strong>',
    ],
    cta: WELCOME_CTA,
  });
}

function buildWelcomePlainText(firstName: string): string {
  return buildEmailText({
    heading: `Welcome to Spellful, ${firstName.trim() || 'there'}! ✨`,
    paragraphs: [...WELCOME_COPY, 'With love, light & a little magic,\nThe High Coven 💜'],
    cta: WELCOME_CTA,
  });
}

// Enqueue during verification. The interval can resume this row if the process exits before dispatch.
export async function queueWelcomeEmail(userId: string) {
  await db.execute(sql`INSERT INTO email_events (user_id, event_type, status, attempts)
    SELECT id, ${EVENT_TYPE}, 'queued', 0 FROM \`user\`
    WHERE id = ${userId} AND email_verified = 1 AND deletion_requested_at IS NULL
    ON DUPLICATE KEY UPDATE event_type = VALUES(event_type)`);
}

async function dispatchWelcome(userId: string) {
  const [member] = await db.select({ email: user.email, name: user.name }).from(user)
    .where(and(eq(user.id, userId), eq(user.emailVerified, true), isNull(user.deletionRequestedAt))).limit(1);
  if (!member) return;
  const event = and(eq(emailEvents.userId, userId), eq(emailEvents.eventType, EVENT_TYPE));
  const [claim] = await db.execute(sql`UPDATE email_events SET status = 'sending', attempts = attempts + 1
    WHERE user_id = ${userId} AND event_type = ${EVENT_TYPE} AND attempts < ${MAX_ATTEMPTS}
      AND (status = 'queued' OR (status = 'failed' AND updated_at < DATE_SUB(NOW(), INTERVAL 15 MINUTE)))`);
  if (claim.affectedRows !== 1) return;
  const firstName = member.name?.trim().split(/\s+/)[0] || 'there';
  let messageId: string;
  try {
    ({ messageId } = await sendEmail({ to: member.email, fromName: 'The High Coven',
      subject: 'Welcome to Spellful ✨ Your account is ready',
      html: buildWelcomeHtml(firstName), text: buildWelcomePlainText(firstName), sameDomainFallback: true }));
  } catch (err) {
    const failure = gatewayFailure(err);
    await db.update(emailEvents).set({ status: failure.status, lastError: failure.detail, updatedAt: new Date() }).where(event);
    console.error(JSON.stringify({ event: 'welcome_email.failed', reason: failure.detail }));
    return;
  }
  await db.update(emailEvents).set({ status: 'sent', messageId, lastError: null, sentAt: new Date(), updatedAt: new Date() }).where(event);
}

export async function sendWelcomeEmail(userId: string) {
  await queueWelcomeEmail(userId);
  void dispatchWelcome(userId).catch(() => console.error('welcome_email.dispatch_failed'));
}

export async function retryWelcomeEmails() {
  // An interruption after handing off to the provider has an unknown outcome. Avoid double-sending.
  await db.execute(sql`UPDATE email_events SET status = 'unconfirmed', last_error = 'Delivery outcome unknown after restart.'
    WHERE event_type = ${EVENT_TYPE} AND status = 'sending' AND updated_at < DATE_SUB(NOW(), INTERVAL 5 MINUTE)`);
  const [rows] = await db.execute(sql`SELECT e.user_id FROM email_events e JOIN \`user\` u ON e.user_id = u.id
    WHERE event_type = ${EVENT_TYPE} AND attempts < ${MAX_ATTEMPTS} AND u.email_verified = 1 AND u.deletion_requested_at IS NULL
      AND (status = 'queued' OR (status = 'failed' AND e.updated_at < DATE_SUB(NOW(), INTERVAL 15 MINUTE)))
    ORDER BY queued_at LIMIT 100`);
  for (const row of selectRows<{ user_id: string }>(rows)) await dispatchWelcome(row.user_id);
}
