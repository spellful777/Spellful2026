import type { Request, Response } from 'express';
import { getSecret } from '#airo/secrets';

export default function handler(_req: Request, res: Response): void {
  const publicKey = getSecret('VAPID_PUBLIC_KEY');
  res.set('Cache-Control', 'no-store');
  if (!publicKey || !getSecret('VAPID_PRIVATE_KEY')) {
    res.status(503).json({ error: 'Push not configured' });
    return;
  }
  res.json({ publicKey });
}
