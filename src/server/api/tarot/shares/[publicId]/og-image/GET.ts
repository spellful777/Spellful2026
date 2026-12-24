/**
 * GET /api/tarot/shares/:publicId/og-image
 * The link preview for a shared reading: a PNG, because Facebook and most networks refuse SVG.
 * Public, like the share page it belongs to.
 */
import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { renderTarotCard, savedCards } from '@/server/lib/reading-card.js';

const generic = '/airo-assets/images/pages/tarot/og-image';

export default async function handler(req: Request<{ publicId: string }>, res: Response) {
  const { publicId } = req.params;
  if (!/^[A-Za-z0-9_-]{20,30}$/.test(publicId)) return res.sendStatus(404);
  const [rows] = await db.execute(sql`SELECT spread_name, cards_snapshot, public_title FROM tarot_shares
    WHERE public_id = ${publicId} AND revoked_at IS NULL LIMIT 1`) as unknown as
    [{ spread_name: string; cards_snapshot: unknown; public_title: string }[], unknown];
  // Checked every time, so a link its owner removed stops showing the reading.
  res.setHeader('Cache-Control', 'no-store');
  const share = rows[0];
  if (!share) return res.redirect(302, generic);
  const png = await renderTarotCard(share.public_title || `My ${share.spread_name} Tarot Reading`, savedCards(share.cards_snapshot))
    .catch(error => {
      console.error('tarot.card.failed', error instanceof Error ? error.name : 'unknown');
      return null;
    });
  return png ? res.type('png').send(png) : res.redirect(302, generic);
}
