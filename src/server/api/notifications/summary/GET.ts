import { visibleCommunityNotification } from '@/server/lib/community-notification-access.js';
import { postAudienceAllows } from '@/server/lib/community-post-access.js';
/**
 * GET /api/notifications/summary
 *
 * Returns unread counts for the Coven footer badge:
 *   messages  — total unread DMs across all conversations (readAt IS NULL)
 *   requests  — pending message requests addressed to this user
 *   community — unread community notifications (replies, mentions, likes)
 *   newPosts  — community posts published after the user's feed cursor
 *   total     — sum of all four
 *
 * Polled every 30 s from the client. All counts are permission-filtered
 * and exclude blocked users and the user's own content.
 */
import { selectRows } from '@/server/db/select-rows';
import { getBlockedUserIds } from '@/server/lib/block-check.js';
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import {
  communityNotifications, communityPosts, communityFeedCursors,
} from '@/server/db/schema.js';
import { eq, and, gt, count, ne, sql } from 'drizzle-orm';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;

  if (!db) return res.status(503).json({ error: 'Database unavailable' });

  const blockedIds = [...await getBlockedUserIds(myId)];
  const [unread] = await db.execute(sql`
    SELECT COUNT(*) AS total FROM messages m
    JOIN conversations c ON c.id = m.conversation_id
    LEFT JOIN conversation_user_state s ON s.conversation_id = c.id AND s.user_id = ${myId}
    LEFT JOIN message_requests r ON r.conversation_id = c.id AND r.recipient_id = ${myId}
    WHERE (c.participant1_id = ${myId} OR c.participant2_id = ${myId})
      AND m.sender_id <> ${myId} AND m.status = 'sent' AND m.deleted_at IS NULL AND m.read_at IS NULL
      AND m.id > COALESCE(s.cleared_through_message_id, 0) AND COALESCE(s.is_hidden, 0) = 0
      AND (r.id IS NULL OR r.status = 'accepted')
      AND NOT EXISTS (SELECT 1 FROM community_blocks b WHERE (b.blocker_id = ${myId} AND b.blocked_id = m.sender_id)
        OR (b.blocked_id = ${myId} AND b.blocker_id = m.sender_id))
  `);
  const [groupUnread] = await db.execute(sql`
    SELECT COUNT(*) AS total FROM group_messages m JOIN group_members gm ON gm.group_id = m.group_id
    WHERE gm.user_id = ${myId} AND gm.left_at IS NULL AND m.sender_id <> ${myId} AND m.system_message IS NULL
      AND m.deleted_at IS NULL AND m.created_at >= gm.joined_at AND m.id > gm.last_read_message_id
  `);
  const totalRows = (rows: unknown) => Number(selectRows<{total: number}>(rows)[0]?.total ?? 0);
  const unreadMessages = totalRows(unread) + totalRows(groupUnread);
  const [requests] = await db.execute(sql`
    SELECT COUNT(*) AS total FROM message_requests r WHERE r.recipient_id = ${myId} AND r.status = 'pending'
      AND NOT EXISTS (SELECT 1 FROM community_blocks b WHERE (b.blocker_id = ${myId} AND b.blocked_id = r.requester_id)
        OR (b.blocked_id = ${myId} AND b.blocker_id = r.requester_id))
  `);
  const pendingRequests = totalRows(requests);

  // ── 3. Unread community notifications ────────────────────────────────────────
  const [notifRow] = await db
    .select({ cnt: count() })
    .from(communityNotifications)
    .leftJoin(communityPosts, eq(communityNotifications.postId, communityPosts.id))
    .where(and(visibleCommunityNotification(myId), eq(communityNotifications.isRead, false)));
  const unreadCommunity = Number(notifRow?.cnt ?? 0);

  // ── 4. New community posts since feed cursor ─────────────────────────────────
  const [cursorRow] = await db
    .select({ lastSeenAt: communityFeedCursors.lastSeenAt })
    .from(communityFeedCursors)
    .where(eq(communityFeedCursors.userId, myId))
    .limit(1);

  let newPosts = 0;
  if (cursorRow) {
    const conditions = [
      gt(communityPosts.createdAt, cursorRow.lastSeenAt),
      ne(communityPosts.userId, myId),
      eq(communityPosts.isHidden, false),
      postAudienceAllows(myId),
    ];
    if (blockedIds.length > 0) {
      conditions.push(ne(communityPosts.userId, blockedIds[0])); // handled below via filter
    }

    const postRows = await db
      .select({ userId: communityPosts.userId })
      .from(communityPosts)
      .where(and(...conditions));

    // Filter out blocked authors in JS (avoids complex SQL NOT IN with variable length)
    const blockedSet = new Set(blockedIds);
    newPosts = postRows.filter((p) => !blockedSet.has(p.userId)).length;
  }

  const total = unreadMessages + pendingRequests + unreadCommunity + newPosts;

  res.json({ messages: unreadMessages, requests: pendingRequests, community: unreadCommunity, newPosts, total });
}
