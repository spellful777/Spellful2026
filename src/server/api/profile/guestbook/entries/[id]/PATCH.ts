/**
 * PATCH /api/profile/guestbook/entries/:id
 * Body: { moderationState } — owner moderates an entry.
 * moderationState: approved | rejected | hidden
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { profileGuestbookEntries } from '@/server/db/schema.js';
import { eq, and } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';

const VALID_STATES = new Set(['approved', 'rejected', 'hidden']);

export default async function handler(req: Request<{ id: string }>, res: Response) {
  if (!db) return res.status(503).json({ error: 'Database unavailable' });
  const session = await getAuthSession(req);
  if (!session) return res.status(401).json({ error: 'Unauthorized' });

  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid id' });

  const { moderationState } = req.body as { moderationState: string };
  if (!VALID_STATES.has(moderationState)) return res.status(400).json({ error: 'Invalid moderationState' });

  const [result] = await db.update(profileGuestbookEntries)
    .set({ moderationState })
    .where(and(eq(profileGuestbookEntries.id, id), eq(profileGuestbookEntries.profileUserId, session.user.id)));

  if (!result.affectedRows) return res.status(404).json({ error: 'Entry unavailable.' });
  res.json({ ok: true });
}
