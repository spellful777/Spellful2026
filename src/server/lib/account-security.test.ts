// @vitest-environment node
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { bindAccountSecurityState, makeAccountSecurityState } from './account-security-policy.js';
const mocks = vi.hoisted(() => ({ authSession: vi.fn(), select: vi.fn(), where: vi.fn(), limit: vi.fn() }));
vi.mock('./auth-session.js', () => ({ getAuthSession: mocks.authSession, getAuthSessionStrict: mocks.authSession }));
vi.mock('../db/client.js', () => ({ db: { select: mocks.select } }));
import { enforceAccountSecurityMiddleware, readAccountSecurityState } from './account-security.js';
import { hasRole } from './require-role.js';
import securityStatusHandler from '../api/account/security/GET.js';

const now = new Date();
function session(overrides: Partial<Parameters<typeof makeAccountSecurityState>[0]> = {}) {
  const s = { user: { id: 'user-1', platformRole: 'member', isAdmin: false }, session: { id: 'session-1', token: 'token-1' } };
  const state = makeAccountSecurityState({ userId: s.user.id, sessionId: s.session.id, hasPassword: true, ...overrides });
  s.user.platformRole = state.platformRole;
  s.user.isAdmin = state.isAdmin;
  bindAccountSecurityState(s, state);
  return s;
}
function app() {
  const instance = express();
  instance.use(enforceAccountSecurityMiddleware);
  instance.get('/api/account/security', securityStatusHandler);
  instance.all('/{*rest}', (_req, res) => res.json({ reachedHandler: true }));
  return instance;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.authSession.mockResolvedValue(null);
  mocks.where.mockReturnValue({ limit: mocks.limit });
  mocks.select.mockReturnValue({ from: () => ({ innerJoin: () => ({ where: mocks.where }) }) });
});

describe('API security enforcement', () => {
  it('prevents an unenrolled owner from reaching a staff handler', async () => {
    mocks.authSession.mockResolvedValue(session({ platformRole: 'owner' }));
    const result = await request(app()).patch('/api/admin/roles');
    expect(result.status).toBe(403);
    expect(result.body.code).toBe('MFA_ENROLLMENT_REQUIRED');
    expect(result.body.reachedHandler).toBeUndefined();
  });
  it('blocks password-only/OAuth staff sessions until verification', async () => {
    mocks.authSession.mockResolvedValue(session({ platformRole: 'admin', twoFactorEnabled: true }));
    expect((await request(app()).get('/api/admin/dashboard')).body.code).toBe('MFA_VERIFICATION_REQUIRED');
    expect((await request(app()).get('/API/ADMIN/dashboard')).body.code).toBe('MFA_VERIFICATION_REQUIRED');
  });
  it('permits staff APIs for a verified enrolled staff session', async () => {
    mocks.authSession.mockResolvedValue(session({ platformRole: 'moderator', twoFactorEnabled: true, mfaVerifiedAt: now }));
    expect((await request(app()).get('/api/admin/moderator/queue')).body.reachedHandler).toBe(true);
  });
  it('protects staff actions outside /api/admin', async () => {
    mocks.authSession.mockResolvedValue(session({ platformRole: 'member', isAdmin: true }));
    expect((await request(app()).post('/api/community/help/faq')).body.code).toBe('MFA_ENROLLMENT_REQUIRED');
    expect((await request(app()).post('/api/moments/run')).body.code).toBe('MFA_ENROLLMENT_REQUIRED');
  });
  it('rejects anonymous and ordinary-member staff requests', async () => {
    expect((await request(app()).get('/api/admin/dashboard')).status).toBe(401);
    mocks.authSession.mockResolvedValue(session());
    expect((await request(app()).get('/api/admin/dashboard')).status).toBe(403);
  });
  it('protects private reads and writes including personalized public feeds', async () => {
    mocks.authSession.mockResolvedValue(session({ twoFactorEnabled: true }));
    expect((await request(app()).get('/api/conversations')).body.code).toBe('MFA_VERIFICATION_REQUIRED');
    expect((await request(app()).post('/api/community/posts')).body.code).toBe('MFA_VERIFICATION_REQUIRED');
    expect((await request(app()).get('/api/community/posts')).body.code).toBe('MFA_VERIFICATION_REQUIRED');
    expect((await request(app()).get('/api/profile/friend')).body.code).toBe('MFA_VERIFICATION_REQUIRED');
  });
  it('preserves public reference browsing and optional member MFA', async () => {
    mocks.authSession.mockResolvedValue(session({ twoFactorEnabled: true }));
    expect((await request(app()).get('/api/cosmic-pulse')).body.reachedHandler).toBe(true);
    expect(mocks.authSession).not.toHaveBeenCalled();
    mocks.authSession.mockResolvedValue(session());
    expect((await request(app()).get('/api/conversations')).body.reachedHandler).toBe(true);
  });
  it('does not block recovery or session revocation', async () => {
    mocks.authSession.mockResolvedValue(session({ platformRole: 'owner', passwordResetRequired: true, twoFactorEnabled: true }));
    expect((await request(app()).post('/api/account/password')).body.reachedHandler).toBe(true);
    expect((await request(app()).delete('/api/account/sessions/other-session')).body.reachedHandler).toBe(true);
    expect((await request(app()).post('/api/auth/two-factor/verify-totp')).body.reachedHandler).toBe(true);
    expect((await request(app()).post('/api/auth/email-otp/reset-password')).body.reachedHandler).toBe(true);
    expect((await request(app()).get('/api/conversations')).body.code).toBe('PASSWORD_RESET_REQUIRED');
  });
  it('fails closed when an authenticated session lacks trustworthy state', async () => {
    mocks.authSession.mockResolvedValue({ user: { id: 'user-1', isAdmin: true, twoFactorEnabled: true }, session: { id: 'session-1' } });
    const result = await request(app()).get('/api/admin/dashboard');
    expect(result.status).toBe(503);
    expect(result.body.reachedHandler).toBeUndefined();
  });
  it('returns private status without identifiers, secrets or tokens', async () => {
    mocks.authSession.mockResolvedValue(session({ platformRole: 'owner', hasPassword: false }));
    const result = await request(app()).get('/api/account/security');
    expect(result.status).toBe(200);
    expect(result.headers['cache-control']).toBe('private, no-store');
    expect(result.body).toEqual({ hasPassword: false, twoFactorEnabled: false, privileged: true, requiresTwoFactor: true, mfaVerified: false, requiresMfaVerification: false, stepUpRequired: false, passwordResetRequired: false });
    expect(result.body.sessionId).toBeUndefined();
    expect(result.body.token).toBeUndefined();
  });
});

