import { and, eq, gt, isNull, or, sql, type SQLWrapper } from 'drizzle-orm';
import { communityModeratorAssignments, communityReports } from '../db/schema.js';

/** Only current forum assignments grant scoped moderation access. */
export function activeModerationAssignment(member: string) {
  return and(eq(communityModeratorAssignments.userId, member),
    or(isNull(communityModeratorAssignments.expiresAt),
      gt(communityModeratorAssignments.expiresAt, sql`CURRENT_TIMESTAMP`)));
}

/** Call only after the route has verified moderator-or-higher platform role. */
export function moderationPostScope(member: string, global: boolean, postId: SQLWrapper) {
  if (global) return sql`true`;
  return sql`exists (select 1 from community_posts scoped_post
    join community_categories scoped_category on scoped_category.id = scoped_post.category_id
    join ${communityModeratorAssignments} on ${communityModeratorAssignments.forumSlug} = scoped_category.slug
    where scoped_post.id = ${postId} and ${activeModerationAssignment(member)})`;
}

export function moderationReplyScope(member: string, global: boolean, replyId: SQLWrapper) {
  if (global) return sql`true`;
  return sql`exists (select 1 from community_replies scoped_reply
    where scoped_reply.id = ${replyId}
      and ${moderationPostScope(member, false, sql`scoped_reply.post_id`)})`;
}

/** Profiles are platform-wide; their private reports are reserved for admins. */
export function moderationReportScope(member: string, global: boolean) {
  if (global) return sql`true`;
  return or(
    and(eq(communityReports.targetType, 'post'),
      moderationPostScope(member, false, communityReports.targetId)),
    and(eq(communityReports.targetType, 'reply'),
      moderationReplyScope(member, false, communityReports.targetId)),
  )!;
}
