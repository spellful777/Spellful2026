/**
 * GET /api/users/search?q=<query>
 * Search for users by name or username (for starting a new DM conversation).
 * Returns up to 10 results, excluding the current user and non-discoverable users.
 * Exact username match returns non-QA accounts even if discoverable=false (so you can DM
 * someone you already know their handle).
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '../../../lib/auth-session.js';
import { db } from '../../../db/client.js';
import { user } from '../../../db/schema.js';
import { and, eq, like, ne, or } from 'drizzle-orm';
import { notInternalQa } from '@/server/lib/people-suggestions.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;

  const q = ((req.query.q as string) || '').trim().slice(0, 100);
  if (q.length < 2) return res.json({ users: [] });

  const pattern = `%${q}%`;
  // Exact username match (case-insensitive via LIKE with no wildcards)
  const exactUsername = q.startsWith('@') ? q.slice(1) : q;

  const results = await db
    .select({ id: user.id, name: user.name, username: user.username, image: user.image })
    .from(user)
    .where(
      and(
        ne(user.id, myId),
        // Exact username matches must not expose internal accounts either.
        notInternalQa(),
        or(
          // Exact username match bypasses discoverable filter
          eq(user.username, exactUsername),
          // Partial match only for discoverable users
          and(
            eq(user.discoverable, true),
            or(like(user.name, pattern), like(user.username, pattern)),
          ),
        ),
      )
    )
    .limit(10);

  res.json({ users: results });
}
