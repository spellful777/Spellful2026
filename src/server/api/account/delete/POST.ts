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
import { toWebRequest } from '@/lib/auth/express-adapter.js';
import { ACCOUNT_DELETION_GRACE_MS } from '@/server/lib/account-deletion.js';
import { writeAuditEvent } from '@/server/lib/require-role.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const userId = session.user.id;

  const { password } = (req.body ?? {}) as { password?: unknown };
  if (typeof password !== 'string' || !password) return res.status(400).json({ error: 'Password required' });

  // Fetch the account's current deletion status.
  const [u] = await db.select({ id: user.id, deletionRequestedAt: user.deletionRequestedAt })
    .from(user).where(eq(user.id, userId)).limit(1);

  if (!u) return res.status(404).json({ error: 'User not found' });
  if (u.deletionRequestedAt) {
    return res.status(409).json({ error: 'Deletion already requested', requestedAt: u.deletionRequestedAt });
  }

  // Reauthenticate the existing session without creating an extra sign-in
  // session or treating an unfinished two-factor sign-in as verification.
  try {
    const auth = getAuth();
    const verifyResult = await auth.api.verifyPassword({
      body: { password }, headers: toWebRequest(req).headers,
    });
    if (verifyResult?.status !== true) {
      return res.status(403).json({ error: 'Incorrect password' });
    }
  } catch {
    return res.status(403).json({ error: 'Incorrect password' });
  }

  const requestedAt = new Date();
  const scheduledAt = new Date(requestedAt.getTime() + ACCOUNT_DELETION_GRACE_MS);

  await db.update(user).set({ deletionRequestedAt: requestedAt }).where(eq(user.id, userId));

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
