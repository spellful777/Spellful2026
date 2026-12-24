import type { Request } from 'express';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { CommunityPostDetail, CommunityReply } from '@/hooks/useCommunityPost';
import { parseSparkReading } from '@/lib/spark-reading';
import { sparkReplyPath } from '@/lib/spark-comments';
import { db } from '@/server/db/client.js';
import { communityCategories, communityPosts as posts, communityReplies as replies, user } from '@/server/db/schema.js';
import { authorVisible, readableReplies } from './community-post-access.js';
import { redistributionAllowed, replyPermission } from './conversation-settings.js';
import { memberAvatar } from './member-avatar.js';
import { authorOfficial } from './official-author.js';
import { previewForPost, previewViewer, publicPostCondition } from './spark-share-meta.js';

const author = {
  authorName: user.name, authorUsername: user.username, authorImage: memberAvatar, authorOfficial,
  authorFrame: user.avatarFrame, authorPreset: user.avatarPreset,
};

async function firstReplies(postId: number, viewer?: string) {
  // Put roots first to match the paged client. Count every readable descendant
  // before limiting, then keep only the roots for the initial collapsed view.
  const child = sql`child.user_id`;
  const rows = await db.select({
    ...author, id: replies.id, postId: replies.postId, parentId: replies.parentId, userId: replies.userId,
    body: replies.body, likeCount: replies.likeCount, depth: replies.depth, gifUrl: replies.gifUrl,
    suppressLinkPreview: replies.suppressLinkPreview, sparkMedia: replies.sparkMedia,
    createdAt: replies.createdAt, updatedAt: replies.updatedAt,
    hasChildren: sql<number>`exists(select 1 from community_replies child
      where child.post_id=${postId} and child.parent_id=${replies.id}
        and child.is_hidden=false and ${authorVisible(child)}
        ${viewer ? sql`and ${authorVisible(child, viewer)}` : sql``})`.mapWith(Boolean),
    total: sql<number>`count(*) over ()`.mapWith(Number),
  }).from(replies)
    .innerJoin(posts, eq(posts.id, replies.postId))
    .innerJoin(user, eq(user.id, replies.userId))
    .where(and(publicPostCondition(postId, viewer), sql`${replies.id} in (${readableReplies(undefined, postId)})`,
      viewer ? sql`${replies.id} in (${readableReplies(viewer, postId)})` : undefined))
    .orderBy(asc(sql`${replies.parentId} is not null`), asc(replies.createdAt), asc(replies.id)).limit(10);
  return rows.filter(row => row.parentId === null);
}

// Public, read-only first paint. No view increment, private poll votes, member
// preferences or moderation data. The existing hooks refresh the entire thread.
export async function publicPostThread(id: number, req?: Request) {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const viewer = await previewViewer(req);
  if (viewer === null) return null;

  const [row] = await db.select({
    ...author, id: posts.id, userId: posts.userId, type: posts.type, title: posts.title, body: posts.body,
    forumPost: posts.forumPost, categoryId: posts.categoryId, categoryName: communityCategories.name,
    categorySlug: communityCategories.slug, tags: posts.tags, sparkTopic: posts.sparkTopic,
    imageUrl: posts.imageUrl, sparkMedia: posts.sparkMedia, sparkReading: posts.sparkReading,
    originalSparkId: posts.originalSparkId, originalReplyId: posts.originalReplyId,
    reshareOf: posts.reshareOf, replyReshare: posts.replyReshare,
    isPinned: posts.isPinned, isLocked: posts.isLocked, replyPolicy: posts.replyPolicy,
    canReply: replyPermission(), allowReshares: redistributionAllowed(), acceptedReplyId: posts.acceptedReplyId,
    likeCount: posts.likeCount, viewCount: posts.viewCount, createdAt: posts.createdAt, updatedAt: posts.updatedAt, editedAt: posts.editedAt,
  }).from(posts)
    .innerJoin(user, eq(user.id, posts.userId))
    .innerJoin(communityCategories, eq(communityCategories.id, posts.categoryId))
    .where(publicPostCondition(id, viewer)).limit(1);
  if (!row || !row.createdAt || (row.type !== 'spark' && row.type !== 'question' && row.type !== 'discussion')) return null;

  // A plain reshare has no authored text. Follow the same verified source as
  // the client, including the original reply fragment, before rendering HTML.
  if (row.originalSparkId && (row.reshareOf || row.replyReshare)) {
    return { redirect: row.originalReplyId ? sparkReplyPath(row.originalSparkId, row.originalReplyId)
      : '/community/post/' + row.originalSparkId };
  }

  const rows = await firstReplies(id, viewer).catch(() => undefined);
  const post: CommunityPostDetail = {
    ...row, type: row.type, audience: 'public', isHidden: false, isPinned: !!row.isPinned, isLocked: !!row.isLocked,
    authorLocation: null, createdAt: row.createdAt.toISOString(), updatedAt: (row.updatedAt ?? row.createdAt).toISOString(), editedAt: row.editedAt?.toISOString() ?? null,
    sparkReading: parseSparkReading(row.sparkReading), likeCount: row.likeCount ?? 0,
    viewCount: row.viewCount ?? 0, replyCount: rows?.[0]?.total ?? 0,
    poll: null, liked: false, bookmarked: false, muted: false,
  };
  const initialReplies: CommunityReply[] | undefined = rows?.map(({ total: _total, ...reply }) => ({
    ...reply, liked: false, likeCount: reply.likeCount ?? 0, authorLocation: null,
    createdAt: reply.createdAt?.toISOString() ?? '', updatedAt: (reply.updatedAt ?? reply.createdAt)?.toISOString() ?? '',
  }));
  return { post, replies: initialReplies, preview: previewForPost(post) };
}
