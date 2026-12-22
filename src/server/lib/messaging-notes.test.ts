// @vitest-environment node
import type { Request, Response } from 'express';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { requiresPeerTerms } from '@/lib/peer-contract';
import get from '@/server/api/messaging/notes/GET';
import put, { pruneExpiredNotes } from '@/server/api/messaging/notes/PUT';

const state = vi.hoisted(() => ({
  db: undefined as DatabaseSync | undefined, viewer: 'me', denied: false,
}));
vi.mock('./auth-session.js', () => ({ getAuthSession: async () => ({ user: { id: state.viewer } }) }));
vi.mock('./messaging-enforcement.js', () => ({ messagingDenial: async () => state.denied ? 'Restricted' : null }));
vi.mock('@/server/db/client.js', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy');
  return { db: drizzle(async (query, params) => {
    const statement = state.db!.prepare(query.replace(/on duplicate key update/i, 'on conflict(user_id) do update set'));
    if (/^select/i.test(query)) {
      statement.setReturnArrays(true);
      return { rows: statement.all(...params) };
    }
    return { rows: [statement.run(...params)] };
  }) };
});

const now = 1_800_000_000_000;
beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(now);
  state.viewer = 'me';
  state.denied = false;
  state.db = new DatabaseSync(':memory:');
  state.db.exec(`
    CREATE TABLE user(id TEXT PRIMARY KEY, name TEXT, username TEXT, image TEXT, avatar_preset TEXT,
      message_permission TEXT DEFAULT 'coven', profile_visibility TEXT DEFAULT 'coven',
      platform_role TEXT, deletion_requested_at TEXT, hide_online_status INTEGER);
    CREATE TABLE messaging_notes(user_id TEXT PRIMARY KEY, note_text TEXT, expires_at_ms INTEGER);
    CREATE TABLE messaging_privacy_settings(user_id TEXT PRIMARY KEY, who_can_message TEXT, presence_visibility TEXT);
    CREATE TABLE coven_connections(requester_id TEXT,receiver_id TEXT,status TEXT);
    CREATE TABLE peer_hides(viewer_id TEXT,member_id TEXT);
    CREATE TABLE community_blocks(blocker_id TEXT,blocked_id TEXT);
    CREATE TABLE user_follows(follower_id TEXT,following_id TEXT);
    CREATE TABLE user_presence(user_id TEXT,last_seen TEXT);
    INSERT INTO user(id) VALUES ('me'), ('friend'), ('other'), ('pending');
    INSERT INTO coven_connections VALUES('friend','me','accepted'), ('me','other','accepted'), ('pending','me','pending');
    INSERT INTO messaging_notes VALUES('friend','Moonlit',${now + 1000}), ('pending','Unshared',${now + 1000}), ('other','Expired',${now});
    INSERT INTO user_presence VALUES ('friend','${new Date(now).toISOString()}');
  `);
});
afterEach(() => { state.db?.close(); vi.restoreAllMocks(); });

async function request(method: 'GET' | 'PUT', body?: unknown) {
  const res = { set: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
  await (method === 'GET' ? get : put)({ body } as Request, res as unknown as Response);
  expect(res.set).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  return { status: res.status.mock.calls[0]?.[0] ?? 200, data: res.json.mock.calls[0][0] };
}

it('returns both directions of accepted friends, active notes only and permission-aware presence', async () => {
  const { data } = await request('GET');
  expect(data.members).toMatchObject([
    { id: 'me', note: null },
    { id: 'friend', note: { text: 'Moonlit', expiresAt: now + 1000 }, online: true },
    { id: 'other', note: null },
  ]);
  state.db!.exec("INSERT INTO messaging_privacy_settings VALUES ('friend','connections','nobody')");
  expect((await request('GET')).data.members[1].online).toBe(false);
  await pruneExpiredNotes();
  expect(state.db!.prepare('SELECT count(*) AS n FROM messaging_notes').get()?.n).toBe(2);
});

it.each([
  "INSERT INTO community_blocks VALUES ('friend','me')",
  "INSERT INTO community_blocks VALUES ('me','friend')",
  "INSERT INTO peer_hides VALUES ('me','friend')",
  "UPDATE user SET profile_visibility = 'private' WHERE id='friend'",
  "UPDATE user SET deletion_requested_at = 'now' WHERE id='friend'",
  "UPDATE user SET message_permission = 'nobody' WHERE id='friend'",
  "INSERT INTO messaging_privacy_settings VALUES ('me','nobody','everyone')",
])('withholds the entire entry after %s', async change => {
  state.db!.exec(change);
  const result = await request('GET');
  expect(result.status).toBe(200);
  expect(JSON.stringify(result.data)).not.toMatch(/friend|Moonlit/);
});

it('allows only a signed-in owner to create, replace or remove a note, enforces moderation and sets server expiry', async () => {
  const save = (text: unknown, userId = 'me') => request('PUT', { text, userId, expiresAt: 1 });
  expect((await save('new', 'friend')).status).toBe(409);
  expect((await save(null, 'friend')).status).toBe(409);
  for (const text of [false, '', '   ', '🌙'.repeat(61), 'two\nlines']) expect((await save(text)).status).toBe(400);
  expect(requiresPeerTerms('PUT', '/messaging/notes', { text: 'Moon' })).toBe(true);
  expect(requiresPeerTerms('PUT', '/messaging/notes', { text: null })).toBe(false);
  expect((await save('🌙'.repeat(60))).status).toBe(200);
  expect((await save('  The Star  ')).data.note).toEqual({ text: 'The Star', expiresAt: now + 86_400_000 });
  expect((await request('GET')).data.members[0].note.text).toBe('The Star');
  state.denied = true;
  expect((await save('restricted')).status).toBe(403);
  expect((await save(null)).status).toBe(200);
  expect((await request('GET')).data.members[0].note).toBeNull();
  state.viewer = '';
  expect((await request('GET')).status).toBe(401);
  expect((await save('anonymous')).status).toBe(401);
});
