import { OWL_ID } from '@/lib/owl-identity.js';
import type { Request, Response } from 'express';
import { db } from '../../../db/client.js';
import { SPELLFUL_TEAM_ID } from '../../../lib/welcome-message.js';
import { sql } from 'drizzle-orm';
import { getAuthSession } from '../../../lib/auth-session.js';
import { hasRole } from '../../../lib/require-role.js';

/**
 * GET /api/admin/engagement
 * Returns privacy-respecting aggregate engagement metrics for the admin dashboard.
 * Requires admin or owner role.
 *
 * Metrics returned:
 *   - weeklyActiveMembers  : distinct users with any activity in the last 7 days
 *   - firstWeekActivationRate : % of users who joined <=7 days ago and completed onboarding
 *   - postsWithReplies     : community posts that have at least one reply (last 30 days)
 *   - newConversations     : new DM conversations started (last 7 days)
 *   - notificationDelivery : community notifications sent vs read (last 7 days)
 *   - day7ReturnRate       : % of users who joined 7-14 days ago and were active in last 7 days
 *   - day30ReturnRate      : % of users who joined 30-60 days ago and were active in last 30 days
 *   - dailyCheckinTrend    : check-ins per day for the last 14 days
 *   - weeklyPostTrend      : community posts per day for the last 14 days
 */
