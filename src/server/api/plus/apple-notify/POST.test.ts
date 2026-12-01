// @vitest-environment node
import type { Request, Response } from 'express';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import handler from './POST';
import { purchaseAccountToken } from '@/lib/purchase-account';

const fixture = vi.hoisted(() => ({
  verify: vi.fn(), transaction: vi.fn(), renewal: vi.fn(), upsert: vi.fn(),
  rows: [] as unknown[][],
}));
vi.mock('#airo/secrets', () => ({ getSecret: () => undefined }));
vi.mock('@/server/lib/apple-verification', async importOriginal => ({
  ...await importOriginal<typeof import('@/server/lib/apple-verification')>(),
  verifyAppleNotification: fixture.verify,
}));
vi.mock('@/server/lib/plus-entitlement.js', () => ({ upsertSubscription: fixture.upsert }));
vi.mock('@/server/db/client.js', () => ({
  db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => fixture.rows.shift() ?? [] }) }) }) },
}));

beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubEnv('APPLE_STORE_ENVIRONMENT', 'Production');
  vi.stubEnv('APPLE_SANDBOX_REVIEW_USER_IDS', 'review-member');
  fixture.rows = [[{ userId: 'review-member', environment: 'Sandbox' }], [{ id: 'review-member' }]];
  fixture.transaction.mockResolvedValue({
    originalTransactionId: 'bound-transaction', productId: 'com.spellful.plus.monthly',
    environment: 'Sandbox', expiresDate: 4070908800000,
    appAccountToken: await purchaseAccountToken('review-member'),
  });
  fixture.verify.mockResolvedValue({
    verifier: { verifyAndDecodeTransaction: fixture.transaction, verifyAndDecodeRenewalInfo: fixture.renewal },
    notification: { notificationType: 'DID_RENEW', signedDate: 2, data: { signedTransactionInfo: 'signed-inner' } },
  });
});
afterEach(() => vi.unstubAllEnvs());

async function notify() {
  const response = { sendStatus: vi.fn() };
  await handler({ body: { signedPayload: 'signed-envelope' } } as Request, response as unknown as Response);
  return response.sendStatus.mock.calls[0]?.[0];
}

it('applies a verified Sandbox renewal only to its previously bound review account', async () => {
  expect(await notify()).toBe(200);
  expect(fixture.upsert).toHaveBeenCalledWith(expect.objectContaining({
    userId: 'review-member', environment: 'Sandbox', appleOriginalTransactionId: 'bound-transaction', status: 'active',
  }));
});

it('waits for authenticated purchase binding instead of using appAccountToken as a new owner', async () => {
  fixture.rows = [[]];
  expect(await notify()).toBe(503);
  expect(fixture.upsert).not.toHaveBeenCalled();
});

it('cannot grant Sandbox access to a non-review account with an existing Sandbox row', async () => {
  fixture.rows = [[{ userId: 'ordinary-member', environment: 'Sandbox' }]];
  expect(await notify()).toBe(403);
  expect(fixture.upsert).not.toHaveBeenCalled();
});

it('cannot let a Sandbox notification change a production transaction with the same original ID', async () => {
  fixture.rows = [[{ userId: 'review-member', environment: 'Production' }]];
  expect(await notify()).toBe(403);
  expect(fixture.upsert).not.toHaveBeenCalled();
});

it('rejects an appAccountToken belonging to a different member', async () => {
  fixture.transaction.mockResolvedValue({
    originalTransactionId: 'bound-transaction', productId: 'com.spellful.plus.monthly',
    environment: 'Sandbox', expiresDate: 4070908800000, appAccountToken: await purchaseAccountToken('other-member'),
  });
  expect(await notify()).toBe(403);
  expect(fixture.upsert).not.toHaveBeenCalled();
});

it('stops applying review renewals after the account is removed from the server allowlist', async () => {
  vi.stubEnv('APPLE_SANDBOX_REVIEW_USER_IDS', '');
  expect(await notify()).toBe(403);
  expect(fixture.upsert).not.toHaveBeenCalled();
});

it('continues applying verified production renewals to ordinary members', async () => {
  fixture.rows = [[{ userId: 'ordinary-member', environment: 'production' }], [{ id: 'ordinary-member' }]];
  fixture.transaction.mockResolvedValue({
    originalTransactionId: 'bound-transaction', productId: 'com.spellful.plus.monthly',
    environment: 'Production', expiresDate: 4070908800000, appAccountToken: await purchaseAccountToken('ordinary-member'),
  });
  expect(await notify()).toBe(200);
  expect(fixture.upsert).toHaveBeenCalledWith(expect.objectContaining({ userId: 'ordinary-member', environment: 'Production' }));
});
