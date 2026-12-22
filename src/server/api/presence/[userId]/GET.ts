import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { memberPresence, offline } from '@/server/lib/messaging-presence.js';

export default async function handler(req: Request<{ userId: string }>, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.json(offline);
  const { userId } = req.params;
  try {
    const rows = await memberPresence(session.user.id, [userId]);
    return res.json(rows[userId] ?? offline);
  } catch {
    return res.status(503).json({ error: 'Presence unavailable' });
  }
}
