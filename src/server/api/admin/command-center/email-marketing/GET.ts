import { selectRows } from '@/server/db/select-rows';
/**
 * GET /api/admin/command-center/email-marketing
 * Owner-only Email Marketing Analytics.
 *
 * Query params:
 *   days=7|30|90  (default 30)
 *   growth=1 includes aggregate community participation on the full dashboard
 *
 * Returns real data from:
 *   moments_email_sends   — send log
 *   marketing_consent     — per-user per-category opt-ins
 *   moments_scheduler_state — scheduler health
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { sql } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { hasRole } from '@/server/lib/require-role.js';
import { SPELLFUL_TEAM_ID } from '@/lib/team-identity';
import { OWL_ID } from '@/lib/owl-identity';
import { MARKETING_CATEGORIES } from '@/server/api/email-preferences/GET.js';

interface GrowthRow {
  metric: 'weekly' | 'signup' | 'campaign';
  occasion: string;
  engaged: number;
  eligible: number | null;
  prior_week: number | null;
}

// Only the full tab requests this query. No opens, link identifiers, message
// content or per-member results. Follow counts reflect relationships still held.
async function communityGrowth(days: number) {
  const cohortDays = Math.min(days, 90);
  const lookback = cohortDays + 7;
  const activityDays = Math.max(14, lookback);
  const [rows] = await db.execute(sql`
    WITH real_members AS (
      SELECT id, created_at FROM \`user\`
      WHERE deletion_requested_at IS NULL AND is_internal_qa = FALSE
        AND COALESCE(platform_role, 'member') = 'member'
        AND COALESCE(account_type, '') <> 'official'
        AND id NOT IN (${SPELLFUL_TEAM_ID}, ${OWL_ID})
    ), activity AS (
      SELECT p.user_id, p.created_at FROM community_posts p
      WHERE p.created_at >= NOW() - INTERVAL ${activityDays} DAY
        AND p.is_hidden = FALSE
      UNION ALL
      SELECT r.user_id, r.created_at FROM community_replies r
      JOIN community_posts p ON p.id = r.post_id AND p.is_hidden = FALSE
      WHERE r.created_at >= NOW() - INTERVAL ${activityDays} DAY
        AND r.is_hidden = FALSE
      UNION ALL
      SELECT f.follower_id, f.created_at FROM user_follows f
      WHERE f.created_at >= NOW() - INTERVAL ${activityDays} DAY
        AND f.following_id NOT IN (f.follower_id, ${SPELLFUL_TEAM_ID}, ${OWL_ID})
    ), cohorts AS (
      SELECT 'signup' AS metric, '' AS occasion, id AS member_id, created_at AS started_at
      FROM real_members
      WHERE created_at >= NOW() - INTERVAL ${lookback} DAY AND created_at < NOW() - INTERVAL 7 DAY
      UNION ALL
      SELECT 'campaign', s.occasion, s.user_id, MAX(s.sent_at)
      FROM moments_email_sends s JOIN real_members m ON m.id = s.user_id
      WHERE s.status = 'sent' AND s.sent_at >= NOW() - INTERVAL ${lookback} DAY
        AND s.sent_at < NOW() - INTERVAL 7 DAY
      GROUP BY s.occasion, s.user_id
    )
    SELECT 'weekly' AS metric, '' AS occasion, NULL AS eligible,
      COUNT(DISTINCT CASE WHEN a.created_at >= NOW() - INTERVAL 7 DAY THEN a.user_id END) AS engaged,
      COUNT(DISTINCT CASE WHEN a.created_at < NOW() - INTERVAL 7 DAY THEN a.user_id END) AS prior_week
    FROM activity a JOIN real_members m ON m.id = a.user_id
    WHERE a.created_at >= NOW() - INTERVAL 14 DAY AND a.created_at < NOW()
    UNION ALL
    SELECT c.metric, c.occasion, COUNT(DISTINCT c.member_id), COUNT(DISTINCT a.user_id), NULL
    FROM cohorts c LEFT JOIN activity a
      ON a.user_id = c.member_id AND a.created_at >= c.started_at AND a.created_at < c.started_at + INTERVAL 7 DAY
    GROUP BY c.metric, c.occasion
    HAVING COUNT(DISTINCT c.member_id) >= 5
    ORDER BY metric DESC, occasion
  `);
  const results = selectRows<GrowthRow>(rows);
  const weekly = results.find(row => row.metric === 'weekly');
  if (!weekly) return null;
  return {
    cohortDays,
    weeklyEngaged: Number(weekly.engaged),
    previousWeek: Number(weekly.prior_week),
    cohorts: results.filter(row => row.metric !== 'weekly').map(row => ({
      occasion: row.metric === 'signup' ? null : row.occasion,
      eligible: Number(row.eligible),
      engaged: Number(row.engaged),
    })),
  };
}

interface SchedulerRow {
  paused: number;
  last_run_at: Date | null;
  last_run_date: string | null;
  last_run_sent_count: number;
  last_run_skip_count: number;
  last_run_error_count: number;
  last_run_error_detail: string | null;
  consecutive_fail_days: number;
}

interface KpiRow {
  unconfirmed: number;
  total: number;
  sent: number;
  failed: number;
  skipped: number;
  unique_recipients: number;
}

interface OccasionRow {
  occasion: string;
  total: number;
  sent: number;
  failed: number;
  skipped: number;
  unique_recipients: number;
  plus_cta_count: number;
}

interface VariantRow {
  occasion: string;
  template_variant: string;
  sent: number;
  failed: number;
}

function acceptanceRate(sent: number, failed: number): number | null {
  const accepted = Number(sent) || 0;
  const attempts = accepted + (Number(failed) || 0);
  return attempts > 0 ? Math.round(accepted / attempts * 1000) / 10 : null;
}

interface DayRow {
  day: string;
  total: number;
  sent: number;
  failed: number;
}

interface ConsentRow {
  category: string;
  opted_in: number;
  opted_out: number;
}

interface ConsentTotalRow {
  total_with_any_consent: number;
  total_all_opted_in: number;
}

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id || !hasRole(session as { user?: Record<string, unknown> }, 'admin')) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  if (!db) return res.status(503).json({ error: 'Database unavailable' });
  res.setHeader('Cache-Control', 'private, no-store');

  const days = Math.min(Math.max(parseInt((req.query.days as string) ?? '30', 10) || 30, 1), 365);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const sinceIso = since.toISOString().slice(0, 10); // YYYY-MM-DD

  try {
    const [
      schedulerRows,
      kpiRows,
      occasionRows,
      dayRows,
      consentRows,
      consentTotalRows,
      variantRows,
      growth,
    ] = await Promise.all([
      // Scheduler state
      db.execute(sql`
        SELECT paused, last_run_at, last_run_date,
               last_run_sent_count, last_run_skip_count,
               last_run_error_count, last_run_error_detail,
               consecutive_fail_days
        FROM moments_scheduler_state
        WHERE id = 1
        LIMIT 1
      `),

      // Overall KPIs for the window
      db.execute(sql`
        SELECT
          COUNT(*)                                        AS total,
          SUM(status = 'unconfirmed')                     AS unconfirmed,
          SUM(status = 'sent')                            AS sent,
          SUM(status = 'failed')                          AS failed,
          SUM(status = 'skipped')                         AS skipped,
          COUNT(DISTINCT CASE WHEN status = 'sent' THEN user_id END) AS unique_recipients
        FROM moments_email_sends
        WHERE scheduled_for >= ${sinceIso}
      `),

      // Per-occasion breakdown
      db.execute(sql`
        SELECT
          occasion,
          COUNT(*)                    AS total,
          SUM(status = 'sent')        AS sent,
          SUM(status = 'failed')      AS failed,
          SUM(status = 'skipped')     AS skipped,
          COUNT(DISTINCT CASE WHEN status = 'sent' THEN user_id END) AS unique_recipients,
          SUM(included_plus_cta = 1)  AS plus_cta_count
        FROM moments_email_sends
        WHERE scheduled_for >= ${sinceIso}
        GROUP BY occasion
        ORDER BY total DESC
      `),

      // Daily send trend (last N days, up to 90)
      db.execute(sql`
        SELECT
          scheduled_for               AS day,
          COUNT(*)                    AS total,
          SUM(status = 'sent')        AS sent,
          SUM(status = 'failed')      AS failed
        FROM moments_email_sends
        WHERE scheduled_for >= ${sinceIso}
        GROUP BY scheduled_for
        ORDER BY scheduled_for ASC
      `),

      // Consent breakdown by category
      db.execute(sql`
        SELECT
          category,
          SUM(consented = 1)  AS opted_in,
          SUM(consented = 0)  AS opted_out
        FROM marketing_consent
        GROUP BY category
        ORDER BY category ASC
      `),

      // Total unique users with any consent record
      db.execute(sql`
        SELECT
          COUNT(DISTINCT user_id)                                         AS total_with_any_consent,
          COUNT(DISTINCT CASE WHEN all_in = ${MARKETING_CATEGORIES.length} THEN user_id END) AS total_all_opted_in
        FROM (
          SELECT user_id, SUM(consented = 1) AS all_in
          FROM marketing_consent
          WHERE category IN (${sql.join(MARKETING_CATEGORIES.map(c => sql`${c.id}`), sql`, `)})
          GROUP BY user_id
        ) sub
      `),

      // Aggregate variant outcomes only; no recipient identifiers or opens.
      db.execute(sql`
        SELECT occasion, template_variant,
               SUM(status = 'sent') AS sent, SUM(status = 'failed') AS failed
        FROM moments_email_sends
        WHERE scheduled_for >= ${sinceIso} AND status IN ('sent','failed')
        GROUP BY occasion, template_variant
        ORDER BY occasion, template_variant
      `),
      req.query.growth === '1' ? communityGrowth(days).catch(() => {
        console.error('[email-marketing analytics] community growth unavailable');
        return null;
      }) : undefined,
    ]);

    const scheduler = (selectRows<SchedulerRow>(schedulerRows[0]))[0] ?? null;
    const kpi = ((selectRows<KpiRow>(kpiRows[0]))[0]) ?? { total: 0, sent: 0, failed: 0, skipped: 0, unique_recipients: 0, unconfirmed: 0 };
    const occasions = (selectRows<OccasionRow>(occasionRows[0]));
    const days_series = (selectRows<DayRow>(dayRows[0]));
    const consent = (selectRows<ConsentRow>(consentRows[0]));
    const consentTotal = ((selectRows<ConsentTotalRow>(consentTotalRows[0]))[0]) ?? { total_with_any_consent: 0, total_all_opted_in: 0 };

    // Preserve the existing API field for compatibility. This measures gateway
    // acceptance among completed attempts, never verified inbox delivery.
    const deliveryRate = acceptanceRate(kpi.sent, kpi.failed);
    const variants = selectRows<VariantRow>(variantRows[0]);

    return res.json({
      days,
      since: sinceIso,
      growth,
      scheduler: scheduler ? {
        paused: Boolean(scheduler.paused),
        lastRunAt: scheduler.last_run_at,
        lastRunDate: scheduler.last_run_date,
        lastRunSentCount: Number(scheduler.last_run_sent_count),
        lastRunSkipCount: Number(scheduler.last_run_skip_count),
        lastRunErrorCount: Number(scheduler.last_run_error_count),
        lastRunErrorDetail: scheduler.last_run_error_detail,
        consecutiveFailDays: Number(scheduler.consecutive_fail_days),
      } : null,
      kpis: {
        unconfirmed: Number(kpi.unconfirmed),
        total: Number(kpi.total),
        sent: Number(kpi.sent),
        failed: Number(kpi.failed),
        skipped: Number(kpi.skipped),
        uniqueRecipients: Number(kpi.unique_recipients),
        deliveryRate,
      },
      occasions: occasions.map(o => ({
        occasion: o.occasion,
        total: Number(o.total),
        sent: Number(o.sent),
        failed: Number(o.failed),
        skipped: Number(o.skipped),
        uniqueRecipients: Number(o.unique_recipients),
        plusCtaCount: Number(o.plus_cta_count),
        deliveryRate: acceptanceRate(o.sent, o.failed),
      })),
      variants: variants.map(v => ({
        occasion: v.occasion,
        variant: v.template_variant,
        sent: Number(v.sent),
        failed: Number(v.failed),
        acceptanceRate: acceptanceRate(v.sent, v.failed),
      })),
      trend: days_series.map(d => ({
        day: d.day,
        total: Number(d.total),
        sent: Number(d.sent),
        failed: Number(d.failed),
      })),
      consent: {
        categories: MARKETING_CATEGORIES.map(({ id }) => {
          const c = consent.find(row => row.category === id);
          return { category: id, optedIn: Number(c?.opted_in ?? 0), optedOut: Number(c?.opted_out ?? 0) };
        }),
        totalWithAnyConsent: Number(consentTotal.total_with_any_consent),
        totalAllOptedIn: Number(consentTotal.total_all_opted_in),
      },
    });
  } catch (err) {
    console.error('[email-marketing analytics]', err);
    return res.status(500).json({ error: 'Failed to load email marketing analytics' });
  }
}
