import { livePresenceAudience } from '@/server/lib/messaging-presence.js';
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { fanoutToUser } from '@/server/lib/sse-registry.js';
import { sql } from 'drizzle-orm';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });

  const userId = session.user.id;

  await db.execute(sql`
    INSERT INTO user_presence (user_id, last_seen)
    VALUES (${userId}, NOW())
    ON DUPLICATE KEY UPDATE last_seen = NOW()
  `);

  if (req.query.activity === '1') return res.json({ ok: true });

  for (const { id: partnerId } of await livePresenceAudience(userId)) {
    fanoutToUser(partnerId, {
      type: 'presence_update',
      payload: { userId, online: true },
    });
  }

  res.json({ ok: true });
}
