import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { selectRows } from '@/server/db/select-rows.js';
import { keyVersion, publicPoint, storedPublicPoint } from '@/server/lib/dm-public-key.js';

export { publicPoint };

export default async function handler(req: Request, res: Response) {
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({error:'Unauthorized'});
  if (req.body?.userId !== me) return res.status(409).json({error:'Refresh your session to set up messages.'});
  let point: string;
  try { point = publicPoint(req.body.publicKey); }
  catch { return res.status(400).json({error:'Invalid messaging key'}); }

  const { reset, expectedKeyVersion } = req.body;
  if (reset !== undefined || expectedKeyVersion !== undefined) {
    if (reset !== true || typeof expectedKeyVersion !== 'string' || !/^[a-f0-9]{64}$/.test(expectedKeyVersion)) {
      return res.status(400).json({error:'Confirm which key to reset.'});
    }
    // A previously opened reset prompt must never overwrite a newer device's key.
    const replaced = await db.transaction(async tx => {
      const [rows] = await tx.execute(sql`SELECT public_key FROM user_public_keys WHERE user_id=${me} FOR UPDATE`);
      const current = selectRows<{public_key:string}>(rows)[0];
      if (!current || keyVersion(current.public_key) !== expectedKeyVersion) return false;
      await tx.execute(sql`UPDATE user_public_keys SET public_key=${point} WHERE user_id=${me}`);
      return true;
    });
    if (!replaced) return res.status(409).json({error:'Messaging key changed. Check this device again.'});
    return res.json({ok:true});
  }

  // Two devices may register concurrently. Only the first insert wins.
  await db.execute(sql`INSERT INTO user_public_keys (user_id,public_key) VALUES (${me},${point})
    ON DUPLICATE KEY UPDATE user_id = user_id`);
  const [rows] = await db.execute(sql`SELECT public_key FROM user_public_keys WHERE user_id=${me}`);
  const current = selectRows<{public_key:string}>(rows)[0];
  if (!current || storedPublicPoint(current.public_key) !== point) {
    return res.status(409).json({error:'Link this device using the messaging backup from your first device.'});
  }
  return res.json({ok:true});
}
