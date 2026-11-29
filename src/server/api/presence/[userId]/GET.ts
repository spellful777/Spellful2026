import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { userPresence } from '@/server/db/schema.js';
import { and, eq } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { presenceVisible, lastSeenMillis } from '@/server/lib/presence.js';

const ONLINE_THRESHOLD_MS = 2 * 60 * 1000; // 2 minutes

export default async function handler(req: Request<{ userId: string }>, res: Response) {
  const { userId } = req.params;

  res.setHeader('Cache-Control', 'private, no-store');
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.json({online: false, lastSeen: null});
  const rows = await db.select({lastSeen: lastSeenMillis}).from(userPresence).where(and(eq(userPresence.userId, userId),
    presenceVisible(userPresence.userId, session.user.id))).limit(1);
  if (!rows.length) return res.json({ online: false, lastSeen: null });

  const lastSeen = rows[0].lastSeen;
  const online = lastSeen ? Date.now() - new Date(lastSeen).getTime() < ONLINE_THRESHOLD_MS : false;

  res.json({ online, lastSeen: lastSeen ? new Date(lastSeen).toISOString() : null });
}
