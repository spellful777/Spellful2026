import { threadAccess } from '@/server/lib/dm-access.js';
/**
 * GET /api/conversations/:id/typing
 * Returns whether the OTHER participant is currently typing.
 * A typing indicator expires after 4 seconds.
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';


import { sql } from 'drizzle-orm';

const TYPING_TTL_MS = 4000;

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;
  const convId = Number(req.params.id);
  if (!Number.isSafeInteger(convId) || convId <= 0) return res.status(400).json({ error: 'Invalid id' });

  const ctx = await threadAccess(myId, convId, 'owner');
  if ('error' in ctx) return res.status(ctx.status).json({ error: ctx.error });
  res.set('Cache-Control', 'private, no-store');
  if (ctx.pending || !ctx.peerTyping || ctx.receivePolicy === 'deny') return res.json({ typing: false });
  const otherId = ctx.peer;

  const rows = await db.execute(sql`
    SELECT updated_at FROM typing_indicators
    WHERE user_id = ${otherId} AND conversation_id = ${convId}
    LIMIT 1
  `) as unknown as { updated_at: Date | string | null }[][];

  const row = Array.isArray(rows[0]) ? rows[0][0] : (rows as unknown as { updated_at: Date | string | null }[])[0];
  if (!row?.updated_at) return res.json({ typing: false });

  const age = Date.now() - new Date(row.updated_at).getTime();
  res.json({ typing: age < TYPING_TTL_MS });
}
