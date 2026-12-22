import type { Request, Response } from 'express';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityNotifications as event, communityPosts, user } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { visibleCommunityNotification } from '@/server/lib/community-notification-access.js';
import { presentCommunityNotification } from '@/server/lib/community-notification-destination.js';

/** Private, read-only source for updates that were stored as notifications only. */
export default async function handler(req: Request<{ id: string }>, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user.id;
  if (!viewer) return res.status(401).json({ error: 'Sign in to view this update.' });
  const id = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id))
    return res.status(400).json({ error: 'Invalid activity.' });
  const [row] = await db.select({
    id: event.id, type: event.type, postId: event.postId, replyId: event.replyId, message: event.message,
    createdAt: event.createdAt, actorId: event.actorId, actorName: user.name, actorImage: user.image, actorUsername: user.username,
    reading: sql<string | null>`json_unquote(json_extract(${communityPosts.sparkReading}, '$.type'))`.as('reading'),
    visible: sql<number>`(${visibleCommunityNotification(viewer)})`.as('visible'), actors: sql<number>`1`.as('actors'),
    unread: sql<number>`case when ${event.isRead}=false then 1 else 0 end`.as('unread'), muted: sql<number>`0`.as('muted'),
  }).from(event).leftJoin(user, eq(user.id, event.actorId)).leftJoin(communityPosts, eq(communityPosts.id, event.postId))
    .where(and(eq(event.id, id), eq(event.userId, viewer))).limit(1);
  if (!row) return res.status(404).json({ error: 'This activity is unavailable.' });
  const notification = await presentCommunityNotification(viewer, row);
  if (notification.type === 'unavailable') return res.status(404).json({ error: 'This activity is unavailable.' });
  return res.json({ notification });
}
