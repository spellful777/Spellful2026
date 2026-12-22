/** List only a page of visible threads, including the peer key needed for client-side previews. */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { selectRows } from '@/server/db/select-rows.js';
import { sql } from 'drizzle-orm';
import { SPELLFUL_TEAM_ID, SPELLFUL_TEAM_NAME } from '@/server/lib/welcome-message.js';
import { unblockedPair } from '@/server/lib/message-alert-policy.js';
import { pendingRequestAllowed } from '@/server/lib/dm-visibility.js';
import { notHidden } from '@/server/lib/dm-access.js';

type Summary = {
  id: number; updatedAt: Date; peerId: string; name: string | null; username: string | null; image: string | null;
  publicKey: string | null; requesterId: string | null; requestStatus: string | null; cutoff: number;
  isArchived: number; isMuted: number; isPinned: number; isStarred: number; isCoven: number;
};
type Latest = {
  conversationId: number; id: number; ciphertext: string; iv: string; senderId: string;
  systemMessage: string | null; createdAt: Date; unreadCount: number;
};

export default async function handler(req: Request, res: Response) {
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({ error: 'Unauthorized' });
  res.set('Cache-Control', 'private, no-store');
  const limit = Math.min(Number(req.query.limit ?? 30), 100);
  const offset = Number(req.query.offset ?? 0);
  const requests = req.query.tab === 'requests';
  const exact = req.query.conversation == null ? null : Number(req.query.conversation);
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(offset) || offset < 0
      || (exact !== null && (!Number.isSafeInteger(exact) || exact <= 0)))
    return res.status(400).json({ error: 'Invalid page' });

  const [rows] = await db.execute(sql`
    SELECT c.id, c.updated_at AS updatedAt, u.id AS peerId, u.name, u.username, u.image,
      k.public_key AS publicKey, r.requester_id AS requesterId, r.status AS requestStatus,
      s.is_archived AS isArchived, s.is_pinned AS isPinned, s.is_muted AS isMuted, s.is_starred AS isStarred,
      EXISTS(SELECT 1 FROM coven_connections cc WHERE cc.status='accepted'
        AND ((cc.requester_id=${me} AND cc.receiver_id=u.id) OR (cc.receiver_id=${me} AND cc.requester_id=u.id))) AS isCoven
    FROM conversations c
    JOIN user u ON u.id = CASE WHEN c.participant1_id = ${me} THEN c.participant2_id ELSE c.participant1_id END
    LEFT JOIN user_public_keys k ON k.user_id = u.id
    LEFT JOIN conversation_user_state s ON s.conversation_id = c.id AND s.user_id = ${me}
    LEFT JOIN message_requests r ON r.conversation_id = c.id
    WHERE (c.participant1_id = ${me} OR c.participant2_id = ${me})
      AND u.deletion_requested_at IS NULL AND ${unblockedPair(me, sql`u.id`)}
      AND COALESCE(s.is_hidden,0) = 0
      AND ${requests
        ? sql`r.recipient_id = ${me} AND r.status = 'pending' AND ${pendingRequestAllowed(me,sql`u.id`)}`
        : sql`(r.status IS NULL OR r.status = 'accepted' OR (r.status = 'pending' AND r.requester_id = ${me}))`}
      ${exact === null ? sql`` : sql`AND c.id = ${exact}`}
      AND EXISTS(SELECT 1 FROM messages v WHERE v.conversation_id = c.id
        AND v.id > COALESCE(s.cleared_through_message_id,0) AND v.deleted_at IS NULL AND ${notHidden(me, sql`v.id`)}
        AND (v.status = 'sent' OR (v.sender_id = ${me} AND v.status IN ('draft','trashed'))))
    ORDER BY COALESCE(s.is_pinned,0) DESC, c.updated_at DESC, c.id DESC
    LIMIT ${limit + 1} OFFSET ${offset}
  `);
  const page = selectRows<Summary>(rows);
  const hasMore = page.length > limit;
  if (hasMore) page.pop();
  if (!page.length) return res.json({ conversations: [], hasMore: false });
  const [latest] = await db.execute(sql`
    SELECT m.conversation_id AS conversationId, m.id, m.ciphertext, m.iv,
      m.sender_id AS senderId, m.system_message AS systemMessage, m.created_at AS createdAt,
      lastVisible.unreadCount
    FROM messages m
    JOIN (
      SELECT msg.conversation_id, MAX(msg.id) AS latestId,
        SUM(CASE WHEN msg.sender_id <> ${me} AND msg.read_at IS NULL
          AND ${pendingRequestAllowed(me, sql`msg.sender_id`)} THEN 1 ELSE 0 END) AS unreadCount
      FROM messages msg
      LEFT JOIN conversation_user_state s ON s.conversation_id = msg.conversation_id AND s.user_id = ${me}
      WHERE msg.conversation_id IN (${sql.join(page.map(c => sql`${c.id}`), sql`,`)})
        AND msg.status = 'sent' AND msg.deleted_at IS NULL
        AND msg.id > COALESCE(s.cleared_through_message_id,0) AND ${notHidden(me, sql`msg.id`)}
      GROUP BY msg.conversation_id
    ) lastVisible ON m.id = lastVisible.latestId
  `);
  const previews = new Map(selectRows<Latest>(latest).map(row => [row.conversationId, row]));
  const conversations = page.map(c => {
    const last = previews.get(c.id);
    const team = c.peerId === SPELLFUL_TEAM_ID;
    return {
      id: c.id, updatedAt: c.updatedAt,
      otherUser: {
        id: c.peerId, publicKey: c.publicKey,
        name: team ? SPELLFUL_TEAM_NAME : c.name,
        username: team ? 'spellful' : c.username,
        image: team ? '/airo-assets/images/logo/email' : c.image,
      },
      lastMessage: last ? { id: last.id, ciphertext: last.ciphertext, iv: last.iv,
        senderId: last.senderId, systemMessage: last.systemMessage, createdAt: last.createdAt } : null,
      unreadCount: c.requestStatus === 'pending' ? 0 : Number(last?.unreadCount ?? 0),
      requestStatus: c.requestStatus, requesterId: c.requesterId,
      isArchived: !!c.isArchived, isMuted: !!c.isMuted, isPinned: !!c.isPinned,
      isStarred: !!c.isStarred, isCoven: !!c.isCoven,
    };
  });
  res.json({ conversations, hasMore });
}
