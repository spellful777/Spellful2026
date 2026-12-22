// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { generateKeyPairSync } from 'node:crypto';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { getTableColumns, getTableName, type SQL } from 'drizzle-orm';
import { conversations, messages, messageRequests, conversationUserState } from '@/server/db/schema';

const fixture = vi.hoisted(() => ({
  database: undefined as DatabaseSync | undefined,
  viewer: 'recipient' as string | null,
}));
vi.mock('./auth-session.js', () => ({ getAuthSession: async () => fixture.viewer ? { user: { id: fixture.viewer } } : null }));
vi.mock('./welcome-message.js', () => ({ SPELLFUL_TEAM_ID: 'team', SPELLFUL_TEAM_NAME: 'Spellful' }));
vi.mock('./messaging-enforcement.js', () => ({ messagingDenial: async () => null }));
vi.mock('./peer-metrics.js', () => ({ delivered: vi.fn(), productCount: vi.fn() }));
vi.mock('./push-notify.js', () => ({ sendPushToUser: async () => undefined }));
vi.mock('@/server/db/client.js', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy');
  const { MySqlDialect } = await import('drizzle-orm/mysql-core');
  const adapter = drizzle(async (query, params) => {
    const statement = fixture.database!.prepare(query.replace(/ for update/ig, ''));
    if (/^\s*(delete|update|insert)/i.test(query)) {
      const changes = statement.run(...params);
      return { rows: [{ affectedRows: changes.changes, insertId: changes.lastInsertRowid }] };
    }
    statement.setReturnArrays(true);
    return { rows: statement.all(...params) };
  });
  const connection = {
    select: adapter.select.bind(adapter),
    update: adapter.update.bind(adapter),
    delete: adapter.delete.bind(adapter),
    insert: adapter.insert.bind(adapter),
    execute: async (query: SQL) => {
      const compiled = new MySqlDialect().sqlToQuery(query);
      const sql = compiled.sql.replace(/ FOR UPDATE/ig, '').replace('INSERT IGNORE','INSERT OR IGNORE').replaceAll('NOW()', "'2026-11-30 12:00:00'");
      const statement = fixture.database!.prepare(sql);
      if (/^\s*(delete|update|insert)/i.test(sql)) {
        const changes = statement.run(...compiled.params as SQLInputValue[]);
        return [{ affectedRows: changes.changes, insertId: changes.lastInsertRowid }, []];
      }
      return [statement.all(...compiled.params as SQLInputValue[]), []];
    },
  };
  return { db: { ...connection, transaction: (work: (conn: typeof connection) => unknown) => work(connection) } };
});

import start from '../api/conversations/POST';
import handler from '../api/conversations/[id]/messages/GET';
import typing from '../api/conversations/[id]/typing/POST';
import accept from '../api/message-requests/[id]/accept/POST';
import reaction from '../api/messages/[id]/reactions/GET';
import since from '../api/conversations/[id]/messages/since/GET';
import read from '../api/conversations/[id]/read/PATCH';
import receipts from '../api/conversations/[id]/receipts/GET';
import mutate from '../api/messages/[id]/PATCH';
import send from '../api/conversations/[id]/messages/POST';
import requests from '../api/message-requests/GET';
import inbox from '../api/conversations/GET';
import { accountPermission, contactPolicy, inboxPermission } from './dm-permissions';

async function request(query: Record<string, string> = {}, conversation = '1',
  route: (req: Request<{ id: string }>, res: Response) => unknown = handler, body: unknown = {}) {
  const output: { status: number; body?: any } = { status: 200 };
  const response = {
    set() { return response; },
    status(status: number) { output.status = status; return response; },
    json(body: unknown) { output.body = body; return response; },
  };
  await route({ params: { id: conversation }, query, body } as unknown as Request<{ id: string }>, response as unknown as Response);
  return output;
}

