import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { messages } from '@/server/db/schema.js';
import { gt, eq, and, gte, asc, isNull } from 'drizzle-orm';
import { notHidden, presentMessage, threadAccess } from '@/server/lib/dm-access.js';

/** A bounded, read-only catch-up. IDs avoid skipping messages that share a timestamp. */
export default async function handler(req: Request<{ id: string }>, res: Response) {
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({ error: 'Unauthorized' });
  res.set('Cache-Control', 'private, no-store');
  const id = Number(req.params.id);
  const afterId = Number(req.query.afterId ?? 0);
  const after = req.query.after ? new Date(String(req.query.after)) : null;
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(afterId) || afterId < 0 || (after && isNaN(after.getTime()))) {
    return res.status(400).json({ error: 'Invalid conversation or cursor.' });
  }
  const ctx = await threadAccess(me, id, 'owner');
  if ('error' in ctx) return res.status(ctx.status).json({ error: ctx.error });
  const rows = await db.select().from(messages).where(and(
    eq(messages.conversationId, id), eq(messages.status, 'sent'), isNull(messages.deletedAt),
    gt(messages.id, Math.max(ctx.cutoff, afterId)), notHidden(me),
    after && req.query.afterId == null ? gte(messages.createdAt, after) : undefined,
  )).orderBy(asc(messages.id)).limit(100);
  res.json(rows.map(m => presentMessage(m, me, ctx)));
}
