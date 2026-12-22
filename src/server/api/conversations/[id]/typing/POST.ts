import { threadAccess, requiresRequest } from '@/server/lib/dm-access.js';
/**
 * POST /api/conversations/:id/typing
 * Record that the current user is typing in this conversation.
 * Upserts a row with the current timestamp; TTL enforced on read.
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';

import { sql } from 'drizzle-orm';
import { fanoutToUser } from '@/server/lib/sse-registry.js';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;
  const convId = Number(req.params.id);
  if (!Number.isSafeInteger(convId) || convId <= 0) return res.status(400).json({ error: 'Invalid id' });

  const ctx = await threadAccess(myId, convId, 'owner');
  if ('error' in ctx) return res.status(ctx.status).json({ error: ctx.error });
  res.set('Cache-Control', 'private, no-store');
  if (ctx.pending || !ctx.sendTyping || ctx.sendPolicy === 'deny' || await requiresRequest(ctx, convId)) return res.json({ ok: true });

  await db.execute(sql`
    INSERT INTO typing_indicators (user_id, conversation_id, updated_at)
    VALUES (${myId}, ${convId}, NOW())
    ON DUPLICATE KEY UPDATE updated_at = NOW()
  `);

  // SSE fanout — push typing event to the other participant's open tabs
  const otherId = ctx.peer;
  if (otherId) {
    fanoutToUser(otherId, {
      type: 'typing',
      payload: { conversationId: convId, userId: myId },
    });
  }

  res.json({ ok: true });
}
