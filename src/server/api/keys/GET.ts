import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { userPublicKeys } from '@/server/db/schema.js';
import { eq } from 'drizzle-orm';
import { keyVersion, storedPublicPoint } from '@/server/lib/dm-public-key.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({ error: 'Unauthorized' });

  // Distinguish a verified, empty directory entry from a generic 404 or a
  // stale tab whose cookies now belong to a different account.
  const self = req.query.self !== undefined;
  if (self && req.query.self !== me) return res.status(409).json({ error: 'Refresh your session.' });
  const targetId = self ? me : req.query.userId;
  if (typeof targetId !== 'string' || !targetId) return res.status(400).json({ error: 'userId required' });

  const [row] = await db.select({ publicKey: userPublicKeys.publicKey }).from(userPublicKeys)
    .where(eq(userPublicKeys.userId, targetId)).limit(1);
  const publicKey = row ? storedPublicPoint(row.publicKey) : null;
  if (self) return res.json({ publicKey, keyVersion: row ? keyVersion(row.publicKey) : null });
  if (!publicKey) return res.status(404).json({ error: 'No public key found' });
  return res.json({ publicKey });
}
