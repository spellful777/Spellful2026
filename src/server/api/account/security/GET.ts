import type { Request, Response } from 'express';
import { getAuthSessionStrict } from '@/server/lib/auth-session.js';
import { getBoundAccountSecurityState } from '@/server/lib/account-security-policy.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  let authSession;
  try { authSession = await getAuthSessionStrict(req); }
  catch { return res.status(503).json({ error: 'Account security could not be loaded. Please try again.' }); }
  if (!authSession) return res.status(401).json({ error: 'Unauthorized' });
  const state = getBoundAccountSecurityState(authSession);
  if (!state) return res.status(503).json({ error: 'Account security could not be loaded.' });
  const { hasPassword, twoFactorEnabled, privileged, requiresTwoFactor, mfaVerified, requiresMfaVerification, stepUpRequired, passwordResetRequired } = state;
  return res.json({ hasPassword, twoFactorEnabled, privileged, requiresTwoFactor, mfaVerified, requiresMfaVerification, stepUpRequired, passwordResetRequired });
}
