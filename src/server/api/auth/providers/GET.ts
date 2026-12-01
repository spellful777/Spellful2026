import type { Request, Response } from 'express';
import { getSecret } from '#airo/secrets';

/** Public capability flags only, never provider keys or account data. */
export default function handler(_req: Request, res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    google: Boolean(getSecret('GOOGLE_CLIENT_ID') && getSecret('GOOGLE_CLIENT_SECRET')),
    apple: Boolean(getSecret('APPLE_CLIENT_ID') && getSecret('APPLE_CLIENT_SECRET')),
  });
}
