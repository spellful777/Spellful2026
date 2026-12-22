import { and, eq, sql } from 'drizzle-orm';
import type { RowDataPacket } from 'mysql2';
import { db } from '@/server/db/client.js';
import { communityCategories } from '@/server/db/schema.js';
import { forumAllows } from './community-post-access.js';
import { communityPrompt, horoscopeNote } from './community-invitation.js';
import { selectRows } from '@/server/db/select-rows';
import { sendEmail } from '@/server/email.js';
import { getEntitlement } from './plus-entitlement.js';
import { createMomentsToken } from './moments-tokens.js';
import { digestDay, nextMoonVariant, onboardingStages, selectCampaign, type SendRecord } from './moments-campaign-policy.js';
import { loadDigestTopics } from './weekly-coven-digest.js';
import { gatewayFailure } from './email-failure.js';
import { retryWelcomeEmails } from './welcome-email.js';
import {
  anniversaryDedupKey, birthdayDedupKey, discoveryDedupKey, getOccasionsForDate,
  isBirthdayToday, moonDedupKey, reEngagementDedupKey, sabbatDedupKey,
} from './moments-calendar.js';
import {
  buildAnniversaryEmail, buildBirthdayEmail, buildDiscoveryEmail, buildFullMoonEmail,
  buildNewMoonEmail, buildCommunityInvitation, buildSabbatEmail, buildOnboardingEmail, buildWeeklyDigestEmail, type MomentsEmailResult,
} from './moments-templates.js';

interface Member {
  id: string;
  name: string | null;
  email: string;
  birthDate: string | null;
  joinedAt: Date | null;
  sunSign: string | null;
  timezone: string | null;
}

type TemplateOptions = { name: string; variant: 'a' | 'b'; moonVariant: 'a' | 'b' | 'c'; token: string; isPlus: boolean; plusCtaConsented: boolean };
interface Occasion {
  key: string;
  type: string;
  category: string;
  variant?: string;
  render: (options: TemplateOptions) => MomentsEmailResult | Promise<MomentsEmailResult | null>;
}
const DAY = 86_400_000;

function localTime(now: Date, zone: string | null) {
  let format: Intl.DateTimeFormat;
  const options = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' } as const;
  try {
    format = new Intl.DateTimeFormat('en-CA', { ...options, timeZone: zone || 'UTC' });
  } catch {
    format = new Intl.DateTimeFormat('en-CA', { ...options, timeZone: 'UTC' });
  }
  const parts = Object.fromEntries(format.formatToParts(now).map(p => [p.type, p.value]));
  return { date: parts.year + '-' + parts.month + '-' + parts.day, hour: Number(parts.hour) };
}

