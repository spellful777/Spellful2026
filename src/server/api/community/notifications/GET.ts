import type { Request, Response } from 'express';
import { and, count, desc, eq, inArray, max, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityNotifications as event, communityReplies, communityPosts, communityMutes, user } from '@/server/db/schema.js';
import { visibleCommunityNotification } from '@/server/lib/community-notification-access.js';
import { getAuthSession } from '@/server/lib/auth-session.js';

export default async function handler(req:Request,res:Response) {
  const viewer = (await getAuthSession(req))?.user.id;
  if (!viewer) return res.sendStatus(401);
  res.setHeader('Cache-Control','private, no-store');
  const visible = visibleCommunityNotification(viewer);
  if (req.query.summary === '1') {
    const unread = and(visible, eq(event.isRead, false), inArray(event.type, ['reply', 'direct_reply']));
    const [[row], [latest]] = await Promise.all([
      db.select({ n: count() }).from(event).leftJoin(communityPosts, eq(event.postId, communityPosts.id)).where(unread),
      db.select({ id: event.id, postId: communityPosts.id, title: communityPosts.title, replyId: communityReplies.id,
        body: communityReplies.body, author: user.name }).from(event)
        .innerJoin(communityPosts, eq(event.postId, communityPosts.id))
        .innerJoin(communityReplies, and(eq(event.replyId, communityReplies.id), eq(communityReplies.postId, communityPosts.id)))
        .innerJoin(user, eq(user.id, communityReplies.userId)).where(unread).orderBy(desc(event.id)).limit(1),
    ]);
    return res.json({ unreadReplies: row.n, latestReply: latest ?? null });
  }
  const page = Math.max(1,Number.parseInt(String(req.query.page))||1);
  const like = sql`${event.type} in ('conversation_post_like','conversation_reply_like')`;
  const group = sql`case when ${like} then concat(${event.type},':',coalesce(${event.replyId},${event.postId})) else concat('event:',${event.id}) end`;
  const groups = db.$with('activity_groups').as(db.select({
    id:max(event.id).as('latest_id'), size:count().as('actors'),
    unread:sql<number>`max(case when ${event.isRead}=false then 1 else 0 end)`.as('unread'),
  }).from(event).leftJoin(communityPosts,eq(communityPosts.id,event.postId)).where(and(eq(event.userId,viewer),
    sql`${event.type} not in ('like','favorite','post_like','reply_like','spark_favorite')`,
    sql`(not ${like} or ${visible})`)).groupBy(group));
  const [rows,[total]] = await Promise.all([
    db.with(groups).select({id:event.id,type:event.type,postId:event.postId,replyId:event.replyId,message:event.message,
      createdAt:event.createdAt,actorName:user.name,actorImage:user.image,actorUsername:user.username,
      reading:sql<string|null>`json_unquote(json_extract(${communityPosts.sparkReading}, '$.type'))`,
      muted:sql<number>`exists(select 1 from ${communityMutes} where ${communityMutes.userId}=${viewer} and ${communityMutes.postId}=${event.postId})`,
      visible:sql<number>`(${visible})`,actors:groups.size,unread:groups.unread,
    }).from(groups).innerJoin(event,eq(groups.id,event.id)).leftJoin(user,eq(user.id,event.actorId))
      .leftJoin(communityPosts,eq(event.postId,communityPosts.id)).orderBy(desc(groups.id)).limit(30).offset(30*(page-1)),
    db.with(groups).select({unread:sql<number>`coalesce(sum(${groups.unread}),0)`}).from(groups),
  ]);
  return res.json({unread:Number(total.unread),notifications:rows.map(({visible,reading,actors,unread,...row})=>{
    const base={id:row.id,isRead:!Number(unread),createdAt:row.createdAt};
    if (!Number(visible)) return {...base,type:'unavailable',postId:null,replyId:null,actorName:null,actorUsername:null,actorImage:null,message:'This activity is unavailable.'};
    const grouped = row.type.startsWith('conversation_') && row.type.endsWith('_like');
    const who = row.actorName || 'A member';
    const other = Number(actors)-1;
    const message = grouped ? who+(other ? ' and '+other+(other===1 ? ' other' : ' others') : '')+' liked your '+(row.replyId ? 'comment.' : 'post.')
      : row.type==='direct_reply' ? who+' replied to your comment.'
      : row.type==='reply' ? who+' replied to your '+(reading==='tarot' ? 'tarot reading.' : reading==='natal' ? 'astrology reading.' : 'post.') : row.message;
    return {...row,...base,muted:!!Number(row.muted),message,type:grouped ? 'like' : row.type};
  })});
}
