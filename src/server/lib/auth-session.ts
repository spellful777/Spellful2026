/**
 * Server-side session helper for protected API routes.
 * Uses BetterAuth's api.getSession to validate the session cookie.
 */
import type { Request } from 'express';
import { getAuth } from '../../lib/auth/auth.js';
import { toWebRequest } from '../../lib/auth/express-adapter.js';
import { bindAccountSecurityState, readAccountSecurityState } from './account-security.js';

const requestSessions = new WeakMap<Request, ReturnType<typeof readAuthSession>>();

/** Preserve verification errors separately from genuinely anonymous requests. */
export function getAuthSessionStrict(req: Request) {
  const existing = requestSessions.get(req);
  if (existing) return existing;
  const pending = readAuthSession(req);
  requestSessions.set(req, pending);
  return pending;
}

/** Existing protected handlers reject null; the global guard uses the strict getter. */
export async function getAuthSession(req: Request) {
  try {
    return await getAuthSessionStrict(req);
  } catch {
    return null;
  }
}

async function readAuthSession(req: Request) {
  const auth = getAuth();
  const webReq = toWebRequest(req);
  const session = await auth.api.getSession({ headers: webReq.headers, query: { disableCookieCache: true } });
  if (!session) return null;
  const state = await readAccountSecurityState(session);
  if (!state) throw new Error('Session security state could not be verified');
  session.user.platformRole = state.platformRole;
  session.user.isAdmin = state.isAdmin;
  session.user.twoFactorEnabled = state.twoFactorEnabled;
  bindAccountSecurityState(session, state);
  return session;
}
