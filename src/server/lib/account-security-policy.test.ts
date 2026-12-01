// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  accountSecurityRestriction, bindAccountSecurityState, effectivePlatformRole,
  getBoundAccountSecurityState, hasVerifiedMfaSession, isPrivilegedApiPath,
  isPrivilegedUser, isSecurityRecoveryPath, isUnauthenticatedPublicRead, makeAccountSecurityState,
} from './account-security-policy.js';

const NOW = Date.UTC(2026, 10, 30, 12);
function state(overrides: Partial<Parameters<typeof makeAccountSecurityState>[0]> = {}) {
  return makeAccountSecurityState({ userId: 'member', sessionId: 'session-1', hasPassword: true, platformRole: 'member', ...overrides }, NOW);
}

describe('mandatory staff MFA and optional member MFA', () => {
  it.each(['owner', 'admin', 'moderator'])('requires verified enrollment for %s', platformRole => {
    const unenrolled = state({ platformRole });
    expect(unenrolled.requiresTwoFactor).toBe(true);
    expect(accountSecurityRestriction(unenrolled, true)?.code).toBe('MFA_ENROLLMENT_REQUIRED');
    expect(accountSecurityRestriction(unenrolled)).toBeNull();
  });
  it('includes imported legacy admins even with the default member role', () => {
    expect(isPrivilegedUser({ platformRole: 'member', isAdmin: true })).toBe(true);
    expect(effectivePlatformRole({ platformRole: 'member', isAdmin: true })).toBe('admin');
    expect(state({ platformRole: 'member', isAdmin: true }).requiresTwoFactor).toBe(true);
    expect(effectivePlatformRole({ platformRole: 'banned', isAdmin: true })).toBe('banned');
  });
  it('lets ordinary members decline MFA', () => {
    expect(state().requiresTwoFactor).toBe(false);
    expect(accountSecurityRestriction(state())).toBeNull();
  });
  it('does not mistake enrollment or an OAuth session for verification', () => {
    const enabled = state({ platformRole: 'owner', twoFactorEnabled: true });
    expect(enabled.mfaVerified).toBe(false);
    expect(enabled.stepUpRequired).toBe(true);
    expect(accountSecurityRestriction(enabled, true)?.code).toBe('MFA_VERIFICATION_REQUIRED');
    expect(accountSecurityRestriction(state({ twoFactorEnabled: true }))?.code).toBe('MFA_VERIFICATION_REQUIRED');
  });
  it('accepts only a valid server timestamp and current enrollment', () => {
    expect(state({ twoFactorEnabled: true, mfaVerifiedAt: new Date(NOW - 1000) }).mfaVerified).toBe(true);
    expect(state({ twoFactorEnabled: true, mfaVerifiedAt: new Date(NOW + 1000) }).mfaVerified).toBe(false);
    expect(state({ twoFactorEnabled: true, mfaVerifiedAt: 'invalid' }).mfaVerified).toBe(false);
    expect(state({ twoFactorEnabled: false, mfaVerifiedAt: new Date(NOW - 1000) }).mfaVerified).toBe(false);
  });
  it('binds evidence to one server session instead of accepting payload metadata', () => {
    const current = { user: { twoFactorEnabled: true }, mfaVerified: true };
    const other = { ...current };
    expect(hasVerifiedMfaSession(current)).toBe(false);
    bindAccountSecurityState(current, state({ twoFactorEnabled: true, mfaVerifiedAt: new Date(NOW - 1000) }));
    expect(hasVerifiedMfaSession(current)).toBe(true);
    expect(hasVerifiedMfaSession(other)).toBe(false);
    expect(getBoundAccountSecurityState(other)).toBeUndefined();
  });
  it('never clears a compromised-password flag merely because MFA succeeds', () => {
    const restricted = state({ platformRole: 'owner', twoFactorEnabled: true, mfaVerifiedAt: new Date(NOW - 1000), passwordResetRequired: true });
    const session = {};
    bindAccountSecurityState(session, restricted);
    expect(accountSecurityRestriction(restricted, true)?.code).toBe('PASSWORD_RESET_REQUIRED');
    expect(hasVerifiedMfaSession(session)).toBe(false);
  });
});

describe('API coverage and recovery paths', () => {
  it.each([
    ['/api/admin/roles', 'PATCH'], ['/api/admin/moderator/queue', 'GET'],
    ['/api/moments/run', 'POST'], ['/api/moments/status', 'GET'],
    ['/api/community/help/faq', 'POST'], ['/api/community/help/glossary/12', 'DELETE'],
  ])('classifies %s as privileged', (path, method) => expect(isPrivilegedApiPath(path, method)).toBe(true));
  it('keeps public help reads out of the staff guard', () => {
    expect(isPrivilegedApiPath('/api/community/help/faq', 'GET')).toBe(false);
    expect(isPrivilegedApiPath('/api/community/posts/12', 'DELETE')).toBe(false);
  });
  it.each([
    ['/api/account/security', 'GET'], ['/api/account/password', 'POST'],
    ['/api/account/sessions', 'GET'], ['/api/account/sessions/another-session', 'DELETE'],
    ['/api/auth/two-factor/verify-totp', 'POST'], ['/api/auth/sign-out', 'POST'],
  ])('leaves %s accessible for recovery', (path, method) => expect(isSecurityRecoveryPath(path, method)).toBe(true));
  it('does not exempt edits, staff routes or lookalike recovery paths', () => {
    expect(isSecurityRecoveryPath('/api/account/security/override', 'POST')).toBe(false);
    expect(isSecurityRecoveryPath('/api/account/profile', 'PATCH')).toBe(false);
    expect(isSecurityRecoveryPath('/api/admin/security', 'GET')).toBe(false);
    expect(isSecurityRecoveryPath('/api/account/sessions', 'POST')).toBe(false);
  });
  it('allows public reference data while protecting personalized reads', () => {
    expect(isUnauthenticatedPublicRead('/api/cosmic-pulse', 'GET')).toBe(true);
    expect(isUnauthenticatedPublicRead('/api/spells', 'GET')).toBe(true);
    expect(isUnauthenticatedPublicRead('/api/spells/saved', 'GET')).toBe(false);
    expect(isUnauthenticatedPublicRead('/api/horoscope/today', 'GET')).toBe(false);
    expect(isUnauthenticatedPublicRead('/api/community/posts', 'GET')).toBe(false);
    expect(isUnauthenticatedPublicRead('/api/spells', 'POST')).toBe(false);
  });
});
