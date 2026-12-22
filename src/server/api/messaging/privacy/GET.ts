import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { readDmSettings } from '@/server/lib/dm-settings.js';

export default async function handler(req: Request, res: Response) {
  const id = (await getAuthSession(req))?.user?.id;
  if (!id) return res.status(401).json({ error: 'Unauthorized' });
  res.set('Cache-Control', 'private, no-store');
  const settings = await readDmSettings(id);
  if (!settings) return res.status(404).json({ error: 'Member unavailable' });
  res.json({ settings });
}
