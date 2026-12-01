import type { GenericEndpointContext } from 'better-auth';
import { APIError, getAuthoritativeSessionFromCtx, isAPIError } from 'better-auth/api';
import { and, eq, gt, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { session as sessionTable, user } from '../db/schema.js';
import { readAccountSecurityState } from './account-security.js';
import { clearAuthAttempts, consumeAuthAttempt } from './auth-attempts.js';

const VERIFICATION_PATHS = new Set(['/two-factor/verify-totp', '/two-factor/verify-backup-code']);
const MFA_MUTATION_PATHS = new Set([
  '/two-factor/enable', '/two-factor/disable', '/two-factor/get-totp-uri', '/two-factor/generate-backup-codes',
]);
const PROTECTED_AUTH_PATHS = new Set([
  ...MFA_MUTATION_PATHS, '/change-password', '/set-password', '/change-email', '/link-social', '/unlink-account',
  '/update-user', '/update-session', '/delete-user', '/get-access-token', '/refresh-token', '/account-info',
]);
const stepUpUserByContext = new WeakMap<object, string>();

/** Called by the Better Auth before hook, including server API calls. */
export async function enforceAccountSecurityBeforeAuth(ctx: GenericEndpointContext): Promise<void> {
  if ((ctx.path === '/two-factor/enable' && ctx.body?.method === 'otp')
    || ctx.path === '/two-factor/send-otp' || ctx.path === '/two-factor/verify-otp') {
    throw new APIError('BAD_REQUEST', {
      code: 'AUTHENTICATOR_REQUIRED', message: 'Use an authenticator app or backup code for two-factor authentication.',
    });
  }
  if (!VERIFICATION_PATHS.has(ctx.path) && !PROTECTED_AUTH_PATHS.has(ctx.path)) return;
  const authSession = await getAuthoritativeSessionFromCtx(ctx);
  // Pending native sign-in challenges have no session; their provider enforces
  // challenge consumption and persistent account lockout.
  if (!authSession) return;
  const state = await readAccountSecurityState(authSession);
  if (!state) throw new APIError('UNAUTHORIZED', { code: 'UNAUTHORIZED', message: 'Please sign in again.' });

  if (VERIFICATION_PATHS.has(ctx.path)) {
    // Native account lockout is sign-in-only; cover existing-session step-up too.
    if (!await consumeAuthAttempt(`mfa:${state.userId}`, 10, 15 * 60)) throw new APIError('TOO_MANY_REQUESTS', {
      code: 'TOO_MANY_MFA_ATTEMPTS', message: 'Too many verification attempts. Try again in 15 minutes.',
    });
    stepUpUserByContext.set(ctx.context, state.userId);
    return;
  }
  if (state.passwordResetRequired) throw new APIError('FORBIDDEN', {
    code: 'PASSWORD_RESET_REQUIRED',
    message: 'Recover your password using the code sent to your account email before changing security settings.',
  });
  if (ctx.path === '/two-factor/disable' && state.privileged) throw new APIError('FORBIDDEN', {
    code: 'MFA_REQUIRED_FOR_STAFF', message: 'Two-factor authentication is required for owner, administrator and moderator accounts.',
  });
  if (state.stepUpRequired) throw new APIError('FORBIDDEN', {
    code: 'MFA_VERIFICATION_REQUIRED', message: 'Verify an authenticator or backup code before changing account settings.',
  });
  if (!state.hasPassword && MFA_MUTATION_PATHS.has(ctx.path)) {
    const createdAt = new Date(authSession.session.createdAt).getTime();
    const recentAuthentication = Math.max(createdAt, state.mfaVerifiedAt?.getTime() ?? 0);
    if (!Number.isFinite(recentAuthentication) || recentAuthentication > Date.now() || Date.now() - recentAuthentication > 5 * 60_000) {
      throw new APIError('UNAUTHORIZED', { code: 'SESSION_NOT_FRESH', message: 'Sign in again before changing your two-factor settings.' });
    }
  }
}

function authHookResult(ctx: GenericEndpointContext): unknown {
  // Better Auth supplies this in after hooks; the generic endpoint type omits it.
  return (ctx.context as typeof ctx.context & { returned?: unknown }).returned;
}

function successfulVerificationResult(ctx: GenericEndpointContext): { token?: string; user: { id: string } } | null {
  const returned = authHookResult(ctx);
  if (!returned || typeof returned !== 'object' || isAPIError(returned) || 'error' in returned) return null;
  const result = returned as { token?: unknown; user?: { id?: unknown } };
  if (typeof result.user?.id !== 'string') return null;
  return { token: typeof result.token === 'string' ? result.token : undefined, user: { id: result.user.id } };
}

/** Persist proof only after provider verification, never merely on sign-in. */
export async function recordAccountSecurityAfterAuth(ctx: GenericEndpointContext): Promise<void> {
  if (VERIFICATION_PATHS.has(ctx.path)) {
    const result = successfulVerificationResult(ctx);
    if (!result) return;
    // Enrollment rotates the session but currently returns its old token.
    const verifiedSession = ctx.context.newSession ?? ctx.context.session;
    if (!verifiedSession || verifiedSession.user.id !== result.user.id) return;
    if (!ctx.context.newSession && result.token !== verifiedSession.session.token) return;
    const [outcome] = await db.update(sessionTable).set({ mfaVerifiedAt: new Date() }).where(and(
      eq(sessionTable.id, verifiedSession.session.id), eq(sessionTable.userId, result.user.id),
      eq(sessionTable.token, verifiedSession.session.token), gt(sessionTable.expiresAt, new Date()),
      sql`EXISTS (SELECT 1 FROM ${user} WHERE ${user.id} = ${sessionTable.userId} AND ${user.twoFactorEnabled} = TRUE)`,
    ));
    // A backup code can be checked before enrollment completes; do not elevate it.
    if (!outcome.affectedRows) return;
    if (stepUpUserByContext.get(ctx.context) === result.user.id) await clearAuthAttempts(`mfa:${result.user.id}`);
    return;
  }
  if (ctx.path !== '/two-factor/enable' && ctx.path !== '/two-factor/disable') return;
  const returned = authHookResult(ctx);
  if (!returned || typeof returned !== 'object' || isAPIError(returned) || 'error' in returned) return;
  const current = ctx.context.newSession ?? ctx.context.session;
  if (!current) return;
  // Replacing a factor cannot resurrect a previous authenticator's session proof.
  await db.update(sessionTable).set({ mfaVerifiedAt: null }).where(eq(sessionTable.userId, current.user.id));
}
