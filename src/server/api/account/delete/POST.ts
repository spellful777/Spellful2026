/**
 * POST /api/account/delete
 * Initiates account deletion with a 30-day grace period.
 * Body: { password } for members with a password, or { sendCode: true } then { code } for everyone else.
 * Confirms the member before scheduling deletion.
 * Writes an audit event on success.
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { user } from '@/server/db/schema.js';
import { eq } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { getAuth } from '@/lib/auth/auth.js';
import { toWebRequest } from '@/lib/auth/express-adapter.js';
import { writeAuditEvent } from '@/server/lib/require-role.js';
import { deletionMethod, sendDeletionCode, redeemDeletionCode } from '@/server/lib/account-deletion-code.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const userId = session.user.id;

  // Only the signed-in member can manage their deletion request.
  const [u] = await db.select({ id: user.id, deletionRequestedAt: user.deletionRequestedAt })
    .from(user).where(eq(user.id, userId)).limit(1);

  if (!u) return res.status(404).json({ error: 'User not found' });
  if (u.deletionRequestedAt) {
    return res.status(409).json({ error: 'Deletion already requested', requestedAt: u.deletionRequestedAt });
  }

  const method = await deletionMethod(userId);
  if (method === 'code') {
    if (req.body?.sendCode === true) {
      try {
        if (await sendDeletionCode(userId, session.session.id) === 'limited')
          return res.status(429).json({ error: 'Too many tries. Wait an hour, then request another code.' });
      } catch {
        return res.status(503).json({ error: 'We couldn’t send your code. Try again.' });
      }
      return res.json({ ok: true, codeSent: true });
    }
    const code = req.body?.code;
    if (typeof code !== 'string' || !/^\d{8}$/.test(code)) return res.status(400).json({ error: 'Enter the 8-digit code from your email.' });
    if (!await redeemDeletionCode(userId, session.session.id, code))
      return res.status(403).json({ error: 'That code didn’t work. Check it, or send a new one.' });
  } else {
    const password = req.body?.password;
    if (typeof password !== 'string' || !password) return res.status(400).json({ error: 'Password required' });
    // Verify the existing member session without opening another sign-in session.
    try {
      const result = await getAuth().api.verifyPassword({
        body: { password },
        headers: toWebRequest(req).headers,
      });
      if (result?.status !== true) return res.status(403).json({ error: 'Could not verify your password.' });
    } catch {
      return res.status(403).json({ error: 'Could not verify your password. Check your password or sign in again.' });
    }
  }

  const requestedAt = new Date();
  const scheduledAt = new Date(requestedAt.getTime() + 30 * 24 * 60 * 60 * 1000);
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
