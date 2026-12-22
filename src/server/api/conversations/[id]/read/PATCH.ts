import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { messages } from '@/server/db/schema.js';
import { sql } from 'drizzle-orm';
import { fanoutToUser } from '@/server/lib/sse-registry.js';
import { threadAccess, validMessage, notHidden } from '@/server/lib/dm-access.js';

/** Only an explicit acknowledgement from a rendered, focused thread advances read state. */
export default async function handler(req: Request<{ id: string }>, res: Response) {
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({ error: 'Unauthorized' });
  const id = Number(req.params.id);
  const through = req.body?.throughId;
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(through) || through <= 0)
    return res.status(400).json({ error: 'A visible message is required.' });
  const ctx = await threadAccess(me, id);
  if ('error' in ctx) return res.status(ctx.status).json({ error: ctx.error });
  const [target] = await db.select({ id: messages.id }).from(messages)
    .where(validMessage(me, id, ctx.cutoff, through)).limit(1);
  if (!target) return res.status(404).json({ error: 'Message unavailable' });
  const [changed] = await db.execute(sql`
    UPDATE messages SET read_at = NOW(), delivered_at = COALESCE(delivered_at, NOW()),
      receipt_at = ${ctx.sendReceipts ? sql`NOW()` : sql`NULL`}
    WHERE conversation_id = ${id} AND sender_id = ${ctx.peer}
      AND id > ${ctx.cutoff} AND id <= ${through}
      AND status = 'sent' AND read_at IS NULL AND deleted_at IS NULL AND ${notHidden(me)}
  `);
  if (changed.affectedRows > 0) {
    fanoutToUser(me, { type: 'unread_count', payload: { conversationId: id } });
    if (ctx.sendReceipts) fanoutToUser(ctx.peer, {
      type: 'read_receipt', payload: { conversationId: id, readBy: me },
    });
  }
  res.json({ ok: true, throughId: through });
}
