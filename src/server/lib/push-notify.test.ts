// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import type { Response, Request } from 'express';
import register from '../api/push/subscribe/POST';
import { sendPushToUser } from './push-notify';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';

const push = vi.hoisted(() => ({
  emit: vi.fn(), secret: vi.fn(), config: vi.fn(), login: vi.fn(), db: null as DatabaseSync | null,
}));
vi.mock('#airo/secrets', () => ({ getSecret: push.secret }));
vi.mock('web-push', () => ({ default: { setVapidDetails: vi.fn(), sendNotification: push.emit } }));
vi.mock('./messaging-enforcement.js', () => ({ messagingConfig: push.config }));
vi.mock('./auth-session.js', () => ({ getAuthSession: push.login }));
vi.mock('../db/client.js', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy');
  return { db: drizzle(async (sql, params, method) => {
    const statement = push.db!.prepare(sql
      .replace(/on duplicate key update/i, 'on conflict(endpoint_hash) do update set')
      .replace(/\bdefault\b/gi, 'null'));
    if (method === 'all') return { rows: statement.all(...params).map(Object.values) };
    const result = statement.run(...params);
    return { rows: [{ insertId: Number(result.lastInsertRowid), affectedRows: Number(result.changes) }] };
  }) };
});

const alert = { title: 'A private sender', body: 'Personal message', url: '/messages?conversation=42&message=13',
  conversationId: 42, senderId: 'sender' };
const subscription = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/example',
  keys: { p256dh: 'A'.repeat(87), auth: 'B'.repeat(22) },
};

async function bind(viewer: string, enabled = true) {
  const res = { json: vi.fn(), status: vi.fn(), setHeader: vi.fn() };
  res.status.mockReturnValue(res);
  push.login.mockResolvedValue({ user: { id: viewer }, session: { id: viewer + '-session' } });
  await register({ body: { ...subscription, viewer, enabled } } as Request, res as unknown as Response);
  expect(res.json).toHaveBeenCalledWith({ ok: true });
}

beforeEach(async () => {
  vi.resetAllMocks();
  push.secret.mockReturnValue('mock');
  push.config.mockResolvedValue({ pushNotificationsEnabled: true });
  push.db = new DatabaseSync(':memory:');
  push.db.function('json_unquote', value => typeof value === 'number' ? String(value) : value);
  push.db.exec(`
    create table user(id text, notif_preview_private integer default 0, notification_preferences text, deletion_requested_at text, message_permission text default 'everyone');
    create table messaging_privacy_settings(user_id text, notification_preview integer, who_can_message text);
    create table session(id text, user_id text, expires_at text);
    create table push_subscriptions(id integer primary key,user_id text,session_id text,endpoint text,endpoint_hash text unique,
      p256dh text,auth text,created_at text,updated_at text);
    CREATE TABLE peer_hides(viewer_id TEXT,member_id TEXT);
    create table community_blocks(blocker_id text, blocked_id text);
    create table conversation_user_state(user_id text,conversation_id integer,is_muted integer,is_hidden integer default 0);
    create table message_requests(conversation_id integer,status text);
    create table user_follows(follower_id text, following_id text);
    create table coven_connections(requester_id text, receiver_id text, status text);
    create table group_members(group_id integer,user_id text,left_at text);
    create table group_user_state(group_id integer,user_id text,is_muted integer);
    insert into user(id) values ('viewer'),('second');
    insert into session values ('viewer-session','viewer','2099-01-01'),('second-session','second','2099-01-01');
  `);
  await bind('viewer');
});
afterEach(() => { push.db?.close(); });

it('reports missing configuration or registrations without claiming delivery', async () => {
  push.secret.mockReturnValueOnce(null);
  expect(await sendPushToUser('viewer', alert)).toBe('unconfigured');
  push.db!.exec('delete from session');
  expect(await sendPushToUser('viewer', alert)).toBe('no-subscriptions');
  expect(push.emit).not.toHaveBeenCalled();
});

