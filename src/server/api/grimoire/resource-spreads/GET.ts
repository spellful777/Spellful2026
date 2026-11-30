import type { Request, Response } from 'express';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import { grimoireEntries } from '../../../db/schema.js';
import { getAuthSession } from '../../../lib/auth-session.js';

export const spreadId = sql<string>`json_unquote(json_extract(${grimoireEntries.metadata}, '$.resourceSpread'))`;

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user.id;
  if (!viewer) return res.sendStatus(401);
  const entries = await db
    .select({ spread: spreadId, id: grimoireEntries.id })
    .from(grimoireEntries)
    .where(
      and(
        eq(grimoireEntries.userId, viewer),
        eq(grimoireEntries.type, 'tarot'),
        sql`${spreadId} is not null`,
      ),
    );
  return res.json(
    Object.fromEntries(entries.map((entry) => [entry.spread, entry.id])),
  );
}