function occasionsFor(member: Member, date: string, now: Date, getDigest: typeof loadDigestTopics): Occasion[] {
  const year = Number(date.slice(0, 4));
  const quarter = Math.ceil(Number(date.slice(5, 7)) / 3);
  const result: Occasion[] = [];
  if (member.birthDate && isBirthdayToday(member.birthDate, date)) {
    result.push({ key: birthdayDedupKey(year), type: 'birthday', category: 'birthday', render: opts =>
      buildBirthdayEmail({ ...opts, variant: variantFor(member.id, ['a', 'b', 'c'] as const) }) });
  }
  const joined = member.joinedAt && new Date(member.joinedAt);
  if (joined) {
    const joinDate = localTime(joined, member.timezone).date;
    const years = year - Number(joinDate.slice(0, 4));
    if (years > 0 && isBirthdayToday(joinDate, date)) {
      result.push({ key: anniversaryDedupKey(year), type: 'anniversary', category: 'community',
        render: opts => buildAnniversaryEmail({ ...opts, years }) });
    }
  }
  const daysSinceJoin = joined ? Math.floor((now.getTime() - joined.getTime()) / DAY) : 0;
  for (const onboardingStage of onboardingStages(daysSinceJoin)) {
    result.push({ key: 'onboarding:' + onboardingStage,
      type: onboardingStage === 'first_practice' ? 'onboarding_practice' : 'onboarding_coven',
      category: 'discovery', variant: 'a',
      render: ({ name, token }) => buildOnboardingEmail({ name, token, stage: onboardingStage }) });
  }
  if (joined && daysSinceJoin > 35) {
    // Spread the quarterly invitations across the first four weeks using the original join date.
    const start = Date.UTC(year, (quarter - 1) * 3, 1);
    const offset = (joined.getUTCDate() - 1) % 28;
    if (Date.parse(date) >= start + offset * DAY) {
      const prompt = communityPrompt(year, quarter);
      result.push({ key: reEngagementDedupKey(year, quarter), type: 'community_check_in', category: 'community',
        variant: prompt.variant,
        render: async ({ token }) => {
          const [forum] = await db.select({ name: communityCategories.name, slug: communityCategories.slug })
            .from(communityCategories).where(and(eq(communityCategories.slug, prompt.slug), forumAllows())).limit(1);
          const horoscope = prompt.includeHoroscope
            ? horoscopeNote(member.birthDate, member.sunSign, date) : null;
          return buildCommunityInvitation({ ...prompt, forum: forum ?? null, horoscope, token });
        },
      });
    }
  }
  const { sabbats, moonEvents } = getOccasionsForDate(date, member.timezone);
  for (const sabbat of sabbats) {
    result.push({ key: sabbatDedupKey(sabbat.name, year), type: 'sabbat', category: 'moon_seasonal',
      render: opts => buildSabbatEmail({ ...opts, sabbatName: sabbat.name, sabbatDescription: sabbat.description }) });
  }
  for (const moon of moonEvents) {
    result.push({ key: moonDedupKey(moon.type, moon.date), type: moon.type, category: 'moon_seasonal',
      render: opts => (moon.type === 'new_moon' ? buildNewMoonEmail : buildFullMoonEmail)({ ...opts, variant: opts.moonVariant, moonName: moon.name }) });
  }
  if (joined && daysSinceJoin > 35) {
    const topics = ['a', 'b', 'c', 'd'] as const;
    const start = topics.indexOf(variantFor(member.id, topics));
    const variant = topics[(start + quarter - 1) % topics.length]!;
    result.push({ key: discoveryDedupKey(year, quarter), type: 'discovery', category: 'discovery', variant,
      render: opts => buildDiscoveryEmail({ ...opts, variant }) });
  }
  if (joined && digestDay(date, daysSinceJoin)) {
    result.push({ key: 'weekly_digest:' + date, type: 'weekly_digest', category: 'weekly_digest', variant: 'a',
      render: async ({ token }) => {
        const topics = await getDigest(now);
        return topics.length ? buildWeeklyDigestEmail({ topics, token }) : null;
      },
    });
  }
  return result;
}

function variantFor<T extends string>(id: string, variants: readonly T[]): T {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return variants[hash % variants.length]!;
}

