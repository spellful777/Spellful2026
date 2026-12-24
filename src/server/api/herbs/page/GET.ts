import type { Request, Response } from 'express';
import { getPublicHerb } from '../../../lib/public-herb-seo.js';

/** One approved library entry, for moving between herb pages without a reload. */
export default async function handler(req: Request, res: Response) {
  try {
    const entry = await getPublicHerb(String(req.params.slug ?? ''));
    if (!entry) return res.status(404).json({ error: 'Not found' });
    res.json(entry);
  } catch { res.status(500).json({ error: 'Herb unavailable' }); }
}
