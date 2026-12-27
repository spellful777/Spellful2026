import type { Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { user } from '@/server/db/schema.js';
import { deletionMethod } from '@/server/lib/account-deletion-code.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  if (!db) return res.status(503).json({ error: 'Database unavailable' });
  const [member] = await db.select({ requestedAt: user.deletionRequestedAt })
    .from(user).where(eq(user.id, session.user.id)).limit(1);
  if (!member) return res.status(404).json({ error: 'User not found' });
  // Match the elapsed 30-day interval used by the purge worker, including DST changes.
  const scheduledDeletionAt = member.requestedAt
    ? new Date(member.requestedAt.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()
    : null;
  return res.json({ scheduledDeletionAt, method: await deletionMethod(session.user.id) });
}
