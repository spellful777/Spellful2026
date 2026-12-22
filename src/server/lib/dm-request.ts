import {productCount} from '@/server/lib/peer-metrics.js';
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { messageRequests, messages } from '@/server/db/schema.js';
import { eq, and, gt, isNull, sql } from 'drizzle-orm';
import { fanoutToUser } from './sse-registry.js';
import { missing, threadAccess, notHidden, type DmError } from './dm-access.js';

/** Never remove the consent decision. A dismissal must not make a pending thread look accepted. */
export function resolveRequest(decision: 'accepted' | 'declined' | 'dismiss') {
  return async function handler(req: Request<{ id: string }>, res: Response) {
    const me = (await getAuthSession(req))?.user?.id;
    if (!me) return res.status(401).json({ error: 'Unauthorized' });
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid id' });
    const [request] = await db.select().from(messageRequests).where(eq(messageRequests.id, id)).limit(1);
    if (!request || (request.recipientId !== me && (decision !== 'dismiss' || request.requesterId !== me)))
      return res.status(404).json({ error: 'Request not found' });
    const { conversationId } = request;
    const status = decision === 'accepted' ? 'accepted' : 'declined';
    const result = await db.transaction<DmError | { ok: true }>(async tx => {
      await tx.execute(sql`SELECT id FROM conversations WHERE id = ${conversationId} FOR UPDATE`);
      const ctx = await threadAccess(me, conversationId, 'preview', tx);
      if ('error' in ctx) return ctx;
      if (!ctx.pending) return { status: 409, error: 'Request already resolved' };
      if (status === 'accepted') {
        const [visible] = await tx.select({ id: messages.id }).from(messages).where(and(
          eq(messages.conversationId, conversationId), eq(messages.senderId, ctx.peer),
          eq(messages.status, 'sent'), gt(messages.id, ctx.cutoff), isNull(messages.deletedAt), notHidden(me),
        )).limit(1);
        if (!ctx.incoming || !visible) return missing;
      }
      const [change] = await tx.update(messageRequests).set({ status }).where(and(
        eq(messageRequests.id, id), eq(messageRequests.status, 'pending'),
      ));
      if (change.affectedRows !== 1) return { status: 409, error: 'Request already resolved' };
      if (status === 'accepted') await tx.execute(sql`UPDATE conversations SET updated_at=NOW() WHERE id=${conversationId}`);
      return { ok: true };
    });
    if ('error' in result) return res.status(result.status).json({ error: result.error });
    fanoutToUser(request.recipientId, { type: 'request_update', payload: { conversationId, status } });
    if (status === 'accepted') fanoutToUser(request.requesterId, { type: 'request_update', payload: { conversationId, status } });
    if(status==='accepted')productCount(me,'dm_request_accepted','inbox');
    res.json({ ok: true, conversationId });
  };
}
