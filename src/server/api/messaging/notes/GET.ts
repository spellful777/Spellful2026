import type { Request, Response } from 'express';
import { and, asc, desc, eq, gt, or, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { messagingNotes as notes, user } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { authorVisible } from '@/server/lib/community-post-access.js';
import { pendingRequestAllowed } from '@/server/lib/dm-visibility.js';
import { memberAvatar } from '@/server/lib/member-avatar.js';
import { memberPresence } from '@/server/lib/messaging-presence.js';
import type { NoteMember } from '@/lib/messaging-notes.js';

export default async function handler(req: Request, res: Response) {
  res.set('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user?.id;
  if (!viewer) return res.status(401).json({ error: 'Sign in to view notes.' });
  try {
    const own = eq(user.id, viewer);
    // Start from the viewer’s connections, not a scan of all registered accounts.
    // UNION also collapses reciprocal rows in older Coven data.
    const audience = sql`(
      SELECT ${viewer} AS member_id
      UNION SELECT receiver_id FROM coven_connections WHERE requester_id = ${viewer} AND status = 'accepted'
      UNION SELECT requester_id FROM coven_connections WHERE receiver_id = ${viewer} AND status = 'accepted'
    ) audience`;
    // A note can start a conversation in either direction. Check both audiences
    // before returning even an avatar, and keep expired text out of the result.
    const rows = await db.select({
      id: user.id, name: user.name, username: user.username, image: memberAvatar,
      text: notes.text, expiresAt: notes.expiresAt,
    }).from(audience)
      .innerJoin(user, eq(user.id, sql`audience.member_id`))
      .leftJoin(notes, and(eq(notes.userId, user.id), gt(notes.expiresAt, Date.now())))
      .where(or(own, and(
        authorVisible(user.id, viewer),
        pendingRequestAllowed(sql`${user.id}`, sql`${viewer}`),
        pendingRequestAllowed(viewer, sql`${user.id}`),
      )))
      .orderBy(desc(own), desc(notes.expiresAt), asc(user.name), asc(user.id))
      .limit(51);
    const presence = await memberPresence(viewer, rows.filter(row => row.id !== viewer).map(row => row.id));
    const now = Date.now();
    const members: NoteMember[] = rows.map(({ text, expiresAt, ...member }) => ({
      ...member, online: presence[member.id]?.online === true,
      note: text && expiresAt && expiresAt > now ? { text, expiresAt } : null,
    }));
    return res.json({ viewer, now, members });
  } catch {
    return res.status(503).json({ error: 'Could not load notes. Try again.' });
  }
}
