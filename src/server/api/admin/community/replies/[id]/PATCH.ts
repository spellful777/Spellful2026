/**
 * PATCH /api/admin/community/replies/:id
 * Hide or unhide an assigned-forum reply. Admins may moderate all forums.
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { communityReplies, communityModActions } from '@/server/db/schema.js';
import { and, eq } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { hasRole } from '@/server/lib/require-role.js';
import { moderationReplyScope } from '@/server/lib/moderation-scope.js';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id || !hasRole(session as { user?: Record<string, unknown> }, 'moderator')) {
    return res.status(403).json({ error: 'Admin only' });
  }

  const replyId = Number(req.params.id);
  if (!Number.isSafeInteger(replyId) || replyId < 1) return res.status(400).json({ error: 'Invalid id' });

  const { isHidden, reason } = req.body as { isHidden?: boolean; reason?: string };
  if (typeof isHidden !== 'boolean') return res.status(400).json({ error: 'isHidden must be true or false' });

  const changed = await db.transaction(async tx => {
    const [reply] = await tx.select({ id: communityReplies.id }).from(communityReplies)
      .where(and(eq(communityReplies.id, replyId), moderationReplyScope(session.user.id,
        hasRole(session as { user?: Record<string, unknown> }, 'admin'), communityReplies.id))).for('update');
    if (!reply) return false;
    await tx.update(communityReplies).set({ isHidden }).where(eq(communityReplies.id, replyId));
    await tx.insert(communityModActions).values({ modId: session.user.id, targetType: 'reply',
      targetId: String(replyId), action: isHidden ? 'hide' : 'unhide', reason: reason ?? null });
    return true;
  });
  if (!changed) return res.status(404).json({ error: 'Reply not found.' });

  res.json({ ok: true });
}
