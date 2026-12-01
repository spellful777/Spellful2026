// @vitest-environment node
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getAuth: vi.fn() }));
vi.mock('@/lib/auth/auth', () => ({ getAuth: mocks.getAuth }));
vi.mock('@/lib/auth/session-cookies', () => ({ tryClearStaleSession: () => false }));
import { authHandler } from './auth-middleware';

function app() {
  const server = express();
  server.use(express.json());
  server.use(express.urlencoded({ extended: false }));
  server.use('/api/auth', authHandler);
  return server;
}
beforeEach(() => { vi.resetAllMocks(); });
afterEach(() => { vi.restoreAllMocks(); });

it('does not expose database details in either auth responses or auth error logs', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.getAuth.mockImplementation(() => { throw new Error("Table private_member_database doesn't exist; SQL SELECT secret FROM private_table"); });
  const response = await request(app()).get('/api/auth/get-session');
  expect(response.status).toBe(503);
  expect(response.headers['cache-control']).toBe('private, no-store');
  expect(response.text).not.toMatch(/SQL|private_|migration|configuration|skill/);
  expect(log).toHaveBeenCalledWith(JSON.stringify({ event: 'auth.error', reason: 'missing_tables' }));
});

it('rejects browser form auth before calling the provider', async () => {
  const response = await request(app()).post('/api/auth/sign-in/email').type('form')
    .send({ email: 'qa@example.invalid', password: 'fixture passphrase' });
  expect(response.status).toBe(415);
  expect(mocks.getAuth).not.toHaveBeenCalled();
});
