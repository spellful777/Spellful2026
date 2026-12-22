import { threadAccess } from '@/server/lib/dm-access.js';
import clearConversation from '../DELETE.js';
/**
 * PATCH /api/conversations/:id/state
 * Upserts per-user conversation state: archive, pin, mute, star, hidden (delete-for-me).
 * Body: { isArchived?, isPinned?, isMuted?, isStarred?, isHidden? }
 * Only the fields provided are updated; others are left unchanged.
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { conversationUserState } from '@/server/db/schema.js';
import {safetyCount} from '@/server/lib/peer-metrics.js';
import { eq, and, sql } from 'drizzle-orm';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  if (req.body?.clearHistory === true) return clearConversation(req, res);
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;
  const convId = Number(req.params.id);
  if (!Number.isSafeInteger(convId) || convId <= 0) return res.status(400).json({ error: 'Invalid id' });

  const ctx = await threadAccess(myId, convId, 'owner');
  if ('error' in ctx) return res.status(ctx.status).json({ error: ctx.error });
  res.set('Cache-Control', 'private, no-store');

  const body = req.body as {
    isArchived?: boolean;
    isPinned?: boolean;
    isMuted?: boolean;
    isStarred?: boolean;
    isHidden?: boolean;
  };

  // Build only the fields that were explicitly provided
  const updates: Record<string, boolean> = {};
  if (typeof body.isArchived === 'boolean') updates.isArchived = body.isArchived;
  if (typeof body.isPinned === 'boolean') updates.isPinned = body.isPinned;
  if (typeof body.isMuted === 'boolean') updates.isMuted = body.isMuted;
  if (typeof body.isStarred === 'boolean') updates.isStarred = body.isStarred;
  if (typeof body.isHidden === 'boolean') updates.isHidden = body.isHidden;

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'No state fields provided' });
  }

  const muted=await db.transaction(async tx=>{
    await tx.execute(sql`SELECT id FROM conversations WHERE id=${convId} FOR UPDATE`);
    const [before]=await tx.select({muted:conversationUserState.isMuted}).from(conversationUserState)
      .where(and(eq(conversationUserState.userId,myId),eq(conversationUserState.conversationId,convId))).limit(1).for('update');
    await tx.insert(conversationUserState)
      .values({ userId: myId, conversationId: convId, ...updates })
      .onDuplicateKeyUpdate({ set: updates });
    return updates.isMuted===true&&!before?.muted;
  });
  if(muted)safetyCount('mute_saved','inbox');

  // Return the full current state
  const [state] = await db
    .select()
    .from(conversationUserState)
    .where(and(
      eq(conversationUserState.userId, myId),
      eq(conversationUserState.conversationId, convId),
    ))
    .limit(1);

  res.json({ ok: true, state });
}
