import { and, eq, sql, type SQLWrapper } from 'drizzle-orm';
import { forumMemberships, communityCategories, userFollows, communityPosts, covenConnections } from '@/server/db/schema.js';

export function followsPostAuthor(viewer: string) {
  return sql`exists (select 1 from ${userFollows}
    where ${userFollows.followerId} = ${viewer}
      and ${userFollows.followingId} = ${communityPosts.userId})`;
}

export function covenWithPostAuthor(viewer: string | SQLWrapper) {
  return acceptedFriend(viewer, communityPosts.userId);
}

export function followingFeedAuthor(viewer: string) {
  return sql`(${followsPostAuthor(viewer)} or ${covenWithPostAuthor(viewer)} or (${communityPosts.userId} = ${viewer} and ${communityPosts.audience} = 'coven'))`;
}

export function acceptedFriend(viewer: string | SQLWrapper, author: SQLWrapper) {
  return sql`exists (select 1 from ${covenConnections}
    where ${covenConnections.status} = 'accepted' and
      ((${covenConnections.requesterId} = ${viewer} and ${covenConnections.receiverId} = ${author}) or
       (${covenConnections.receiverId} = ${viewer} and ${covenConnections.requesterId} = ${author})))`;
}

export function forumAllows(viewer?: string | SQLWrapper) {
  const member = viewer ? sql`exists(select 1 from ${forumMemberships}
    where ${forumMemberships.categoryId} = ${communityCategories.id} and ${forumMemberships.userId} = ${viewer})` : sql`false`;
  return sql`(${communityCategories.isActive} = true and (${communityCategories.membersOnly} = false or ${member}))`;
}

export function postForumAllows(viewer?: string | SQLWrapper) {
  return sql`exists(select 1 from ${communityCategories} where ${communityCategories.id} = ${communityPosts.categoryId} and ${forumAllows(viewer)})`;
}

export function authorVisible(author: SQLWrapper, viewer?: string | SQLWrapper) {
  const audience = viewer ? sql`(a.profile_visibility = 'public' or a.id = ${viewer} or
    (a.profile_visibility = 'coven' and ${acceptedFriend(viewer, author)}))` : sql`a.profile_visibility = 'public'`;
  const unblocked = viewer ? sql`not exists(select 1 from community_blocks b where
    (b.blocker_id = ${viewer} and b.blocked_id = a.id) or (b.blocked_id = ${viewer} and b.blocker_id = a.id))` : sql`true`;
  return sql`exists(select 1 from user a where a.id = ${author} and a.deletion_requested_at is null
    and coalesce(a.platform_role, 'member') <> 'banned' and ${audience} and ${unblocked})`;
}

// Only descend from readable roots. Removing a parent hides its entire branch.
export function readableReplies(viewer?: string | SQLWrapper) {
  const eligible = authorVisible(sql`r.user_id`, viewer);
  return sql`with recursive eligible as (
    select r.id,r.parent_id,r.post_id from community_replies r where r.is_hidden = false and ${eligible}
  ), tree(id,post_id) as (
    select id,post_id from eligible where parent_id is null
    union all select r.id,r.post_id from eligible r join tree t on r.parent_id=t.id and r.post_id=t.post_id
  ) select id from tree`;
}

export function visibleReplyCount(viewer?: string | SQLWrapper) {
  return sql<number>`(select count(*) from community_replies replies where replies.post_id=${communityPosts.id}
    and replies.id in (${readableReplies(viewer)}))`.mapWith(Number);
}

// Reference posts never carry a copy of a source. Limit redistribution to a public,
// first-party source in a public forum, and re-check it each time the wrapper is read.
export function sharedSourceAllows(viewer?: string | SQLWrapper) {
  const sourceAudience = viewer
    ? sql`(origin.audience = 'public' or origin.user_id = ${viewer} or (origin.audience = 'coven' and ${acceptedFriend(viewer, sql`origin.user_id`)}))`
    : sql`origin.audience = 'public'`;
  const sourceForum = viewer ? sql`(cat.members_only = false or exists(select 1 from ${forumMemberships} fm where fm.category_id=cat.id and fm.user_id=${viewer}))` : sql`cat.members_only=false`;
  return sql`(${communityPosts.originalSparkId} is null or exists (
    select 1 from community_posts origin join community_categories cat on cat.id=origin.category_id
    where origin.id=${communityPosts.originalSparkId} and origin.original_spark_id is null
      and origin.is_hidden=false and (${sourceAudience}) and cat.is_active=true and ${sourceForum}
      and ${authorVisible(sql`origin.user_id`, viewer)}
      and (${communityPosts.originalReplyId} is null or exists (
        select 1 from community_replies sr where sr.id=${communityPosts.originalReplyId} and sr.post_id=origin.id
          and sr.id in (${readableReplies(viewer)})))
  ))`;
}

// The caller separately decides whether a moderated post can be viewed by its author.
export function postAudienceAllows(viewer?: string | SQLWrapper) {
  const publicPost = sql`${communityPosts.audience} = 'public'`;
  const activeForum = and(postForumAllows(viewer), authorVisible(communityPosts.userId, viewer), sharedSourceAllows(viewer));
  if (!viewer) return sql`(${publicPost} and ${activeForum})`;

  const author = communityPosts.userId;
  return sql`(${activeForum} and (${publicPost} or ${author} = ${viewer} or
      (${communityPosts.audience} = 'coven' and ${covenWithPostAuthor(viewer)})))`;
}

export function visiblePostForMember(postId: number, viewer: string | SQLWrapper) {
  return and(eq(communityPosts.id, postId), eq(communityPosts.isHidden, false), postAudienceAllows(viewer));
}