async function sendDueMoment(member: Member, now: Date, getDigest: typeof loadDigestTopics): Promise<boolean> {
  const { date, hour } = localTime(now, member.timezone);
  if (hour < 9 || hour >= 20) return false;
  const occasions = occasionsFor(member, date, now, getDigest);
  if (!occasions.length) return false;
  const cutoff = new Date(Math.min(Date.parse(date) - 90 * DAY, Date.parse(date.slice(0, 4) + '-01-01')))
    .toISOString().slice(0, 10);
  const [log] = await db.execute(sql`SELECT dedup_key, scheduled_for, occasion, status, template_variant FROM moments_email_sends
    WHERE user_id = ${member.id} AND scheduled_for >= ${cutoff}
      AND (status IN ('sent','queued','sending','unconfirmed') OR
        (status = 'failed' AND (attempts >= 3 OR last_attempt_at > DATE_SUB(NOW(), INTERVAL 10 MINUTE))))`);
  const history = selectRows<SendRecord>(log);
  // Read the member's current choices at dispatch, including withdrawals since this run began.
  const [prefs] = await db.execute(sql`SELECT mc.category FROM marketing_consent mc JOIN \`user\` u ON u.id = mc.user_id
    WHERE u.id = ${member.id} AND u.email = ${member.email} AND u.email_verified = 1
      AND u.deletion_requested_at IS NULL AND mc.consented = 1`);
  const consent = new Set(selectRows<{ category: string }>(prefs).map(row => row.category));
  const occasion = selectCampaign(occasions, date, history, consent);
  if (!occasion) return false;

  const token = await createMomentsToken(member.id, 'unsubscribe');
  const wantsOffers = occasion.type === 'discovery' && consent.has('plus_offers');
  // If entitlement lookup fails, withhold the promotion and keep the occasion mail.
  let includeOffer = false;
  if (wantsOffers) {
    try { includeOffer = !(await getEntitlement(member.id)).isPlus; }
    catch { console.error(JSON.stringify({ event: 'moments.plus_lookup_failed' })); }
  }
  const variant = variantFor(member.id, ['a', 'b'] as const);
  const initial = variantFor(member.id, ['a', 'b', 'c'] as const);
  const lunar = occasion.type === 'full_moon' || occasion.type === 'new_moon';
  const moonVariant = lunar ? nextMoonVariant(occasion.type, history, initial) : initial;
  const templateVariant = occasion.variant ?? (lunar || occasion.type === 'birthday' ? moonVariant : variant);
  const name = member.name?.replace(/[\r\n\t]+/g, ' ').trim() || 'friend';
  const template = await occasion.render({ name, variant, moonVariant, token,
    isPlus: !includeOffer, plusCtaConsented: includeOffer });
  if (!template) return false;

  // Make the intent durable first. Only the worker that changes pending/failed to sending may dispatch.
  await db.execute(sql`INSERT INTO moments_email_sends
    (user_id, occasion, dedup_key, template_variant, scheduled_for, status)
    VALUES (${member.id}, ${occasion.type}, ${occasion.key}, ${templateVariant}, ${date}, 'pending')
    ON DUPLICATE KEY UPDATE dedup_key = VALUES(dedup_key)`);
  const [claim] = await db.execute(sql`UPDATE moments_email_sends SET status = 'sending', error_message = NULL,
    scheduled_for = ${date}, template_variant = ${templateVariant}, included_plus_cta = ${includeOffer}, attempts = attempts + 1, last_attempt_at = NOW()
    WHERE user_id = ${member.id} AND dedup_key = ${occasion.key} AND status IN ('pending','failed') AND attempts < 3
      AND (last_attempt_at IS NULL OR last_attempt_at <= DATE_SUB(NOW(), INTERVAL 10 MINUTE))
      AND EXISTS (SELECT 1 FROM \`user\` WHERE id = ${member.id} AND email = ${member.email}
        AND email_verified = 1 AND deletion_requested_at IS NULL AND is_internal_qa = 0
        AND COALESCE(platform_role, 'member') <> 'banned')
      AND (${!includeOffer} OR EXISTS (SELECT 1 FROM marketing_consent
        WHERE user_id = ${member.id} AND category = 'plus_offers' AND consented = 1))
      AND EXISTS (SELECT 1 FROM marketing_consent WHERE user_id = ${member.id}
        AND category = ${occasion.category} AND consented = 1)
      AND (${occasion.type !== 'onboarding_coven'} OR EXISTS (SELECT 1 FROM marketing_consent
        WHERE user_id = ${member.id} AND category = 'community' AND consented = 1))`);
  if (claim.affectedRows !== 1) return false;
  let messageId: string;
  try {
    ({ messageId } = await sendEmail({ to: member.email, ...template, fromName: 'The High Coven' }));
  } catch (err) {
    const failure = gatewayFailure(err);
    await db.execute(sql`UPDATE moments_email_sends SET status = ${failure.status}, error_message = ${failure.detail}
      WHERE user_id = ${member.id} AND dedup_key = ${occasion.key}`);
    throw new Error(failure.detail);
  }
  await db.execute(sql`UPDATE moments_email_sends SET status = 'sent', sent_at = NOW(), message_id = ${messageId}
    WHERE user_id = ${member.id} AND dedup_key = ${occasion.key}`);
  return true;
}