it('reports rejection and sends only a generic alert with a valid inbox link', async () => {
  push.emit.mockRejectedValueOnce({statusCode: 503}).mockResolvedValueOnce({});
  expect(await sendPushToUser('viewer', alert)).toBe('failed');
  expect(await sendPushToUser('viewer', alert)).toBe('accepted');
  expect(JSON.parse(push.emit.mock.calls[1][1])).toEqual({
    title: 'Spellful', body: 'You have a new message.', url: alert.url,
  });
});

it.each([
  "update user set notif_preview_private=1",
  "insert into messaging_privacy_settings values ('viewer',0,'requests')",
])('uses a fully masked notification when either privacy control is set (%s)', async sql => {
  push.db!.exec(sql);
  await sendPushToUser('viewer', alert);
  expect(JSON.parse(push.emit.mock.calls[0][1])).toEqual({
    title: 'Spellful', body: 'You have a new notification', url: '/messages',
  });
});

it.each([
  "insert into community_blocks values ('sender','viewer')",
  "insert into community_blocks values ('viewer','sender')",
  "insert into conversation_user_state values ('viewer',42,1,0)",
  "insert into message_requests values (42,'declined')",
  "update session set expires_at='2000-01-01'",
  "update user set notification_preferences='{\"messages\":false}'",
  "update user set deletion_requested_at='today'",
])('suppresses alerts for ineligible recipients (%s)', async sql => {
  push.db!.exec(sql);
  expect(await sendPushToUser('viewer', alert)).toBe('no-subscriptions');
  expect(push.emit).not.toHaveBeenCalled();
});

it('suppresses alerts on failed preference lookup or an admin pause', async () => {
  push.config.mockResolvedValueOnce({ pushNotificationsEnabled: false });
  expect(await sendPushToUser('viewer', alert)).toBe('unconfigured');
  push.db!.exec('drop table messaging_privacy_settings');
  expect(await sendPushToUser('viewer', alert)).toBe('failed');
  expect(push.emit).not.toHaveBeenCalled();
});

it('reassigns one shared browser endpoint and revokes it on sign-out', async () => {
  await bind('second');
  expect(await sendPushToUser('viewer', alert)).toBe('no-subscriptions');
  expect(await sendPushToUser('second', alert)).toBe('accepted');
  await bind('second', false);
  expect(await sendPushToUser('second', alert)).toBe('no-subscriptions');
  expect(push.emit).toHaveBeenCalledTimes(1);
});

it('checks group membership and mute and includes no sender names', async () => {
  const group = { ...alert, conversationId: undefined, groupId: 12, url: '/messages?group=12' };
  expect(await sendPushToUser('viewer', group)).toBe('no-subscriptions');
  push.db!.exec("insert into group_members values (12,'viewer',null)");
  expect(await sendPushToUser('viewer', group)).toBe('accepted');
  push.db!.exec("insert into group_user_state values (12,'viewer',1)");
  expect(await sendPushToUser('viewer', group)).toBe('no-subscriptions');
  expect(push.emit).toHaveBeenCalledTimes(1);
});

it('rechecks reciprocal follows for queued alerts and suppresses hidden group authors independently of direct messages', async () => {
  push.db!.exec(`
    UPDATE user SET message_permission='mutuals' WHERE id='viewer';
    INSERT INTO user_follows VALUES('viewer','sender');
    INSERT INTO peer_hides VALUES('viewer','sender');
    INSERT INTO group_members VALUES (12,'viewer',null);
  `);
  expect(await sendPushToUser('viewer', alert)).toBe('no-subscriptions');
  push.db!.exec("INSERT INTO user_follows VALUES('sender','viewer')");
  expect(await sendPushToUser('viewer', alert)).toBe('accepted');
  expect(await sendPushToUser('viewer',{...alert,conversationId:undefined,groupId:12})).toBe('no-subscriptions');
  expect(push.emit).toHaveBeenCalledTimes(1);
});
