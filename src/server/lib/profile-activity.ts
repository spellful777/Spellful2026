import { authorOfficial } from '@/server/lib/official-author.js';
import { replyPermission, redistributionAllowed } from './conversation-settings.js';
import { memberAvatar } from '@/server/lib/member-avatar.js';
import { sparkReshares } from '@/server/lib/spark-reshares.js';
import { type SQLWrapper, and, desc, sql, eq, lt, or, isNotNull, inArray } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { user, communityPosts, communityReplies, communityLikes, communityBookmarks, communityCategories, profileFeatured } from '@/server/db/schema.js';
import { postAudienceAllows, readableReplies, visibleReplyCount, postForumAllows, sharedSourceAllows } from './community-post-access.js';
import { profileAudience } from './profile-audience.js';
import { loadOriginalSparks } from './original-sparks.js';

export async function profileActivity(
  profileId: string,
  access: NonNullable<Awaited<ReturnType<typeof profileAudience>>>,
  viewer: string | null,
  tab: 'sparks' | 'replies' | 'media',
  before: number, mediaCursor?: string,
) {
  const limit = 24;
  const viewingAs = access.preview ? undefined : viewer ?? undefined;
  const audience = access.preview && access.coven
    ? and(postForumAllows(), sharedSourceAllows(), or(eq(communityPosts.audience, 'public'), and(eq(communityPosts.audience, 'coven'), eq(communityPosts.userId, profileId))))
    : postAudienceAllows(viewingAs);
  const visible = and(eq(communityPosts.isHidden, false), audience);
  if (tab === 'media') {
    const cursor = /^(\d+):(\d+)$/.exec(mediaCursor || '');
    const time = Number(cursor?.[1]), key = Number(cursor?.[2]);
    const older = (stamp: SQLWrapper, id: SQLWrapper, reply: boolean) =>
      cursor ? sql`(unix_timestamp(${stamp}), ${id} * 2 + ${Number(reply)}) < (${time}, ${key})` : undefined;
    const [posts, replies] = await Promise.all([
      db.select({id: communityPosts.id, postId: communityPosts.id, stamp: sql<number>`unix_timestamp(${communityPosts.createdAt})`.mapWith(Number),
        sparkMedia: communityPosts.sparkMedia, imageUrl: communityPosts.imageUrl}).from(communityPosts)
        .where(and(visible, eq(communityPosts.userId, profileId), sql`${communityPosts.originalSparkId} is null`,
          or(isNotNull(communityPosts.sparkMedia), isNotNull(communityPosts.imageUrl)), older(communityPosts.createdAt, communityPosts.id, false)))
        .orderBy(desc(communityPosts.createdAt), desc(communityPosts.id)).limit(limit + 1),
      db.select({id: communityReplies.id, postId: communityReplies.postId, stamp: sql<number>`unix_timestamp(${communityReplies.createdAt})`.mapWith(Number),
        sparkMedia: communityReplies.sparkMedia, gifUrl: communityReplies.gifUrl}).from(communityReplies).innerJoin(communityPosts, eq(communityPosts.id, communityReplies.postId))
        .where(and(visible, eq(communityReplies.userId, profileId), or(isNotNull(communityReplies.gifUrl), isNotNull(communityReplies.sparkMedia)),
          sql`${communityReplies.id} in (${readableReplies(viewingAs)})`, older(communityReplies.createdAt, communityReplies.id, true)))
        .orderBy(desc(communityReplies.createdAt), desc(communityReplies.id)).limit(limit + 1),
    ]);
    const media = [...posts.map(p => ({...p, key:p.id * 2})), ...replies.map(r => ({...r, key:r.id * 2 + 1, replyId:r.id}))]
      .sort((a,b) => b.stamp-a.stamp || b.key-a.key);
    const last = media[limit - 1];
    return {media:media.slice(0,limit), next:media.length > limit ? last.stamp + ':' + last.key : null};
  }
  if (tab === 'replies') {
    const rows = await db.select({
      id: communityReplies.id, postId: communityPosts.id, body: communityReplies.body, createdAt: communityReplies.createdAt,
      sparkMedia: communityReplies.sparkMedia, gifUrl: communityReplies.gifUrl, likeCount: communityReplies.likeCount, audience: communityPosts.audience, allowReshares:redistributionAllowed(), canReply:replyPermission(viewingAs),
      liked: viewingAs ? sql`exists(select 1 from community_likes where user_id=${viewingAs} and target_type='reply' and target_id=${communityReplies.id})`.mapWith(Boolean) : sql`false`,
      favorited: viewingAs ? sql`exists(select 1 from community_reply_favorites where user_id=${viewingAs} and reply_id=${communityReplies.id})`.mapWith(Boolean) : sql`false`,
      reshared: viewingAs ? sql`exists(select 1 from community_posts rr where rr.user_id=${viewingAs} and rr.reply_reshare=true and rr.original_reply_id=${communityReplies.id})`.mapWith(Boolean) : sql`false`,
      originalAuthor: user.username, originalName: user.name, originalAuthorOfficial: authorOfficial, originalText: communityPosts.title,
    }).from(communityReplies).innerJoin(communityPosts, eq(communityPosts.id, communityReplies.postId))
      .leftJoin(user, eq(user.id, communityPosts.userId))
      .where(and(visible, eq(communityReplies.userId, profileId), sql`${communityReplies.id} in (${readableReplies(viewingAs)})`,
        before ? lt(communityReplies.id, before) : undefined))
      .orderBy(desc(communityReplies.id)).limit(limit + 1);
    return { replies: rows.slice(0, limit), next: rows.length > limit ? rows[limit - 1].id : null };
  }

  const selection = {
    id: communityPosts.id, title: communityPosts.title, type: communityPosts.type, createdAt: communityPosts.createdAt,
    forumPost: communityPosts.forumPost, categoryName: communityCategories.name, categorySlug: communityCategories.slug,
    audience: communityPosts.audience, allowReshares:redistributionAllowed(), canReply:replyPermission(viewingAs), userId: communityPosts.userId, authorName: user.name, authorOfficial, authorUsername: user.username, authorImage: memberAvatar,
    authorFrame: user.avatarFrame, authorPreset: user.avatarPreset,
    likeCount: communityPosts.likeCount, replyCount: visibleReplyCount(viewingAs), originalSparkId: communityPosts.originalSparkId, originalReplyId: communityPosts.originalReplyId, replyReshare: communityPosts.replyReshare, reshareOf: communityPosts.reshareOf,
    sparkMedia: communityPosts.sparkMedia, postLocation: communityPosts.postLocation, sparkTopic: communityPosts.sparkTopic, sparkReading: communityPosts.sparkReading, imageUrl: communityPosts.imageUrl,
  };
  const rows = await db.select(selection).from(communityPosts).innerJoin(user, eq(user.id, communityPosts.userId))
    .innerJoin(communityCategories, eq(communityCategories.id, communityPosts.categoryId))
    .where(and(visible, eq(communityPosts.userId, profileId), before ? lt(communityPosts.id, before) : undefined))
    .orderBy(desc(communityPosts.id)).limit(limit + 1);

  const pins = tab === 'sparks' && !before ? await db.select(selection).from(profileFeatured)
    .innerJoin(communityPosts, eq(communityPosts.id, profileFeatured.itemId)).innerJoin(user, eq(user.id, communityPosts.userId))
    .innerJoin(communityCategories, eq(communityCategories.id, communityPosts.categoryId))
    .where(and(visible, eq(profileFeatured.userId, profileId), eq(profileFeatured.itemType, 'post')))
    .orderBy(profileFeatured.sortOrder).limit(1) : [];
  const visiblePins = pins;
  const posts = [...visiblePins, ...rows.slice(0, limit).filter(post => !visiblePins.some(pin => pin.id === post.id))];
  const ids = posts.map(post => post.id);
  const [likes, saves, originals] = await Promise.all([
    viewingAs && ids.length ? db.select({ id: communityLikes.targetId }).from(communityLikes)
      .where(and(eq(communityLikes.userId, viewingAs), eq(communityLikes.targetType, 'post'), inArray(communityLikes.targetId, ids))) : [],
    viewingAs && ids.length ? db.select({ id: communityBookmarks.postId }).from(communityBookmarks)
      .where(and(eq(communityBookmarks.userId, viewingAs), inArray(communityBookmarks.postId, ids))) : [],
    loadOriginalSparks(posts, viewingAs),
  ]);
  const reshares = await sparkReshares(posts.map(post => post.reshareOf ?? post.id), viewingAs);
  return {
    posts: posts.map(post => ({ ...post, ...reshares.get(post.reshareOf ?? post.id), featured: visiblePins.some(pin => pin.id === post.id),
      liked: likes.some(like => like.id === post.id), bookmarked: saves.some(save => save.id === post.id),
      originalSpark: originals.get(post.id) ?? null })),
    next: rows.length > limit ? rows[limit - 1].id : null,
  };
}
