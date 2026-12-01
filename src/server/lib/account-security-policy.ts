/** Decisions shared by API guards and the authentication hooks. */
export type SecurityUser = {
  platformRole?: string | null;
  isAdmin?: boolean | number | null;
  twoFactorEnabled?: boolean | number | null;
  passwordResetRequired?: boolean | number | null;
};

export type AccountSecurityState = {
  userId: string;
  sessionId: string;
  platformRole: string;
  isAdmin: boolean;
  hasPassword: boolean;
  twoFactorEnabled: boolean;
  privileged: boolean;
  requiresTwoFactor: boolean;
  mfaVerified: boolean;
  mfaVerifiedAt: Date | null;
  requiresMfaVerification: boolean;
  stepUpRequired: boolean;
  passwordResetRequired: boolean;
};

const STAFF_ROLES = new Set(['owner', 'admin', 'moderator']);
const ROLE_ORDER = ['member', 'support', 'moderator', 'admin', 'owner'];
const securityBySession = new WeakMap<object, AccountSecurityState>();

export function effectivePlatformRole(user: SecurityUser): string {
  const role = user.platformRole || 'member';
  if (role === 'banned') return role;
  // Imported users may have a default member role and a separate legacy grant.
  return Boolean(user.isAdmin) && ROLE_ORDER.indexOf(role) < ROLE_ORDER.indexOf('admin') ? 'admin' : role;
}

export function isPrivilegedUser(user: SecurityUser): boolean {
  return STAFF_ROLES.has(effectivePlatformRole(user));
}

export function makeAccountSecurityState(input: SecurityUser & {
  userId: string;
  sessionId: string;
  hasPassword: boolean;
  mfaVerifiedAt?: Date | string | null;
}, now = Date.now()): AccountSecurityState {
  const twoFactorEnabled = Boolean(input.twoFactorEnabled);
  const privileged = isPrivilegedUser(input);
  const verifiedAt = input.mfaVerifiedAt == null ? NaN : new Date(input.mfaVerifiedAt).getTime();
  // Enrollment, a recent session and an OAuth login are not second-factor proof.
  const mfaVerified = twoFactorEnabled && Number.isFinite(verifiedAt) && verifiedAt > 0 && verifiedAt <= now;
  const stepUpRequired = twoFactorEnabled && !mfaVerified;
  return {
    userId: input.userId,
    sessionId: input.sessionId,
    platformRole: effectivePlatformRole(input),
    isAdmin: Boolean(input.isAdmin),
    hasPassword: input.hasPassword,
    twoFactorEnabled,
    privileged,
    requiresTwoFactor: privileged && !twoFactorEnabled,
    mfaVerified,
    mfaVerifiedAt: mfaVerified ? new Date(verifiedAt) : null,
    requiresMfaVerification: stepUpRequired,
    stepUpRequired,
    passwordResetRequired: Boolean(input.passwordResetRequired),
  };
}

/** Attach fresh server-read evidence without accepting client/session payload fields. */
export function bindAccountSecurityState(session: object, state: AccountSecurityState): void {
  securityBySession.set(session, state);
}

export function getBoundAccountSecurityState(session: object | null | undefined): AccountSecurityState | undefined {
  return session ? securityBySession.get(session) : undefined;
}

export function hasVerifiedMfaSession(session: object | null | undefined): boolean {
  const state = getBoundAccountSecurityState(session);
  return Boolean(state?.mfaVerified && !state.passwordResetRequired);
}

export type SecurityRestriction = {
  code: 'MFA_ENROLLMENT_REQUIRED' | 'MFA_VERIFICATION_REQUIRED' | 'PASSWORD_RESET_REQUIRED';
  error: string;
  securityUrl: '/account/security';
};

export function accountSecurityRestriction(state: AccountSecurityState, privilegedAction = false): SecurityRestriction | null {
  if (state.passwordResetRequired) return {
    code: 'PASSWORD_RESET_REQUIRED', error: 'Update your password in account security before continuing.', securityUrl: '/account/security',
  };
  if (privilegedAction && state.requiresTwoFactor) return {
    code: 'MFA_ENROLLMENT_REQUIRED', error: 'Set up two-factor authentication before using staff tools.', securityUrl: '/account/security',
  };
  if (state.stepUpRequired) return {
    code: 'MFA_VERIFICATION_REQUIRED', error: 'Verify an authenticator or backup code before continuing.', securityUrl: '/account/security',
  };
  return null;
}

export function isPrivilegedApiPath(path: string, method: string): boolean {
  return /^\/api\/admin(?:\/|$)/i.test(path)
    || /^\/api\/moments\/(?:run|status)(?:\/|$)/i.test(path)
    || (method !== 'GET' && method !== 'HEAD' && /^\/api\/community\/help\/(?:faq|glossary|rules)(?:\/|$)/i.test(path));
}

export function isSecurityRecoveryPath(path: string, method: string): boolean {
  // Native auth routes enforce their own policy in account-security-auth.ts.
  if (/^\/api\/auth(?:\/|$)/i.test(path)) return true;
  if (/^\/api\/account\/security\/?$/i.test(path)) return method === 'GET' || method === 'HEAD';
  if (/^\/api\/account\/password\/?$/i.test(path)) return method === 'POST';
  return /^\/api\/account\/sessions(?:\/[^/]+)?\/?$/i.test(path) && ['GET', 'HEAD', 'DELETE'].includes(method);
}

export function isUnauthenticatedPublicRead(path: string, method: string): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false;
  // Only handlers that return the same public data for everyone belong here.
  return new Set([
    '/api/health', '/api/cosmic-pulse', '/api/herbs', '/api/herbs/compare',
    '/api/spells', '/api/bug-reports/known-issues', '/api/push/vapid-key',
  ]).has(path.replace(/\/$/, '').toLowerCase());
}
