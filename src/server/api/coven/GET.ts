import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { covenConnections, messagingPrivacySettings, user, userPresence } from '@/server/db/schema.js';
import { eq, or, and, asc, desc, sql } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';

import { acceptedFriend, authorVisible } from '@/server/lib/community-post-access.js';
import { memberAvatar } from '@/server/lib/member-avatar.js';

async function exploreFriends(viewer: string) {
  // Hidden activity must not influence the order, even when no dot is shown.
  const visibleLastSeen = sql`case when coalesce(${user.hideOnlineStatus}, false) = false
    and coalesce(${messagingPrivacySettings.presenceVisibility}, 'everyone') in ('everyone', 'connections')
    then ${userPresence.lastSeen} end`;
  return db.select({
    id: user.id, name: user.name, username: user.username, image: memberAvatar,
    online: sql`coalesce(${visibleLastSeen} > now() - interval 2 minute, false)`.mapWith(Boolean),
  }).from(user)
    .leftJoin(userPresence, eq(userPresence.userId, user.id))
    .leftJoin(messagingPrivacySettings, eq(messagingPrivacySettings.userId, user.id))
    .where(and(acceptedFriend(viewer, user.id), authorVisible(user.id, viewer)))
    .orderBy(desc(visibleLastSeen), asc(user.name), asc(user.id))
    .limit(40);
}

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (!db) return res.status(503).json({ error: 'Database unavailable' });
    const session = await getAuthSession(req);
    if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
    const uid = session.user.id;

    if (req.query.view === 'explore') return res.json({ friends: await exploreFriends(uid) });

    const connections = await db
      .select({
        id: covenConnections.id,
        status: covenConnections.status,
        requesterId: covenConnections.requesterId,
        receiverId: covenConnections.receiverId,
        createdAt: covenConnections.createdAt,
        otherName: user.name,
        otherUsername: user.username,
        otherImage: user.image,
      })
      .from(covenConnections)
      .innerJoin(user, or(
        and(eq(covenConnections.requesterId, uid), eq(user.id, covenConnections.receiverId)),
        and(eq(covenConnections.receiverId, uid), eq(user.id, covenConnections.requesterId))
      ))
      .where(or(eq(covenConnections.requesterId, uid), eq(covenConnections.receiverId, uid)));

    res.json({ connections });
  } catch (err) {
    console.error(JSON.stringify({ event: 'coven.get.error', msg: String(err).slice(0, 120) }));
    res.status(500).json({ error: 'Failed to load connections' });
  }
}