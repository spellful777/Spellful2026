/** GET and POST /api/community/posts/:id/reactions: one quiet, one-tap reaction per member. */
import type { Request, Response } from 'express';
import { and, count, eq, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityPostReactions as reactions, communityPosts as posts } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { postAudienceAllows } from '@/server/lib/community-post-access.js';
import { isQuickReaction } from '@/lib/quick-reactions.js';
import { productCount } from '@/server/lib/peer-metrics.js';

export default async function postReactions(req: Request<{ id: string }>, res: Response) {
  res.set('Cache-Control', 'private, no-store');
  const postId = Number(req.params.id);
  if (!Number.isSafeInteger(postId) || postId < 1) return res.status(400).json({ error: 'Invalid id' });
  const viewer = (await getAuthSession(req))?.user?.id;
  if (req.method === 'POST' && !viewer) return res.status(401).json({ error: 'Unauthorized' });
  const [post] = await db.select({ id: posts.id }).from(posts)
    .where(and(eq(posts.id, postId), eq(posts.isHidden, false), postAudienceAllows(viewer))).limit(1);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const mine = and(eq(reactions.postId, postId), eq(reactions.userId, viewer ?? ''));
  if (req.method === 'POST') {
    const reaction = req.body?.reaction;
    if (reaction !== null && !isQuickReaction(reaction)) return res.status(400).json({ error: 'Invalid reaction' });
    if (reaction === null) await db.delete(reactions).where(mine);
    else {
      const [saved] = await db.insert(reactions).values({ postId, userId: viewer!, kind: reaction })
        .onDuplicateKeyUpdate({ set: { kind: sql`values(kind)` } });
      // MySQL reports one row for an insert and two for a changed choice.
      if (saved.affectedRows === 1) productCount(viewer!, 'reaction_saved', 'forum');
    }
  }
  const [totals, own] = await Promise.all([
    db.select({ kind: reactions.kind, total: count() }).from(reactions).where(eq(reactions.postId, postId)).groupBy(reactions.kind),
    viewer ? db.select({ kind: reactions.kind }).from(reactions).where(mine).limit(1) : [],
  ]);
  return res.json({ counts: Object.fromEntries(totals.map(row => [row.kind, row.total])), mine: own[0]?.kind ?? null });
}
