import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import { academySearchTopics, academySampleEvents, homepageEvents, funnelEvents } from '../../../../lib/academy-metric-keys.js';

const allowed = new Set<string>([...homepageEvents, ...funnelEvents, ...academySampleEvents, ...academySearchTopics.map(topic => 'miss-' + topic)]);
export default async function handler(req: Request, res: Response) {
  const metric = req.body?.metric;
  if (!allowed.has(metric)) return res.sendStatus(400);
  await db.execute(sql`INSERT INTO academy_daily_counts (day, metric, total)
    VALUES (UTC_DATE(), ${metric}, 1) ON DUPLICATE KEY UPDATE total = total + 1`);
  return res.sendStatus(204);
}
