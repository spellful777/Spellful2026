import type { Request, Response } from 'express';
import { createPublicKey } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { selectRows } from '@/server/db/select-rows.js';

// Accept only an actual public point and persist a minimal public JWK.
export function publicPoint(input: unknown) {
  if (typeof input !== 'string' || input.length > 2048) throw new Error('Invalid key');
  const jwk = JSON.parse(input);
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || 'd' in jwk ||
    ![jwk.x,jwk.y].every(coord => typeof coord === 'string' && /^[a-zA-Z0-9_-]{43}$/.test(coord))) {
    throw new Error('Invalid public key');
  }
  const key = createPublicKey({key:{kty:'EC', crv:'P-256', x:jwk.x, y:jwk.y},format:'jwk'});
  return JSON.stringify(key.export({format:'jwk'}));
}

export default async function handler(req: Request, res: Response) {
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({error:'Unauthorized'});
  if (req.body?.userId !== me) return res.status(409).json({error:'Refresh your session to set up messages.'});
  let point: string;
  try { point = publicPoint(req.body.publicKey); }
  catch { return res.status(400).json({error:'Invalid messaging key'}); }
  // Two devices may register concurrently. Only the first insert wins.
  await db.execute(sql`INSERT INTO user_public_keys (user_id,public_key) VALUES (${me},${point})
    ON DUPLICATE KEY UPDATE user_id = user_id`);
  const [rows] = await db.execute(sql`SELECT public_key FROM user_public_keys WHERE user_id=${me}`);
  const current = selectRows<{public_key:string}>(rows)[0];
  if (!current || publicPoint(current.public_key) !== point) {
    return res.status(409).json({error:'Link this device using the messaging backup from your first device.'});
  }
  return res.json({ok:true});
}
