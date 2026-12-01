// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MySqlDialect } from 'drizzle-orm/mysql-core';

const mocks = vi.hoisted(() => ({
  allowed: vi.fn(), common: vi.fn(), compromised: vi.fn(), consume: vi.fn(), clear: vi.fn(),
  update: vi.fn(), set: vi.fn(), where: vi.fn(),
}));
vi.mock('./password-security', () => ({ assertNewPasswordAllowed: mocks.allowed, isCommonPassword: mocks.common, isCompromisedPassword: mocks.compromised }));
vi.mock('./auth-attempts', async importOriginal => ({
  ...await importOriginal<typeof import('./auth-attempts')>(), consumeAuthAttempt: mocks.consume, clearAuthAttempts: mocks.clear,
}));
vi.mock('@/server/db/client', () => ({ db: { update: mocks.update } }));
import { checkVerifiedSignInPassword, completeVerifiedPasswordReset, enforceCredentialSecurityBeforeAuth } from './credential-security';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.allowed.mockResolvedValue(undefined);
  mocks.common.mockReturnValue(false);
  mocks.compromised.mockResolvedValue(false);
  mocks.consume.mockResolvedValue(true);
  mocks.clear.mockResolvedValue(undefined);
  mocks.update.mockReturnValue({ set: mocks.set });
  mocks.set.mockReturnValue({ where: mocks.where });
  mocks.where.mockResolvedValue([{ affectedRows: 1 }]);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('credential write-path coverage', () => {
  it.each([
    '/sign-up/email', '/change-password', '/reset-password', '/set-password', '/email-otp/reset-password',
    '/phone-number/reset-password', '/admin/create-user', '/admin/set-user-password',
  ])('screens new credentials at %s', async path => {
    await enforceCredentialSecurityBeforeAuth({ path, body: { password: 'new screened password' } });
    expect(mocks.allowed).toHaveBeenCalledWith('new screened password');
  });
  it('checks newPassword instead of any old password field', async () => {
    await enforceCredentialSecurityBeforeAuth({ path: '/change-password', body: { password: 'old value', newPassword: 'new value' } });
    expect(mocks.allowed).toHaveBeenCalledWith('new value');
  });
  it('refuses writes if the screen fails', async () => {
    const failure = new Error('Password check unavailable');
    mocks.allowed.mockRejectedValue(failure);
    await expect(enforceCredentialSecurityBeforeAuth({ path: '/reset-password', body: { newPassword: 'candidate' } })).rejects.toBe(failure);
  });
  it('forces other sessions to be revoked even when the caller requests otherwise', async () => {
    const body = { newPassword: 'new screened password', currentPassword: 'old value', revokeOtherSessions: false };
    await enforceCredentialSecurityBeforeAuth({ path: '/change-password', body });
    expect(body.revokeOtherSessions).toBe(true);
  });
  it('does not apply the new-password format or flag compromise before a login is verified', async () => {
    mocks.allowed.mockRejectedValue(new Error('New policy rejects short strings'));
    mocks.compromised.mockResolvedValue(true);
    await expect(enforceCredentialSecurityBeforeAuth({ path: '/sign-in/email', body: { email: 'member@example.test', password: 'old-short' } })).resolves.toBeUndefined();
    expect(mocks.allowed).not.toHaveBeenCalled();
    expect(mocks.compromised).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe('persistent per-account rate limits', () => {
  it('normalizes account identifiers and limits password attempts independently of IP', async () => {
    mocks.consume.mockResolvedValue(false);
    await expect(enforceCredentialSecurityBeforeAuth({ path: '/sign-in/email', body: { email: ' Member@Example.Test ', password: 'guess' } })).rejects.toMatchObject({ statusCode: 429, body: { code: 'TOO_MANY_LOGIN_ATTEMPTS' } });
    expect(mocks.consume).toHaveBeenCalledWith('credential:member@example.test', 10, 900);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it.each(['/email-otp/send-verification-otp', '/email-otp/request-password-reset', '/forget-password/email-otp', '/request-password-reset'])('limits email sends via %s', async path => {
    mocks.consume.mockResolvedValue(false);
    await expect(enforceCredentialSecurityBeforeAuth({ path, body: { email: 'Member@Example.Test' } })).rejects.toMatchObject({ statusCode: 429, body: { code: 'TOO_MANY_CODE_REQUESTS' } });
    expect(mocks.consume).toHaveBeenCalledWith('email-code-send:member@example.test', 5, 600);
  });
  it.each(['/sign-in/email-otp', '/email-otp/verify-email', '/email-otp/check-verification-otp', '/email-otp/reset-password'])('shares a code verification budget at %s', async path => {
    mocks.consume.mockResolvedValue(false);
    await expect(enforceCredentialSecurityBeforeAuth({ path, body: { email: 'Member@Example.Test', password: 'candidate' } })).rejects.toMatchObject({ statusCode: 429, body: { code: 'TOO_MANY_CODE_ATTEMPTS' } });
    expect(mocks.consume).toHaveBeenCalledWith('email-code-verify:member@example.test', 10, 600);
    expect(mocks.allowed).not.toHaveBeenCalled();
  });
});

describe('verified credential outcomes', () => {
  it('flags only the verified account when its password is confirmed compromised', async () => {
    mocks.compromised.mockResolvedValue(true);
    await checkVerifiedSignInPassword('verified-user', 'old-password', ' Member@Example.Test ');
    expect(mocks.set).toHaveBeenCalledWith({ passwordResetRequired: true });
    expect(new MySqlDialect().sqlToQuery(mocks.where.mock.calls[0][0]).params).toEqual(['verified-user']);
    expect(mocks.clear).toHaveBeenCalledWith('credential:member@example.test');
  });
  it('flags a common password without sending it to the external lookup', async () => {
    mocks.common.mockReturnValue(true);
    await checkVerifiedSignInPassword('verified-user', 'passwordpassword');
    expect(mocks.set).toHaveBeenCalledWith({ passwordResetRequired: true });
    expect(mocks.compromised).not.toHaveBeenCalled();
  });
  it('does not flag an uncompromised existing password just because it is short', async () => {
    await checkVerifiedSignInPassword('verified-user', 'old-short', 'member@example.test');
    expect(mocks.allowed).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.clear).toHaveBeenCalledWith('credential:member@example.test');
  });
  it('does not mistake lookup failure for evidence of compromise', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.compromised.mockRejectedValue(new Error('Lookup unavailable'));
    await expect(checkVerifiedSignInPassword('verified-user', 'existing-password', 'member@example.test')).resolves.toBeUndefined();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.clear).toHaveBeenCalledWith('credential:member@example.test');
    expect(JSON.stringify(log.mock.calls)).not.toContain('existing-password');
  });
  it('clears the compromise flag and login/code budgets after verified recovery', async () => {
    await completeVerifiedPasswordReset('recovered-user', ' Member@Example.Test ');
    expect(mocks.set).toHaveBeenCalledWith({ passwordResetRequired: false });
    expect(new MySqlDialect().sqlToQuery(mocks.where.mock.calls[0][0]).params).toEqual(['recovered-user']);
    expect(mocks.clear.mock.calls).toEqual([['credential:member@example.test'], ['email-code-verify:member@example.test']]);
  });
  it('does not claim recovery succeeded or clear budgets when flag persistence fails', async () => {
    mocks.where.mockRejectedValue(new Error('Database unavailable'));
    await expect(completeVerifiedPasswordReset('recovered-user', 'member@example.test')).rejects.toThrow('Database unavailable');
    expect(mocks.clear).not.toHaveBeenCalled();
  });
});
