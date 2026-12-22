import { activeCircleMember, forumAllows, followsPostAuthor, postAudienceAllows, publicSparkAudienceAllows } from '@/server/lib/community-post-access.js';
import { findTopic } from '@/lib/spark-topics';
import { communityLikePreviews } from '@/server/lib/community-like-previews.js';
import { sparkReshares } from '@/server/lib/spark-reshares.js';
import { loadOriginalSparks } from '@/server/lib/original-sparks.js';
/**
 * GET /api/community/posts
 * Query params: filter (all|latest|chronological|personalized|popular|trending|unanswered|following|mine), category, kind (spark|discussion), page, limit
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { communityPosts, communityCategories, communityLikes, communityBookmarks, user } from '@/server/db/schema.js';
import { eq, and, desc, gt, gte, ne, sql, inArray } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  const topic = findTopic(req.query.topic);
  if (req.query.topic !== undefined && !topic) return res.status(404).json({ error: 'Topic not found' });
  if (!session?.user?.id && !topic) return res.status(401).json({ error: 'Sign in to view the community' });
  const myId = session?.user?.id;

  const filter = (req.query.filter as string) || 'latest';
  const categorySlug = req.query.category as string | undefined;
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.max(1, Math.min(50, parseInt(req.query.limit as string) || 20));
  const offset = (page - 1) * limit;

  const circleId = typeof req.query.circle === 'string' ? Number(req.query.circle) : undefined;
  if (circleId !== undefined && (!Number.isSafeInteger(circleId) || circleId < 1)) {
    return res.status(400).json({ error: 'Invalid Circle' });
  }
  if (circleId !== undefined) {
    if (!myId) return res.status(404).json({ error: 'Circle unavailable' });
    const [circle] = await db.execute(sql`select id from spellful_circles where id = ${circleId}
      and ${activeCircleMember(circleId, myId)} limit 1`);
    if (!Array.isArray(circle) || !circle.length) return res.status(404).json({ error: 'Circle unavailable' });
  }

  // Resolve category id
  let categoryId: number | undefined;
  if (categorySlug) {
    const [cat] = await db.select({ id: communityCategories.id }).from(communityCategories).where(and(eq(communityCategories.slug, categorySlug), forumAllows(myId))).limit(1);
    if (!cat) return res.status(404).json({ error: 'Category not found' });
    categoryId = cat.id;
  }

  const conditions = [eq(communityPosts.isHidden, false), myId ? postAudienceAllows(myId) : publicSparkAudienceAllows()];
  if (circleId !== undefined) conditions.push(eq(communityPosts.circleId, circleId));
  if (topic) conditions.push(eq(communityPosts.sparkTopic, topic), eq(communityPosts.type, 'spark'));
  if (req.query.kind === 'spark') conditions.push(eq(communityPosts.type, 'spark'));
  if (req.query.kind === 'discussion') conditions.push(ne(communityPosts.type, 'spark'));
  if (categoryId) conditions.push(eq(communityPosts.categoryId, categoryId));
  if (filter === 'unanswered') conditions.push(eq(communityPosts.replyCount, 0));
  if (filter === 'mine' && myId) conditions.push(eq(communityPosts.userId, myId));
  const follows = myId ? followsPostAuthor(myId) : sql`false`;
  if (filter === 'following') conditions.push(follows);
  if (filter === 'discover' && myId) {
    conditions.push(eq(communityPosts.audience, 'public'), ne(communityPosts.userId, myId), sql`not ${follows}`);
  }

  const engagement = sql`coalesce(${communityPosts.likeCount}, 0) + 2 * coalesce(${communityPosts.replyCount}, 0)`;
  if (filter === 'trending') {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    conditions.push(gte(communityPosts.createdAt, since), sql`${engagement} > 0`);
  }
  if (typeof req.query.afterId === 'string') {
    const afterId = Number(req.query.afterId);
    if (!Number.isSafeInteger(afterId) || afterId < 0) {
      return res.status(400).json({ error: 'Invalid post cursor' });
    }
    const [newPost] = await db.select({ id: communityPosts.id }).from(communityPosts)
      .where(and(...conditions, gt(communityPosts.id, afterId))).limit(1);
    return res.json({ hasNewPosts: Boolean(newPost) });
  }


  const recent = [desc(communityPosts.createdAt), desc(communityPosts.id)];
  let orderBy = [desc(communityPosts.isPinned), ...recent];
  if (filter === 'chronological' || (filter === 'following' && req.query.order === 'newest')) orderBy = recent;
  if (filter === 'discover') {
    const fresh = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const priority = sql`case
      when ${communityPosts.createdAt} >= ${fresh} and ${communityPosts.type} = 'question'
        and coalesce(${communityPosts.replyCount}, 0) < 3 then 2
      when ${communityPosts.createdAt} >= ${fresh} and coalesce(${communityPosts.replyCount}, 0) < 3 then 1
      else 0 end`;
    orderBy = [desc(priority), ...recent];
  }
  if (filter === 'personalized') orderBy = [desc(follows), ...recent];
  if (filter === 'popular') orderBy = [desc(communityPosts.likeCount), desc(communityPosts.replyCount), ...recent];

  if (filter === 'active' && circleId !== undefined) orderBy = [desc(communityPosts.updatedAt), ...recent];

  if (filter === 'trending') orderBy = [desc(engagement), ...recent];

  const [posts, [{ total, newestId }]] = await Promise.all([
    db.select({
      id: communityPosts.id,
      type: communityPosts.type,
      title: communityPosts.title,
      preview: sql<string>`left(${communityPosts.body}, 280)`,
      tags: communityPosts.tags,
      audience: communityPosts.audience,
      imageUrl: communityPosts.imageUrl,
      circleId: communityPosts.circleId,
      circleName: sql<string | null>`(select name from spellful_circles where id = ${communityPosts.circleId})`,
      sparkMedia: communityPosts.sparkMedia, sparkTopic: communityPosts.sparkTopic, sparkReading: communityPosts.sparkReading,
      originalSparkId: communityPosts.originalSparkId, reshareOf: communityPosts.reshareOf,
      isPinned: communityPosts.isPinned,
      isLocked: communityPosts.isLocked,
      likeCount: communityPosts.likeCount,
      replyCount: communityPosts.replyCount,
      viewCount: communityPosts.viewCount,
      acceptedReplyId: communityPosts.acceptedReplyId,
      createdAt: communityPosts.createdAt,
      categoryId: communityPosts.categoryId,
      userId: communityPosts.userId,
      authorName: user.name,
      authorImage: user.image,
      authorUsername: user.username,
      categoryName: communityCategories.name,
      categorySlug: communityCategories.slug,
    })
      .from(communityPosts)
      .leftJoin(user, eq(communityPosts.userId, user.id))
      .leftJoin(communityCategories, eq(communityPosts.categoryId, communityCategories.id))
      .where(and(...conditions))
      .orderBy(...orderBy)
      .limit(limit)
      .offset(offset),
    db.select({ total: sql<number>`count(*)`, newestId: sql<number | null>`max(${communityPosts.id})` }).from(communityPosts).where(and(...conditions)),
  ]);

  // Attach liked/bookmarked state for authenticated user
  let likedIds = new Set<number>();
  let bookmarkedIds = new Set<number>();
  if (myId && posts.length) {
    const postIds = posts.map((p) => p.id);
    const [likes, bookmarks] = await Promise.all([
      db.select({ targetId: communityLikes.targetId }).from(communityLikes).where(and(eq(communityLikes.userId, myId), eq(communityLikes.targetType, 'post'), inArray(communityLikes.targetId, postIds))),
      db.select({ postId: communityBookmarks.postId }).from(communityBookmarks).where(and(eq(communityBookmarks.userId, myId), inArray(communityBookmarks.postId, postIds))),
    ]);
    likedIds = new Set(likes.map((l) => l.targetId));
    bookmarkedIds = new Set(bookmarks.map((b) => b.postId));
  }

  const originals = await loadOriginalSparks(posts.map(post => post.originalSparkId), myId);
  const reshares = await sparkReshares(posts.filter(post => post.type === 'spark').map(post => post.reshareOf ?? post.id), myId);
  const previews = myId ? await communityLikePreviews('post', posts.filter(post => post.type !== 'spark').map(post => post.id), myId) : new Map<number, string[]>();
  res.setHeader('Cache-Control', 'private, no-store');
  const pages = Math.ceil(total / limit);
  res.json({
    posts: posts.map((p) => ({ ...p, likedBy: previews.get(p.id) ?? [], ...reshares.get(p.reshareOf ?? p.id), originalSpark: originals.get(p.originalSparkId ?? 0) ?? null, liked: likedIds.has(p.id), bookmarked: bookmarkedIds.has(p.id) })),
    total,
    newestId: newestId ?? 0,
    page,
    pages,
  });
}