describe('fresh database authorization and RBAC', () => {
  it('requires the exact session/user/token and an unexpired database row', async () => {
    mocks.limit.mockResolvedValue([{ userId: 'user-1', sessionId: 'session-1', platformRole: 'owner', isAdmin: false, twoFactorEnabled: true, mfaVerifiedAt: now, hasPassword: 1, passwordResetRequired: false }]);
    const state = await readAccountSecurityState(session());
    expect(state?.privileged).toBe(true);
    expect(state?.mfaVerified).toBe(true);
    const statement = new MySqlDialect().sqlToQuery(mocks.where.mock.calls[0][0]);
    expect(statement.params).toEqual(expect.arrayContaining(['session-1', 'token-1', 'user-1']));
    expect(statement.sql).toContain('expires_at');
    mocks.limit.mockResolvedValue([]);
    expect(await readAccountSecurityState(session())).toBeNull();
  });
  it('observes role demotion and enrollment removal for an unchanged cookie', async () => {
    const cookie = session({ platformRole: 'owner', twoFactorEnabled: true, mfaVerifiedAt: now });
    mocks.limit.mockResolvedValue([{ userId: 'user-1', sessionId: 'session-1', platformRole: 'member', isAdmin: false, twoFactorEnabled: false, mfaVerifiedAt: now, hasPassword: 0, passwordResetRequired: false }]);
    const state = await readAccountSecurityState(cookie);
    expect(state?.privileged).toBe(false);
    expect(state?.mfaVerified).toBe(false);
    expect(state?.hasPassword).toBe(false);
  });
  it('never trusts raw isAdmin or twoFactorEnabled payloads as MFA evidence', () => {
    expect(hasRole({ user: { platformRole: 'owner', twoFactorEnabled: true } }, 'admin')).toBe(false);
    expect(hasRole({ user: { platformRole: 'member', isAdmin: true, twoFactorEnabled: true } }, 'admin')).toBe(false);
    expect(hasRole(session({ platformRole: 'admin', twoFactorEnabled: true, mfaVerifiedAt: now }), 'admin')).toBe(true);
    expect(hasRole(session({ platformRole: 'moderator', twoFactorEnabled: true, mfaVerifiedAt: now }), 'admin')).toBe(false);
  });
  it('uses bound DB roles and rejects compromise flags', () => {
    const regular = session({ twoFactorEnabled: true, mfaVerifiedAt: now });
    regular.user.platformRole = 'owner';
    expect(hasRole(regular, 'owner')).toBe(false);
    expect(hasRole(session({ platformRole: 'owner', twoFactorEnabled: true, mfaVerifiedAt: now, passwordResetRequired: true }), 'owner')).toBe(false);
  });
});
