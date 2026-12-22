// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import type { SQL } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runDeletionPurge } from './deletion-purge';
import { SPELLFUL_TEAM_ID } from '@/lib/team-identity';

const mocks = vi.hoisted(() => ({ execute: vi.fn(), transaction: vi.fn(), ensureTeamUser: vi.fn() }));
vi.mock('@/server/db/client.js', () => ({ db: mocks }));
vi.mock('./welcome-message.js', async () => ({
  SPELLFUL_TEAM_ID: (await import('@/lib/team-identity')).SPELLFUL_TEAM_ID,
  ensureTeamUser: mocks.ensureTeamUser,
}));

let store: DatabaseSync;
function count(table: string) {
  return store.prepare('SELECT COUNT(*) AS n FROM ' + table).get()?.n;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-31T09:00:00Z'));
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  store = new DatabaseSync(':memory:');
  store.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE user (id TEXT PRIMARY KEY, deletion_requested_at TEXT);
    CREATE TABLE session (user_id TEXT);
    CREATE TABLE group_conversations(id INTEGER PRIMARY KEY, created_by TEXT REFERENCES user(id) ON DELETE CASCADE);
    CREATE TABLE group_members(group_id INTEGER, user_id TEXT REFERENCES user(id) ON DELETE CASCADE,
      role TEXT, joined_at TEXT, left_at TEXT);
    CREATE TABLE push_subscriptions (user_id TEXT);
    CREATE TABLE conversations(id integer, participant1_id text, participant2_id text);
    CREATE TABLE messages(id integer, conversation_id integer);
    CREATE TABLE messaging_restrictions(user_id text);
    INSERT INTO messaging_restrictions VALUES ('expired'), ('recent');
    CREATE TABLE message_reports(reporter_id text,reported_user_id text);
    CREATE TABLE message_user_hidden(user_id text,message_id integer);
    CREATE TABLE message_reactions(user_id text,message_id integer);
    CREATE TABLE message_requests(conversation_id integer);
    CREATE TABLE messenger_wallpapers(conversation_id integer);
    INSERT INTO messenger_wallpapers VALUES (1),(2);
    CREATE TABLE typing_indicators(conversation_id integer);
    CREATE TABLE conversation_user_state(conversation_id integer);
    CREATE TABLE conversation_drafts(conversation_id integer,user_id text);
    CREATE TABLE messaging_privacy_settings(user_id text);
    CREATE TABLE user_public_keys(user_id text);
    CREATE TABLE user_presence(user_id text);
    INSERT INTO conversations VALUES (1,'recent','expired'),(2,'canceled','recent');
    INSERT INTO messages VALUES (11,1),(12,2);
    INSERT INTO message_reports VALUES ('expired','recent'),('recent','expired'),('recent','canceled');
    INSERT INTO message_user_hidden VALUES ('recent',11);
    INSERT INTO push_subscriptions VALUES ('expired'),('recent');
    CREATE TABLE marketing_consent (user_id TEXT);
    CREATE TABLE moments_email_sends (user_id TEXT);
    CREATE TABLE audit_events (actor_id TEXT NOT NULL REFERENCES user(id), target_id TEXT, action TEXT,
      old_value TEXT, new_value TEXT, reason TEXT);
    INSERT INTO user VALUES ('expired','2026-12-01 09:00:00'), ('recent','2026-12-01 09:00:01'), ('canceled',NULL);
    INSERT INTO session VALUES ('expired'), ('recent'), ('canceled');
  `);
  mocks.ensureTeamUser.mockImplementation(() =>
    store.prepare('INSERT OR IGNORE INTO user VALUES (?, NULL)').run(SPELLFUL_TEAM_ID));
  const dialect = new MySqlDialect();
  mocks.execute.mockImplementation((statement: SQL) => {
    const { sql, params } = dialect.sqlToQuery(statement);
    const query = store.prepare(sql.replace(/ FOR UPDATE$/, ''));
    return [/^SELECT/.test(sql) ? query.all(...params as string[]) : query.run(...params as string[])];
  });
  mocks.transaction.mockImplementation(async work => {
    store.exec('BEGIN');
    try {
      const result = await work(mocks);
      store.exec('COMMIT');
      return result;
    } catch (error) {
      store.exec('ROLLBACK');
      throw error;
    }
  });
});

afterEach(() => {
  store.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it('purges once at 30 days and records an anonymous event with a valid actor', async () => {
  await runDeletionPurge();
  await runDeletionPurge();
  expect(store.prepare('SELECT user_id FROM session ORDER BY user_id').all()).toEqual([
    { user_id: 'canceled' }, { user_id: 'recent' },
  ]);
  expect(store.prepare('SELECT actor_id,target_id,action FROM audit_events').all()).toEqual([
    { actor_id: SPELLFUL_TEAM_ID, target_id: null, action: 'account.purged' },
  ]);
  expect(count('user')).toBe(3);
  expect(count('message_reports')).toBe(1);
  expect(store.prepare('select * from messenger_wallpapers').all()).toEqual([{conversation_id:2}]);
  expect(store.prepare('select * from messaging_restrictions').all()).toEqual([{user_id:'recent'}]);
  expect(count('message_user_hidden')).toBe(0);
  expect(count('push_subscriptions')).toBe(1);
  expect(store.prepare('select * from messages').all()).toEqual([{ id: 12, conversation_id: 2 }]);
  expect(store.prepare('select id from conversations').all()).toEqual([{ id: 2 }]);
  expect(console.error).not.toHaveBeenCalled();
});

it('honors a cancellation that arrives after the initial scan', async () => {
  mocks.ensureTeamUser.mockImplementationOnce(() => store.exec("UPDATE user SET deletion_requested_at = NULL WHERE id = 'expired'"));
  await runDeletionPurge();
  expect(count('session')).toBe(3);
  expect(count('audit_events')).toBe(0);
  expect(console.error).not.toHaveBeenCalled();
});

it('rolls back removals when a required audit record fails', async () => {
  mocks.ensureTeamUser.mockImplementationOnce(() => {});
  await runDeletionPurge();
  expect(console.error).toHaveBeenCalledWith(expect.stringContaining('deletion.purge.error'));
  expect(count('user')).toBe(3);
  expect(count('session')).toBe(3);
  expect(count('messages')).toBe(2);
  expect(count('message_reports')).toBe(3);
  expect(count('audit_events')).toBe(0);
});

it('transfers the creator FK and admin role before purging, preferring remaining active members', async () => {
  store.exec(`
    INSERT INTO group_conversations VALUES(1,'expired');
    INSERT INTO group_members VALUES (1,'expired','admin','2026-01-01',NULL),
      (1,'recent','member','2026-01-03',NULL), (1,'canceled','member','2026-01-04',NULL);
  `);
  await runDeletionPurge();
  expect(store.prepare('SELECT created_by FROM group_conversations WHERE id=1').get()?.created_by).toBe('canceled');
  expect(store.prepare("SELECT user_id FROM group_members WHERE role='admin'").all()).toEqual([{user_id:'canceled'}]);
  expect(console.error).not.toHaveBeenCalled();
});
