// @vitest-environment node
// Uses only a disposable local schema, never the configured application database.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import type { RowDataPacket } from 'mysql2/promise';

const fixture = vi.hoisted(() => ({
  pool: undefined as import('mysql2/promise').Pool | undefined,
  viewer: 'due' as string | undefined,
  verifyPassword: vi.fn(),
}));
vi.mock('../db/client.js', async () => {
  if (!process.env.SPELLFUL_DELETION_TEST_PORT) return { db: undefined };
  const mysql = await import('mysql2/promise');
  const { drizzle } = await import('drizzle-orm/mysql2');
  fixture.pool = mysql.createPool({ host: '127.0.0.1',
    port: Number(process.env.SPELLFUL_DELETION_TEST_PORT), user: 'root',
    database: 'spellful_deletion_test', multipleStatements: true });
  return { db: drizzle(fixture.pool) };
});
vi.mock('./auth-session.js', () => ({
  getAuthSession: async () => fixture.viewer ? { user: { id: fixture.viewer } } : null,
}));
vi.mock('@/lib/auth/auth.js', () => ({ getAuth: () => ({ api: { verifyPassword: fixture.verifyPassword } }) }));
vi.mock('./require-role.js', () => ({ writeAuditEvent: vi.fn() }));

import { ACCOUNT_DELETION_GRACE_MS, purgeDeletedAccounts } from './account-deletion';
import requestDeletion from '../api/account/delete/POST';

const now = new Date('2026-11-30T12:00:00Z');
const dueAt = new Date(now.getTime() - ACCOUNT_DELETION_GRACE_MS);
async function rows(query: string, values: unknown[] = []) {
  return (await fixture.pool!.query<RowDataPacket[]>(query, values))[0];
}
async function member(id: string, requested: Date | null) {
  await fixture.pool!.query('INSERT INTO user(id,email,deletion_requested_at) VALUES (?,?,?)', [id, id + '@example.test', requested]);
  for (const table of ['session', 'push_subscriptions', 'marketing_consent', 'moments_email_sends', 'private_records']) {
    await fixture.pool!.query(`INSERT INTO ${table}(user_id) VALUES (?)`, [id]);
  }
  await fixture.pool!.query('INSERT INTO audit_events(actor_id) VALUES (?)', [id]);
}
async function request(password?: unknown) {
  const state = { status: 200, body: undefined as Record<string, unknown> | undefined };
  const res = {
    status(code: number) { state.status = code; return res; },
    json(body: Record<string, unknown>) { state.body = body; return res; },
  };
  await requestDeletion({ body: { password }, method: 'POST', protocol: 'https',
    originalUrl: '/api/account/delete', headers: { cookie: 'synthetic-session=existing', origin: 'https://spellful.example.test' },
    get: (name: string) => name === 'host' ? 'spellful.example.test' : undefined,
  } as unknown as Request, res as unknown as Response);
  return state;
}

