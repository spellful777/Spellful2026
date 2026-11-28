import type { Request, Response } from 'express';
import { getSecret } from '#airo/secrets';
import { getAuthSession } from '@/server/lib/auth-session';

export default async function handler(req: Request, res: Response) {
  res.set('Cache-Control', 'private, no-store');
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.sendStatus(401);
  // This is the public, browser-scoped GIPHY app key for the Coven composer.
  const key = getSecret('VITE_GIPHY_API_KEY');
  return res.json({ browserKey: typeof key === 'string' ? key.trim() : '' });
}
