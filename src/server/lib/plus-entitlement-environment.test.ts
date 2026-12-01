// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/mysql-proxy';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getEntitlement, upsertSubscription, type UpsertSubscriptionInput } from './plus-entitlement';

const fixture = vi.hoisted(() => ({ database: undefined as unknown }));
vi.mock('@/server/db/client.js', () => ({ get db() { return fixture.database; } }));
vi.mock('#airo/secrets', () => ({ getSecret: () => undefined }));

let sqlite: DatabaseSync;
beforeEach(() => {
  vi.stubEnv('APPLE_STORE_ENVIRONMENT', 'Production');
  vi.stubEnv('APPLE_SANDBOX_REVIEW_USER_IDS', 'review-member');
  sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    CREATE TABLE user (id TEXT PRIMARY KEY, platform_role TEXT);
    INSERT INTO user VALUES ('review-member', 'member'), ('ordinary-member', 'member');
    CREATE TABLE plus_subscriptions (
      id INTEGER PRIMARY KEY, user_id TEXT, apple_original_transaction_id TEXT,
      apple_product_id TEXT, status TEXT, environment TEXT, expires_at TEXT,
      grace_period_until TEXT, cancelled_at TEXT, apple_signed_date INTEGER,
      last_verified_at TEXT, raw_notification_payload TEXT, created_at TEXT, updated_at TEXT
    );
  `);
  // Run the actual MySQL SELECTs produced by Drizzle against an isolated fixture.
  // These selects use SQL supported by both engines; no network/database account.
  fixture.database = drizzle(async (query, parameters) => ({
    rows: sqlite.prepare(query).all(...parameters).map(row => Object.values(row)),
  }));
});
afterEach(() => { sqlite.close(); vi.unstubAllEnvs(); });

function subscription(userId: string, environment: string, status = 'active', expiry = '2099-01-01 00:00:00') {
  sqlite.prepare(`INSERT INTO plus_subscriptions
    (user_id, apple_original_transaction_id, apple_product_id, status, environment, expires_at, updated_at)
    VALUES (?, ?, 'com.spellful.plus.monthly', ?, ?, ?, '2026-11-30 00:00:00')`)
    .run(userId, `${environment}-${userId}-${status}`, status, environment, expiry);
}

describe('server entitlement environment isolation', () => {
  it('does not grant Plus to a regular account with only a Sandbox row', async () => {
    subscription('ordinary-member', 'Sandbox');
    expect(await getEntitlement('ordinary-member')).toMatchObject({ isPlus: false, status: null, environment: null });
  });

  it('allows a dedicated reviewer’s verified Sandbox entitlement and removes it with the allowlist entry', async () => {
    subscription('review-member', 'Sandbox');
    expect(await getEntitlement('review-member')).toMatchObject({ isPlus: true, environment: 'Sandbox' });
    vi.stubEnv('APPLE_SANDBOX_REVIEW_USER_IDS', '');
    expect(await getEntitlement('review-member')).toMatchObject({ isPlus: false, status: null });
  });

  it('prefers an active paid entitlement when both environments have active rows', async () => {
    subscription('review-member', 'Sandbox', 'active', '2099-01-01 00:00:00');
    subscription('review-member', 'production', 'active', '2098-01-01 00:00:00');
    expect(await getEntitlement('review-member')).toMatchObject({ isPlus: true, environment: 'production' });
  });

  it('keeps expired Sandbox rows out of ordinary members’ status and preserves paid status', async () => {
    subscription('ordinary-member', 'sandbox', 'refunded', '2020-01-01 00:00:00');
    subscription('ordinary-member', 'Production', 'expired', '2020-01-01 00:00:00');
    expect(await getEntitlement('ordinary-member')).toMatchObject({ isPlus: false, status: 'expired', environment: 'Production' });
  });

  it('does not read production entitlements in an isolated Sandbox deployment', async () => {
    vi.stubEnv('APPLE_STORE_ENVIRONMENT', 'Sandbox');
    subscription('ordinary-member', 'Production');
    expect(await getEntitlement('ordinary-member')).toMatchObject({ isPlus: false });
    subscription('ordinary-member', 'Sandbox');
    expect(await getEntitlement('ordinary-member')).toMatchObject({ isPlus: true, environment: 'Sandbox' });
  });
});

describe('concurrent subscription binding guard', () => {
  const input: UpsertSubscriptionInput = {
    userId: 'review-member', appleOriginalTransactionId: 'signed-transaction',
    appleProductId: 'com.spellful.plus.monthly', environment: 'Sandbox', status: 'active',
    expiresAt: new Date('2099-01-01'), gracePeriodUntil: null, cancelledAt: null, signedDate: 1,
  };

  it.each([
    { userId: 'other-member', environment: 'Sandbox' },
    { userId: 'review-member', environment: 'Production' },
  ])('does not overwrite a transaction bound to %j', async bound => {
    const update = vi.fn();
    const lock = vi.fn().mockResolvedValue([bound]);
    const select = { from: () => ({ where: () => ({ limit: () => ({ for: lock }) }) }) };
    fixture.database = {
      transaction: async (run: (transaction: unknown) => unknown) => run({
        insert: () => ({ values: () => ({ onDuplicateKeyUpdate: async () => undefined }) }),
        select: () => select, update,
      }),
    };
    await expect(upsertSubscription(input)).rejects.toThrow('APPLE_TRANSACTION_BINDING_MISMATCH');
    expect(lock).toHaveBeenCalledWith('update');
    expect(update).not.toHaveBeenCalled();
  });
});
