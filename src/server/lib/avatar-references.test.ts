// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import type { SQL } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock('@/server/db/client.js', () => ({ db: { execute: fixture.execute } }));
import { hasLiveAvatarReference } from './avatar-references';

const filename = '12345678-1234-4321-8765-123456789abc.png';
const url = '/airo-assets/uploads/avatars/' + filename;
const dialect = new MySqlDialect();
let sqlite: DatabaseSync;
beforeEach(() => {
  sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    CREATE TABLE user (image TEXT, avatar_preset TEXT, cover_image TEXT, featured_about TEXT, social_links TEXT, bio TEXT);
    CREATE TABLE profile_gallery (image_url TEXT);
    CREATE TABLE community_posts (image_url TEXT, body TEXT, title TEXT);
    CREATE TABLE community_replies (body TEXT);
    CREATE TABLE group_conversations (avatar_url TEXT);
    CREATE TABLE group_messages (content TEXT);
    CREATE TABLE conversation_drafts (content TEXT);
    CREATE TABLE grimoire_entries (content TEXT, notes TEXT, metadata TEXT);
    CREATE TABLE timeline_entries (content TEXT, metadata TEXT);
    CREATE TABLE profile_guestbook_entries (text TEXT);
    CREATE TABLE spell_reviews (body TEXT);
    CREATE TABLE review_replies (body TEXT);
  `);
  fixture.execute.mockReset().mockImplementation(async (statement: SQL) => {
    const query = dialect.sqlToQuery(statement);
    return [sqlite.prepare(query.sql).all(...query.params as string[])];
  });
});
afterEach(() => { sqlite.close(); });

it('detects removal of a current photo without returning account data', async () => {
  expect(await hasLiveAvatarReference(filename)).toBe(false);
  sqlite.prepare('INSERT INTO user (image) VALUES (?)').run(url);
  expect(await hasLiveAvatarReference(filename)).toBe(true);
  sqlite.exec("UPDATE user SET image = '/assets/default-hat.png'");
  expect(await hasLiveAvatarReference(filename)).toBe(false);
});

it.each([
  ['user', 'avatar_preset', url],
  ['user', 'cover_image', 'https://spellful.com' + url],
  ['user', 'featured_about', JSON.stringify({ url: 'https://old.example' + url + '?v=1' })],
  ['profile_gallery', 'image_url', 'https://old.example' + url],
  ['community_posts', 'image_url', 'https://spellful.com' + url],
  ['community_replies', 'body', `<p><img src="${url}"></p>`],
  ['group_conversations', 'avatar_url', url],
  ['grimoire_entries', 'content', `<img src="${url}">`],
])('preserves an avatar reused in %s.%s', async (table, field, value) => {
  // Identifiers above are fixed fixture constants, never member input.
  sqlite.prepare(`INSERT INTO ${table} (${field}) VALUES (?)`).run(value);
  expect(await hasLiveAvatarReference(filename)).toBe(true);
});

it('fails closed for database errors, malformed results and non-upload filenames', async () => {
  fixture.execute.mockRejectedValueOnce(new Error('offline'));
  await expect(hasLiveAvatarReference(filename)).rejects.toThrow('offline');
  fixture.execute.mockResolvedValueOnce([[]]);
  await expect(hasLiveAvatarReference(filename)).rejects.toThrow('incomplete');
  await expect(hasLiveAvatarReference('../private.png')).rejects.toThrow('Invalid');
});
