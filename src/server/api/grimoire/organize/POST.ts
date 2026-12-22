import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { librarySources } from '@/server/lib/grimoire-library.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user.id;
  if (!viewer) return res.sendStatus(401);
  const { action, name, kind, id, enabled, collection } = req.body ?? {};
  if (action === 'create') {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) return res.sendStatus(400);
    await db.execute(
      sql`insert into grimoire_collections (user_id,name) values (${viewer},${name.trim()}) on duplicate key update name=name`,
    );
    const [matches] = (await db.execute(
      sql`select id,name from grimoire_collections where user_id=${viewer} and name=${name.trim()}`,
    )) as unknown as [object[], unknown];
    return res.json(matches[0]);
  }
  const sources = librarySources(viewer);
  if (
    !['star', 'membership'].includes(action) ||
    typeof enabled !== 'boolean' ||
    typeof kind !== 'string' ||
    !Object.hasOwn(sources, kind) ||
    !Number.isSafeInteger(id) ||
    id < 1
  )
    return res.sendStatus(400);
  const result = await db.transaction(async (tx) => {
    const [items] = (await tx.execute(
      sql`select id from (${sources[kind as keyof typeof sources]}) item where id=${id}`,
    )) as unknown as [object[], unknown];
    if (!items.length) return 404;
    if (action === 'star') {
      if (kind === 'entry' || kind === 'dream') {
        await tx.execute(
          sql`update grimoire_entries set is_favorite=${enabled} where user_id=${viewer} and id=${id}`,
        );
      } else if (enabled) {
        await tx.execute(
          sql`insert into grimoire_stars (user_id,kind,item_id) values (${viewer},${kind},${id}) on duplicate key update item_id=item_id`,
        );
      } else
        await tx.execute(
          sql`delete from grimoire_stars where user_id=${viewer} and kind=${kind} and item_id=${id}`,
        );
      return 200;
    }
    if (!Number.isSafeInteger(collection) || collection < 1) return 400;
    const [owned] = (await tx.execute(
      sql`select id from grimoire_collections where id=${collection} and user_id=${viewer} for update`,
    )) as unknown as [object[], unknown];
    if (!owned.length) return 404;
    if (enabled)
      await tx.execute(
        sql`insert into grimoire_collection_items (collection_id,kind,item_id) values (${collection},${kind},${id}) on duplicate key update item_id=item_id`,
      );
    else
      await tx.execute(
        sql`delete from grimoire_collection_items where collection_id=${collection} and kind=${kind} and item_id=${id}`,
      );
    return 200;
  });
  return res.status(result).json({ ok: result === 200 });
}