describe.skipIf(!process.env.SPELLFUL_DELETION_TEST_PORT)('account deletion against disposable MariaDB', () => {
  beforeAll(async () => {
    // Match the production relationships relevant to deletion, including the
    // audit actor FK that made the former fictitious 'system' insertion fail.
    await fixture.pool!.query(`
      CREATE TABLE user (id VARCHAR(36) PRIMARY KEY, email VARCHAR(255) NOT NULL, deletion_requested_at DATETIME NULL);
      CREATE TABLE session (id INT AUTO_INCREMENT PRIMARY KEY, user_id VARCHAR(36) NOT NULL, FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE);
      CREATE TABLE push_subscriptions (id INT AUTO_INCREMENT PRIMARY KEY, user_id VARCHAR(36) NOT NULL);
      CREATE TABLE marketing_consent (id INT AUTO_INCREMENT PRIMARY KEY, user_id VARCHAR(36) NOT NULL, FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE);
      CREATE TABLE moments_email_sends (id INT AUTO_INCREMENT PRIMARY KEY, user_id VARCHAR(36) NOT NULL, FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE);
      CREATE TABLE private_records (id INT AUTO_INCREMENT PRIMARY KEY, user_id VARCHAR(36) NOT NULL, FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE);
      CREATE TABLE audit_events (id INT AUTO_INCREMENT PRIMARY KEY, actor_id VARCHAR(36) NOT NULL, FOREIGN KEY (actor_id) REFERENCES user(id) ON DELETE CASCADE);
      CREATE TABLE deletion_holds (user_id VARCHAR(36) PRIMARY KEY, FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE RESTRICT);
    `);
  });
  beforeEach(async () => {
    await fixture.pool!.query('DELETE FROM deletion_holds; DELETE FROM push_subscriptions; DELETE FROM user;');
    fixture.viewer = 'due';
    fixture.verifyPassword.mockReset().mockResolvedValue({ status: true });
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => { await fixture.pool?.end(); });

  it('deletes only due accounts and their linked data without requiring a synthetic system account', async () => {
    await member('due', dueAt);
    await member('still-in-grace', new Date(dueAt.getTime() + 1_000));
    await member('active-or-cancelled', null);
    expect(await purgeDeletedAccounts(now)).toEqual({ deleted: 1, skipped: 0, failed: 0 });
    expect((await rows('SELECT id FROM user ORDER BY id')).map(row => row.id)).toEqual(['active-or-cancelled', 'still-in-grace']);
    for (const table of ['session', 'push_subscriptions', 'marketing_consent', 'moments_email_sends', 'private_records']) {
      expect((await rows(`SELECT user_id FROM ${table} ORDER BY user_id`)).map(row => row.user_id))
        .toEqual(['active-or-cancelled', 'still-in-grace']);
    }
    expect(await rows("SELECT * FROM audit_events WHERE actor_id='due'")).toHaveLength(0);
    expect(console.info).toHaveBeenCalledWith(JSON.stringify({ event: 'account.deletion.purged', count: 1 }));
  });

  it('rolls back session and push cleanup on a failed user deletion while continuing other due accounts', async () => {
    await member('due', dueAt);
    await member('held', dueAt);
    await fixture.pool!.query("INSERT INTO deletion_holds VALUES ('held')");
    expect(await purgeDeletedAccounts(now)).toEqual({ deleted: 1, skipped: 0, failed: 1 });
    for (const table of ['session', 'push_subscriptions', 'marketing_consent', 'moments_email_sends', 'private_records']) {
      expect(await rows(`SELECT * FROM ${table} WHERE user_id='held'`)).toHaveLength(1);
    }
    expect(await rows("SELECT * FROM user WHERE id='held'")).toHaveLength(1);
  });

  it('honors cancellation committed after candidate selection but before the locked eligibility check', async () => {
    await member('due', dueAt);
    const cancellation = await fixture.pool!.getConnection();
    await cancellation.beginTransaction();
    await cancellation.query("SELECT id FROM user WHERE id='due' FOR UPDATE");
    const purge = purgeDeletedAccounts(now);
    try {
      let waiting = false;
      for (let attempt = 0; attempt < 100; attempt++) {
        const processes = await rows("SELECT INFO FROM information_schema.PROCESSLIST WHERE DB='spellful_deletion_test' AND COMMAND='Query'");
        waiting = processes.some(row => /^SELECT id FROM `user`/i.test(String(row.INFO)) && String(row.INFO).includes('FOR UPDATE'));
        if (waiting) break;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      expect(waiting).toBe(true);
      await cancellation.query("UPDATE user SET deletion_requested_at=NULL WHERE id='due'");
      await cancellation.commit();
      expect(await purge).toEqual({ deleted: 0, skipped: 1, failed: 0 });
      expect(await rows("SELECT * FROM session WHERE user_id='due'")).toHaveLength(1);
    } finally {
      await cancellation.rollback();
      cancellation.release();
      await purge;
    }
  });

  it('handles overlapping hosting workers without deleting twice', async () => {
    await member('due', dueAt);
    const outcomes = await Promise.all([purgeDeletedAccounts(now), purgeDeletedAccounts(now)]);
    expect(outcomes.reduce((total, item) => total + item.deleted, 0)).toBe(1);
    expect(outcomes.reduce((total, item) => total + item.failed, 0)).toBe(0);
  });

  it('requires the existing session and successful password verification before scheduling', async () => {
    await member('due', null);
    fixture.viewer = undefined;
    expect((await request('correct-test-password')).status).toBe(401);
    fixture.viewer = 'due';
    expect((await request(123)).status).toBe(400);
    fixture.verifyPassword.mockRejectedValueOnce(new Error('Invalid password'));
    expect((await request('wrong-test-password')).status).toBe(403);
    expect((await rows("SELECT deletion_requested_at FROM user WHERE id='due'"))[0].deletion_requested_at).toBeNull();
    const before = Date.now();
    const result = await request('correct-test-password');
    expect(result.status).toBe(200);
    const scheduled = new Date(String(result.body?.scheduledDeletionAt)).getTime();
    expect(scheduled).toBeGreaterThanOrEqual(before + ACCOUNT_DELETION_GRACE_MS);
    expect(scheduled).toBeLessThanOrEqual(Date.now() + ACCOUNT_DELETION_GRACE_MS);
    expect(fixture.verifyPassword.mock.calls.at(-1)?.[0].headers.get('cookie')).toBe('synthetic-session=existing');
    expect(await rows("SELECT * FROM session WHERE user_id='due'")).toHaveLength(1);
  });
});
