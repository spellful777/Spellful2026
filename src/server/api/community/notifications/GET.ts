import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { communityMutes, communityNotifications, user } from '@/server/db/schema.js';
import { and, eq, desc, count, countDistinct, inArray, sql } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { visibleCommunityNotification } from '@/server/lib/community-notification-access.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });

  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = 30;
  const offset = (page - 1) * limit;

  const visible = visibleCommunityNotification(session.user.id);

  res.setHeader('Cache-Control', 'private, no-store');
  if (req.query.summary === '1') {
    const event = communityNotifications;
    const viewer = session.user.id;
    const [result] = await db.select({ unreadReplies: countDistinct(event.replyId) }).from(event)
      .where(and(visible, eq(event.isRead, false), inArray(event.type, ['reply', 'direct_reply']),
        sql`not exists (select 1 from ${communityMutes}
          where ${communityMutes.userId} = ${viewer} and ${communityMutes.postId} = ${event.postId})`,
        sql`not exists (select 1 from ${user} where ${user.id} = ${viewer}
          and json_unquote(json_extract(${user.notificationPreferences}, '$.communityReplies')) = 'false')`));
    return res.json({ unreadReplies: result?.unreadReplies ?? 0 });
  }

  const [notifications, [{ unread }]] = await Promise.all([
    db.select({
      id: communityNotifications.id,
      type: communityNotifications.type,
      postId: communityNotifications.postId,
      replyId: communityNotifications.replyId,
      message: communityNotifications.message,
      isRead: communityNotifications.isRead,
      createdAt: communityNotifications.createdAt,
      actorName: user.name,
      actorImage: user.image,
      actorUsername: user.username,
    })
      .from(communityNotifications)
      .leftJoin(user, eq(communityNotifications.actorId, user.id))
      .where(visible)
      .orderBy(desc(communityNotifications.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ unread: count() })
      .from(communityNotifications)
      .where(and(visible, eq(communityNotifications.isRead, false))),
  ]);

  res.json({ notifications, unread: unread ?? 0 });
}
