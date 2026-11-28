import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { getAuthSession } from '@/server/lib/auth-session.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user.id;
  if (!viewer) return res.sendStatus(401);
  const [collections] =
    await db.execute(sql`select c.id,c.name,exists(select 1 from grimoire_collection_items i
    where i.collection_id=c.id and i.kind=${String(req.query.kind ?? '')} and i.item_id=${Number(req.query.id) || 0}) as containsItem
    from grimoire_collections c where c.user_id=${viewer} order by c.name,c.id`);
  res.json({ collections });
}
