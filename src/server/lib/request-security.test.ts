// @vitest-environment node
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getTrustedAuthOrigins, isTrustedRequestOrigin, requireJsonAuthRequest, requireTrustedApiRequest } from './request-security';

function app() {
  const server = express();
  server.use('/api', requireTrustedApiRequest);
  server.use('/api/auth', requireJsonAuthRequest);
  server.use(express.json());
  server.use(express.urlencoded({ extended: false }));
  server.use((_req, res) => { res.json({ ok: true }); });
  return server;
}

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('BETTER_AUTH_URL', 'https://spellful.com');
  vi.stubEnv('SPELLFUL_TRUSTED_ORIGINS', '');
});
afterEach(() => { vi.unstubAllEnvs(); });

describe('API request origins', () => {
  it.each([
    'https://spellful.com',
    'https://www.spellful.com',
    'https://avh0nx8j7l.c39.airoapp.ai',
    'https://avh0nx8j7l.preview.c39.airoapp.ai',
  ])('accepts the application origin %s', async (origin) => {
    const response = await request(app()).post('/api/account/password').set('Origin', origin).send({});
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.headers.vary).toContain('Cookie');
  });

  it.each([
    'https://someone-else.c39.airoapp.ai',
    'https://someone-else.preview.c39.airoapp.ai',
    'https://spellful.com.attacker.invalid',
    'http://spellful.com',
    'https://spellful.com:8443',
    'null',
    'http://localhost:5173',
    'https://spellful.com/path',
  ])('rejects untrusted origins without reflecting %s into auth trust', async (origin) => {
    const response = await request(app()).post('/api/account/password').set('Origin', origin).send({});
    expect(response.status).toBe(403);
    expect(getTrustedAuthOrigins(new Request('https://spellful.com/api/auth/sign-in/email', {
      headers: { origin },
    }))).not.toContain(origin);
  });

  it('uses explicit configured HTTPS origins and permits local origins only in development', () => {
    const production = {
      NODE_ENV: 'production',
      BETTER_AUTH_URL: 'https://auth.spellful.com/api/auth',
      SPELLFUL_TRUSTED_ORIGINS: 'https://partner.spellful.com,https://*.airoapp.ai,http://localhost:5173',
    };
    expect(isTrustedRequestOrigin('https://auth.spellful.com', production)).toBe(true);
    expect(isTrustedRequestOrigin('https://partner.spellful.com', production)).toBe(true);
    expect(isTrustedRequestOrigin('https://outsider.airoapp.ai', production)).toBe(false);
    expect(isTrustedRequestOrigin('http://localhost:5173', production)).toBe(false);
    expect(isTrustedRequestOrigin('http://localhost:5173', { NODE_ENV: 'development' })).toBe(true);
    expect(getTrustedAuthOrigins(new Request('http://localhost:5173/api/auth/get-session', {
      headers: { origin: 'http://localhost:5173' },
    }), { NODE_ENV: 'development' })).toContain('http://localhost:5173');
  });

  it.each([undefined, 'test'])('does not enable local-origin trust when NODE_ENV is %s', environment => {
    const env = {
      NODE_ENV: environment,
      BETTER_AUTH_URL: 'http://localhost:5173',
      SPELLFUL_TRUSTED_ORIGINS: 'https://localhost,http://127.0.0.1:3000',
    };
    for (const origin of ['http://localhost:5173', 'https://localhost', 'http://127.0.0.1:3000', 'https://[::1]']) {
      expect(isTrustedRequestOrigin(origin, env)).toBe(false);
      expect(getTrustedAuthOrigins(new Request('https://spellful.com/api/auth/get-session', {
        headers: { origin },
      }), env)).not.toContain(origin);
    }
    expect(isTrustedRequestOrigin('https://spellful.com', env)).toBe(true);
  });

  it('requires trustworthy browser metadata on cookie-authenticated changes', async () => {
    expect((await request(app()).post('/api/account/delete').set('Cookie', 'session=fixture').send({})).status).toBe(403);
    expect((await request(app()).post('/api/account/delete').set('Cookie', 'session=fixture')
      .set('Sec-Fetch-Site', 'same-site').send({})).status).toBe(403);
    expect((await request(app()).post('/api/account/delete').set('Cookie', 'session=fixture')
      .set('Referer', 'https://spellful.com/account').send({})).status).toBe(200);
  });

  it('preserves native uploads while keeping auth origins restricted to HTTPS', async () => {
    expect((await request(app()).post('/api/account/avatar').set('Origin', 'capacitor://localhost').send({})).status).toBe(200);
    expect((await request(app()).post('/api/auth/sign-in/email').set('Origin', 'capacitor://localhost').send({})).status).toBe(403);
  });

  it('rejects form-encoded auth requests even from an allowed origin', async () => {
    const response = await request(app()).post('/api/auth/sign-in/email')
      .set('Origin', 'https://spellful.com').type('form').send({ email: 'qa@example.invalid', password: 'fixture' });
    expect(response.status).toBe(415);
  });

  it('preserves the exact provider callback and signed webhook routes', async () => {
    expect((await request(app()).post('/api/auth/callback/apple').set('Origin', 'https://appleid.apple.com')
      .type('form').send({ code: 'fixture', state: 'fixture' })).status).toBe(200);
    expect((await request(app()).post('/api/plus/apple-notify').set('Origin', 'https://appleid.apple.com')
      .send({ signedPayload: 'fixture' })).status).toBe(200);
    expect((await request(app()).post('/api/auth/callback/attacker').set('Origin', 'https://attacker.invalid')
      .type('form').send({ code: 'fixture' })).status).toBe(403);
  });
});
