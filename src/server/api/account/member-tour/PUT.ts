import type { Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { user } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';

export default async function dismissMemberTour(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session) return res.status(401).json({ error: 'Sign in to save your tour.' });
  if (req.body?.memberId !== session.user.id) {
    return res.status(409).json({ error: 'The signed-in account has changed.' });
  }
  await db.update(user).set({ memberTourPending: false }).where(eq(user.id, session.user.id));
  return res.status(204).end();
}
