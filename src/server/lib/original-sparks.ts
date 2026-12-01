import { authorOfficial } from '@/server/lib/official-author.js';
import { redistributionAllowed, replyPermission } from './conversation-settings.js';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityPosts, communityReplies, user } from '@/server/db/schema.js';
import { postAudienceAllows, readableReplies, visibleReplyCount } from './community-post-access.js';
import type { OriginalSpark } from '@/lib/spark-media';

type Reference = { id: number; originalSparkId: number | null; originalReplyId: number | null };
export async function loadOriginalSparks(wrappers: Reference[], viewer?: string) {
  const ids = wrappers.map(item => item.originalSparkId);
  const wanted = [...new Set(ids.filter((id): id is number => id !== null))];
  const originals = new Map<number, OriginalSpark>();
  if (!wanted.length) return originals;
  const rows = await db.select({
    id: communityPosts.id,
    title: communityPosts.title, allowReshares: redistributionAllowed(), canReply: replyPermission(viewer),
    likeCount: communityPosts.likeCount, replyCount: visibleReplyCount(viewer),
    liked: sql<number>`exists(select 1 from community_likes where target_type='post' and target_id=${communityPosts.id} and user_id=${viewer ?? ''})`.mapWith(Boolean),
    saved: sql<number>`exists(select 1 from community_bookmarks where post_id=${communityPosts.id} and user_id=${viewer ?? ''})`.mapWith(Boolean),
    reshared: sql<number>`exists(select 1 from community_posts rr where rr.reshare_of=${communityPosts.id} and rr.user_id=${viewer ?? ''})`.mapWith(Boolean),
    authorName: user.name, authorOfficial, authorUsername: user.username,
    sparkMedia: communityPosts.sparkMedia, sparkTopic: communityPosts.sparkTopic, sparkReading: communityPosts.sparkReading,
    imageUrl: communityPosts.imageUrl,
  }).from(communityPosts).leftJoin(user, eq(communityPosts.userId, user.id))
    .where(and(inArray(communityPosts.id, wanted), eq(communityPosts.isHidden, false), postAudienceAllows(viewer)));
  const byPost = new Map(rows.map(row => [row.id, row]));
  const replyIds = wrappers.flatMap(item => item.originalReplyId ? [item.originalReplyId] : []);
  const replies = replyIds.length ? await db.select({
    id: communityReplies.id, postId: communityReplies.postId, body: communityReplies.body, sparkMedia: communityReplies.sparkMedia, gifUrl: communityReplies.gifUrl,
    likeCount:communityReplies.likeCount,
    liked:sql<number>`exists(select 1 from community_likes where target_type='reply' and target_id=${communityReplies.id} and user_id=${viewer ?? ''})`.mapWith(Boolean),
    saved:sql<number>`exists(select 1 from community_reply_favorites where reply_id=${communityReplies.id} and user_id=${viewer ?? ''})`.mapWith(Boolean),
    reshared:sql<number>`exists(select 1 from community_posts rr where rr.reply_reshare=true and rr.original_reply_id=${communityReplies.id} and rr.user_id=${viewer ?? ''})`.mapWith(Boolean),
    authorName: user.name, authorOfficial, authorUsername: user.username, recipient: sql<string | null>`coalesce((select parent_user.username from community_replies parent
      join user parent_user on parent_user.id=parent.user_id where parent.id=${communityReplies.parentId}),
      (select post_user.username from user post_user where post_user.id=${communityPosts.userId}))`,
  }).from(communityReplies).innerJoin(communityPosts, eq(communityPosts.id, communityReplies.postId))
    .innerJoin(user, eq(user.id, communityReplies.userId)).where(and(inArray(communityReplies.id, replyIds),
      sql`${communityReplies.id} in (${readableReplies(viewer)})`)) : [];
  const byReply = new Map(replies.map(reply => [reply.id, reply]));
  for (const item of wrappers) {
    const post = byPost.get(item.originalSparkId ?? 0);
    if (!post) continue;
    if (!item.originalReplyId) originals.set(item.id, {...post, actions:{likeCount:post.likeCount ?? 0, replyCount:post.replyCount, liked:!!post.liked,saved:!!post.saved,reshared:!!post.reshared}});
    else {
      const reply = byReply.get(item.originalReplyId);
      if (reply?.postId === post.id) originals.set(item.id, { id: post.id, title: '', authorName: reply.authorName, authorOfficial: reply.authorOfficial, authorUsername: reply.authorUsername,
        actions:{likeCount:reply.likeCount ?? 0, replyCount:0, liked:!!reply.liked,saved:!!reply.saved,reshared:!!reply.reshared},
        allowReshares:post.allowReshares, canReply:post.canReply, replyId: reply.id, replyBody: reply.body, recipient: reply.recipient, gifUrl: reply.gifUrl, sparkMedia: reply.sparkMedia, imageUrl: null });
    }
  }
  return originals;
}
