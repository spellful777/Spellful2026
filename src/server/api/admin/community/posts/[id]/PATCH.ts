/**
 * PATCH /api/admin/community/posts/:id
 * Pin, lock, or hide an assigned-forum post. Admins may moderate all forums.
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { communityPosts, communityModActions } from '@/server/db/schema.js';
import { postAudienceAllows } from '@/server/lib/community-post-access.js';
import { communityWelcomePin } from '@/server/db/schema.js';
import { and, eq } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { hasRole } from '@/server/lib/require-role.js';
import { moderationPostScope } from '@/server/lib/moderation-scope.js';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id || !hasRole(session as { user?: Record<string, unknown> }, 'moderator')) {
    return res.status(403).json({ error: 'Admin only' });
  }

  const postId = Number(req.params.id);
  if (!Number.isSafeInteger(postId) || postId < 1) return res.status(400).json({ error: 'Invalid id' });
  const isAdmin = hasRole(session as { user?: Record<string, unknown> }, 'admin');

  const { isPinned, isLocked, isHidden, reason } = req.body as {
    isPinned?: boolean; isLocked?: boolean; isHidden?: boolean; reason?: string;
  };

  if (req.body.welcomePinned !== undefined) {
    // The welcome pin curates the whole public feed, not one assigned forum.
    if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
    if (typeof req.body.welcomePinned !== 'boolean') return res.sendStatus(400);
    const success = await db.transaction(async tx => {
      if (req.body.welcomePinned) {
        const [source] = await tx.select({ id: communityPosts.id }).from(communityPosts)
          .where(and(eq(communityPosts.id,postId),eq(communityPosts.isHidden,false),postAudienceAllows())).for('update');
        if (!source) return false;
        await tx.insert(communityWelcomePin).values({slot:1,postId}).onDuplicateKeyUpdate({set:{postId}});
      } else await tx.delete(communityWelcomePin).where(eq(communityWelcomePin.postId,postId));
      await tx.insert(communityModActions).values({modId:session.user.id,targetType:'post',targetId:String(postId),action:req.body.welcomePinned ? 'pin' : 'unpin',reason:'Public feed welcome'});
      return true;
    });
    return success ? res.json({ok:true}) : res.sendStatus(404);
  }
  const updates: Record<string, unknown> = {};
  const actions: string[] = [];

  if ([isPinned, isLocked, isHidden].some(value => value !== undefined && typeof value !== 'boolean')) {
    return res.status(400).json({ error: 'Post controls must be true or false.' });
  }

  if (isPinned !== undefined) { updates.isPinned = isPinned; actions.push(isPinned ? 'pin' : 'unpin'); }
  if (isLocked !== undefined) { updates.isLocked = isLocked; actions.push(isLocked ? 'lock' : 'unlock'); }
  if (isHidden !== undefined) { updates.isHidden = isHidden; actions.push(isHidden ? 'hide' : 'unhide'); }

  if (!Object.keys(updates).length) return res.status(400).json({ error: 'No changes specified' });

  const changed = await db.transaction(async tx => {
    const [post] = await tx.select({ id: communityPosts.id }).from(communityPosts)
      .where(and(eq(communityPosts.id, postId),
        moderationPostScope(session.user.id, isAdmin, communityPosts.id))).for('update');
    if (!post) return false;
    await tx.update(communityPosts).set(updates).where(eq(communityPosts.id, postId));
    if (isHidden) await tx.delete(communityWelcomePin).where(eq(communityWelcomePin.postId,postId));
    await tx.insert(communityModActions).values({
      modId: session.user.id, targetType: 'post', targetId: String(postId),
      action: actions.join(','), reason: reason ?? null,
    });
    return true;
  });
  if (!changed) return res.status(404).json({ error: 'Post not found.' });

  res.json({ ok: true });
}
