// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
const mocks = vi.hoisted(() => ({ session: vi.fn(), values: vi.fn(), remove: vi.fn() }));
vi.mock('@/server/lib/auth-session', () => ({ getAuthSession: mocks.session }));
vi.mock('@/server/db/client', () => ({ db: { insert: () => ({ values: mocks.values }), delete: () => ({ where: mocks.remove }) } }));
import handler from './settings';
beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({ user: { id: 'owner' } });
  mocks.values.mockReturnValue({ onDuplicateKeyUpdate: vi.fn() });
});
const run = async (method: string, body?: unknown) => {
  const res = { set: vi.fn(), sendStatus: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
  await handler({ method, body } as Request, res as unknown as Response);
  return res;
};
it('stores the signed-in member’s explicitly supplied placements', async () => {
  const chart = { kind: 'sign', sign: 'Libra' };
  expect((await run('PUT', chart)).json).toHaveBeenCalledWith({ sharing: true });
  expect(mocks.values).toHaveBeenCalledWith({ userId: 'owner', placements: chart });
});
it('rejects identifying, raw birth or unknown fields', async () => {
  expect((await run('PUT', { kind: 'sign', sign: 'Libra', userId: 'other' })).status).toHaveBeenCalledWith(400);
  expect(mocks.values).not.toHaveBeenCalled();
});
it('withdraws sharing and requires a signed-in owner', async () => {
  expect((await run('DELETE')).json).toHaveBeenCalledWith({ sharing: false });
  mocks.session.mockResolvedValue(null);
  expect((await run('DELETE')).sendStatus).toHaveBeenCalledWith(401);
  expect(mocks.remove).toHaveBeenCalledTimes(1);
});
