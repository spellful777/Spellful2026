// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/mysql-proxy';
import type { Request, Response } from 'express';
import covenReading from './GET';
const state = vi.hoisted(() => ({ viewer: 'me' }));
vi.mock('@/server/lib/auth-session', () => ({ getAuthSession: async () => state.viewer ? { user: { id: state.viewer } } : null }));
vi.mock('@/server/db/client', () => ({ get db() { return db; } }));
const sqlite = new DatabaseSync(':memory:');
const db = drizzle(async (sql, params) => {
  const statement = sqlite.prepare(sql);
  // Drizzle's MySQL driver consumes ordered columns, including duplicate names from joins.
  const raw = statement as typeof statement & { setReturnArrays(enabled: boolean): void };
  raw.setReturnArrays(true);
  return { rows: raw.all(...params.map((value) => typeof value === 'boolean' ? Number(value) : value)) };
});
sqlite.exec(`
  CREATE TABLE user(id TEXT PRIMARY KEY, username TEXT, message_permission TEXT, profile_visibility TEXT, zodiac_visibility TEXT, deletion_requested_at TEXT, platform_role TEXT);
  CREATE TABLE coven_reading_charts(user_id TEXT PRIMARY KEY, placements TEXT);
  CREATE TABLE coven_connections(id INTEGER, requester_id TEXT, receiver_id TEXT, status TEXT);
  CREATE TABLE community_blocks(id INTEGER, blocker_id TEXT, blocked_id TEXT);
  CREATE TABLE peer_hides(viewer_id TEXT, member_id TEXT);
  CREATE TABLE community_categories(id INTEGER, is_active INTEGER, members_only INTEGER);
  CREATE TABLE community_forum_memberships(category_id INTEGER, user_id TEXT);
  CREATE TABLE community_posts(id INTEGER, user_id TEXT, title TEXT, tags TEXT, audience TEXT, type TEXT, is_hidden INTEGER, category_id INTEGER, original_spark_id INTEGER, original_reply_id INTEGER);
  CREATE TABLE community_replies(id INTEGER, user_id TEXT, parent_id INTEGER, post_id INTEGER, is_hidden INTEGER);
  INSERT INTO community_categories VALUES(1, 1, 0);
`);
beforeEach(() => {
  state.viewer = 'me';
  sqlite.exec(`DELETE FROM user; DELETE FROM coven_reading_charts; DELETE FROM coven_connections; DELETE FROM community_blocks; DELETE FROM community_posts;
    INSERT INTO user (id, username, message_permission, profile_visibility, zodiac_visibility)
      VALUES('me','owner','coven','coven','coven'),('friend','jules','coven','coven','coven');
    INSERT INTO coven_connections VALUES(1,'friend','me','accepted');
    INSERT INTO coven_reading_charts VALUES('me','{"kind":"sign","sign":"Pisces"}'),('friend','{"kind":"sign","sign":"Virgo"}');`);
});
async function read() {
  const res = { set: vi.fn(), json: vi.fn(), sendStatus: vi.fn() };
  await covenReading({ query: { tz: 'UTC' } } as unknown as Request, res as unknown as Response);
  expect(res.set).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  return { data: res.json.mock.calls[0]?.[0], status: res.sendStatus.mock.calls[0]?.[0] };
}
it('returns only a pair reading and username from two accepted participants', async () => {
  const { data } = await read();
  expect(data.connection.username).toBe('jules');
  expect(Object.keys(data.connection).sort()).toEqual(['canMessage', 'reading', 'username']);
  expect(data.connection.reading.theirs.position).toBe('Virgo');
});
it.each([
  "DELETE FROM coven_reading_charts WHERE user_id='me'", "DELETE FROM coven_reading_charts WHERE user_id='friend'",
  "UPDATE coven_connections SET status='pending'", 'DELETE FROM coven_connections',
  "INSERT INTO community_blocks VALUES(1,'friend','me')", "INSERT INTO community_blocks VALUES(1,'me','friend')",
  "UPDATE user SET zodiac_visibility='private' WHERE id='friend'", "UPDATE user SET profile_visibility='private' WHERE id='me'",
  "UPDATE coven_reading_charts SET placements='malformed' WHERE user_id='friend'",
])('withdraws the card on the next read (%s)', async sql => {
  sqlite.exec(sql);
  expect((await read()).data.connection).toBeNull();
});
it('only shows visible Coven answers from accepted, unblocked connections', async () => {
  sqlite.exec("DELETE FROM coven_reading_charts");
  const { day } = (await read()).data;
  const put = sqlite.prepare(`INSERT INTO community_posts (id, user_id, title, tags, audience, type, is_hidden, category_id)
    VALUES(?, 'friend', 'A good song', ?, ?, 'spark', ?, 1)`);
  put.run(1, 'hexley-daily-' + day, 'coven', 0); put.run(2, 'hexley-daily-' + day, 'coven', 1);
  put.run(3, 'hexley-daily-' + day, 'public', 0);
  expect((await read()).data.answers.map((a: {postId:number}) => a.postId)).toEqual([1]);
  sqlite.exec("INSERT INTO community_blocks VALUES(1,'friend','me')");
  expect((await read()).data.answers).toEqual([]);
});
it('requires authentication', async () => { state.viewer = ''; expect((await read()).status).toBe(401); });
