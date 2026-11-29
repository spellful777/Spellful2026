/**
 * POST /api/keys
 * Publishes the caller's ECDH public key (JWK JSON string).
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';

import { userPublicKeys } from '@/server/db/schema.js';
import { eq, sql } from 'drizzle-orm';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });

  const { publicKey } = req.body as { publicKey?: string };
  if (!publicKey || typeof publicKey !== 'string') {
    return res.status(400).json({ error: 'publicKey required' });
  }

  try {
    const jwk = JSON.parse(publicKey);
    if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || 'd' in jwk) throw Error();
    await crypto.subtle.importKey('jwk', jwk, {name: 'ECDH', namedCurve: 'P-256'}, false, []);
  } catch {
    return res.status(400).json({error: 'An ECDH P-256 public key is required.'});
  }
  // Registration is idempotent. A different device cannot replace the key
  // needed to decrypt messages already addressed to this account.
  await db.execute(sql`
    INSERT INTO user_public_keys (user_id, public_key, created_at, updated_at)
    VALUES (${session.user.id}, ${publicKey}, NOW(), NOW())
    ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)
  `);
  const [registered] = await db.select({key: userPublicKeys.publicKey}).from(userPublicKeys)
    .where(eq(userPublicKeys.userId, session.user.id)).limit(1);
  if (registered?.key !== publicKey) return res.status(409).json({error: 'Use the device with your existing messaging key.'});
  res.json({ ok: true });
}
