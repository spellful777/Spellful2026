// @vitest-environment node
import type { Request, Response } from 'express';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import handler from './GET';

const fixture = vi.hoisted(() => ({ session: vi.fn(), secret: vi.fn(), select: vi.fn() }));
vi.mock('#airo/secrets', () => ({ getSecret: fixture.secret }));
vi.mock('@/server/lib/auth-session.js', () => ({ getAuthSession: fixture.session }));
vi.mock('@/server/db/client.js', () => ({ db: { select: fixture.select } }));

async function request() {
  const response = { json: vi.fn(), status: vi.fn() };
  response.status.mockReturnValue(response);
  await handler({} as Request, response as unknown as Response);
  return response;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('APPLE_STORE_ENVIRONMENT', 'Production');
  vi.stubEnv('APPLE_APP_ID', '123456');
  fixture.select.mockReturnValue({ from: () => Object.assign(Promise.resolve([{ n: 0 }]), {
    where: () => Promise.resolve([{ n: 0 }]),
  }) });
  fixture.session.mockResolvedValue({ user: { id: 'fixture', platformRole: 'owner' } });
});

afterEach(() => vi.unstubAllEnvs());

it('rejects members before reading integration settings or database counts', async () => {
  fixture.session.mockResolvedValue({ user: { id: 'fixture', platformRole: 'member' } });
  const response = await request();
  expect(response.status).toHaveBeenCalledWith(403);
  expect(fixture.secret).not.toHaveBeenCalled();
  expect(fixture.select).not.toHaveBeenCalled();
});

it('separates optional setup and externally unverified services from local prerequisites', async () => {
  const response = await request();
  const { grouped, summary } = response.json.mock.calls[0][0];
  const items = grouped.flatMap((group: { items: { id: string; status: string; note: string }[] }) => group.items);
  const item = (id: string) => items.find((entry: { id: string }) => entry.id === id);
  expect(item('google-oauth')).toMatchObject({ status: 'optional' });
  expect(item('vapid-push')).toMatchObject({ status: 'optional' });
  expect(item('apple-iap-product')).toMatchObject({ status: 'pending' });
  expect(item('apple-iap-webhook')).toMatchObject({ status: 'ok', note: expect.stringContaining('not verified') });
  expect(summary.optional).toBeGreaterThan(0);
});
