// @vitest-environment node
import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import express from 'express';
import request from 'supertest';
import { URI } from 'otpauth';

// This opt-in suite runs the actual application auth configuration and MySQL
// adapter. It must only be enabled by the isolated synthetic database runner.
const mail = vi.hoisted(() => ({ messages: [] as Array<{ to: string; subject: string; text?: string }> }));
vi.mock('./send-email.js', () => ({ sendEmail: vi.fn(async (message: { to: string; subject: string; text?: string }) => { mail.messages.push(message); return { success: true }; }) }));
vi.mock('./welcome-email.js', () => ({ sendWelcomeEmail: vi.fn() }));
vi.mock('./spellbot-signup.js', () => ({ welcomeSpellbotMember: vi.fn() }));

const BASE = 'https://spellful.com';
const PASSWORD = 'synthetic silver orchard 730491';
const NEW_PASSWORD = 'synthetic coral meadow 941703';
type CookieJar = Map<string, string>;
const cookieHeader = (jar: CookieJar) => [...jar].map(([key, value]) => `${key}=${value}`).join('; ');
function saveCookies(jar: CookieJar, cookies: string[]) {
  for (const cookie of cookies) {
    const first = cookie.split(';')[0];
    const equals = first.indexOf('=');
    const name = first.slice(0, equals);
    const value = first.slice(equals + 1);
    if (!value || /max-age=0(?:;|$)/i.test(cookie)) jar.delete(name);
    else jar.set(name, value);
  }
}

