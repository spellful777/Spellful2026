import { redistributionAllowed } from '@/server/lib/conversation-settings.js';
import type { Request, Response } from 'express';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityPosts, communityReplies } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { postAudienceAllows, readableReplies } from '@/server/lib/community-post-access.js';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const viewer = (await getAuthSession(req))?.user.id;
  if (!viewer) return res.sendStatus(401);
  const replyId = Number(req.params.id);
  const desired = req.body?.reshared;
  if (!Number.isSafeInteger(replyId) || replyId < 1 || typeof desired !== 'boolean') return res.sendStatus(400);
  const result = await db.transaction(async tx => {
    const [source] = await tx.select({ id: communityPosts.id, categoryId: communityPosts.categoryId, audience: communityPosts.audience })
      .from(communityReplies).innerJoin(communityPosts, eq(communityPosts.id, communityReplies.postId))
      .where(and(eq(communityReplies.id, replyId), eq(communityPosts.type, 'spark'), eq(communityPosts.isHidden, false),
        redistributionAllowed(), isNull(communityPosts.originalSparkId), postAudienceAllows(viewer),
        sql`${communityReplies.id} in (${readableReplies(viewer)})`)).limit(1).for('update');
    const own = and(eq(communityPosts.userId, viewer), eq(communityPosts.originalReplyId, replyId), eq(communityPosts.replyReshare, true));
    if (!desired) {
      await tx.delete(communityPosts).where(own);
      return { reshared: false };
    }
    if (!source) return null;
    const [prior] = await tx.select({ id: communityPosts.id }).from(communityPosts).where(own).limit(1).for('update');
    if (prior) return { id: prior.id, reshared: true };
    const [post] = await tx.insert(communityPosts).values({userId: viewer, categoryId: source.categoryId, type: 'spark',
      title: '', body: '', audience: source.audience === 'coven' ? 'coven' : 'public', originalSparkId: source.id, originalReplyId: replyId, replyReshare: true}).$returningId();
    return { id: post.id, reshared: true };
  });
  if (!result) return res.status(404).json({ error: 'Only a visible public reply can be reshared.' });
  return res.json(result);
}
