// @vitest-environment node
import express, { type Request as ExpressRequest, type Response as ExpressResponse } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ providerSession: vi.fn(), select: vi.fn(), limit: vi.fn() }));
vi.mock('../../lib/auth/auth.js', () => ({ getAuth: () => ({ api: { getSession: mocks.providerSession } }) }));
vi.mock('../../lib/auth/express-adapter.js', () => ({ toWebRequest: () => new globalThis.Request('https://spellful.com/api/test') }));
vi.mock('../db/client.js', () => ({ db: { select: mocks.select } }));

import { getAuthSession, getAuthSessionStrict } from './auth-session.js';
import { enforceAccountSecurityMiddleware } from './account-security.js';
import securityStatusHandler from '../api/account/security/GET.js';

const authenticated = () => ({
  user: { id: 'member-1', platformRole: 'member', isAdmin: false, twoFactorEnabled: true },
  session: { id: 'session-1', token: 'token-1' },
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.providerSession.mockResolvedValue(authenticated());
  mocks.select.mockReturnValue({ from: () => ({ innerJoin: () => ({ where: () => ({ limit: mocks.limit }) }) }) });
});

describe('strict session verification', () => {
  it('blocks a downstream direct-provider private handler when proof lookup fails', async () => {
    mocks.limit.mockRejectedValue(new Error('Database proof lookup unavailable'));
    const handler = vi.fn(async (_req: ExpressRequest, res: ExpressResponse) => {
      const session = await mocks.providerSession();
      res.json({ privateData: session.user.id });
    });
    const app = express();
    app.use(enforceAccountSecurityMiddleware);
    app.get('/api/private-direct-session', handler);
    const result = await request(app).get('/api/private-direct-session');
    expect(result.status).toBe(503);
    expect(result.body.privateData).toBeUndefined();
    expect(handler).not.toHaveBeenCalled();
    expect(mocks.providerSession).toHaveBeenCalledTimes(1);
  });
  it('blocks a missing/revoked state row after the provider returned a session', async () => {
    mocks.limit.mockResolvedValue([]);
    const handler = vi.fn((_req: ExpressRequest, res: ExpressResponse) => res.json({ reached: true }));
    const app = express();
    app.use(enforceAccountSecurityMiddleware);
    app.get('/api/profile/member', handler);
    expect((await request(app).get('/api/profile/member')).status).toBe(503);
    expect(handler).not.toHaveBeenCalled();
  });
  it('does not mistake a provider outage for an anonymous request', async () => {
    mocks.providerSession.mockRejectedValue(new Error('Provider unavailable'));
    const handler = vi.fn((_req: ExpressRequest, res: ExpressResponse) => res.json({ reached: true }));
    const app = express();
    app.use(enforceAccountSecurityMiddleware);
    app.get('/api/community/posts', handler);
    expect((await request(app).get('/api/community/posts')).status).toBe(503);
    expect(handler).not.toHaveBeenCalled();
  });
  it('preserves an error even if the nullable helper was called first', async () => {
    mocks.limit.mockRejectedValue(new Error('Proof lookup failed'));
    const req = {} as ExpressRequest;
    expect(await getAuthSession(req)).toBeNull();
    await expect(getAuthSessionStrict(req)).rejects.toThrow('Proof lookup failed');
    expect(mocks.providerSession).toHaveBeenCalledTimes(1);
    expect(mocks.limit).toHaveBeenCalledTimes(1);
  });
  it('permits genuine anonymous public access without querying proof', async () => {
    mocks.providerSession.mockResolvedValue(null);
    const app = express();
    app.use(enforceAccountSecurityMiddleware);
    app.get('/api/community/posts', (_req, res) => res.json({ publicPosts: [] }));
    const result = await request(app).get('/api/community/posts');
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ publicPosts: [] });
    expect(mocks.select).not.toHaveBeenCalled();
  });
  it('keeps non-personalized public references independent of auth availability', async () => {
    mocks.providerSession.mockRejectedValue(new Error('Provider unavailable'));
    const app = express();
    app.use(enforceAccountSecurityMiddleware);
    app.get('/api/cosmic-pulse', (_req, res) => res.json({ publicWeather: true }));
    expect((await request(app).get('/api/cosmic-pulse')).status).toBe(200);
    expect(mocks.providerSession).not.toHaveBeenCalled();
  });
  it('reports a security-status outage separately from missing authentication', async () => {
    mocks.limit.mockRejectedValue(new Error('Proof lookup unavailable'));
    const app = express();
    app.use(enforceAccountSecurityMiddleware);
    app.get('/api/account/security', securityStatusHandler);
    expect((await request(app).get('/api/account/security')).status).toBe(503);
    mocks.providerSession.mockResolvedValue(null);
    expect((await request(app).get('/api/account/security')).status).toBe(401);
  });
});