describe.runIf(process.env.SPELLFUL_SECURITY_TEST_DB === '1')('account security with the actual MySQL adapter', () => {
  let auth: ReturnType<typeof import('@/lib/auth/auth')['getAuth']>;
  let db: typeof import('../db/client')['db'];
  let tables: typeof import('../db/schema');
  let closeConnection: typeof import('../db/client')['closeConnection'];
  let app: express.Express;
  let nextIP = 0;
  const compromisedDigests = new Set<string>();
  let screeningUnavailable = false;

  async function call(jar: CookieJar, path: string, body?: object) {
    const response = await auth.handler(new Request(`${BASE}/api/auth${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { origin: BASE, 'content-type': 'application/json', cookie: cookieHeader(jar),
        'x-spellful-client-ip': `198.51.${Math.floor(++nextIP / 250)}.${nextIP % 250 + 1}` },
      body: body ? JSON.stringify(body) : undefined,
    }));
    saveCookies(jar, response.headers.getSetCookie());
    const raw = await response.text();
    const data = raw && response.headers.get('content-type')?.includes('application/json')
      ? JSON.parse(raw) as Record<string, any> | null : null;
    return { status: response.status, data, raw };
  }
  async function current(jar: CookieJar) { return (await call(jar, '/get-session')).data; }
  async function member() {
    const email = `security-fixture-${randomUUID()}@example.test`;
    const result = await call(new Map(), '/sign-up/email', { email, password: PASSWORD, name: 'Synthetic security fixture' });
    expect(result.status).toBe(200);
    const id = result.data!.user.id as string;
    // Email delivery is mocked, and only this fixture account is verified here.
    await db.update(tables.user).set({ emailVerified: true }).where(eq(tables.user.id, id));
    return { id, email };
  }
  async function signIn(email: string, password = PASSWORD) {
    const jar: CookieJar = new Map();
    const result = await call(jar, '/sign-in/email', { email, password });
    expect(result.status).toBe(200);
    return jar;
  }
  const api = (jar: CookieJar, path: string) => request(app).get(path).set('Host', 'spellful.com')
    .set('Origin', BASE).set('X-Forwarded-Proto', 'https').set('Cookie', cookieHeader(jar));

  beforeAll(async () => {
    const { getDatabaseCredentials } = await import('../db/config');
    const config = getDatabaseCredentials();
    // Refuse to run against a hosted database, even with an accidental opt-in.
    if (config.host !== '127.0.0.1' || config.database !== 'spellful_security_qa') {
      throw new Error('Security integration requires the isolated synthetic database.');
    }
    ({ db, closeConnection } = await import('../db/client'));
    tables = await import('../db/schema');
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      const prefix = /^https:\/\/api\.pwnedpasswords\.com\/range\/([A-F0-9]{5})$/.exec(url)?.[1];
      if (!prefix) throw new Error('Unexpected outbound request in isolated security test');
      if (screeningUnavailable) throw new Error('Synthetic screening outage');
      const lines = [...compromisedDigests].filter(hash => hash.startsWith(prefix)).map(hash => `${hash.slice(5)}:12`);
      return new Response([...lines, `${'0'.repeat(35)}:0`].join('\r\n'));
    }));
    auth = (await import('@/lib/auth/auth')).getAuth();
    const { requireTrustedApiRequest } = await import('./request-security');
    const { enforceAccountSecurityMiddleware } = await import('./account-security');
    const { getAuthSessionStrict } = await import('./auth-session');
    const security = (await import('../api/account/security/GET')).default;
    const password = (await import('../api/account/password/POST')).default;
    app = express();
    app.set('trust proxy', 1);
    app.use('/api', requireTrustedApiRequest);
    app.use(express.json());
    app.use('/api', enforceAccountSecurityMiddleware);
    app.get('/api/account/security', security);
    app.post('/api/account/password', password);
    app.get('/api/security-fixture/private', async (req, res) => {
      const session = await getAuthSessionStrict(req);
      res.status(session ? 200 : 401).json({ authenticated: Boolean(session) });
    });
    app.get('/api/admin/security-fixture', (_req, res) => { res.json({ protected: true }); });
  });

  beforeEach(async () => {
    compromisedDigests.clear();
    screeningUnavailable = false;
    mail.messages.length = 0;
    await db.execute(sql`DELETE FROM auth_attempts`);
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    if (closeConnection) await closeConnection();
  });

  it('rejects unsafe new credentials before storing an account and fails closed during a screening outage', async () => {
    const email = `blocked-fixture-${randomUUID()}@example.test`;
    const short = await call(new Map(), '/sign-up/email', { email, password: 'short password', name: 'Fixture' });
    expect(short.status).toBe(400);
    expect(short.data?.code).toBe('INVALID_PASSWORD');
    screeningUnavailable = true;
    const unavailable = await call(new Map(), '/sign-up/email', { email, password: PASSWORD, name: 'Fixture' });
    expect(unavailable.status).toBe(503);
    expect(unavailable.data?.code).toBe('PASSWORD_CHECK_UNAVAILABLE');
    expect(await db.select({ id: tables.user.id }).from(tables.user).where(eq(tables.user.email, email))).toHaveLength(0);
  });

  it('persists the per-account attempt limit across different client addresses without storing the email', async () => {
    const user = await member();
    for (let i = 0; i < 10; i++) {
      const failed = await call(new Map(), '/sign-in/email', { email: user.email, password: 'incorrect credential' });
      expect(failed.status).toBe(401);
    }
    const blocked = await call(new Map(), '/sign-in/email', { email: user.email, password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.data?.code).toBe('TOO_MANY_LOGIN_ATTEMPTS');
    const { authAttemptKey, credentialAttemptBucket } = await import('./auth-attempts');
    const key = authAttemptKey(credentialAttemptBucket(user.email));
    const [rows] = await db.execute(sql`SELECT bucket_key, attempts FROM auth_attempts WHERE bucket_key = ${key}`);
    expect(rows).toEqual([expect.objectContaining({ bucket_key: expect.stringMatching(/^[a-f0-9]{64}$/), attempts: 11 })]);
    expect(JSON.stringify(rows)).not.toContain(user.email);
  }, 30_000);

  it('keeps provider-handled internal failures out of responses and application logs', async () => {
    const context = await auth.$context;
    const sentinel = 'synthetic-private-database-detail@example.test';
    const findUser = vi.spyOn(context.internalAdapter, 'findUserByEmail').mockRejectedValueOnce(new Error(sentinel));
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warningLog = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const result = await call(new Map(), '/sign-in/email', { email: `failure-${randomUUID()}@example.test`, password: PASSWORD });
      expect(result.status).toBe(500);
      expect(result.raw).not.toContain(sentinel);
      expect(errorLog).toHaveBeenCalled();
      expect(JSON.stringify([...errorLog.mock.calls, ...warningLog.mock.calls])).not.toContain(sentinel);
    } finally {
      findUser.mockRestore();
      errorLog.mockRestore();
      warningLog.mockRestore();
    }
  });

  it('forces session revocation even when the direct auth client requests otherwise', async () => {
    const user = await member();
    const primary = await signIn(user.email);
    const other = await signIn(user.email);
    const originalSession = (await current(primary))!.session.id;
    const changed = await call(primary, '/change-password', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, revokeOtherSessions: false });
    expect(changed.status).toBe(200);
    expect((await current(primary))!.session.id).not.toBe(originalSession);
    expect(await current(other)).toBeNull();
    expect(await db.select({ id: tables.session.id }).from(tables.session).where(eq(tables.session.userId, user.id))).toHaveLength(1);
  }, 20_000);

  it('forwards rotation cookies through the account endpoint without returning a session token', async () => {
    const user = await member();
    const primary = await signIn(user.email);
    const other = await signIn(user.email);
    const changed = await request(app).post('/api/account/password').set('Host', 'spellful.com')
      .set('Origin', BASE).set('X-Forwarded-Proto', 'https').set('Cookie', cookieHeader(primary))
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect(changed.status).toBe(200);
    expect(changed.body).toEqual({ ok: true });
    expect(changed.headers['cache-control']).toContain('no-store');
    saveCookies(primary, changed.headers['set-cookie'] as unknown as string[]);
    expect(await current(primary)).not.toBeNull();
    expect(await current(other)).toBeNull();
  }, 20_000);

  it('persists authenticator proof on the rotated session and protects staff and older sessions', async () => {
    const user = await member();
    const primary = await signIn(user.email);
    const older = await signIn(user.email);
    await db.update(tables.user).set({ platformRole: 'owner' }).where(eq(tables.user.id, user.id));
    expect((await api(primary, '/api/admin/security-fixture')).body.code).toBe('MFA_ENROLLMENT_REQUIRED');
    const enabled = await call(primary, '/two-factor/enable', { password: PASSWORD, method: 'totp' });
    expect(enabled.status).toBe(200);
    const authenticator = URI.parse(enabled.data!.totpURI);
    expect((await call(primary, '/two-factor/verify-totp', { code: authenticator.generate() })).status).toBe(200);
    const status = await api(primary, '/api/account/security');
    expect(status.status).toBe(200);
    expect(status.body).toMatchObject({ twoFactorEnabled: true, mfaVerified: true, privileged: true, stepUpRequired: false });
    expect((await api(primary, '/api/admin/security-fixture')).status).toBe(200);
    expect((await api(older, '/api/security-fixture/private')).body.code).toBe('MFA_VERIFICATION_REQUIRED');
    expect((await call(primary, '/two-factor/disable', { password: PASSWORD })).status).toBe(403);
    expect((await call(older, '/two-factor/verify-backup-code', { code: enabled.data!.backupCodes[0] })).status).toBe(200);
    expect((await api(older, '/api/security-fixture/private')).status).toBe(200);
    const sessions = await db.select({ proof: tables.session.mfaVerifiedAt }).from(tables.session).where(eq(tables.session.userId, user.id));
    expect(sessions).toHaveLength(2);
    expect(sessions.every(row => row.proof instanceof Date)).toBe(true);
  }, 30_000);

  it('requires verified email recovery for an exposed password, revokes all sessions, and preserves MFA', async () => {
    const user = await member();
    const original = await signIn(user.email);
    const enabled = await call(original, '/two-factor/enable', { password: PASSWORD, method: 'totp' });
    const authenticator = URI.parse(enabled.data!.totpURI);
    await call(original, '/two-factor/verify-totp', { code: authenticator.generate() });
    compromisedDigests.add(createHash('sha1').update(PASSWORD).digest('hex').toUpperCase());
    const exposed = await signIn(user.email);
    expect((await call(exposed, '/two-factor/verify-totp', { code: authenticator.generate() })).status).toBe(200);
    expect((await api(exposed, '/api/account/security')).body.passwordResetRequired).toBe(true);
    expect((await api(exposed, '/api/security-fixture/private')).body.code).toBe('PASSWORD_RESET_REQUIRED');
    expect((await call(exposed, '/change-password', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD })).data?.code).toBe('PASSWORD_RESET_REQUIRED');
    expect((await call(exposed, '/two-factor/disable', { password: PASSWORD })).data?.code).toBe('PASSWORD_RESET_REQUIRED');

    expect((await call(new Map(), '/email-otp/request-password-reset', { email: user.email })).status).toBe(200);
    const resetEmail = [...mail.messages].reverse().find(message => message.to === user.email && message.subject.includes('Reset'));
    const otp = resetEmail?.text?.match(/\b\d{6}\b/)?.[0];
    expect(otp).toMatch(/^\d{6}$/);
    // New-password validation does not consume a correct recovery code.
    expect((await call(new Map(), '/email-otp/reset-password', { email: user.email, otp, password: 'too short' })).status).toBe(400);
    const reset = await call(new Map(), '/email-otp/reset-password', { email: user.email, otp, password: NEW_PASSWORD });
    expect(reset.status).toBe(200);
    expect(await current(original)).toBeNull();
    expect(await current(exposed)).toBeNull();
    const [recovered] = await db.select({ flagged: tables.user.passwordResetRequired, enabled: tables.user.twoFactorEnabled })
      .from(tables.user).where(eq(tables.user.id, user.id));
    expect(recovered).toEqual({ flagged: false, enabled: true });
    expect((await call(new Map(), '/email-otp/reset-password', { email: user.email, otp, password: NEW_PASSWORD })).status).toBe(400);
    expect((await call(new Map(), '/sign-in/email', { email: user.email, password: PASSWORD })).status).toBe(401);
    const recoveredJar = await signIn(user.email, NEW_PASSWORD);
    expect(await current(recoveredJar)).toBeNull();
    expect((await call(recoveredJar, '/two-factor/verify-totp', { code: authenticator.generate() })).status).toBe(200);
    expect((await api(recoveredJar, '/api/security-fixture/private')).status).toBe(200);
  }, 40_000);
});
