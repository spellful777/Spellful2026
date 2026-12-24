import type { Request, Response } from 'express';
import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityNotifications as event, communityReplies, communityPosts, communityMutes, user } from '@/server/db/schema.js';
import { visibleCommunityNotification } from '@/server/lib/community-notification-access.js';
import { communityNotificationGroups, countUnreadCommunityNotifications } from '@/server/lib/community-notification-groups.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { presentCommunityNotification } from '@/server/lib/community-notification-destination.js';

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
  const groups = communityNotificationGroups(viewer);
  const [rows, unread] = await Promise.all([
    db.with(groups).select({id:event.id,type:event.type,postId:event.postId,replyId:event.replyId,message:event.message,
      createdAt:event.createdAt,actorId:event.actorId,actorName:user.name,actorImage:user.image,actorUsername:user.username,replyBody:communityReplies.body,
      reading:sql<string|null>`json_unquote(json_extract(${communityPosts.sparkReading}, '$.type'))`,
      muted:sql<number>`exists(select 1 from ${communityMutes} where ${communityMutes.userId}=${viewer} and ${communityMutes.postId}=${event.postId})`,
      visible:sql<number>`(${visible})`,actors:groups.size,unread:groups.unread,
    }).from(groups).innerJoin(event,eq(groups.id,event.id)).leftJoin(user,eq(user.id,event.actorId))
      .leftJoin(communityPosts,eq(event.postId,communityPosts.id))
      .leftJoin(communityReplies,and(eq(event.replyId,communityReplies.id),eq(communityReplies.postId,event.postId))).orderBy(desc(groups.id)).limit(30).offset(30*(page-1)),
    countUnreadCommunityNotifications(viewer, groups),
  ]);
  const notifications = await Promise.all(rows.map(row => presentCommunityNotification(viewer, row)));
  return res.json({unread,notifications});
}
