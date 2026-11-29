/**
 * POST /api/presence/batch
 * Returns online status for multiple user IDs in one request.
 * Body: { userIds: string[] }
 * Respects hideOnlineStatus and block rules for the requesting user.
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { userPresence } from '@/server/db/schema.js';
import { and, inArray } from 'drizzle-orm';
import { presenceVisible, lastSeenMillis } from '@/server/lib/presence.js';

const ONLINE_THRESHOLD_MS = 2 * 60 * 1000; // 2 minutes

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  if (!db) return res.status(503).json({ error: 'Database unavailable' });
  const myId = session.user.id;

  const { userIds } = req.body as { userIds?: unknown };
  if (!Array.isArray(userIds) || userIds.length === 0) {
    return res.json({ presence: {} });
  }

  // Sanitise: strings only, max 100
  const ids = (userIds as unknown[])
    .filter((id): id is string => typeof id === 'string' && id.length > 0)
    .slice(0, 100);

  if (!ids.length) return res.json({ presence: {} });

  const presenceRows = await db
    .select({ userId: userPresence.userId, lastSeen: lastSeenMillis })
    .from(userPresence)
    .where(and(inArray(userPresence.userId, ids), presenceVisible(userPresence.userId, myId)));

  const presenceByUserId = new Map(presenceRows.map(r => [r.userId, r.lastSeen]));

  const result: Record<string, { online: boolean; lastSeen: string | null }> = {};
  for (const id of ids) {
    if (id === myId) {
      result[id] = { online: false, lastSeen: null };
      continue;
    }
    const lastSeen = presenceByUserId.get(id) ?? null;
    const online = lastSeen ? Date.now() - new Date(lastSeen).getTime() < ONLINE_THRESHOLD_MS : false;
    result[id] = { online, lastSeen: lastSeen ? new Date(lastSeen).toISOString() : null };
  }

  res.json({ presence: result });
}