beforeEach(() => {
  fixture.database?.close();
  fixture.database = new DatabaseSync(':memory:');
  fixture.viewer = 'recipient';

  for (const table of [conversations, messages, messageRequests, conversationUserState]) {
    const definitions = Object.values(getTableColumns(table)).map(column => `\`${column.name}\` ${column.dataType === 'number' || column.dataType === 'boolean' ? 'INTEGER' : 'TEXT'}`);
    fixture.database.exec(`CREATE TABLE \`${getTableName(table)}\` (${definitions.join(',').replace('id` INTEGER', 'id` INTEGER PRIMARY KEY AUTOINCREMENT')})`);
  }
  if (!Object.values(getTableColumns(messages)).some(column => column.name === 'source_draft_id')) {
    fixture.database.exec('ALTER TABLE messages ADD COLUMN source_draft_id INTEGER');
  }
  fixture.database.exec(`
    CREATE UNIQUE INDEX uq_dm_draft_send ON messages (conversation_id, sender_id, source_draft_id);
    CREATE TABLE user (id TEXT, message_permission TEXT, deletion_requested_at TEXT, name TEXT, username TEXT, image TEXT);
    INSERT INTO user(id,message_permission) VALUES ('sender','open'), ('recipient','requests'), ('someone-else','coven');
    CREATE TABLE user_public_keys(user_id TEXT, public_key TEXT);
    CREATE TABLE community_blocks(blocker_id TEXT, blocked_id TEXT);
    CREATE TABLE user_follows(follower_id TEXT, following_id TEXT);
    CREATE TABLE coven_connections(id INTEGER PRIMARY KEY, requester_id TEXT, receiver_id TEXT, status TEXT);
    CREATE TABLE messaging_privacy_settings(user_id TEXT, who_can_message TEXT, show_typing_indicators INTEGER, show_read_receipts INTEGER);
    CREATE TABLE message_user_hidden(user_id TEXT, message_id INTEGER);
    CREATE TABLE message_reactions (message_id INTEGER, emoji TEXT, user_id TEXT, created_at TEXT);
    INSERT INTO conversations(id, participant1_id, participant2_id) VALUES (1, 'sender', 'recipient'), (2, 'sender', 'someone-else');
  `);
  const insert = fixture.database.prepare(`INSERT INTO messages(id, conversation_id, sender_id, ciphertext, iv, status, system_message, created_at) VALUES (?, ?, 'sender', '', '', 'sent', ?, '2026-11-30 11:00:00')`);
  for (let i = 1; i <= 300; i++) insert.run(i, 1, `Message ${i}`);
  insert.run(999, 2, 'Other recipient only');
});
afterAll(() => fixture.database?.close());

describe('exact Messenger notification destinations', () => {
  it('loads an old target and a bounded chronological context beyond the newest page', async () => {
    const latest = await request();
    expect(latest.body.messages.map((message: { id: number }) => message.id)).not.toContain(70);
    expect(fixture.database!.prepare('SELECT read_at FROM messages WHERE id = 300').get()?.read_at).toBeNull();
    const target = await request({ target: '70' });
    expect(target.status).toBe(200);
    expect(target.body.targetId).toBe(70);
    expect(target.body.messages).toHaveLength(100);
    expect(target.body.messages[0].id).toBe(21);
    expect(target.body.messages.at(-1).id).toBe(120);
    expect(target.body.messages.some((message: { id: number }) => message.id === 70)).toBe(true);
    expect(target.body).toMatchObject({ hasMore: true, hasNewer: true });
  });

  it('rejects a message from a different conversation without returning surrounding messages', async () => {
    expect(await request({ target: '999' })).toEqual({ status: 404, body: { error: 'Message unavailable' } });
    expect(await request({ target: '999' }, '2')).toEqual({ status: 403, body: { error: 'Forbidden' } });
  });

  it.each(['deleted_at = \'2026-11-30 11:01:00\'', "status = 'trashed'", "status = 'draft'"])('does not expose an unavailable target (%s)', async update => {
    fixture.database!.exec(`UPDATE messages SET ${update} WHERE id = 70`);
    expect((await request({ target: '70' })).status).toBe(404);
    expect(fixture.database!.prepare('SELECT read_at FROM messages WHERE id = 300').get()?.read_at).toBe(null);
  });

  it('does not resurrect a cleared message or expose a blocked conversation', async () => {
    fixture.database!.exec(`INSERT INTO conversation_user_state(user_id,conversation_id,cleared_through_message_id) VALUES ('recipient',1,80)`);
    expect((await request({ target: '70' })).status).toBe(404);
    fixture.database!.exec("INSERT INTO community_blocks VALUES ('sender','recipient')");
    expect((await request({ target: '100' })).status).toBe(404);
  });

  it('previews a pending request without marking it read and refuses declined requests', async () => {
    fixture.database!.exec(`INSERT INTO message_requests(id,conversation_id,requester_id,recipient_id,status) VALUES (1,1,'sender','recipient','pending')`);
    expect((await request({ target: '70' })).status).toBe(200);
    expect(fixture.database!.prepare('SELECT read_at FROM messages WHERE id = 70').get()?.read_at).toBe(null);
    fixture.database!.exec("UPDATE message_requests SET status = 'declined'");
    expect((await request({ target: '70' })).status).toBe(404);
  });

  it('requires authentication and validates target identifiers', async () => {
    expect((await request({ target: '-1' })).status).toBe(400);
    fixture.viewer = null;
    expect((await request({ target: '70' })).status).toBe(401);
  });
});

