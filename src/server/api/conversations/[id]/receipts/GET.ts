import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { messages } from '@/server/db/schema.js';
import { eq, and, isNotNull, desc, isNull, gt } from 'drizzle-orm';
import { threadAccess, notHidden } from '@/server/lib/dm-access.js';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({ error: 'Unauthorized' });
  res.set('Cache-Control', 'private, no-store');
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid id' });
  const ctx = await threadAccess(me, id, 'owner');
  if ('error' in ctx) return res.status(ctx.status).json({ error: ctx.error });
  if (!ctx.peerReceipts || ctx.pending) return res.json({ lastReadMessageId: null, readAt: null });
  const [last] = await db.select({ id: messages.id, receipt: messages.receiptAt }).from(messages).where(and(
    eq(messages.conversationId, id), eq(messages.senderId, me), eq(messages.status, 'sent'),
    isNull(messages.deletedAt), gt(messages.id, ctx.cutoff), notHidden(me), isNotNull(messages.receiptAt),
  )).orderBy(desc(messages.id)).limit(1);
  res.json({ lastReadMessageId: last?.id ?? null, readAt: last?.receipt ?? null });
}
