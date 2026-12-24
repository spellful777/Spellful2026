import type { Request, Response } from 'express';
import { parseBigThree } from '@/lib/big-three-share';
import { renderBigThree } from '@/server/lib/reading-card.js';

const generic = '/airo-assets/images/pages/birth-chart/og-image';

/** The preview for a shared chart: a PNG, because Facebook and most networks refuse SVG. */
export default async function handler(req: Request, res: Response) {
  const signs = parseBigThree(key => req.query[key]);
  const png = signs && await renderBigThree(signs).catch(error => {
    console.error('birth-chart.card.failed', error instanceof Error ? error.name : 'unknown');
    return null;
  });
  if (!png) return res.setHeader('Cache-Control', 'no-store').redirect(302, generic);
  return res.setHeader('Cache-Control', 'public, max-age=86400').type('png').send(png);
}