describe('member-specific inbox lifecycle', () => {
  const encrypted = { iv: 'a'.repeat(16), ciphertext: 'b'.repeat(24) };
  it('checks both public keys inside writes and preserves a draft across a concurrent reset', async () => {
    const point = () => JSON.stringify(generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).publicKey.export({ format: 'jwk' }));
    const senderPublicKey = point();
    const recipientPublicKey = point();
    const pair = { senderPublicKey, recipientPublicKey };
    const db = fixture.database!;
    db.prepare("INSERT INTO user_public_keys VALUES ('recipient', ?), ('sender', ?)").run(senderPublicKey, recipientPublicKey);
    const draft = await request({}, '1', send, { ...encrypted, ...pair, status: 'draft' });
    expect(draft.status).toBe(201);
    const draftId = String(draft.body.id);
    const rotated = point();
    db.prepare("UPDATE user_public_keys SET public_key=? WHERE user_id='sender'").run(rotated);
    expect((await request({}, draftId, mutate, { ...pair, status: 'sent' })).status).toBe(409);
    expect((await request({}, '1', send, { ...encrypted, ...pair, status: 'draft' })).status).toBe(409);
    expect((await request({}, '1', send, { ...encrypted, ...pair })).status).toBe(409);
    expect((await request({}, '1', send, { ...encrypted, recipientPublicKey: rotated })).status).toBe(409);
    expect(db.prepare('SELECT status FROM messages WHERE id=?').get(draftId)?.status).toBe('draft');
    const sent = await request({}, '1', send, { ...encrypted, senderPublicKey, recipientPublicKey: rotated });
    expect(sent.status).toBe(201);
    expect((await request({}, String(sent.body.id), mutate, { ...encrypted, ...pair })).status).toBe(409);
    db.prepare("UPDATE user_public_keys SET public_key=? WHERE user_id='recipient'").run(point());
    expect((await request({}, '1', send, { ...encrypted, senderPublicKey, recipientPublicKey: rotated })).status).toBe(409);
  });

  it('merges strict legacy choices and preserves explicit open or request decisions', () => {
    expect(inboxPermission('everyone', 'everyone')).toBe('requests');
    expect(inboxPermission('coven', 'requests')).toBe('connections');
    expect(inboxPermission('open', 'nobody')).toBe('nobody');
    expect(inboxPermission('nobody', 'everyone')).toBe('nobody');
    expect(inboxPermission(accountPermission('everyone'), 'everyone')).toBe('everyone');
    expect(contactPolicy('requests', false)).toBe('request');
    expect(contactPolicy('connections', false)).toBe('deny');
    expect(contactPolicy('nobody', true)).toBe('deny');
  });

  it('distinguishes mutual followers from accepted Coven connections and fails closed on conflicting audiences', async () => {
    expect(inboxPermission('mutuals','connections')).toBe('nobody');
    expect(inboxPermission('coven','mutuals')).toBe('nobody');
    expect(inboxPermission('open','mutuals')).toBe('mutuals');
    expect(inboxPermission('mutuals','everyone')).toBe('mutuals');
    expect(inboxPermission('mutuals','requests')).toBe('nobody');
    expect(accountPermission('mutuals')).toBe('mutuals');
    expect(contactPolicy('connections',false,true)).toBe('deny');
    expect(contactPolicy('mutuals',true,false)).toBe('deny');
    expect(contactPolicy('mutuals',false,true)).toBe('allow');
    fixture.database!.exec(`
      UPDATE user SET message_permission='mutuals' WHERE id='recipient';
      INSERT INTO messaging_privacy_settings VALUES ('recipient','mutuals',1,1);
      INSERT INTO coven_connections(requester_id,receiver_id,status) VALUES('sender','recipient','accepted');
      INSERT INTO user_follows VALUES('sender','recipient');
    `);
    fixture.viewer='sender';
    const startChat=()=>request({},'1',start,{recipientId:'recipient'});
    expect((await startChat()).status).toBe(403);
    expect((await request({},'1',send,encrypted)).status).toBe(403);
    fixture.database!.exec("INSERT INTO user_follows VALUES('recipient','sender')");
    expect((await startChat()).status).toBe(200);
    expect((await request({},'1',send,encrypted)).status).toBe(201);
    fixture.database!.exec("DELETE FROM user_follows WHERE follower_id='sender'");
    expect((await request({},'1',send,encrypted)).status).toBe(403);
    fixture.viewer='recipient';
    expect((await request({},'1',inbox)).body.conversations[0].unreadCount).toBe(0);
    fixture.database!.exec("INSERT INTO message_requests(id,conversation_id,requester_id,recipient_id,status) VALUES (1,1,'sender','recipient','pending')");
    expect((await request({},'1',requests)).body.requests).toHaveLength(0);
    expect((await request({},'1',accept)).status).toBe(404);
    fixture.database!.exec("INSERT INTO user_follows VALUES('sender','recipient')");
    expect((await request({},'1',requests)).body.requests).toHaveLength(1);
    expect((await request()).status).toBe(200);
  });

  it('never sends a restored draft, including via the old restore action', async () => {
    const saved = await request({}, '1', send, { ...encrypted, status: 'draft' });
    expect(saved.status).toBe(201);
    const next = await request({}, '1', send, { ...encrypted, status: 'draft' });
    const draftId = String(next.body.id);
    expect((await request({ status: 'draft' })).body.messages).toHaveLength(1);
    expect((await request({}, draftId, mutate, { status: 'trashed' })).status).toBe(200);
    expect((await request({}, draftId, mutate, { status: 'sent' })).status).toBe(409);
    expect((await request({}, draftId, mutate, { restore: true })).status).toBe(200);
    expect((await request({ status: 'draft' })).body.messages).toHaveLength(1);
    fixture.viewer = 'sender';
    expect((await request({ target: draftId })).status).toBe(404);
    fixture.database!.exec("UPDATE user SET message_permission='nobody' WHERE id='sender'");
    fixture.viewer = 'recipient';
    expect((await request({}, draftId, mutate, { status: 'sent' })).status).toBe(403);
    expect((await request({ status: 'draft' })).body.messages).toHaveLength(1);
  });

  it('preserves a newer draft and makes retries idempotent', async () => {
    const old = await request({}, '1', send, { ...encrypted, status: 'draft' });
    const newer = await request({}, '1', send, { ...encrypted, status: 'draft' });
    const payload = { ...encrypted, draftId: old.body.id, idempotencyKey: 'first-send' };
    const sent = await request({}, '1', send, payload);
    expect(sent.status).toBe(201);
    expect((await request({}, '1', send, payload)).body).toMatchObject({ id: sent.body.id, duplicate: true });
    expect((await request({ status: 'draft' })).body.messages[0]?.id).toBe(newer.body.id);
  });

  it('uses a durable draft receipt across different tabs, a lost response and a move to trash', async () => {
    const saved = await request({}, '1', send, { ...encrypted, status: 'draft' });
    const first = await request({}, '1', send, { ...encrypted, draftId: saved.body.id, idempotencyKey: 'tab-one' });
    expect(first.status).toBe(201);
    const again = await request({}, '1', send, { ...encrypted, draftId: saved.body.id, idempotencyKey: 'tab-two' });
    expect(again.body).toMatchObject({ id: first.body.id, duplicate: true });
    expect((await request({}, String(saved.body.id), mutate, {status:'sent'})).body).toMatchObject({ id:first.body.id, duplicate:true });
    expect((await request({}, String(first.body.id), mutate, {status:'trashed'})).status).toBe(200);
    const late = await request({}, '1', send, { ...encrypted, draftId: saved.body.id, idempotencyKey: 'tab-one' });
    expect(late.body).toMatchObject({id:first.body.id, duplicate:true});
    fixture.viewer='sender';
    expect((await request({afterId:'300'}, '1', since)).body).toHaveLength(0);
  });

  it('retries an explicit Send now safely and creates exactly one visible message', async () => {
    const saved = await request({}, '1', send, { ...encrypted, status: 'draft' });
    const id = String(saved.body.id);
    const sent = await request({}, id, mutate, { status: 'sent' });
    expect(sent.status).toBe(200);
    expect(sent.body.id).toBeGreaterThan(saved.body.id);
    expect((await request({}, id, mutate, { status: 'sent' })).body).toMatchObject({ id: sent.body.id, duplicate: true });
    expect((await request({ status: 'draft' })).body.messages).toHaveLength(0);
    fixture.viewer = 'sender';
    const catchUp = (await request({ afterId: '300' }, '1', since)).body;
    expect(catchUp).toHaveLength(1);
    expect(catchUp[0]).not.toHaveProperty('idempotencyKey');
    expect((await request()).body.messages.at(-1)).not.toHaveProperty('idempotencyKey');
  });

  it('hides messages across history, previews and catch-up without affecting the other member', async () => {
    expect((await request({}, '300', mutate, { deleteForMe: true })).status).toBe(200);
    expect((await request({ target: '300' })).status).toBe(404);
    expect((await request({ afterId: '298' }, '1', since)).body.map((row:{id:number}) => row.id)).toEqual([299]);
    expect((await request({}, '1', inbox)).body.conversations[0]).toMatchObject({ unreadCount: 299, lastMessage: { id: 299 } });
    fixture.viewer = 'sender';
    expect((await request({ target: '300' })).status).toBe(200);
  });

  it('applies the same request, privacy and block rules to previews and live fetches', async () => {
    fixture.database!.exec("INSERT INTO message_requests(id,conversation_id,requester_id,recipient_id,status) VALUES (1,1,'sender','recipient','pending')");
    expect((await request({}, '1', requests)).body.requests).toHaveLength(1);
    expect((await request({}, '1', since)).status).toBe(404);
    expect((await request({}, '1', read, { throughId: 300 })).status).toBe(404);
    fixture.database!.exec("UPDATE user SET message_permission='nobody' WHERE id='recipient'");
    expect((await request({}, '1', requests)).body.requests).toHaveLength(0);
    expect((await request()).status).toBe(404);
    fixture.database!.exec("UPDATE user SET message_permission='open'; INSERT INTO community_blocks VALUES ('recipient','sender')");
    expect((await request({}, '1', requests)).body.requests).toHaveLength(0);
    expect((await request({}, '1', since)).status).toBe(404);
    expect((await request({}, '1', inbox)).body.conversations).toHaveLength(0);
  });

  it('gates first contact, typing and later responses while a request is pending', async () => {
    fixture.viewer = 'sender';
    fixture.database!.exec("DELETE FROM messages WHERE conversation_id=1; UPDATE user SET message_permission='everyone' WHERE id='recipient'");
    expect((await request({}, '1', typing)).status).toBe(200);
    const sent = await request({}, '1', send, encrypted);
    expect(sent.body.pending).toBe(true);
    expect((await request({}, '1', send, encrypted)).status).toBe(403);
    fixture.viewer = 'recipient';
    expect((await request({}, '1', requests)).body.requests).toHaveLength(1);
    expect((await request({}, '1', inbox)).body.conversations).toHaveLength(0);
    expect((await request({}, String(sent.body.id), reaction)).status).toBe(404);
    fixture.database!.exec("INSERT INTO community_blocks VALUES ('recipient','sender')");
    expect((await request({}, '1', accept)).status).toBe(404);
    expect((await request({}, String(sent.body.id), reaction)).status).toBe(404);
    expect((await request({}, '1', requests)).body.requests).toHaveLength(0);
  });

  it('paginates pinned threads first and carries preview keys in the page', async () => {
    fixture.database!.exec(`
      INSERT INTO user_public_keys VALUES ('sender','public-key');
      INSERT INTO conversation_user_state(user_id,conversation_id,is_pinned) VALUES ('recipient',1,1);
      INSERT INTO conversations(id,participant1_id,participant2_id,updated_at) VALUES (3,'recipient','someone-else','2026-12-01');
      INSERT INTO messages(id,conversation_id,sender_id,status) VALUES (1001,3,'someone-else','sent');
    `);
    const first = (await request({ limit:'1' }, '1', inbox)).body;
    expect(first.hasMore).toBe(true);
    expect(first.conversations[0]).toMatchObject({ id:1, isPinned:true, otherUser:{ publicKey:'public-key' } });
    const second = (await request({ limit:'1', offset:'1' }, '1', inbox)).body;
    expect(second.conversations[0].id).toBe(3);
    expect(second.hasMore).toBe(false);
  });

  it('requires visible read boundaries and keeps disabled receipts private even if later enabled', async () => {
    fixture.database!.exec("INSERT INTO messaging_privacy_settings VALUES ('recipient','requests',0,0)");
    expect((await request({}, '1', read, { throughId: 999 })).status).toBe(404);
    expect((await request({}, '1', read, { throughId: 298 })).status).toBe(200);
    expect((await request({}, '1', inbox)).body.conversations[0].unreadCount).toBe(2);
    fixture.database!.exec('UPDATE messaging_privacy_settings SET show_read_receipts=1');
    fixture.viewer = 'sender';
    expect((await request({}, '1', receipts)).body.lastReadMessageId).toBeNull();
    expect((await request()).body.messages.at(-3)).toMatchObject({ readAt: null, deliveredAt: null });
    fixture.viewer = 'recipient';
    expect((await request({}, '1', read, { throughId: 299 })).status).toBe(200);
    fixture.viewer = 'sender';
    expect((await request({}, '1', receipts)).body.lastReadMessageId).toBe(299);
  });
});
