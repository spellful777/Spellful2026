import { visiblePostForMember } from '@/server/lib/community-post-access.js';
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { grimoireCommunityRefs, communityPosts, communityBookmarks } from '@/server/db/schema.js';
import { eq, and } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });

  const { postId, notes } = req.body as { postId?: number; notes?: string };
  if (typeof postId !== 'number' || !Number.isSafeInteger(postId) || postId < 1) {
    return res.status(400).json({ error: 'Valid postId required' });
  }

  const saved = await db.transaction(async tx => {
    const userId = session.user.id;
    const [post] = await tx.select({title:communityPosts.title}).from(communityPosts)
      .where(visiblePostForMember(postId,userId)).limit(1).for('update');
    if (!post) return null;
    const [bookmark] = await tx.select({id:communityBookmarks.id}).from(communityBookmarks)
      .where(and(eq(communityBookmarks.userId,userId),eq(communityBookmarks.postId,postId))).limit(1);
    if (!bookmark) await tx.insert(communityBookmarks).values({userId,postId});
    const [existing] = await tx.select({id:grimoireCommunityRefs.id}).from(grimoireCommunityRefs)
      .where(and(eq(grimoireCommunityRefs.userId,userId),eq(grimoireCommunityRefs.postId,postId))).limit(1);
    if (existing) {
      if (notes !== undefined) await tx.update(grimoireCommunityRefs).set({notes}).where(eq(grimoireCommunityRefs.id,existing.id));
    } else {
      await tx.insert(grimoireCommunityRefs).values({userId,postId,title:post.title,notes:notes ?? null});
    }
    return {ok:true,updated:!!existing};
  });
  if (!saved) return res.status(404).json({error:'Post not found'});
  return res.status(saved.updated ? 200 : 201).json(saved);
}
