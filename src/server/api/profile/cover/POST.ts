import type { Request, Response } from 'express';
export default async function handler(_req: Request, res: Response) {
  return res.status(410).json({ error: 'Custom banner uploads are not available. Choose a Spellful banner preset.' });
}
