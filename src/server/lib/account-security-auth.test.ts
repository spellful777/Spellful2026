// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GenericEndpointContext } from 'better-auth';
import { APIError } from 'better-auth/api';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { makeAccountSecurityState } from './account-security-policy.js';

const mocks = vi.hoisted(() => ({
  authoritative: vi.fn(), readState: vi.fn(), consume: vi.fn(), clear: vi.fn(), update: vi.fn(), set: vi.fn(), where: vi.fn(),
}));
vi.mock('better-auth/api', async importOriginal => ({
  ...await importOriginal<typeof import('better-auth/api')>(), getAuthoritativeSessionFromCtx: mocks.authoritative,
}));
vi.mock('./account-security.js', () => ({ readAccountSecurityState: mocks.readState }));
vi.mock('./auth-attempts.js', () => ({ consumeAuthAttempt: mocks.consume, clearAuthAttempts: mocks.clear }));
vi.mock('../db/client.js', () => ({ db: { update: mocks.update } }));
import { enforceAccountSecurityBeforeAuth, recordAccountSecurityAfterAuth } from './account-security-auth.js';

const authSession = () => ({ user: { id: 'user-1' }, session: { id: 'session-1', token: 'session-token-1', createdAt: new Date() } });
function security(overrides: Partial<Parameters<typeof makeAccountSecurityState>[0]> = {}) {
  return makeAccountSecurityState({ userId: 'user-1', sessionId: 'session-1', hasPassword: true, platformRole: 'member', ...overrides });
}
function context(path: string, value: Record<string, unknown> = {}) {
  return { path, body: {}, context: { session: authSession(), ...value } } as unknown as GenericEndpointContext;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.authoritative.mockResolvedValue(authSession());
  mocks.readState.mockResolvedValue(security());
  mocks.consume.mockResolvedValue(true);
  mocks.clear.mockResolvedValue(undefined);
  mocks.update.mockReturnValue({ set: mocks.set });
  mocks.set.mockReturnValue({ where: mocks.where });
  mocks.where.mockResolvedValue([{ affectedRows: 1 }]);
});

describe('authentication security before hook', () => {
  it('rejects unavailable SMS/email second factors', async () => {
    const enable = context('/two-factor/enable');
    enable.body = { method: 'otp' };
    for (const ctx of [enable, context('/two-factor/send-otp'), context('/two-factor/verify-otp')]) {
      await expect(enforceAccountSecurityBeforeAuth(ctx)).rejects.toMatchObject({ body: { code: 'AUTHENTICATOR_REQUIRED' } });
    }
  });
  it.each(['owner', 'admin', 'moderator'])('prevents %s from disabling MFA', async platformRole => {
    mocks.readState.mockResolvedValue(security({ platformRole, twoFactorEnabled: true, mfaVerifiedAt: new Date(Date.now() - 1000) }));
    await expect(enforceAccountSecurityBeforeAuth(context('/two-factor/disable'))).rejects.toMatchObject({ body: { code: 'MFA_REQUIRED_FOR_STAFF' } });
  });
  it('protects legacy admins with an imported member role', async () => {
    mocks.readState.mockResolvedValue(security({ platformRole: 'member', isAdmin: true, twoFactorEnabled: true }));
    await expect(enforceAccountSecurityBeforeAuth(context('/two-factor/disable'))).rejects.toMatchObject({ body: { code: 'MFA_REQUIRED_FOR_STAFF' } });
  });
  it.each([
    '/two-factor/enable', '/two-factor/disable', '/two-factor/generate-backup-codes', '/two-factor/get-totp-uri',
    '/link-social', '/unlink-account', '/change-email', '/set-password', '/change-password', '/update-user',
    '/get-access-token', '/refresh-token', '/account-info',
  ])('blocks %s until compromised-account email recovery', async path => {
    mocks.readState.mockResolvedValue(security({ passwordResetRequired: true, twoFactorEnabled: true, mfaVerifiedAt: new Date(Date.now() - 1000) }));
    await expect(enforceAccountSecurityBeforeAuth(context(path))).rejects.toMatchObject({ body: { code: 'PASSWORD_RESET_REQUIRED' } });
  });
  it('does not block verified-email recovery or sign-out', async () => {
    for (const path of ['/email-otp/reset-password', '/reset-password', '/sign-out']) await enforceAccountSecurityBeforeAuth(context(path));
    expect(mocks.authoritative).not.toHaveBeenCalled();
  });
  it('requires factor proof before an OAuth session mutates MFA settings', async () => {
    mocks.readState.mockResolvedValue(security({ hasPassword: false, twoFactorEnabled: true }));
    await expect(enforceAccountSecurityBeforeAuth(context('/two-factor/get-totp-uri'))).rejects.toMatchObject({ body: { code: 'MFA_VERIFICATION_REQUIRED' } });
    await expect(enforceAccountSecurityBeforeAuth(context('/two-factor/generate-backup-codes'))).rejects.toMatchObject({ body: { code: 'MFA_VERIFICATION_REQUIRED' } });
  });
  it.each(['/get-access-token', '/refresh-token', '/account-info'])('protects linked provider credentials at %s until MFA proof is present', async path => {
    mocks.readState.mockResolvedValue(security({ hasPassword: false, twoFactorEnabled: true }));
    await expect(enforceAccountSecurityBeforeAuth(context(path))).rejects.toMatchObject({ body: { code: 'MFA_VERIFICATION_REQUIRED' } });
    mocks.readState.mockResolvedValue(security({ hasPassword: false, twoFactorEnabled: true, mfaVerifiedAt: new Date(Date.now() - 1000) }));
    await expect(enforceAccountSecurityBeforeAuth(context(path))).resolves.toBeUndefined();
  });
  it('permits a fresh passwordless staff session to enroll', async () => {
    mocks.readState.mockResolvedValue(security({ platformRole: 'owner', hasPassword: false }));
    await expect(enforceAccountSecurityBeforeAuth(context('/two-factor/enable'))).resolves.toBeUndefined();
  });
  it('requires fresh provider authentication before passwordless enrollment', async () => {
    mocks.readState.mockResolvedValue(security({ platformRole: 'owner', hasPassword: false }));
    mocks.authoritative.mockResolvedValue({ ...authSession(), session: { ...authSession().session, createdAt: new Date(Date.now() - 301_000) } });
    await expect(enforceAccountSecurityBeforeAuth(context('/two-factor/enable'))).rejects.toMatchObject({ body: { code: 'SESSION_NOT_FRESH' } });
  });
  it('shares a persistent per-user attempt budget for TOTP and backup verification', async () => {
    await enforceAccountSecurityBeforeAuth(context('/two-factor/verify-totp'));
    await enforceAccountSecurityBeforeAuth(context('/two-factor/verify-backup-code'));
    expect(mocks.consume.mock.calls).toEqual([['mfa:user-1', 10, 900], ['mfa:user-1', 10, 900]]);
    mocks.consume.mockResolvedValue(false);
    await expect(enforceAccountSecurityBeforeAuth(context('/two-factor/verify-totp'))).rejects.toMatchObject({ statusCode: 429 });
  });
  it('leaves pending sign-in challenges to provider verification and lockout', async () => {
    mocks.authoritative.mockResolvedValue(null);
    await enforceAccountSecurityBeforeAuth(context('/two-factor/verify-totp'));
    expect(mocks.consume).not.toHaveBeenCalled();
    expect(mocks.readState).not.toHaveBeenCalled();
  });
});

