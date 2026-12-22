import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { sql } from 'drizzle-orm';
import { unblockedPair } from '@/server/lib/message-alert-policy.js';
import { pendingRequestAllowed } from '@/server/lib/dm-visibility.js';
import { notHidden } from '@/server/lib/dm-access.js';
import { selectRows } from '@/server/db/select-rows.js';

type Row = {
  id: number; conversationId: number; requesterId: string; status: string; createdAt: Date;
  requesterName: string; requesterUsername: string; requesterImage: string; requesterPublicKey: string | null;
  messageId: number; ciphertext: string; iv: string; sentAt: Date;
};

export default async function handler(req: Request, res: Response) {
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({ error: 'Unauthorized' });
  res.set('Cache-Control', 'private, no-store');
  const [rows] = await db.execute(sql`
    SELECT r.id, r.conversation_id AS conversationId, r.requester_id AS requesterId, r.status,
      r.created_at AS createdAt, u.name AS requesterName, u.username AS requesterUsername,
      u.image AS requesterImage, k.public_key AS requesterPublicKey, m.id AS messageId,
      m.ciphertext, m.iv, m.created_at AS sentAt
    FROM message_requests r
    JOIN conversations c ON c.id = r.conversation_id
    JOIN user u ON u.id = r.requester_id
    LEFT JOIN user_public_keys k ON k.user_id = u.id
    LEFT JOIN conversation_user_state s ON s.conversation_id = c.id AND s.user_id = ${me}
    JOIN messages m ON m.id = (
      SELECT MAX(v.id) FROM messages v WHERE v.conversation_id = c.id AND v.sender_id = r.requester_id
        AND v.id > COALESCE(s.cleared_through_message_id,0) AND v.status = 'sent' AND v.deleted_at IS NULL
        AND ${notHidden(me, sql`v.id`)})
    WHERE r.recipient_id = ${me} AND r.status = 'pending' AND COALESCE(s.is_hidden,0) = 0
      AND u.deletion_requested_at IS NULL
      AND ((c.participant1_id = ${me} AND c.participant2_id = u.id)
        OR (c.participant2_id = ${me} AND c.participant1_id = u.id))
      AND ${unblockedPair(me, sql`r.requester_id`)} AND ${pendingRequestAllowed(me, sql`r.requester_id`)}
    ORDER BY r.created_at DESC, r.id DESC
  `);
  const requests = selectRows<Row>(rows).map(({ messageId, ciphertext, iv, sentAt, ...request }) => ({
    ...request, latest: { id: messageId, ciphertext, iv, createdAt: sentAt },
  }));
  res.json({ requests });
}
