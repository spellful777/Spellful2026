import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityCategories, communityPosts, communityReplies } from '@/server/db/schema.js';
import { postAudienceAllows, readableReplies } from '@/server/lib/community-post-access.js';
import { findTopic, topicPath } from '@/lib/spark-topics';

// Count only recent public replies that this viewer can also read. An older
// conversation can reappear when someone adds a new reply.
export async function exploreDiscussions(viewer?: string) {
  const replies = db.select({
    postId: communityReplies.postId,
    count: sql<number>`count(*)`.as('activity_count'),
    latest: sql<Date>`max(${communityReplies.createdAt})`.as('latest_reply'),
  }).from(communityReplies).where(and(
    sql`${communityReplies.createdAt} >= date_sub(utc_timestamp(), interval 7 day)`,
    sql`${communityReplies.id} in (${readableReplies()})`,
    viewer ? sql`${communityReplies.id} in (${readableReplies(viewer)})` : undefined,
  )).groupBy(communityReplies.postId).as('activity');
  const lastActive = sql`greatest(${communityPosts.createdAt}, coalesce(${replies.latest}, ${communityPosts.createdAt}))`;
  const rows = await db.select({
    id: communityPosts.id, title: communityPosts.title, topic: communityPosts.sparkTopic,
    type: communityPosts.type, forumPost: communityPosts.forumPost, forum: communityCategories.name,
    slug: communityCategories.slug, recentReplies: sql<number>`coalesce(${replies.count},0)`.mapWith(Number),
  }).from(communityPosts).innerJoin(communityCategories, eq(communityPosts.categoryId, communityCategories.id))
    .leftJoin(replies, eq(replies.postId, communityPosts.id))
    .where(and(eq(communityPosts.isHidden, false), isNull(communityPosts.originalSparkId),
      postAudienceAllows(), viewer ? postAudienceAllows(viewer) : undefined))
    .orderBy(desc(sql`case when ${replies.count} >= 2 then ${replies.count} else 0 end`),
      desc(lastActive), desc(communityPosts.id)).limit(3);
  const trending = rows.filter(row => row.recentReplies >= 2);
  return { trending: !!trending.length, discussions: (trending.length ? trending : rows).map(row => {
    const topic = findTopic(row.topic);
    const forum = row.forumPost || row.type !== 'spark';
    return { id: row.id, title: row.title || 'Shared post', recentReplies: row.recentReplies,
      topic: topic || (forum ? row.forum : null),
      topicHref: topic ? topicPath(topic) : forum ? '/community/' + encodeURIComponent(row.slug) : null };
  }) };
}
