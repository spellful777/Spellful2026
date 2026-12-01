// @vitest-environment node
import express from 'express';
import request from 'supertest';
import { beforeEach, expect, it, vi } from 'vitest';
import { APIError } from 'better-auth/api';

const mocks = vi.hoisted(() => ({ session: vi.fn(), changePassword: vi.fn() }));
vi.mock('@/server/lib/auth-session.js', () => ({ getAuthSession: mocks.session }));
vi.mock('@/lib/auth/auth.js', () => ({ getAuth: () => ({ api: { changePassword: mocks.changePassword } }) }));
import handler from './POST';

const replacement = 'A longer replacement passphrase 2048';
function app() {
  const server = express();
  server.use(express.json());
  server.post('/api/account/password', handler);
  return server;
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ user: { id: 'synthetic-member' } });
});

it('revokes other sessions and forwards fresh cookies without exposing tokens', async () => {
  const headers = new Headers({ 'content-type': 'application/json' });
  headers.append('set-cookie', 'better-auth.session_token=rotated; HttpOnly; Path=/');
  headers.append('set-cookie', 'better-auth.session_data=updated; HttpOnly; Path=/');
  mocks.changePassword.mockResolvedValue(new Response(JSON.stringify({ token: 'private-session-token' }), { headers }));
  const response = await request(app()).post('/api/account/password').set('Cookie', 'better-auth.session_token=old')
    .send({ currentPassword: 'old unique passphrase', newPassword: replacement });
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ ok: true });
  expect(response.headers['set-cookie']).toHaveLength(2);
  expect(response.headers['cache-control']).toBe('private, no-store');
  expect(mocks.changePassword).toHaveBeenCalledWith(expect.objectContaining({
    body: { currentPassword: 'old unique passphrase', newPassword: replacement, revokeOtherSessions: true },
    asResponse: true,
  }));
  expect(mocks.changePassword.mock.calls[0][0].headers.get('cookie')).toBe('better-auth.session_token=old');
  expect(response.text).not.toContain('private-session-token');
});

it('preserves the provider password rejection and status', async () => {
  mocks.changePassword.mockResolvedValue(Response.json({ code: 'PASSWORD_COMPROMISED', message: 'Choose another password.' }, { status: 400 }));
  const response = await request(app()).post('/api/account/password').send({ currentPassword: 'fixture', newPassword: replacement });
  expect(response.status).toBe(400);
  expect(response.body).toEqual({ code: 'PASSWORD_COMPROMISED', message: 'Choose another password.' });
});

it.each([
  ['BAD_REQUEST', 'PASSWORD_COMPROMISED', 400],
  ['FORBIDDEN', 'PASSWORD_RESET_REQUIRED', 403],
  ['FORBIDDEN', 'MFA_VERIFICATION_REQUIRED', 403],
  ['SERVICE_UNAVAILABLE', 'PASSWORD_CHECK_UNAVAILABLE', 503],
] as const)('preserves a %s policy error thrown by the provider before hook', async (status, code, statusCode) => {
  mocks.changePassword.mockRejectedValue(new APIError(status, { code, message: 'Synthetic public policy instruction.' }));
  const response = await request(app()).post('/api/account/password').send({ currentPassword: 'fixture', newPassword: replacement });
  expect(response.status).toBe(statusCode);
  expect(response.body).toEqual({ code, message: 'Synthetic public policy instruction.' });
});

it('does not expose internal provider APIError details', async () => {
  mocks.changePassword.mockRejectedValue(new APIError('INTERNAL_SERVER_ERROR', { code: 'INTERNAL_SERVER_ERROR', message: 'SQL private_table and connection configuration' }));
  const response = await request(app()).post('/api/account/password').send({ currentPassword: 'fixture', newPassword: replacement });
  expect(response.status).toBe(503);
  expect(response.text).not.toMatch(/SQL|private_table|connection/);
});

it('rejects missing sessions and malformed input before changing a password', async () => {
  mocks.session.mockResolvedValueOnce(null);
  expect((await request(app()).post('/api/account/password').send({})).status).toBe(401);
  expect((await request(app()).post('/api/account/password').send({ currentPassword: 'fixture', newPassword: 42 })).status).toBe(400);
  expect(mocks.changePassword).not.toHaveBeenCalled();
});

it('returns an availability error without leaking internal exception details', async () => {
  mocks.changePassword.mockRejectedValue(new Error('private SQL text and connection configuration'));
  const response = await request(app()).post('/api/account/password').send({ currentPassword: 'fixture', newPassword: replacement });
  expect(response.status).toBe(503);
  expect(response.text).not.toMatch(/SQL|connection|Incorrect/);
});