export default async function handler(req: Request, res: Response): Promise<void> {
  const session = await getAuthSession(req);
  if (!session) { res.status(401).json({ error: 'Unauthorized' }); return; }
  if (!hasRole(session as { user?: Record<string, unknown> }, 'admin')) {
    res.status(403).json({ error: 'Forbidden' }); return;
  }

  try {
    const [
      newcomerRows,
      wamRows,
      activationRows,
      postsWithRepliesRows,
      newConvRows,
      notifRows,
      day7Rows,
      day30Rows,
      checkinTrendRows,
      postTrendRows,
    ] = await Promise.all([
      // Leave enough time for both the first week and seven days after the reply.
      db.execute(sql`
        WITH newcomers AS (
          SELECT id, created_at FROM user
          WHERE created_at >= NOW() - INTERVAL 44 DAY AND created_at < NOW() - INTERVAL 14 DAY
            AND COALESCE(platform_role, 'member') = 'member' AND id <> ${SPELLFUL_TEAM_ID}
            AND deletion_requested_at IS NULL
        ), received AS (
          SELECT n.id AS member_id, r.id, r.post_id, r.created_at
          FROM community_replies r
          JOIN community_posts p ON p.id = r.post_id AND p.is_hidden = FALSE
          LEFT JOIN community_replies parent ON parent.id = r.parent_id AND parent.post_id = r.post_id
          JOIN newcomers n ON n.id = CASE WHEN r.parent_id IS NULL THEN p.user_id ELSE parent.user_id END
          WHERE r.is_hidden = FALSE AND (r.parent_id IS NULL OR parent.is_hidden = FALSE)
            AND r.user_id <> n.id AND r.user_id <> ${SPELLFUL_TEAM_ID}
            AND r.created_at >= n.created_at AND r.created_at < n.created_at + INTERVAL 7 DAY
        )
        SELECT (SELECT COUNT(*) FROM newcomers) AS cohort, COUNT(DISTINCT member_id) AS received,
          COUNT(DISTINCT CASE WHEN EXISTS (
            SELECT 1 FROM community_replies followup
            WHERE followup.user_id = received.member_id AND followup.post_id = received.post_id
              AND followup.is_hidden = FALSE AND (followup.created_at > received.created_at OR
                (followup.created_at = received.created_at AND followup.id > received.id))
              AND followup.created_at < received.created_at + INTERVAL 7 DAY
          ) THEN member_id END) AS continued FROM received
      `),
      // Weekly active members: distinct users who posted, replied, checked in, or sent a message in last 7 days
      db.execute(sql`
        SELECT COUNT(DISTINCT uid) AS n FROM (
          SELECT user_id AS uid FROM community_posts   WHERE created_at >= NOW() - INTERVAL 7 DAY AND is_hidden = FALSE
          UNION ALL
          SELECT user_id AS uid FROM community_replies WHERE created_at >= NOW() - INTERVAL 7 DAY AND is_hidden = FALSE
          UNION ALL
          SELECT user_id AS uid FROM daily_checkins    WHERE created_at >= NOW() - INTERVAL 7 DAY
          UNION ALL
          SELECT sender_id AS uid FROM messages        WHERE created_at >= NOW() - INTERVAL 7 DAY
        ) AS activity
      `),

      // First-week activation: users who joined <= 7 days ago and have onboarding_complete = TRUE
      db.execute(sql`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN dp.onboarding_complete = TRUE THEN 1 ELSE 0 END) AS activated
        FROM user u
        LEFT JOIN dashboard_preferences dp ON dp.user_id = u.id
        WHERE u.created_at >= NOW() - INTERVAL 7 DAY
          AND u.platform_role = 'member'
      `),

      // Posts with at least one reply in last 30 days
      db.execute(sql`
        SELECT COUNT(*) AS n
        FROM community_posts
        WHERE created_at >= NOW() - INTERVAL 30 DAY
          AND is_hidden = FALSE
          AND reply_count > 0
      `),

      // New DM conversations in last 7 days
      db.execute(sql`
        SELECT COUNT(*) AS n FROM conversations
        WHERE created_at >= NOW() - INTERVAL 7 DAY
      `),

      // Notification delivery: sent vs read in last 7 days
      db.execute(sql`
        SELECT
          COUNT(*) AS sent,
          SUM(CASE WHEN is_read = TRUE THEN 1 ELSE 0 END) AS read_count
        FROM community_notifications
        WHERE created_at >= NOW() - INTERVAL 7 DAY
      `),

      // Day-7 return rate: users who joined 7-14 days ago and were active in last 7 days
      db.execute(sql`
        SELECT
          COUNT(DISTINCT u.id) AS cohort,
          COUNT(DISTINCT act.uid) AS returned
        FROM user u
        LEFT JOIN (
          SELECT user_id AS uid FROM community_posts   WHERE created_at >= NOW() - INTERVAL 7 DAY
          UNION ALL
          SELECT user_id AS uid FROM community_replies WHERE created_at >= NOW() - INTERVAL 7 DAY
          UNION ALL
          SELECT user_id AS uid FROM daily_checkins    WHERE created_at >= NOW() - INTERVAL 7 DAY
        ) AS act ON act.uid = u.id
        WHERE u.created_at >= NOW() - INTERVAL 14 DAY
          AND u.created_at < NOW() - INTERVAL 7 DAY
          AND u.platform_role = 'member'
      `),

      // Day-30 return rate: users who joined 30-60 days ago and were active in last 30 days
      db.execute(sql`
        SELECT
          COUNT(DISTINCT u.id) AS cohort,
          COUNT(DISTINCT act.uid) AS returned
        FROM user u
        LEFT JOIN (
          SELECT user_id AS uid FROM community_posts   WHERE created_at >= NOW() - INTERVAL 30 DAY
          UNION ALL
          SELECT user_id AS uid FROM community_replies WHERE created_at >= NOW() - INTERVAL 30 DAY
          UNION ALL
          SELECT user_id AS uid FROM daily_checkins    WHERE created_at >= NOW() - INTERVAL 30 DAY
        ) AS act ON act.uid = u.id
        WHERE u.created_at >= NOW() - INTERVAL 60 DAY
          AND u.created_at < NOW() - INTERVAL 30 DAY
          AND u.platform_role = 'member'
      `),

      // Daily check-in trend: last 14 days
      db.execute(sql`
        SELECT DATE(created_at) AS day, COUNT(*) AS n
        FROM daily_checkins
        WHERE created_at >= NOW() - INTERVAL 14 DAY
        GROUP BY DATE(created_at)
        ORDER BY day ASC
      `),

      // Weekly post trend: last 14 days
      db.execute(sql`
        SELECT DATE(created_at) AS day, COUNT(*) AS n
        FROM community_posts
        WHERE created_at >= NOW() - INTERVAL 14 DAY
          AND is_hidden = FALSE
        GROUP BY DATE(created_at)
        ORDER BY day ASC
      `),
    ]);

    // Helper: extract first row from db.execute result
    const row0 = (r: unknown) => (r as [Record<string, unknown>[], unknown])[0][0] ?? {};
    const rows = (r: unknown) => (r as [Record<string, unknown>[], unknown])[0];

    const newcomer = row0(newcomerRows);
    const wam = row0(wamRows);
    const act = row0(activationRows);
    const pwr = row0(postsWithRepliesRows);
    const conv = row0(newConvRows);
    const notif = row0(notifRows);
    const d7 = row0(day7Rows);
    const d30 = row0(day30Rows);

    const toNum = (v: unknown) => Number(v ?? 0);
    const toPct = (num: number, den: number) =>
      den === 0 ? null : Math.round((num / den) * 1000) / 10; // one decimal

    const activity = sql`(
      SELECT user_id AS uid, created_at FROM community_posts UNION ALL SELECT user_id, created_at FROM community_replies
      UNION ALL SELECT user_id, created_at FROM daily_checkins UNION ALL SELECT user_id, created_at FROM grimoire_entries
      UNION ALL SELECT user_id, created_at FROM tarot_readings)`;
    const cohort = sql`COALESCE(u.platform_role,'member')='member' AND COALESCE(u.is_internal_qa,0)=0
      AND u.id NOT IN (${SPELLFUL_TEAM_ID},${OWL_ID})`;
    const [academyProgress, academyEvents, firstContribution, weekReturn] = await Promise.all([
      db.execute(sql`SELECT topic_slug, lesson_slug, COUNT(*) AS starts, SUM(completed = 1) AS completions
        FROM academy_lesson_progress GROUP BY topic_slug, lesson_slug ORDER BY starts DESC`),
      db.execute(sql`SELECT metric, SUM(total) AS n FROM academy_daily_counts
        WHERE day >= UTC_DATE() - INTERVAL 29 DAY GROUP BY metric ORDER BY n DESC`),
      // Only members whose whole window has passed are counted.
      db.execute(sql`SELECT COUNT(*) AS cohort, SUM(EXISTS(SELECT 1 FROM (
          SELECT user_id AS uid, created_at FROM community_posts UNION ALL SELECT user_id, created_at FROM community_replies) a
          WHERE a.uid=u.id AND a.created_at < u.created_at + INTERVAL 1 DAY)) AS n
        FROM user u WHERE ${cohort} AND u.created_at >= NOW() - INTERVAL 31 DAY AND u.created_at < NOW() - INTERVAL 1 DAY`),
      db.execute(sql`SELECT COUNT(*) AS cohort, SUM(EXISTS(SELECT 1 FROM ${activity} a
          WHERE a.uid=u.id AND DATE(a.created_at) > DATE(u.created_at) AND a.created_at < u.created_at + INTERVAL 7 DAY)) AS n
        FROM user u WHERE ${cohort} AND u.created_at >= NOW() - INTERVAL 37 DAY AND u.created_at < NOW() - INTERVAL 7 DAY`),
    ]);
    const counted = (r: unknown) => ({ cohort: toNum(row0(r).cohort), n: toNum(row0(r).n) });
    res.json({
      growth: { firstContribution: counted(firstContribution), weekReturn: counted(weekReturn) },
      academy: {
        lessons: rows(academyProgress).map(r => ({ topic: String(r.topic_slug), lesson: String(r.lesson_slug), starts: toNum(r.starts), completed: toNum(r.completions) })),
        events: rows(academyEvents).map(r => ({ metric: String(r.metric), n: toNum(r.n) })),
      },
      newcomerConversations: {
        cohort: toNum(newcomer.cohort), received: toNum(newcomer.received), continued: toNum(newcomer.continued),
        replyRate: toPct(toNum(newcomer.received), toNum(newcomer.cohort)),
        continuationRate: toPct(toNum(newcomer.continued), toNum(newcomer.received)),
      },
      weeklyActiveMembers: toNum(wam.n),
      firstWeekActivation: {
        total: toNum(act.total),
        activated: toNum(act.activated),
        rate: toPct(toNum(act.activated), toNum(act.total)),
      },
      postsWithReplies: toNum(pwr.n),
      newConversations: toNum(conv.n),
      notificationDelivery: {
        sent: toNum(notif.sent),
        read: toNum(notif.read_count),
        rate: toPct(toNum(notif.read_count), toNum(notif.sent)),
      },
      day7ReturnRate: {
        cohort: toNum(d7.cohort),
        returned: toNum(d7.returned),
        rate: toPct(toNum(d7.returned), toNum(d7.cohort)),
      },
      day30ReturnRate: {
        cohort: toNum(d30.cohort),
        returned: toNum(d30.returned),
        rate: toPct(toNum(d30.returned), toNum(d30.cohort)),
      },
      dailyCheckinTrend: rows(checkinTrendRows).map((r) => ({
        day: String(r.day).slice(0, 10),
        n: toNum(r.n),
      })),
      weeklyPostTrend: rows(postTrendRows).map((r) => ({
        day: String(r.day).slice(0, 10),
        n: toNum(r.n),
      })),
    });
  } catch (e) {
    console.error(JSON.stringify({ event: 'admin.engagement.error', msg: String(e).slice(0, 200) }));
    res.status(500).json({ error: 'Failed to load engagement metrics' });
  }
}
