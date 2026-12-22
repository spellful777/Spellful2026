import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { memberPresence } from '@/server/lib/messaging-presence.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const input: unknown = req.body?.userIds;
  if (!Array.isArray(input)) return res.json({ presence: {} });
  const ids = [...new Set(input.filter((id): id is string => typeof id === 'string' && !!id && id.length <= 36))].slice(0, 100);
  try {
    return res.json({ presence: await memberPresence(session.user.id, ids) });
  } catch {
    return res.status(503).json({ error: 'Presence unavailable' });
  }
}
