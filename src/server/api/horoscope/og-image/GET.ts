import type { Request, Response } from 'express';
import { parseSign } from '@/lib/horoscope-share';
import { renderHoroscopeCard } from '@/server/lib/reading-card.js';

const generic = '/airo-assets/images/pages/horoscope/og-image';

/** The preview for a shared horoscope. It carries no reading text, because networks keep it for days. */
export default async function handler(req: Request, res: Response) {
  const sign = parseSign(req.query.sign);
  const png = sign && await renderHoroscopeCard(sign).catch(error => {
    console.error('horoscope.card.failed', error instanceof Error ? error.name : 'unknown');
    return null;
  });
  if (!png) return res.setHeader('Cache-Control', 'no-store').redirect(302, generic);
  return res.setHeader('Cache-Control', 'public, max-age=86400').type('png').send(png);
}
