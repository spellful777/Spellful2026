import { and, count, eq, max, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityNotifications as event, communityPosts } from '@/server/db/schema.js';
import { visibleCommunityNotification } from './community-notification-access.js';

/**
 * One row per notification shown in Activity. Likes are grouped by their target;
 * other events retain the list's unavailable placeholder when access changes.
 * Keep list and badge counts on this same predicate so they can reach zero together.
 */
export function communityNotificationGroups(viewer: string) {
  const like = sql`${event.type} in ('conversation_post_like','conversation_reply_like')`;
  const group = sql`case when ${like} then concat(${event.type},':',coalesce(${event.replyId},${event.postId})) else concat('event:',${event.id}) end`;
  return db.$with('activity_groups').as(db.select({
    id: max(event.id).as('latest_id'),
    size: count().as('actors'),
    unread: sql<number>`max(case when ${event.isRead}=false then 1 else 0 end)`.as('unread'),
  }).from(event).leftJoin(communityPosts, eq(communityPosts.id, event.postId)).where(and(
    eq(event.userId, viewer),
    sql`${event.type} not in ('like','favorite','post_like','reply_like','spark_favorite')`,
    sql`(not ${like} or ${visibleCommunityNotification(viewer)})`,
  )).groupBy(group));
}

export async function countUnreadCommunityNotifications(
  viewer: string,
  groups = communityNotificationGroups(viewer),
): Promise<number> {
  const [total] = await db.with(groups).select({
    unread: sql<number>`coalesce(sum(${groups.unread}),0)`,
  }).from(groups);
  return Number(total?.unread ?? 0);
}
