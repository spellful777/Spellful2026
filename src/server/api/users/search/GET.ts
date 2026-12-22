import type { Request, Response } from 'express';
import { and, ne, sql } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { user } from '@/server/db/schema.js';
import { memberAvatar } from '@/server/lib/member-avatar.js';
import { memberQuery, discoverableTo } from '@/server/lib/member-search.js';
import { pendingRequestAllowed } from '@/server/lib/dm-visibility.js';
import { inviteAllowed } from '@/server/lib/group-access.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user.id;
  if (!viewer) return res.status(401).json({ error: 'Unauthorized' });
  const { handle, matches, priority } = memberQuery(req.query.q);
  if (handle.length < 2) return res.json({ users: [] });
  const contactAllowed = req.query.purpose === 'group'
    ? inviteAllowed(sql`${viewer}`, sql`${user.id}`)
    : pendingRequestAllowed(sql`${user.id}`, sql`${viewer}`);
  try {
    const users = await db
      .select({ id: user.id, name: user.name, username: user.username, image: memberAvatar })
      .from(user)
      .where(and(ne(user.id, viewer), discoverableTo(viewer, true), contactAllowed, matches))
      .orderBy(priority, user.id)
      .limit(10);
    return res.json({ users });
  } catch {
    return res.status(503).json({ error: 'Member search is unavailable. Try again.' });
  }
}
