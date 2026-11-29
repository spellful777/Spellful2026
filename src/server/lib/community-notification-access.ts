import { and, eq, sql } from 'drizzle-orm';
import { communityBlocks as blocks, communityNotifications as notices, communityPosts as posts, communityReplies as replies } from '@/server/db/schema.js';
import { postAudienceAllows } from './community-post-access.js';

export function visibleCommunityNotification(viewer: string) {
  return and(
    eq(notices.userId, viewer),
    sql`not exists (select 1 from ${blocks} where
      (${blocks.blockerId} = ${viewer} and ${blocks.blockedId} = ${notices.actorId}) or
      (${blocks.blockedId} = ${viewer} and ${blocks.blockerId} = ${notices.actorId}))`,
    sql`((${notices.postId} is null and ${notices.type} = 'mod_notice') or exists (
      select 1 from ${posts} where ${posts.id} = ${notices.postId}
        and ${posts.isHidden} = false and ${postAudienceAllows(viewer)}))`,
    sql`(${notices.replyId} is null or exists (
      select 1 from ${replies} where ${replies.id} = ${notices.replyId}
        and ${replies.postId} = ${notices.postId} and ${replies.isHidden} = false
        and not exists (select 1 from ${blocks} where
          (${blocks.blockerId} = ${viewer} and ${blocks.blockedId} = ${replies.userId}) or
          (${blocks.blockedId} = ${viewer} and ${blocks.blockerId} = ${replies.userId}))))`,
  );
}
