import {productCount} from '@/server/lib/peer-metrics.js';
/**
 * POST /api/community/follows
 * Follow or unfollow a user (toggle).
 * Body: { targetUserId: string, following?: boolean }
 * Returns: { following: boolean, followersCount: number }
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { user } from '@/server/db/schema.js';
import { and, eq, ne, sql } from 'drizzle-orm';
import { authorVisible } from '@/server/lib/community-post-access.js';
import { SPELLFUL_TEAM_ID } from '@/server/lib/welcome-message.js';
import { isBlocked } from '@/server/lib/block-check.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;

  const { targetUserId, following } = req.body as { targetUserId?: string; following?: boolean };
  if (following !== undefined && typeof following !== 'boolean') {
    return res.status(400).json({ error: 'Invalid following state' });
  }
  if (typeof targetUserId !== 'string' || !targetUserId || targetUserId === myId) {
    return res.status(400).json({ error: 'Valid targetUserId required' });
  }

  if (!db) return res.status(503).json({ error: 'Database unavailable' });

  // Block check — fail closed if DB unavailable
  try {
    if (await isBlocked(myId, targetUserId)) {
      return res.status(403).json({ error: 'Unable to follow this user' });
    }
  } catch {
    return res.status(503).json({ error: 'Service temporarily unavailable' });
  }

  try {
    let nextFollowing = following;
    if (nextFollowing === undefined) {
      const [existing] = await db.execute(sql`
        SELECT id FROM user_follows WHERE follower_id = ${myId} AND following_id = ${targetUserId} LIMIT 1
      `) as unknown as [Array<{ id: number }>, unknown];
      nextFollowing = existing.length === 0;
    }

    if (!nextFollowing) {
      // Unfollow
      await db.execute(sql`
        DELETE FROM user_follows WHERE follower_id = ${myId} AND following_id = ${targetUserId}
      `);
    } else {
      const eligible = and(eq(user.id, targetUserId), ne(user.id, SPELLFUL_TEAM_ID), eq(user.profileVisibility, 'public'),
        authorVisible(user.id, myId));
      const [saved]=await db.execute(sql`insert ignore into user_follows (follower_id, following_id)
        select ${myId}, ${user.id} from ${user} where ${eligible}`);
      if(saved?.affectedRows)productCount(myId,'follow_confirmed','profile');
      const [eligibleTarget] = await db.select({ id: user.id }).from(user).where(eligible).limit(1);
      if (!eligibleTarget) return res.status(404).json({ error: 'Member unavailable' });
    }

    // Get updated follower count for target
    const [countRow] = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = ${targetUserId}
    `) as unknown as [Array<{ cnt: number }>, unknown];
    const followersCount = Number((countRow as unknown as Array<{ cnt: number }>)[0]?.cnt ?? 0);

    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ following: nextFollowing, followersCount });
  } catch {
    // user_follows table may not exist yet
    return res.status(503).json({ error: 'Follow feature not yet available' });
  }
}
