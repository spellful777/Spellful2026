/**
 * PATCH /api/conversations/:id/read
 * Marks all unread messages from the other participant as read (readAt = NOW()).
 * Called when the recipient opens a thread.
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { conversations } from '@/server/db/schema.js';
import { eq, sql } from 'drizzle-orm';
import { fanoutToUser } from '@/server/lib/sse-registry.js';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;
  const convId = parseInt(req.params.id);
  if (isNaN(convId)) return res.status(400).json({ error: 'Invalid id' });

  const [conv] = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);
  if (!conv) return res.status(404).json({ error: 'Not found' });
  if (conv.participant1Id !== myId && conv.participant2Id !== myId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  await db.execute(sql`
    UPDATE messages
    SET read_at = NOW(), delivered_at = COALESCE(delivered_at, NOW())
    WHERE conversation_id = ${convId}
      AND sender_id != ${myId}
      AND status = 'sent' AND deleted_at IS NULL AND read_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM message_requests r WHERE r.conversation_id = ${convId} AND r.recipient_id = ${myId} AND r.status <> 'accepted')
  `);

  // SSE fanout — notify the other participant their messages were read
  const otherId = conv.participant1Id === myId ? conv.participant2Id : conv.participant1Id;
  if (otherId) {
    fanoutToUser(otherId, {
      type: 'read_receipt',
      payload: { conversationId: convId, readBy: myId },
    });
  }

  res.json({ ok: true });
}
