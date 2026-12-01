// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { betterAuth } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { twoFactor } from 'better-auth/plugins';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { URI } from 'otpauth';

// Native HTTP handlers, cookies and cryptographic verification are real. Only
// this application's MySQL proof column is represented by a fixture store.
const fixture = vi.hoisted(() => ({
  data: {} as Record<string, Array<Record<string, unknown>>>, proofs: new Map<string, Date>(),
  consume: vi.fn(), clear: vi.fn(), select: vi.fn(), update: vi.fn(),
}));
vi.mock('../db/client.js', () => ({ db: { select: fixture.select, update: fixture.update } }));
vi.mock('./auth-attempts.js', () => ({ consumeAuthAttempt: fixture.consume, clearAuthAttempts: fixture.clear }));
import { enforceAccountSecurityBeforeAuth, recordAccountSecurityAfterAuth } from './account-security-auth.js';
import { readAccountSecurityState } from './account-security.js';

const BASE = 'http://localhost:3000';
const PASSWORD = 'MoonlitOrchards!7263';
type CookieJar = Map<string, string>;
function makeAuth() {
  return betterAuth({
    baseURL: BASE,
    secret: 'spellful-isolated-provider-test-secret-82654',
    database: memoryAdapter(fixture.data),
    emailAndPassword: { enabled: true, minPasswordLength: 12 },
    user: { additionalFields: {
      platformRole: { type: 'string', defaultValue: 'member', input: false },
      isAdmin: { type: 'boolean', defaultValue: false, input: false },
    } },
    session: { cookieCache: { enabled: false }, freshAge: 300 },
    plugins: [twoFactor({ issuer: 'Spellful fixture', allowPasswordless: true })],
    rateLimit: { enabled: false },
    hooks: {
      before: createAuthMiddleware(async ctx => enforceAccountSecurityBeforeAuth(ctx)),
      after: createAuthMiddleware(async ctx => recordAccountSecurityAfterAuth(ctx)),
    },
    logger: { disabled: true },
  });
}
function cookieHeader(jar: CookieJar) { return [...jar].map(([key, value]) => `${key}=${value}`).join('; '); }
async function call(auth: ReturnType<typeof makeAuth>, jar: CookieJar, path: string, body?: object) {
  const response = await auth.handler(new Request(`${BASE}/api/auth${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { origin: BASE, 'content-type': 'application/json', cookie: cookieHeader(jar) },
    body: body ? JSON.stringify(body) : undefined,
  }));
  for (const cookie of response.headers.getSetCookie()) {
    const first = cookie.split(';')[0];
    const equals = first.indexOf('=');
    const name = first.slice(0, equals);
    const value = first.slice(equals + 1);
    if (!value || /max-age=0(?:;|$)/i.test(cookie)) jar.delete(name);
    else jar.set(name, value);
  }
  return { status: response.status, data: await response.json() as Record<string, any> };
}
async function current(auth: ReturnType<typeof makeAuth>, jar: CookieJar) {
  const result = await call(auth, jar, '/get-session');
  return result.data as unknown as { user: { id: string }; session: { id: string; token: string } } | null;
}

beforeEach(() => {
  vi.clearAllMocks();
  fixture.data = { user: [], session: [], account: [], verification: [], twoFactor: [] };
  fixture.proofs.clear();
  fixture.consume.mockResolvedValue(true);
  fixture.clear.mockResolvedValue(undefined);
  fixture.select.mockImplementation(() => ({ from: () => ({ innerJoin: () => ({ where: (condition: Parameters<MySqlDialect['sqlToQuery']>[0]) => ({
    limit: async () => {
      const [id, token, userId] = new MySqlDialect().sqlToQuery(condition).params;
      const s = fixture.data.session.find(s => s.id === id && s.token === token && s.userId === userId && new Date(s.expiresAt as string).getTime() > Date.now());
      const u = fixture.data.user.find(u => u.id === userId);
      if (!s || !u) return [];
      return [{ userId: u.id, sessionId: s.id, platformRole: u.platformRole, isAdmin: u.isAdmin,
        twoFactorEnabled: u.twoFactorEnabled, passwordResetRequired: u.passwordResetRequired ?? false,
        mfaVerifiedAt: fixture.proofs.get(String(s.id)) ?? null,
        hasPassword: fixture.data.account.some(a => a.userId === u.id && a.providerId === 'credential' && a.password) ? 1 : 0,
      }];
    },
  }) }) }) }));
  fixture.update.mockImplementation(() => ({ set: (values: { mfaVerifiedAt: Date | null }) => ({ where: async (condition: Parameters<MySqlDialect['sqlToQuery']>[0]) => {
    const args = new MySqlDialect().sqlToQuery(condition).params;
    if (values.mfaVerifiedAt === null) {
      // A real proof is a session column, removed automatically with its row.
      for (const id of fixture.proofs.keys()) if (!fixture.data.session.some(s => s.id === id)) fixture.proofs.delete(id);
      for (const s of fixture.data.session.filter(s => s.userId === args[0])) fixture.proofs.delete(String(s.id));
      return [{ affectedRows: 1 }];
    }
    const [id, userId, token] = args;
    const s = fixture.data.session.find(s => s.id === id && s.userId === userId && s.token === token);
    const u = fixture.data.user.find(u => u.id === userId && u.twoFactorEnabled === true);
    if (!s || !u) return [{ affectedRows: 0 }];
    fixture.proofs.set(String(id), values.mfaVerifiedAt);
    return [{ affectedRows: 1 }];
  } }) }));
});

describe('actual Better Auth provider integration', () => {
  it('tracks enrollment rotation, old sessions, native sign-in and one-use backup codes', async () => {
    const auth = makeAuth();
    const enrollmentJar: CookieJar = new Map();
    const oldJar: CookieJar = new Map();
    expect((await call(auth, enrollmentJar, '/sign-up/email', { email: 'security-fixture@example.test', password: PASSWORD, name: 'Fixture' })).status).toBe(200);
    fixture.data.user[0].platformRole = 'owner';
    expect((await call(auth, oldJar, '/sign-in/email', { email: 'security-fixture@example.test', password: PASSWORD })).status).toBe(200);
    const beforeEnrollment = (await current(auth, enrollmentJar))!;
    const oldSession = (await current(auth, oldJar))!;
    expect((await readAccountSecurityState(oldSession))?.requiresTwoFactor).toBe(true);

    const enabled = await call(auth, enrollmentJar, '/two-factor/enable', { password: PASSWORD });
    expect(enabled.status).toBe(200);
    expect(enabled.data.totpURI).toContain('otpauth://');
    const authenticator = URI.parse(enabled.data.totpURI);
    expect((await call(auth, enrollmentJar, '/two-factor/verify-totp', { code: authenticator.generate() })).status).toBe(200);
    const afterEnrollment = (await current(auth, enrollmentJar))!;
    expect(afterEnrollment.session.id).not.toBe(beforeEnrollment.session.id);
    expect(fixture.proofs.has(afterEnrollment.session.id)).toBe(true);
    expect(fixture.proofs.has(beforeEnrollment.session.id)).toBe(false);
    expect((await readAccountSecurityState(afterEnrollment))?.mfaVerified).toBe(true);
    expect((await readAccountSecurityState(oldSession))?.stepUpRequired).toBe(true);

    expect((await call(auth, oldJar, '/two-factor/verify-totp', { code: 'not-a-code' })).status).toBe(401);
    expect(fixture.proofs.has(oldSession.session.id)).toBe(false);
    expect((await call(auth, oldJar, '/two-factor/verify-totp', { code: authenticator.generate() })).status).toBe(200);
    expect((await readAccountSecurityState(oldSession))?.mfaVerified).toBe(true);

    const nativeJar: CookieJar = new Map();
    const signIn = await call(auth, nativeJar, '/sign-in/email', { email: 'security-fixture@example.test', password: PASSWORD });
    expect(signIn.status).toBe(200);
    expect(signIn.data.twoFactorRedirect).toBe(true);
    expect(await current(auth, nativeJar)).toBeNull();
    expect((await call(auth, nativeJar, '/two-factor/verify-backup-code', { code: enabled.data.backupCodes[0], trustDevice: true })).status).toBe(200);
    const recoveredSession = (await current(auth, nativeJar))!;
    expect((await readAccountSecurityState(recoveredSession))?.mfaVerified).toBe(true);

    const remembered = await call(auth, nativeJar, '/sign-in/email', { email: 'security-fixture@example.test', password: PASSWORD });
    expect(remembered.status).toBe(200);
    expect(remembered.data.twoFactorRedirect).not.toBe(true);
    const rememberedSession = (await current(auth, nativeJar))!;
    expect(rememberedSession.session.id).not.toBe(recoveredSession.session.id);
    expect((await readAccountSecurityState(rememberedSession))?.stepUpRequired).toBe(true);

    const replayJar: CookieJar = new Map();
    await call(auth, replayJar, '/sign-in/email', { email: 'security-fixture@example.test', password: PASSWORD });
    expect((await call(auth, replayJar, '/two-factor/verify-backup-code', { code: enabled.data.backupCodes[0] })).status).toBe(401);
    expect(await current(auth, replayJar)).toBeNull();
    expect(fixture.proofs.size).toBe(3);
  }, 20_000);

  it('enrolls passwordless accounts and refuses staff MFA removal', async () => {
    const auth = makeAuth();
    const jar: CookieJar = new Map();
    await call(auth, jar, '/sign-up/email', { email: 'oauth-fixture@example.test', password: PASSWORD, name: 'Fixture' });
    fixture.data.account.splice(0); // Credential-free session after OAuth callback.
    fixture.data.user[0].platformRole = 'admin';
    expect((await readAccountSecurityState((await current(auth, jar))!))?.hasPassword).toBe(false);
    const enabled = await call(auth, jar, '/two-factor/enable', {});
    expect(enabled.status).toBe(200);
    expect((await call(auth, jar, '/two-factor/verify-totp', { code: URI.parse(enabled.data.totpURI).generate() })).status).toBe(200);
    expect((await readAccountSecurityState((await current(auth, jar))!))?.mfaVerified).toBe(true);
    const disable = await call(auth, jar, '/two-factor/disable', {});
    expect(disable.status).toBe(403);
    expect(disable.data.code).toBe('MFA_REQUIRED_FOR_STAFF');
    expect(fixture.data.user[0].twoFactorEnabled).toBe(true);
  }, 20_000);

  it('invalidates other sessions when a member replaces their authenticator', async () => {
    const auth = makeAuth();
    const primary: CookieJar = new Map();
    const other: CookieJar = new Map();
    await call(auth, primary, '/sign-up/email', { email: 'replace-fixture@example.test', password: PASSWORD, name: 'Fixture' });
    await call(auth, other, '/sign-in/email', { email: 'replace-fixture@example.test', password: PASSWORD });
    const first = await call(auth, primary, '/two-factor/enable', { password: PASSWORD });
    const firstAuthenticator = URI.parse(first.data.totpURI);
    await call(auth, primary, '/two-factor/verify-totp', { code: firstAuthenticator.generate() });
    await call(auth, other, '/two-factor/verify-totp', { code: firstAuthenticator.generate() });
    const otherSession = (await current(auth, other))!;
    expect((await readAccountSecurityState(otherSession))?.mfaVerified).toBe(true);
    expect((await call(auth, primary, '/two-factor/disable', { password: PASSWORD })).status).toBe(200);
    expect(fixture.proofs.size).toBe(0);
    const replacement = await call(auth, primary, '/two-factor/enable', { password: PASSWORD });
    expect(replacement.status).toBe(200);
    expect((await call(auth, primary, '/two-factor/verify-totp', { code: URI.parse(replacement.data.totpURI).generate() })).status).toBe(200);
    expect((await readAccountSecurityState(otherSession))?.stepUpRequired).toBe(true);
    expect((await readAccountSecurityState((await current(auth, primary))!))?.mfaVerified).toBe(true);
  }, 20_000);
});
