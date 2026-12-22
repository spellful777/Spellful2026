import type { Request, Response } from 'express';
import { eq, lte } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { messagingNotes } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { messagingDenial } from '@/server/lib/messaging-enforcement.js';
import { maxNoteLength } from '@/lib/messaging-notes.js';

// Visibility expires at read time even if housekeeping is delayed.
export async function pruneExpiredNotes() {
  try {
    await db.delete(messagingNotes).where(lte(messagingNotes.expiresAt, Date.now()));
  } catch {
    console.warn('messaging.notes.cleanup_failed');
  }
}

export default async function handler(req: Request, res: Response) {
  res.set('Cache-Control', 'private, no-store');
  const userId = (await getAuthSession(req))?.user?.id;
  if (!userId) return res.status(401).json({ error: 'Sign in to change your note.' });
  if (req.body?.userId !== userId) return res.status(409).json({ error: 'Your account changed. Reload Messages.' });
  try {
    if (req.body.text === null) {
      await db.delete(messagingNotes).where(eq(messagingNotes.userId, userId));
      return res.json({ note: null });
    }
    const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 2 * maxNoteLength || [...text].length > maxNoteLength || /\p{Cc}/u.test(text)) {
      return res.status(400).json({ error: `Write one line of up to ${maxNoteLength} characters.` });
    }
    const denial = await messagingDenial(userId, 'dm');
    if (denial) return res.status(403).json({ error: denial });
    const note = { text, expiresAt: Date.now() + 24 * 60 * 60 * 1000 };
    await db.insert(messagingNotes).values({ userId, ...note }).onDuplicateKeyUpdate({ set: note });
    return res.json({ note });
  } catch {
    return res.status(503).json({ error: 'Could not save your note. Try again.' });
  }
}