function errorDetail(error: unknown): string {
  const cause = (error as { cause?: { code?: string } } | null)?.cause?.code;
  if (cause && /^[A-Z0-9_]+$/.test(cause)) return 'Database error (' + cause + ').';
  if (error instanceof Error && !error.message.startsWith('Failed query:')) return error.message.slice(0, 180);
  return 'The scheduler could not read or update its database.';
}

export async function runMomentsScheduler(now = new Date()) {
  const date = now.toISOString().slice(0, 10);
  const outcome = { date, sent: 0, skipped: 0, errors: 0 };
  // Serialize Run Now, multiple hosting processes, and periodic ticks using a connection-owned lock.
  const conn = await db.$client.getConnection();
  let locked = false;
  try {
    const [locks] = await conn.query<RowDataPacket[]>("SELECT GET_LOCK(SHA2(CONCAT(DATABASE(), ':moments'), 256), 0) AS acquired");
    locked = Boolean(locks[0]?.acquired);
    if (!locked) return outcome;
    const [state] = await db.execute(sql`SELECT paused FROM moments_scheduler_state WHERE id = 1`);
    if (selectRows<{ paused: number }>(state)[0]?.paused) return outcome;
    let detail: string | null = null;
    try {
      // A previous worker stopped between claim and acknowledgement. The gateway has no replay key.
      await db.execute(sql`UPDATE moments_email_sends SET status = 'unconfirmed',
        error_message = 'Delivery outcome unknown after restart.' WHERE status = 'sending'`);
      const [rows] = await db.execute(sql`SELECT u.id, u.name, u.email, u.birth_date AS birthDate,
        u.created_at AS joinedAt, u.sun_sign AS sunSign, p.timezone
        FROM \`user\` u LEFT JOIN dashboard_preferences p ON p.user_id = u.id
        WHERE u.email_verified = 1 AND u.deletion_requested_at IS NULL
          AND u.is_internal_qa = 0 AND COALESCE(u.platform_role, 'member') <> 'banned'
          AND EXISTS (SELECT 1 FROM marketing_consent c WHERE c.user_id = u.id AND c.consented = 1)`);
      // Fetch public forum totals at most once per tick and only for an eligible recipient.
      let digest: ReturnType<typeof loadDigestTopics> | undefined;
      const getDigest = (asOf: Date) => digest ??= loadDigestTopics(asOf);
      for (const member of selectRows<Member>(rows)) {
        try {
          if (await sendDueMoment(member, now, getDigest)) outcome.sent++;
          else outcome.skipped++;
        } catch (err) {
          outcome.errors++;
          detail = errorDetail(err);
        }
      }
    } catch (err) {
      outcome.errors++;
      detail = errorDetail(err);
    }
    await db.execute(sql`UPDATE moments_scheduler_state SET
      consecutive_fail_days = CASE WHEN ${outcome.errors} = 0 THEN 0
        WHEN last_run_date = ${date} THEN GREATEST(1, consecutive_fail_days) ELSE consecutive_fail_days + 1 END,
      last_run_at = NOW(), last_run_date = ${date}, last_run_sent_count = ${outcome.sent},
      last_run_skip_count = ${outcome.skipped}, last_run_error_count = ${outcome.errors}, last_run_error_detail = ${detail}
      WHERE id = 1`);
    if (detail) console.error(JSON.stringify({ event: 'moments.scheduler.error', detail }));
    return outcome;
  } finally {
    try {
      if (locked) await conn.query("SELECT RELEASE_LOCK(SHA2(CONCAT(DATABASE(), ':moments'), 256))");
      conn.release();
    } catch { conn.destroy(); }
  }
}

let timer: ReturnType<typeof setInterval> | undefined;
export function startMomentsScheduler(): void {
  if (timer) return;
  const tick = () => {
    void retryWelcomeEmails().catch(() => console.error('welcome_email.retry_failed'));
    void runMomentsScheduler().catch(err => console.error('moments.scheduler.failed', errorDetail(err)));
  };
  timer = setInterval(tick, 15 * 60_000);
  timer.unref();
  tick();
}
export function stopMomentsScheduler(): void {
  clearInterval(timer);
  timer = undefined;
}
