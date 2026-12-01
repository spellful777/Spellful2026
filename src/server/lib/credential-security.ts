import { APIError } from 'better-auth/api';
import { eq } from 'drizzle-orm';
import { db } from '@/server/db/client';
import { user } from '@/server/db/schema';
import { clearAuthAttempts, consumeAuthAttempt, credentialAttemptBucket } from './auth-attempts';
import { assertNewPasswordAllowed, isCommonPassword, isCompromisedPassword } from './password-security';

const PASSWORD_WRITE_PATHS = new Set(['/sign-up/email', '/change-password', '/reset-password', '/set-password', '/email-otp/reset-password', '/phone-number/reset-password', '/admin/create-user', '/admin/set-user-password']);
const EMAIL_CODE_SEND_PATHS = new Set(['/email-otp/send-verification-otp', '/email-otp/request-password-reset', '/forget-password/email-otp', '/request-password-reset']);
const EMAIL_CODE_VERIFY_PATHS = new Set(['/sign-in/email-otp', '/email-otp/verify-email', '/email-otp/check-verification-otp', '/email-otp/reset-password']);

export async function enforceCredentialSecurityBeforeAuth(ctx: { path: string; body?: Record<string, unknown> }): Promise<void> {
  const email = typeof ctx.body?.email === 'string' ? ctx.body.email.trim().toLowerCase() : '';
  if (email && ctx.path === '/sign-in/email' && !await consumeAuthAttempt(credentialAttemptBucket(email), 10, 900)) {
    throw new APIError('TOO_MANY_REQUESTS', { code: 'TOO_MANY_LOGIN_ATTEMPTS', message: 'Too many sign-in attempts. Please try again in 15 minutes, or recover your password.' });
  }
  if (email && EMAIL_CODE_SEND_PATHS.has(ctx.path) && !await consumeAuthAttempt(`email-code-send:${email}`, 5, 600)) {
    throw new APIError('TOO_MANY_REQUESTS', { code: 'TOO_MANY_CODE_REQUESTS', message: 'Too many code requests. Check your email or try again in 10 minutes.' });
  }
  if (email && EMAIL_CODE_VERIFY_PATHS.has(ctx.path) && !await consumeAuthAttempt(`email-code-verify:${email}`, 10, 600)) {
    throw new APIError('TOO_MANY_REQUESTS', { code: 'TOO_MANY_CODE_ATTEMPTS', message: 'Too many verification attempts. Please try again in 10 minutes.' });
  }
  if (PASSWORD_WRITE_PATHS.has(ctx.path)) await assertNewPasswordAllowed(ctx.body?.newPassword ?? ctx.body?.password);
  // Server policy: a client cannot keep other sessions alive on password change.
  if (ctx.path === '/change-password' && ctx.body) ctx.body.revokeOtherSessions = true;
}

/** Called only after Better Auth verifies the supplied password. */
export async function checkVerifiedSignInPassword(userId: string, password: string, email?: string): Promise<void> {
  let compromised: boolean | null = null;
  try { compromised = isCommonPassword(password) || await isCompromisedPassword(password); }
  catch {
    // An outage is not evidence of compromise. New credentials fail closed in
    // assertNewPasswordAllowed; existing members can still sign in during it.
    console.error(JSON.stringify({ event: 'auth.password_screening.unavailable' }));
  }
  if (compromised) await db.update(user).set({ passwordResetRequired: true }).where(eq(user.id, userId));
  if (email) await clearAuthAttempts(credentialAttemptBucket(email));
}

export async function completeVerifiedPasswordReset(userId: string, email?: string): Promise<void> {
  await db.update(user).set({ passwordResetRequired: false }).where(eq(user.id, userId));
  if (email) {
    await clearAuthAttempts(credentialAttemptBucket(email));
    await clearAuthAttempts(`email-code-verify:${email.trim().toLowerCase()}`);
  }
}
