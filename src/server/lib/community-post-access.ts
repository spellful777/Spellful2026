import { and, eq, sql, type SQLWrapper } from 'drizzle-orm';
import { communityCategories, forumMemberships, communityBlocks, communityPosts, covenConnections } from '@/server/db/schema.js';

export function followsPostAuthor(viewer: string) {
  return sql`exists (select 1 from user_follows
    where user_follows.follower_id = ${viewer}
      and user_follows.following_id = ${communityPosts.userId})`;
}

export function forumAllows(viewer?: string | SQLWrapper) {
  const member = viewer ? sql`exists(select 1 from ${forumMemberships}
    where ${forumMemberships.categoryId} = ${communityCategories.id} and ${forumMemberships.userId} = ${viewer})` : sql`false`;
  return sql`(${communityCategories.isActive} = true and (${communityCategories.membersOnly} = false or ${member}))`;
}

export function postForumAllows(viewer?: string | SQLWrapper) {
  return sql`exists(select 1 from ${communityCategories} where ${communityCategories.id} = ${communityPosts.categoryId} and ${forumAllows(viewer)})`;
}

export function publicSparkAudienceAllows() {
  return sql`(${communityPosts.audience} = 'public' and ${postForumAllows()}
    and ${communityPosts.circleId} is null and ${communityPosts.originalSparkId} is null
    and exists (select 1 from user author where author.id = ${communityPosts.userId}
      and author.profile_visibility = 'public'))`;
}

// The caller separately decides whether a moderated post can be viewed by its author.
export function postAudienceAllows(viewer?: string | SQLWrapper) {
  const publicPost = sql`${communityPosts.audience} = 'public'`;
  if (!viewer) return sql`false`;

  const author = communityPosts.userId;
  const block = communityBlocks;
  const connection = covenConnections;
  return sql`(${postForumAllows(viewer)} and not exists (select 1 from ${block} where
    (${block.blockerId} = ${viewer} and ${block.blockedId} = ${author}) or
    (${block.blockedId} = ${viewer} and ${block.blockerId} = ${author}))
    and (${communityPosts.circleId} is null or ${activeCircleMember(communityPosts.circleId, viewer)})
    and (${publicPost} or ${author} = ${viewer} or
      (${communityPosts.audience} = 'coven' and exists (select 1 from ${connection}
        where ${connection.status} = 'accepted' and
          ((${connection.requesterId} = ${viewer} and ${connection.receiverId} = ${author}) or
           (${connection.receiverId} = ${viewer} and ${connection.requesterId} = ${author}))))))`;
}

export function visiblePostForMember(postId: number, viewer: string | SQLWrapper) {
  return and(eq(communityPosts.id, postId), eq(communityPosts.isHidden, false), postAudienceAllows(viewer));
}


export function activeCircleMember(circleId: number | SQLWrapper, viewer: string | SQLWrapper) {
  return sql`exists (select 1 from circle_memberships
    where circle_memberships.circle_id = ${circleId} and circle_memberships.user_id = ${viewer}
      and circle_memberships.status = 'active')`;
}
