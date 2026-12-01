// @vitest-environment node
import express from 'express';
import request from 'supertest';
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  session: vi.fn(), select: vi.fn(), limit: vi.fn(), update: vi.fn(), set: vi.fn(), where: vi.fn(),
  verifyPassword: vi.fn(), signInEmail: vi.fn(), audit: vi.fn(),
}));
vi.mock('@/server/db/client.js', () => ({ db: { select: mocks.select, update: mocks.update } }));
vi.mock('@/server/lib/auth-session.js', () => ({ getAuthSession: mocks.session }));
vi.mock('@/server/lib/require-role.js', () => ({ writeAuditEvent: mocks.audit }));
vi.mock('@/lib/auth/auth.js', () => ({ getAuth: () => ({ api: { verifyPassword: mocks.verifyPassword, signInEmail: mocks.signInEmail } }) }));
import handler from './POST';

function app() {
  const server = express();
  server.use(express.json());
  server.post('/api/account/delete', handler);
  return server;
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ user: { id: 'synthetic-member' } });
  mocks.select.mockReturnValue({ from: () => ({ where: () => ({ limit: mocks.limit }) }) });
  mocks.limit.mockResolvedValue([{ id: 'synthetic-member', deletionRequestedAt: null }]);
  mocks.update.mockReturnValue({ set: mocks.set });
  mocks.set.mockReturnValue({ where: mocks.where });
  mocks.where.mockResolvedValue(undefined);
  mocks.verifyPassword.mockResolvedValue(Response.json({ status: true }));
  mocks.audit.mockResolvedValue(undefined);
});

it('verifies the current session password without creating a sign-in session', async () => {
  const response = await request(app()).post('/api/account/delete').set('Cookie', 'better-auth.session_token=fixture')
    .send({ password: 'unique fixture passphrase' });
  expect(response.status).toBe(200);
  expect(response.body.ok).toBe(true);
  expect(response.headers['cache-control']).toBe('private, no-store');
  expect(mocks.verifyPassword).toHaveBeenCalledWith(expect.objectContaining({
    body: { password: 'unique fixture passphrase' }, asResponse: true,
  }));
  expect(mocks.verifyPassword.mock.calls[0][0].headers.get('cookie')).toBe('better-auth.session_token=fixture');
  expect(mocks.update).toHaveBeenCalledTimes(1);
  expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ actorId: 'synthetic-member', action: 'account.deletion_requested' }));
  expect(mocks.signInEmail).not.toHaveBeenCalled();
});

it('makes no deletion or audit writes and no sign-in attempt for a wrong password', async () => {
  mocks.verifyPassword.mockResolvedValue(Response.json({ code: 'INVALID_PASSWORD' }, { status: 400 }));
  const response = await request(app()).post('/api/account/delete').send({ password: 'wrong fixture' });
  expect(response.status).toBe(403);
  expect(response.body).toEqual({ error: 'Incorrect password' });
  expect(mocks.update).not.toHaveBeenCalled();
  expect(mocks.audit).not.toHaveBeenCalled();
  expect(mocks.signInEmail).not.toHaveBeenCalled();
});

it('rejects missing sessions and non-string passwords before verification', async () => {
  mocks.session.mockResolvedValueOnce(null);
  expect((await request(app()).post('/api/account/delete').send({ password: 'fixture' })).status).toBe(401);
  expect((await request(app()).post('/api/account/delete').send({ password: { value: 'fixture' } })).status).toBe(400);
  expect(mocks.verifyPassword).not.toHaveBeenCalled();
  expect(mocks.update).not.toHaveBeenCalled();
});
