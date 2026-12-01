import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { account, session as sessionTable, user } from '../db/schema.js';
import {
  accountSecurityRestriction, getBoundAccountSecurityState, isPrivilegedApiPath,
  isSecurityRecoveryPath, isUnauthenticatedPublicRead, makeAccountSecurityState,
} from './account-security-policy.js';
export { bindAccountSecurityState, getBoundAccountSecurityState, hasVerifiedMfaSession, isPrivilegedUser } from './account-security-policy.js';
export type { AccountSecurityState } from './account-security-policy.js';

/** Refresh role, enrollment and proof from the database, never cached cookies. */
export async function readAccountSecurityState(authSession: {
  user: { id: string };
  session: { id: string; token: string };
}) {
  const [record] = await db.select({
    userId: user.id, sessionId: sessionTable.id, platformRole: user.platformRole,
    isAdmin: user.isAdmin, twoFactorEnabled: user.twoFactorEnabled,
    passwordResetRequired: user.passwordResetRequired,
    mfaVerifiedAt: sessionTable.mfaVerifiedAt,
    hasPassword: sql<number>`EXISTS (SELECT 1 FROM ${account} WHERE ${account.userId} = ${user.id} AND ${account.providerId} = 'credential' AND ${account.password} IS NOT NULL AND ${account.password} <> '')`,
  }).from(sessionTable).innerJoin(user, eq(user.id, sessionTable.userId)).where(and(
    eq(sessionTable.id, authSession.session.id), eq(sessionTable.token, authSession.session.token),
    eq(sessionTable.userId, authSession.user.id), gt(sessionTable.expiresAt, new Date()),
  )).limit(1);
  return record ? makeAccountSecurityState({ ...record, hasPassword: Number(record.hasPassword) === 1 }) : null;
}

/** Register before all application API handlers in both server runners. */
export async function enforceAccountSecurityMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  const path = (req.originalUrl || req.url).split('?')[0].replace(/\/$/, '') || '/';
  const method = req.method.toUpperCase();
  if (!/^\/api(?:\/|$)/i.test(path) || isSecurityRecoveryPath(path, method) || isUnauthenticatedPublicRead(path, method)) {
    next();
    return;
  }
  try {
    const { getAuthSessionStrict } = await import('./auth-session.js');
    const authSession = await getAuthSessionStrict(req);
    const privilegedAction = isPrivilegedApiPath(path, method);
    if (!authSession) {
      if (privilegedAction) res.status(401).json({ error: 'Unauthorized' });
      else next();
      return;
    }
    const state = getBoundAccountSecurityState(authSession);
    if (!state) {
      res.status(503).json({ error: 'Account security could not be verified. Please try again.' });
      return;
    }
    if (privilegedAction && !state.privileged) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const restriction = accountSecurityRestriction(state, privilegedAction);
    if (restriction) {
      res.setHeader('Cache-Control', 'private, no-store');
      res.status(403).json(restriction);
      return;
    }
    next();
  } catch {
    res.status(503).json({ error: 'Account security is temporarily unavailable. Please try again.' });
  }
}
