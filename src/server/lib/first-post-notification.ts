import { and, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityNotifications, communityPosts, user } from '@/server/db/schema.js';
import { visiblePostForMember } from './community-post-access.js';

/** Lets the people who run Spellful welcome someone after their first post of their own. */
export async function notifyFirstPost(postId: number, member: string) {
  const recipients = await db.select({ id: user.id }).from(user)
    // Only staff who could open this post themselves. Private posts stay private.
    .innerJoin(communityPosts, visiblePostForMember(postId, sql`${user.id}`))
    .where(and(
      or(inArray(user.platformRole, ['owner', 'admin']), and(isNull(user.platformRole), eq(user.isAdmin, true))),
      ne(user.id, member),
      eq(communityPosts.userId, member),
      sql`not exists (select 1 from user author where author.id = ${member} and author.is_internal_qa = true)`,
      // A plain reshare is not a first post.
      sql`not exists (select 1 from community_posts earlier where earlier.user_id = ${member} and earlier.id <> ${postId}
        and earlier.reshare_of is null and earlier.reply_reshare = false)`,
      // Deleting that post and writing another is not a second first post.
      sql`not exists (select 1 from community_notifications sent where sent.type = 'first_post' and sent.actor_id = ${member})`,
    ));
  if (!recipients.length) return;
  await db.insert(communityNotifications).values(recipients.map(({ id }) => ({
    userId: id, actorId: member, postId, type: 'first_post', message: 'Reply to welcome them to the Coven.',
  })));
}

/** Runs after the post is saved, so a failed alert never costs a member their post. */
export function announceFirstPost(postId: number, member: string) {
  return notifyFirstPost(postId, member).catch(() => { console.error('community.first-post-notification.failed'); });
}
