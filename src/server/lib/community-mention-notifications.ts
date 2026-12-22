import { and, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { communityMentionRecipients, isOwlHandle } from '@/lib/community-mentions';
import { db } from '@/server/db/client.js';
import { communityMutes, communityNotifications, communityPosts, user } from '@/server/db/schema.js';
import { getBlockedUserIds } from './block-check.js';
import { visiblePostForMember } from './community-post-access.js';

export async function notifyCommunityMentions({
  html, actorId, postId, replyId, alreadyNotified, tx = db,
}: {
  html: string;
  actorId: string;
  postId: number;
  replyId?: number;
  alreadyNotified?: string | string[];
  tx?: Pick<typeof db, 'select' | 'insert'>;
}) {
  const names = communityMentionRecipients(html).filter(name => !isOwlHandle(name));
  if (!names.length) return;

  const excluded = await getBlockedUserIds(actorId);
  excluded.add(actorId);
  for (const id of typeof alreadyNotified === 'string' ? [alreadyNotified] : alreadyNotified ?? []) excluded.add(id);
  const recipients = await tx.select({ id: user.id }).from(user)
    .where(and(
      inArray(user.usernameNormalized, names),
      eq(user.mentionsAllowed, true),
      replyId ? sql`coalesce(json_unquote(json_extract(${user.notificationPreferences}, '$.communityReplies')), 'true') <> 'false'` : undefined,
      notInArray(user.id, [...excluded]),
      sql`not exists (select 1 from ${communityMutes}
        where ${communityMutes.userId} = ${user.id} and ${communityMutes.postId} = ${postId})`,
    ));
  for (const recipient of recipients) {
    const [visible] = await tx.select({id:communityPosts.id}).from(communityPosts)
      .where(visiblePostForMember(postId,recipient.id)).limit(1);
    if (visible) await tx.insert(communityNotifications).values({
      userId:recipient.id,type:'mention',actorId,postId,replyId,
      message:replyId ? 'Mentioned you in a comment.' : 'Mentioned you in a post.',
    });
  }
}
