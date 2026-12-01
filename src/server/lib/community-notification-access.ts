import { and, eq, sql } from 'drizzle-orm';
import { communityNotifications, communityPosts, communityReplies, communityBlocks } from '@/server/db/schema.js';
import { authorVisible, postAudienceAllows, readableReplies } from './community-post-access.js';

// Callers join the parent post before evaluating event visibility.
export function visibleCommunityNotification(viewer: string) {
  const event = communityNotifications;
  return and(eq(event.userId, viewer),
    sql`${event.type} not in ('like', 'favorite', 'post_like', 'reply_like', 'spark_favorite')`,
    sql`(${event.actorId} is null or ${authorVisible(event.actorId,viewer)})`,
    sql`not exists (select 1 from ${communityBlocks} where
      (${communityBlocks.blockerId} = ${viewer} and ${communityBlocks.blockedId} = ${event.actorId}) or
      (${communityBlocks.blockedId} = ${viewer} and ${communityBlocks.blockerId} = ${event.actorId}))`,
    sql`(${event.postId} is null or (${communityPosts.id} is not null
      and ${communityPosts.isHidden} = false and ${postAudienceAllows(viewer)}))`,
    sql`(${event.replyId} is null or exists (select 1 from ${communityReplies}
      where ${communityReplies.id} = ${event.replyId} and ${communityReplies.postId} = ${event.postId}
        and ${communityReplies.id} in (${readableReplies(viewer)})))`);
}
