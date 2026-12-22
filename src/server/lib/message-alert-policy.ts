import { sql, type SQL } from 'drizzle-orm';

/** A missing preference means default delivery. Explicit false/0 suppresses alerts,
 * including on older accounts where booleans were stored as integers. */
export const messageAlertsAllowed = sql`COALESCE(
  LOWER(JSON_UNQUOTE(JSON_EXTRACT(recipient.notification_preferences, '$.messages'))), 'true'
) NOT IN ('0', '0.0', 'false') AND recipient.deletion_requested_at IS NULL`;

export function visibleGroupAuthor(viewer: string | SQL, sender: SQL) {
  return sql`${unblockedPair(viewer, sender)} AND NOT EXISTS (
    SELECT 1 FROM peer_hides hidden WHERE hidden.viewer_id = ${viewer} AND hidden.member_id = ${sender}
  )`;
}

export function unblockedPair(viewer: string | SQL, other: SQL) {
  return sql`NOT EXISTS (SELECT 1 FROM community_blocks b
    WHERE (b.blocker_id = ${viewer} AND b.blocked_id = ${other})
       OR (b.blocker_id = ${other} AND b.blocked_id = ${viewer}))`;
}
