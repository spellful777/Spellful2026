/**
 * POST /api/account/delete
 * Initiates account deletion with a 30-day grace period.
 * Body: { password: string }
 * Verifies password via BetterAuth before scheduling deletion.
 * Writes an audit event on success.
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { user } from '@/server/db/schema.js';
import { eq } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { getAuth } from '@/lib/auth/auth.js';
import { writeAuditEvent } from '@/server/lib/require-role.js';
import { toWebRequest } from '@/lib/auth/express-adapter.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const userId = session.user.id;

  const password = req.body?.password;
  if (typeof password !== 'string' || !password) return res.status(400).json({ error: 'Password required' });

  // Fetch deletion status without selecting unnecessary personal information.
  const [u] = await db.select({ id: user.id, deletionRequestedAt: user.deletionRequestedAt })
    .from(user).where(eq(user.id, userId)).limit(1);

  if (!u) return res.status(404).json({ error: 'User not found' });
  if (u.deletionRequestedAt) {
    return res.status(409).json({ error: 'Deletion already requested', requestedAt: u.deletionRequestedAt });
  }

  // Verify the current account's password without creating a new sign-in session.
  try {
    const verification = await getAuth().api.verifyPassword({
      body: { password },
      headers: toWebRequest(req).headers,
      asResponse: true,
    });
    if (!verification.ok) {
      return res.status(403).json({ error: 'Incorrect password' });
    }
  } catch {
    return res.status(403).json({ error: 'Incorrect password' });
  }

  const scheduledAt = new Date();
  scheduledAt.setDate(scheduledAt.getDate() + 30);

  await db.update(user).set({ deletionRequestedAt: new Date() }).where(eq(user.id, userId));

  // Audit trail — no PII in the log
  await writeAuditEvent({
    actorId: userId,
    targetId: userId,
    action: 'account.deletion_requested',
    oldValue: 'active',
    newValue: `scheduled:${scheduledAt.toISOString()}`,
    reason: 'member_requested',
    ipAddress: req.ip ?? '',
  });

  res.json({ ok: true, scheduledDeletionAt: scheduledAt.toISOString() });
}
