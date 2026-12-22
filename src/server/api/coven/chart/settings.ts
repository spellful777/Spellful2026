import type { Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { covenChartSchema } from '@/lib/coven-reading';
import { db } from '@/server/db/client';
import { covenReadingCharts } from '@/server/db/schema';
import { getAuthSession } from '@/server/lib/auth-session';

export default async function covenChart(req: Request, res: Response) {
  res.set('Cache-Control', 'private, no-store');
  const uid = (await getAuthSession(req))?.user?.id;
  if (!uid) return res.sendStatus(401);
  const owner = eq(covenReadingCharts.userId, uid);
  if (req.method === 'PUT') {
    const parsed = covenChartSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid chart placements' });
    await db.insert(covenReadingCharts).values({ userId: uid, placements: parsed.data })
      .onDuplicateKeyUpdate({ set: { placements: parsed.data } });
    return res.json({ sharing: true });
  }
  if (req.method === 'DELETE') {
    await db.delete(covenReadingCharts).where(owner);
    return res.json({ sharing: false });
  }
  const rows = await db.select({ id: covenReadingCharts.userId }).from(covenReadingCharts).where(owner).limit(1);
  return res.json({ sharing: rows.length > 0 });
}
