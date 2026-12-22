// @vitest-environment node
import express from 'express';
import request from 'supertest';
import { beforeEach, expect, it, vi } from 'vitest';
import handler from './POST';

const { session, write, configured } = vi.hoisted(() => ({
  session: vi.fn(), write: vi.fn(), configured: vi.fn(),
}));
vi.mock('@/server/lib/auth-session.js', () => ({ getAuthSession: session }));
vi.mock('@/server/db/client.js', () => ({ db: {
  execute: write,
  transaction: (work: (tx: {execute: typeof write}) => Promise<void>) => work({execute: write}),
} }));
vi.mock('@/server/lib/apple-alerts.js', async importOriginal => ({
  ...await importOriginal<typeof import('@/server/lib/apple-alerts.js')>(),
  appleAlertsConfigured: configured,
}));

const app = express();
app.use(express.json());
app.post('/api/push/apple', handler);
const post = (body: object) => request(app).post('/api/push/apple').send(body);
const optIn = { viewer:'user', enabled:true, token:'fe'.repeat(32) };
beforeEach(() => {
  vi.clearAllMocks();
  session.mockResolvedValue({session:{id:'signin'}, user:{id:'user'}});
  configured.mockReturnValue(true);
});

it('requires a signed-in member matching the caller before touching device records', async () => {
  session.mockResolvedValueOnce(null);
  await post(optIn).expect(401);
  await post({...optIn, viewer:'other'}).expect(401);
  await post({...optIn, enabled:'false'}).expect(400);
  await post({...optIn, token:'invalid'}).expect(400);
  expect(write).not.toHaveBeenCalled();
});
it('declines an unavailable service and still accepts revocation', async () => {
  configured.mockReturnValue(false);
  await post(optIn).expect(503);
  expect(write).not.toHaveBeenCalled();
  await post({viewer:'user', enabled:false}).expect(200);
  expect(write).toHaveBeenCalledTimes(1);
});
it('replaces a device registration without returning the token', async () => {
  const result = await post(optIn).expect(200);
  expect(result.body).toEqual({ok:true});
  expect(result.headers['cache-control']).toContain('no-store');
  expect(write).toHaveBeenCalledTimes(2);
});
