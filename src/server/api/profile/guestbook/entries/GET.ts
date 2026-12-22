import { authorVisible } from '@/server/lib/community-post-access.js';
import { memberAvatar } from '@/server/lib/member-avatar.js';
/**
 * GET /api/profile/guestbook/entries
 * Returns all guestbook entries for the authenticated user (owner view, includes pending).
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { profileGuestbookEntries, user } from '@/server/db/schema.js';
import { eq, desc, and } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';

export default async function handler(req: Request, res: Response) {
  if (!db) return res.status(503).json({ error: 'Database unavailable' });
  const session = await getAuthSession(req);
  if (!session) return res.status(401).json({ error: 'Unauthorized' });

  res.setHeader('Cache-Control', 'private, no-store');
  const entries = await db
    .select({
      id: profileGuestbookEntries.id,
      text: profileGuestbookEntries.text,
      moderationState: profileGuestbookEntries.moderationState,
      createdAt: profileGuestbookEntries.createdAt,
      authorId: profileGuestbookEntries.authorUserId,
      authorUsername: user.username,
      authorImage: memberAvatar,
    })
    .from(profileGuestbookEntries)
    .innerJoin(user, eq(profileGuestbookEntries.authorUserId, user.id))
    .where(and(eq(profileGuestbookEntries.profileUserId, session.user.id),
      authorVisible(profileGuestbookEntries.authorUserId, session.user.id)))
    .orderBy(desc(profileGuestbookEntries.createdAt));

  res.json({ entries });
}
