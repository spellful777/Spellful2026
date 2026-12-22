import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { unblockedPair } from './message-alert-policy.js';

export const offline = { online: false, lastSeen: null };

/** Single, batch and live presence use the stricter of both saved controls.
 * Unknown settings, deleted members and either direction of a block stay private. */
function visibleTo(viewer: SQL) {
  return sql`u.id <> ${viewer} AND u.deletion_requested_at IS NULL
    AND COALESCE(u.hide_online_status,0) = 0
    AND (COALESCE(p.presence_visibility,'everyone') = 'everyone'
      OR (p.presence_visibility = 'connections' AND EXISTS (
        SELECT 1 FROM coven_connections f WHERE f.status = 'accepted'
          AND ((f.requester_id = u.id AND f.receiver_id = ${viewer})
            OR (f.receiver_id = u.id AND f.requester_id = ${viewer}))
      )))
    AND ${unblockedPair(viewer, sql`u.id`)}`;
}

export async function memberPresence(viewer: string, ids: string[]) {
  const presence: Record<string, { online: boolean; lastSeen: string | null }> =
    Object.fromEntries(ids.map(id => [id, offline]));
  if (!ids.length) return presence;
  const rows = await db.select({ id: sql<string>`u.id`, lastSeen: sql<Date | string>`a.last_seen` })
    .from(sql`user u JOIN user_presence a ON a.user_id = u.id
      LEFT JOIN messaging_privacy_settings p ON p.user_id = u.id`)
    .where(sql`u.id IN (${sql.join(ids.map(id => sql`${id}`), sql`, `)}) AND ${visibleTo(sql`${viewer}`)}`);
  for (const row of rows) {
    const time = new Date(row.lastSeen);
    if (row.lastSeen && Number.isFinite(time.getTime())) {
      presence[row.id] = { online: Date.now() - time.getTime() < 120_000, lastSeen: time.toISOString() };
    }
  }
  return presence;
}

export async function livePresenceAudience(id: string) {
  const peer = sql`CASE WHEN c.participant1_id = u.id THEN c.participant2_id ELSE c.participant1_id END`;
  return db.select({ id: sql<string>`${peer}` })
    .from(sql`user u JOIN conversations c ON (c.participant1_id = u.id OR c.participant2_id = u.id)
      LEFT JOIN messaging_privacy_settings p ON p.user_id = u.id`)
    .where(sql`u.id = ${id} AND ${visibleTo(peer)}
      AND NOT EXISTS (SELECT 1 FROM message_requests r WHERE r.conversation_id = c.id AND r.status <> 'accepted')
      AND EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id AND m.status = 'sent' AND m.deleted_at IS NULL)`)
    .limit(50);
}
