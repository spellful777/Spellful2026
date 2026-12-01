import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityNotifications as notices, communityMutes, user } from '@/server/db/schema.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Called under the same item lock as the actual reaction. Removing the actor's
// event on unlike keeps grouped counts correct without replaying muted likes.
export async function conversationLike(tx: Transaction, recipient:string, actor:string, postId:number, replyId:number|null, liked:boolean) {
  if (recipient === actor) return;
  const type = replyId === null ? 'conversation_post_like' : 'conversation_reply_like';
  const match = and(eq(notices.userId,recipient),eq(notices.actorId,actor),eq(notices.type,type),eq(notices.postId,postId),
    replyId === null ? sql`${notices.replyId} is null` : eq(notices.replyId,replyId));
  if (!liked) { await tx.delete(notices).where(match); return; }
  const [allowed] = await tx.select({id:user.id}).from(user).where(and(eq(user.id,recipient),
    sql`not exists (select 1 from ${communityMutes} where ${communityMutes.userId}=${recipient} and ${communityMutes.postId}=${postId})`,
    sql`coalesce(json_unquote(json_extract(${user.notificationPreferences}, '$.communityLikes')), 'true') <> 'false'`));
  if (allowed) await tx.insert(notices).values({userId:recipient,actorId:actor,postId,replyId,type,message:'Liked your '+(replyId ? 'comment' : 'post')+'.'});
}