describe('session-bound provider verification evidence', () => {
  it('never marks ordinary password/email-OTP/OAuth sign-in as verified MFA', async () => {
    for (const path of ['/sign-in/email', '/sign-in/email-otp', '/callback/google']) {
      await recordAccountSecurityAfterAuth(context(path, { newSession: authSession(), returned: { token: 'session-token-1', user: { id: 'user-1' } } }));
    }
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('does not mark a failed verification with an existing session', async () => {
    const ctx = context('/two-factor/verify-totp', { returned: new APIError('UNAUTHORIZED', { code: 'INVALID_CODE', message: 'Invalid code' }) });
    await enforceAccountSecurityBeforeAuth(ctx);
    await recordAccountSecurityAfterAuth(ctx);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.clear).not.toHaveBeenCalled();
  });
  it('marks the matching session and clears its successful attempt budget', async () => {
    const ctx = context('/two-factor/verify-backup-code', { returned: { token: 'session-token-1', user: { id: 'user-1' } } });
    await enforceAccountSecurityBeforeAuth(ctx);
    await recordAccountSecurityAfterAuth(ctx);
    expect(mocks.set).toHaveBeenCalledWith({ mfaVerifiedAt: expect.any(Date) });
    const statement = new MySqlDialect().sqlToQuery(mocks.where.mock.calls[0][0]);
    expect(statement.params).toEqual(expect.arrayContaining(['session-1', 'user-1', 'session-token-1']));
    expect(statement.sql).toContain('two_factor_enabled');
    expect(mocks.clear).toHaveBeenCalledWith('mfa:user-1');
  });
  it('records the new enrollment session despite the stale response token', async () => {
    const rotated = { ...authSession(), session: { ...authSession().session, id: 'rotated-id', token: 'rotated-token' } };
    await recordAccountSecurityAfterAuth(context('/two-factor/verify-totp', { newSession: rotated, returned: { token: 'session-token-1', user: { id: 'user-1' } } }));
    const statement = new MySqlDialect().sqlToQuery(mocks.where.mock.calls[0][0]);
    expect(statement.params).toEqual(expect.arrayContaining(['rotated-id', 'rotated-token']));
    expect(statement.params).not.toContain('session-token-1');
  });
  it('does not elevate results for another account or token', async () => {
    await recordAccountSecurityAfterAuth(context('/two-factor/verify-totp', { returned: { token: 'session-token-1', user: { id: 'other-user' } } }));
    await recordAccountSecurityAfterAuth(context('/two-factor/verify-totp', { returned: { token: 'other-session-token', user: { id: 'user-1' } } }));
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('does not elevate unfinished enrollment or deleted sessions', async () => {
    mocks.where.mockResolvedValue([{ affectedRows: 0 }]);
    const ctx = context('/two-factor/verify-backup-code', { returned: { token: 'session-token-1', user: { id: 'user-1' } } });
    await enforceAccountSecurityBeforeAuth(ctx);
    await recordAccountSecurityAfterAuth(ctx);
    expect(mocks.clear).not.toHaveBeenCalled();
  });
  it.each(['/two-factor/enable', '/two-factor/disable'])('invalidates prior proof after %s', async path => {
    await recordAccountSecurityAfterAuth(context(path, { returned: { status: true } }));
    expect(mocks.set).toHaveBeenCalledWith({ mfaVerifiedAt: null });
    expect(new MySqlDialect().sqlToQuery(mocks.where.mock.calls[0][0]).params).toEqual(['user-1']);
  });
});
