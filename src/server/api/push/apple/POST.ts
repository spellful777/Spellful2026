import type { Request,Response } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { appleAlertsConfigured, validDeviceToken } from '@/server/lib/apple-alerts.js';

export default async function handler(req:Request,res:Response) {
  res.setHeader('Cache-Control','private, no-store');
  if (!req.is('application/json')) return res.sendStatus(415);
  const account = await getAuthSession(req);
  const id = account?.session?.id;
  if (!id || account?.user.id!==req.body?.viewer) return res.sendStatus(401);
  const {enabled,token} = req.body;
  if (typeof enabled!=='boolean' || (enabled && !validDeviceToken(token))) return res.sendStatus(400);
  try {
    if (!enabled) {
      await db.execute(sql`DELETE FROM spellful_apple_devices WHERE session_id=${id}`);
    } else {
      if (!appleAlertsConfigured()) return res.sendStatus(503);
      // Exactly one current sign-in owns a device, including after an account switch.
      await db.transaction(async tx=>{
        await tx.execute(sql`DELETE FROM spellful_apple_devices WHERE session_id=${id} OR token=${token}`);
        await tx.execute(sql`INSERT INTO spellful_apple_devices(session_id,token) VALUES (${id},${token})`);
      });
    }
    return res.json({ok:true});
  } catch { return res.sendStatus(503); }
}
