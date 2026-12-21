import { authorOfficial } from '@/server/lib/official-author.js';
import { replyPreviewFields } from '@/server/lib/reply-preview.js';
import { welcomePinned, replyPermission, redistributionAllowed } from '@/server/lib/conversation-settings.js';
import { getBlockedUserIds } from '@/server/lib/block-check.js';
import { SPELLFUL_TEAM_ID } from '@/server/lib/welcome-message.js';
import { memberAvatar } from '@/server/lib/member-avatar.js';
import { findTopic } from '@/lib/spark-topics';
import { communityLikePreviews } from '@/server/lib/community-like-previews.js';
import { sparkReshares } from '@/server/lib/spark-reshares.js';
import { loadOriginalSparks } from '@/server/lib/original-sparks.js';
import { covenWithPostAuthor, followingFeedAuthor, followingFeedIncludesOwn, followsPostAuthor, postAudienceAllows, readableReplies, visibleReplyCount, forumAllows } from '@/server/lib/community-post-access.js';
/**
 * GET /api/community/posts
 * Query params: filter (all|latest|chronological|personalized|popular|trending|unanswered|following|mine), category, kind (social|spark|discussion), page, limit
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { communityPosts, communityReplies, communityCategories, communityLikes, communityBookmarks, grimoireCommunityRefs, forumMemberships, communityWelcomePin, peoplePreferences, user } from '@/server/db/schema.js';
import { eq, and, desc, gt, gte, lt, ne, sql, inArray, notInArray } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  const topic = findTopic(req.query.topic);
  if (req.query.topic !== undefined && !topic) return res.status(404).json({ error: 'Topic not found' });
  const publicExplore = ['public','feed','forums'].includes(String(req.query.filter)) || (typeof req.query.category === 'string' && ['active','chronological'].includes(String(req.query.filter))) || (req.query.filter === 'discover' && req.query.kind === 'spark');
  if (!session?.user?.id && !topic && !publicExplore) return res.status(401).json({ error: 'Sign in to view the community' });
  const myId = session?.user?.id;

  const filter = (req.query.filter as string) || 'latest';
  const social = req.query.kind === 'social';
  const forYou = filter === 'for-you';
  const publicFeed = forYou || filter === 'public' || filter === 'feed';
  if (!myId && (forYou || filter === 'following' || filter === 'friends')) {
    return res.status(401).json({ error: 'Sign in to view this feed' });
  }
  // A hidden forum, account or reference can also make a welcome ineligible.
  const showWelcome = publicFeed && !social;
  if (showWelcome && !req.query.beforeId && !req.query.afterId) {
    await db.delete(communityWelcomePin).where(sql`not exists(select 1 from ${communityPosts}
      where ${communityPosts.id}=${communityWelcomePin.postId} and ${communityPosts.isHidden}=false and ${postAudienceAllows()})`);
  }
  const categorySlug = req.query.category as string | undefined;
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.max(1, Math.min(50, parseInt(req.query.limit as string) || 20));
  const offset = (page - 1) * limit;

  // Resolve category id
  let categoryId: number | undefined;
  if (categorySlug) {
    const [cat] = await db.select({ id: communityCategories.id }).from(communityCategories).where(and(eq(communityCategories.slug, categorySlug), forumAllows(myId))).limit(1);
    if (!cat) return res.status(404).json({ error: 'Category not found' });
    categoryId = cat.id;
  }

  const conditions = [eq(communityPosts.isHidden, false), postAudienceAllows(myId)];
  if (topic) conditions.push(eq(communityPosts.sparkTopic, topic), eq(communityPosts.type, 'spark'));
  // The category foreign key is also populated on ordinary feed posts.
  // Use the explicit forum flag for the timeline, including paging and polling.
  if (social || req.query.kind === 'spark') conditions.push(eq(communityPosts.type, 'spark'));
  if (social) conditions.push(eq(communityPosts.forumPost, false));
  if (req.query.kind === 'discussion') conditions.push(ne(communityPosts.type, 'spark'));
  if (categoryId) conditions.push(eq(communityPosts.categoryId, categoryId));
  if (filter === 'unanswered') conditions.push(eq(communityPosts.replyCount, 0));
  if (filter === 'mine' && myId) conditions.push(eq(communityPosts.userId, myId));
  if (filter === 'friends' && myId) conditions.push(covenWithPostAuthor(myId));
  // The daily invitation has its own feed slot. Keep unused prompts out of discovery.
  if (publicFeed) conditions.push(sql`not exists (select 1 from community_conversation_sources src where src.post_id=${communityPosts.id}
    and src.source_key not like 'circle:%' and (src.source_key=concat('daily:', utc_date()) or ${visibleReplyCount(myId)}=0))`);
  const follows = myId ? followsPostAuthor(myId) : sql`false`;
  if (filter === 'following' && myId) conditions.push(followingFeedIncludesOwn(myId));
  const joinedCommunity = myId ? sql`((${communityPosts.forumPost} = true or ${communityPosts.type} <> 'spark')
    and exists (select 1 from ${forumMemberships} where ${forumMemberships.categoryId} = ${communityPosts.categoryId}
      and ${forumMemberships.userId} = ${myId}))` : sql`false`;
  if (forYou) conditions.push(sql`(${postAudienceAllows()} or (${communityPosts.audience} = 'public' and ${joinedCommunity}))`);
  else if (publicFeed) conditions.push(postAudienceAllows());
  if (filter === 'forums') conditions.push(sql`(${communityPosts.type} <> 'spark' or ${communityPosts.forumPost} = true)`);
  if (categoryId && req.query.forum === '1') conditions.push(sql`(${communityPosts.type} <> 'spark' or ${communityPosts.forumPost} = true)`);
  // Limit the freshness advantage so a new discovery can outrank an older connection.
  let rank = sql<number>`floor(unix_timestamp(${communityPosts.createdAt}))`;
  if (forYou && myId) {
    const [preferences] = await db.select({ topics: peoplePreferences.topics, personalized: peoplePreferences.personalized })
      .from(peoplePreferences).where(eq(peoplePreferences.userId, myId)).limit(1);
    if (preferences?.personalized !== false) {
      const topics = preferences?.topics ?? [];
      const matchingTopic = topics.length ? inArray(communityPosts.sparkTopic, topics) : sql`false`;
      rank = sql<number>`(${rank} + case when ${followingFeedAuthor(myId)} then 43200 else 0 end
        + case when ${matchingTopic} then 21600 else 0 end
        + case when ${joinedCommunity} then 43200 else 0 end)`;
    }
  }
  if (req.query.beforeId !== undefined) {
    const id = Number(req.query.beforeId);
    if (!Number.isSafeInteger(id) || id <= 0 || typeof req.query.beforeTime !== 'string') return res.sendStatus(400);
    const date = new Date(req.query.beforeTime);
    if (!Number.isFinite(date.getTime())) return res.sendStatus(400);
    if (showWelcome) conditions.push(sql`not ${welcomePinned}`);
    const pinnedCursor = showWelcome ? sql`exists (select 1 from community_welcome_pin where slot=1 and post_id=${id})` : sql`false`;
    if (forYou) {
      const beforeRank = Number(req.query.beforeRank);
      if (!Number.isSafeInteger(beforeRank)) return res.sendStatus(400);
      conditions.push(sql`(${pinnedCursor} or ${rank} < ${beforeRank} or (${rank} = ${beforeRank} and ${communityPosts.id} < ${id}))`);
    } else {
      conditions.push(sql`(${pinnedCursor} or ${lt(communityPosts.createdAt, date)} or
        (${eq(communityPosts.createdAt, date)} and ${lt(communityPosts.id, id)}))`);
    }
  }
  if (filter === 'discover' && myId) {
    conditions.push(eq(communityPosts.audience, 'public'), ne(communityPosts.userId, myId), sql`not ${follows}`);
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
  if (['public','feed', 'following', 'friends', 'chronological'].includes(filter)) orderBy = recent;
  if (showWelcome && !forYou) orderBy = [desc(welcomePinned), ...recent];
  if (forYou) orderBy = [desc(welcomePinned), desc(rank), desc(communityPosts.id)];
  if (filter === 'public' && req.query.preview === '1') {
    orderBy = [desc(replyPermission(myId)), desc(sql`${communityPosts.originalSparkId} is null`), ...recent];
  }
  if (filter === 'discover') {
    const fresh = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const priority = sql`case
      when ${communityPosts.createdAt} >= ${fresh} and ${communityPosts.type} = 'question'
        and coalesce(${communityPosts.replyCount}, 0) < 3 then 2
      when ${communityPosts.createdAt} >= ${fresh} and coalesce(${communityPosts.replyCount}, 0) < 3 then 1
      else 0 end`;
    orderBy = [desc(priority), ...recent];
  }
  const blocked = myId ? [...await getBlockedUserIds(myId)] : [];
  if (filter === 'active' || filter === 'forums') {
    const visibleReply = blocked.length ? notInArray(communityReplies.userId, blocked) : sql`true`;
    orderBy = [desc(sql`coalesce((select max(${communityReplies.createdAt}) from ${communityReplies}
      where ${communityReplies.postId} = ${communityPosts.id} and ${communityReplies.isHidden} = false and ${visibleReply}), ${communityPosts.createdAt})`), ...recent];
  }
  if (filter === 'personalized') orderBy = [desc(follows), ...recent];
  if (filter === 'popular') orderBy = [desc(communityPosts.likeCount), desc(communityPosts.replyCount), ...recent];

  if (filter === 'trending') {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const engagement = sql`coalesce(${communityPosts.likeCount}, 0) + 2 * coalesce(${communityPosts.replyCount}, 0)`;
    conditions.push(gte(communityPosts.createdAt, since), sql`${engagement} > 0`);
    orderBy = [desc(engagement), ...recent];
  }

  const [posts, [{ total, newestId }]] = await Promise.all([
    db.select({
      id: communityPosts.id,
      ...(forYou ? { feedRank: rank.mapWith(Number) } : {}),
      type: communityPosts.type, forumPost: communityPosts.forumPost,
      title: communityPosts.title,
      preview: sql<string>`left(${communityPosts.body}, 280)`,
      tags: communityPosts.tags,
      audience: communityPosts.audience,
      imageUrl: communityPosts.imageUrl,
      sparkMedia: communityPosts.sparkMedia, postLocation: communityPosts.postLocation, sparkTopic: communityPosts.sparkTopic, sparkReading: communityPosts.sparkReading,
      originalSparkId: communityPosts.originalSparkId, originalReplyId: communityPosts.originalReplyId, replyReshare: communityPosts.replyReshare, reshareOf: communityPosts.reshareOf,
      isPinned: communityPosts.isPinned, welcomePinned, replyPolicy: communityPosts.replyPolicy, allowReshares: redistributionAllowed(), canReply: replyPermission(myId),
      isLocked: communityPosts.isLocked,
      likeCount: communityPosts.likeCount,
      replyCount: visibleReplyCount(myId),
      authorFollowing: follows.mapWith(Boolean),
      authorFollowable: sql<boolean>`${user.profileVisibility} = 'public' and ${user.id} <> ${SPELLFUL_TEAM_ID}`.mapWith(Boolean),
      viewCount: communityPosts.viewCount,
      acceptedReplyId: communityPosts.acceptedReplyId,
      createdAt: communityPosts.createdAt,
      categoryId: communityPosts.categoryId,
      userId: communityPosts.userId,
      authorName: user.name, authorOfficial,
      authorImage: memberAvatar,
      authorPreset: user.avatarPreset,
      authorFrame: user.avatarFrame,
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
    const [likes, bookmarks, references] = await Promise.all([
      db.select({ targetId: communityLikes.targetId }).from(communityLikes).where(and(eq(communityLikes.userId, myId), eq(communityLikes.targetType, 'post'), inArray(communityLikes.targetId, postIds))),
      db.select({ postId: communityBookmarks.postId }).from(communityBookmarks).where(and(eq(communityBookmarks.userId, myId), inArray(communityBookmarks.postId, postIds))),
      db.select({postId:grimoireCommunityRefs.postId}).from(grimoireCommunityRefs).where(and(eq(grimoireCommunityRefs.userId,myId),inArray(grimoireCommunityRefs.postId,postIds))),
    ]);
    likedIds = new Set(likes.map((l) => l.targetId));
    bookmarkedIds = new Set([...bookmarks, ...references].map(b => b.postId));
  }

  const activePosts = posts.filter(p => p.replyCount).map(p => p.id);
  const previewQuery = () => db.select({ ...replyPreviewFields, postId: communityReplies.postId })
    .from(communityReplies).innerJoin(user, eq(user.id, communityReplies.userId));
  type PreviewRow = Awaited<ReturnType<typeof previewQuery>>[number];
  const replyPreviews = new Map<number, PreviewRow[]>();
  if (activePosts.length) {
    const readable = sql`${communityReplies.id} in (${readableReplies(myId)})`;
    const ranked = db.select({ id: communityReplies.id, rank: sql<number>`row_number() over
      (partition by ${communityReplies.postId} order by ${communityReplies.id} desc)`.as('reply_rank') })
      .from(communityReplies).where(and(inArray(communityReplies.postId, activePosts), readable)).as('ranked');
    const recent = await previewQuery().where(inArray(communityReplies.id,
      db.select({ id: ranked.id }).from(ranked).where(sql`${ranked.rank} <= 2`)));
    const shown = new Set(recent.map(reply => reply.id));
    const missing = recent.flatMap(reply => reply.parentId && !shown.has(reply.parentId) ? [reply.parentId] : []);
    const parents = missing.length ? await previewQuery().where(and(inArray(communityReplies.id, missing), readable)) : [];
    for (const reply of [...recent, ...parents].sort((a, b) => a.id - b.id)) {
      const group = replyPreviews.get(reply.postId) ?? [];
      group.push(reply);
      replyPreviews.set(reply.postId, group);
    }
  }
  const originals = await loadOriginalSparks(posts, myId);
  const reshares = await sparkReshares(posts.filter(post => post.type === 'spark').map(post => post.reshareOf ?? post.id), myId);
  const previews = myId ? await communityLikePreviews('post', posts.filter(post => post.type !== 'spark').map(post => post.id), myId) : new Map<number, string[]>();
  res.setHeader('Cache-Control', 'private, no-store');
  const pages = Math.ceil(total / limit);
  res.json({
    posts: posts.map((p) => ({ ...p, replyPreviews: replyPreviews.get(p.id) ?? [], likedBy: previews.get(p.id) ?? [], ...reshares.get(p.reshareOf ?? p.id), originalSpark: originals.get(p.id) ?? null, liked: likedIds.has(p.id), bookmarked: bookmarkedIds.has(p.id) })),
    total,
    newestId: newestId ?? 0,
    page,
    pages,
  });
}
