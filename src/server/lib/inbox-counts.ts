import { pendingRequestAllowed } from './dm-visibility.js';
import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { messageAlertsAllowed, unblockedPair } from './message-alert-policy.js';

/** Count eligible rows in the database, across all pages. A pending conversation
 * contributes one request regardless of the number of messages. Muting suppresses
 * alerts without marking anything read or affecting private unread counts. */
export async function inboxCounts(viewer: string) {
  const [counts] = await db.select({
    messages: sql<number>`COALESCE(SUM(inbox.direct_count),0)`.mapWith(Number),
    requests: sql<number>`COALESCE(SUM(inbox.request_count),0)`.mapWith(Number),
    groups: sql<number>`COALESCE(SUM(inbox.group_count),0)`.mapWith(Number),
    alertMessages: sql<number>`COALESCE(SUM(CASE WHEN inbox.muted = 0 AND ${messageAlertsAllowed}
      THEN inbox.direct_count + inbox.group_count ELSE 0 END),0)`.mapWith(Number),
    alertRequests: sql<number>`COALESCE(SUM(CASE WHEN inbox.muted = 0 AND ${messageAlertsAllowed}
      THEN inbox.request_count ELSE 0 END),0)`.mapWith(Number),
  }).from(sql`(
    SELECT
      CASE WHEN r.status = 'pending' THEN 0 ELSE COUNT(*) END AS direct_count,
      CASE WHEN r.status = 'pending' AND r.recipient_id = ${viewer} THEN 1 ELSE 0 END AS request_count,
      0 AS group_count, COALESCE(s.is_muted,0) AS muted
    FROM conversations c
    JOIN messages m ON m.conversation_id = c.id
    LEFT JOIN conversation_user_state s ON s.conversation_id = c.id AND s.user_id = ${viewer}
    LEFT JOIN message_requests r ON r.conversation_id = c.id
    WHERE (c.participant1_id = ${viewer} OR c.participant2_id = ${viewer})
      AND m.sender_id <> ${viewer} AND m.status = 'sent' AND m.deleted_at IS NULL
      AND (m.read_at IS NULL OR r.status = 'pending')
      AND (r.status IS NULL OR r.status = 'accepted' OR (r.status = 'pending' AND r.recipient_id = ${viewer}))
      AND (r.status IS NULL OR r.status <> 'pending' OR ${pendingRequestAllowed(viewer, sql`m.sender_id`)})
      AND EXISTS (SELECT 1 FROM user sender WHERE sender.id = m.sender_id AND sender.deletion_requested_at IS NULL)
      AND m.id > COALESCE(s.cleared_through_message_id, 0) AND COALESCE(s.is_hidden,0) = 0
      AND NOT EXISTS (SELECT 1 FROM message_user_hidden h WHERE h.user_id = ${viewer} AND h.message_id = m.id)
      AND ${unblockedPair(viewer, sql`m.sender_id`)}
    GROUP BY c.id, r.status, r.recipient_id, s.is_muted
    UNION ALL
    SELECT 0, 0, COUNT(*), COALESCE(gs.is_muted,0)
    FROM group_members gm
    JOIN group_messages g ON g.group_id = gm.group_id
    LEFT JOIN group_user_state gs ON gs.group_id = gm.group_id AND gs.user_id = gm.user_id
    WHERE gm.user_id = ${viewer} AND gm.left_at IS NULL AND g.sender_id <> ${viewer}
      AND g.deleted_at IS NULL AND g.id > COALESCE(gm.last_read_message_id,0)
      AND g.id > COALESCE(gm.history_after_id,0) AND g.created_at >= gm.history_visible_from
      AND ${unblockedPair(viewer, sql`g.sender_id`)}
    GROUP BY gm.group_id, gs.is_muted
  ) inbox JOIN user recipient ON recipient.id = ${viewer}`);
  return counts;
}
