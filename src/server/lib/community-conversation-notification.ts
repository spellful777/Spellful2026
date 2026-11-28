import { and, inArray, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityMutes, communityNotifications, communityPosts, user } from '@/server/db/schema.js';
import { visiblePostForMember } from './community-post-access.js';
import { getBlockedUserIds } from './block-check.js';

type Writer = Pick<typeof db, 'select' | 'insert'>;
export async function notifyConversationReply({ postId, replyId, actor, owner, parent }: {
  postId: number; replyId: number; actor: string; owner: string; parent?: string;
}, tx: Writer = db) {
  const blocked = await getBlockedUserIds(actor);
  const recipients = [parent ?? owner].filter(id => id !== actor && !blocked.has(id));
  if (!recipients.length) return [];
  const rows = await tx.select({ id: user.id }).from(user)
    .innerJoin(communityPosts, visiblePostForMember(postId, recipients[0]))
    .where(and(inArray(user.id, recipients),
      sql`coalesce(json_unquote(json_extract(${user.notificationPreferences}, '$.communityReplies')), 'true') <> 'false'`,
      sql`not exists (select 1 from ${communityMutes}
        where ${communityMutes.userId} = ${user.id} and ${communityMutes.postId} = ${postId})`));
  if (rows.length) await tx.insert(communityNotifications).values(rows.map(row => ({
    userId: row.id, actorId: actor, postId, replyId,
    type: row.id === parent ? 'direct_reply' : 'reply',
    message: row.id === parent ? 'Replied directly to your comment.' : 'Someone replied to your post.',
  })));
  return rows.map(row => row.id);
}
