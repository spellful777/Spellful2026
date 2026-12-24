import type { Request, Response } from 'express';
import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { librarySources, libraryText } from '@/server/lib/grimoire-library.js';

const pageSize = 24;
const groups: Record<string, string[]> = {
  posts: ['post', 'reply'],
  spells: ['spell'],
  lessons: ['lesson'],
  readings: ['tarot', 'chart', 'ritual', 'rune', 'numerology', 'horoscope'],
  entries: ['entry'],
  dreams: ['dream'],
};

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user.id;
  if (!viewer) return res.sendStatus(401);
  const page = Number(req.query.page ?? 1);
  const collection = Number(req.query.collection ?? 0);
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 100000 ||
    !Number.isSafeInteger(collection) ||
    collection < 0
  )
    return res.sendStatus(400);
  const sources = librarySources(viewer);
  const rows = sql.join(Object.values(sources), sql` union all `);
  const conditions: SQL[] = [sql`true`];
  const view = String(req.query.view ?? 'all');
  if (view === 'entries') conditions.push(sql`item.ownEntry=1`);
  if (view === 'saved') conditions.push(sql`item.ownEntry=0`);
  const filter = String(req.query.filter ?? 'all');
  const type = sql`case when item.kind='entry' then item.destination else item.kind end`;
  if (filter !== 'all') {
    if (filter === 'entries') conditions.push(sql`item.kind='entry'`);
    else if (Object.hasOwn(groups, filter)) {
      const kinds = sql.join(
        groups[filter].map((kind) => sql`${kind}`),
        sql`,`,
      );
      conditions.push(
        filter === 'readings'
          ? sql`(${type} in (${kinds}) or (item.kind='entry' and item.ownEntry=0))`
          : sql`${type} in (${kinds})`,
      );
    } else conditions.push(sql`${type}=${filter}`);
  }
  const starred = sql`(coalesce(item.favorite,0)=1 or star.user_id is not null)`;
  if (req.query.starred === 'true') conditions.push(starred);
  if (collection)
    conditions.push(sql`exists(select 1 from grimoire_collection_items m join grimoire_collections c on c.id=m.collection_id
    where c.user_id=${viewer} and m.collection_id=${collection} and ${libraryText(sql`m.kind`)}=item.kind and m.item_id=item.id)`);
  const term = String(req.query.search ?? '')
    .trim()
    .slice(0, 200);
  if (term)
    conditions.push(
      sql`locate(lower(${term}), lower(concat_ws(' ',replace(item.title,'-',' '),item.destination,item.kind,item.detail)))>0`,
    );
  const [result] = (await db.execute(sql`select item.*, ${starred} starred from (${rows}) item
    left join grimoire_stars star on star.user_id=${viewer} and ${libraryText(sql`star.kind`)}=item.kind and star.item_id=item.id
    where ${sql.join(conditions, sql` and `)} order by savedAt desc,kind,id desc limit ${pageSize + 1} offset ${(page - 1) * pageSize}`)) as unknown as [
    Array<{ detail: unknown; starred: number; ownEntry: number }>,
    unknown,
  ];
  let collectionName: string | null = null;
  if (collection) {
    const [owned] = (await db.execute(
      sql`select name from grimoire_collections where id=${collection} and user_id=${viewer}`,
    )) as unknown as [Array<{ name: string }>, unknown];
    if (!owned.length) return res.sendStatus(404);
    collectionName = owned[0].name;
  }
  return res.json({
    collectionName,
    items: result
      .slice(0, pageSize)
      .map((item) => ({
        ...item,
        starred: Boolean(item.starred),
        ownEntry: Boolean(item.ownEntry),
        detail: typeof item.detail === 'string' ? JSON.parse(item.detail) : item.detail,
      })),
    hasMore: result.length > pageSize,
  });
}
