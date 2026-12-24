// @vitest-environment node
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Request, Response } from 'express';
import type { Pool } from 'mysql2/promise';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPELLFUL_TEAM_ID, SPELLFUL_TEAM_NAME } from '@/lib/team-identity';

const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@/server/db/client.js', async () => {
  const { drizzle } = await import('drizzle-orm/mysql2');
  return { db: drizzle({ client: { query: mocks.query } as unknown as Pool }) };
});
vi.mock('./auth-session.js', () => ({ getAuthSession: async () => null }));
vi.mock('./daily-coven-question.js', () => ({ dailyCovenQuestion: async () => ({
  date: '2026-11-30', question: 'What are you learning?', prompt: 'Share your practice.',
}) }));

import { ensureTeamUser, SPELLFUL_TEAM_EMAIL } from './welcome-message';
import conversation from '../api/community/conversation/GET';

let fixture: DatabaseSync;
let beforeInsert: (() => void) | undefined;

// Keep Drizzle's real MySQL query builder and execute its queries against the
// fixture. Only INSERT DEFAULT/upsert syntax differs for these SQLite tables.
function sqliteInsert(sql: string) {
  const insert = /^(insert into `user`) \(([^)]+)\) values \(([^)]+)\)(.*)$/i.exec(sql);
  if (!insert) return sql;
  const columns = insert[2].split(',').map(value => value.trim());
  const values = insert[3].split(',').map(value => value.trim());
  const selected = values.flatMap((value, index) => value === 'default' ? [] : [index]);
  return `${insert[1]} (${selected.map(index => columns[index]).join(',')}) values (${selected.map(index => values[index]).join(',')})`
    + insert[4].replace(/ on duplicate key update /i, ' on conflict do update set ');
}

function addUser(id: string, name: string, email = `${id}@fixture.test`) {
  fixture.prepare('insert into user(id,name,email,profile_visibility) values (?,?,?,?)')
    .run(id, name, email, 'public');
}

function storedUser(id: string) {
  return fixture.prepare('select id,name,email,profile_visibility from user where id=?').get(id);
}

beforeEach(() => {
  beforeInsert = undefined;
  mocks.query.mockReset();
  fixture = new DatabaseSync(':memory:');
  fixture.exec(`
    create table user(id text primary key, name text, email text unique not null,
      email_verified integer, is_admin integer, profile_visibility text,
      deletion_requested_at text, platform_role text);
    create table community_categories(id integer primary key, is_active integer, members_only integer);
    create table community_posts(id integer primary key, user_id text references user(id), title text,
      category_id integer, audience text, is_hidden integer default 0, is_locked integer default 0,
      reply_policy text, allow_reshares integer, original_spark_id integer, original_reply_id integer);
    create table community_conversation_sources(source_key text primary key,
      post_id integer references community_posts(id), published integer);
    create table community_replies(id integer primary key, post_id integer references community_posts(id),
      user_id text references user(id), parent_id integer, body text, is_hidden integer, created_at text);
    insert into community_categories values (1,1,0);
  `);
  mocks.query.mockImplementation(async (config: { sql: string; rowsAsArray?: boolean }, params: (SQLInputValue | boolean)[]) => {
    if (/^insert into `user`/i.test(config.sql) && beforeInsert) {
      const insert = beforeInsert;
      beforeInsert = undefined;
      insert();
    }
    // MySQL accepts booleans. This SQLite fixture stores them as 0 and 1.
    const bound = params.map(value => typeof value === 'boolean' ? Number(value) : value);
    const statement = fixture.prepare(sqliteInsert(config.sql));
    if (/^select /i.test(config.sql)) {
      const rows = statement.all(...bound);
      return [config.rowsAsArray ? rows.map(Object.values) : rows, []];
    }
    const result = statement.run(...bound);
    return [{ affectedRows: Number(result.changes), insertId: Number(result.lastInsertRowid) }, []];
  });
});

afterEach(() => fixture.close());

describe('The High Coven system account', () => {
  it('renames the existing account while preserving its identity and established discussion', async () => {
    addUser(SPELLFUL_TEAM_ID, 'Spellful Team', SPELLFUL_TEAM_EMAIL);
    addUser('member', 'Spellful Team');
    fixture.prepare('insert into community_posts(id,user_id,title,category_id,audience) values (21,?,?,1,?)')
      .run(SPELLFUL_TEAM_ID, 'What are you learning?', 'public');
    fixture.exec("insert into community_conversation_sources values ('daily:2026-11-30',21,1)");
    await ensureTeamUser();
    expect(storedUser(SPELLFUL_TEAM_ID)).toEqual({
      id: SPELLFUL_TEAM_ID, name: SPELLFUL_TEAM_NAME, email: SPELLFUL_TEAM_EMAIL, profile_visibility: 'public',
    });
    expect(storedUser('member')?.name).toBe('Spellful Team');
    expect(fixture.prepare('select user_id from community_posts where id=21').get()?.user_id).toBe(SPELLFUL_TEAM_ID);
    expect(fixture.prepare('select post_id from community_conversation_sources').get()?.post_id).toBe(21);
    expect(fixture.prepare('select count(*) as total from user').get()?.total).toBe(2);
  });

  it('does not write an already-canonical account', async () => {
    addUser(SPELLFUL_TEAM_ID, SPELLFUL_TEAM_NAME, SPELLFUL_TEAM_EMAIL);
    await ensureTeamUser();
    expect(mocks.query.mock.calls).toHaveLength(1);
    expect(mocks.query.mock.calls[0][0].sql).toMatch(/^select /i);
  });

  it('does not rename a different account when its email collides with the system address', async () => {
    addUser('member', 'Member keeps their name', SPELLFUL_TEAM_EMAIL);
    await ensureTeamUser();
    expect(storedUser('member')).toEqual({
      id: 'member', name: 'Member keeps their name', email: SPELLFUL_TEAM_EMAIL, profile_visibility: 'public',
    });
    expect(storedUser(SPELLFUL_TEAM_ID)).toBeUndefined();
  });

  it('reconciles a legacy system row created concurrently after the initial lookup', async () => {
    beforeInsert = () => addUser(SPELLFUL_TEAM_ID, 'Spellful Team', SPELLFUL_TEAM_EMAIL);
    await ensureTeamUser();
    expect(storedUser(SPELLFUL_TEAM_ID)?.name).toBe(SPELLFUL_TEAM_NAME);
    expect(fixture.prepare('select count(*) as total from user').get()?.total).toBe(1);
  });

  it('serves an established daily thread with the new name even while its stored name is legacy', async () => {
    addUser(SPELLFUL_TEAM_ID, 'Spellful Team', SPELLFUL_TEAM_EMAIL);
    addUser('member', 'Spellful Team');
    const post = fixture.prepare('insert into community_posts(id,user_id,title,category_id,audience) values (?,?,?,1,?)');
    post.run(21, SPELLFUL_TEAM_ID, 'What are you learning?', 'public');
    post.run(22, 'member', 'A member question', 'public');
    fixture.exec(`insert into community_conversation_sources values ('daily:2026-11-30',21,1);
      insert into community_replies values (91,21,'member',null,'Learning tarot.',0,'2026-11-30 10:00:00')`);
    const response = () => ({ set: vi.fn().mockReturnThis(), json: vi.fn(), sendStatus: vi.fn() });
    const req = { method: 'GET', query: { source: 'daily' } } as unknown as Request;
    const team = response();
    await conversation(req, team as unknown as Response);
    expect(team.json).toHaveBeenCalledWith({
      id: 21, title: 'What are you learning?', author: SPELLFUL_TEAM_NAME, canReply: true, audience: 'public', allowReshares: true,
      preview: { id: 91, name: 'Spellful Team', body: 'Learning tarot.' }, answered: false,
    });
    expect(storedUser(SPELLFUL_TEAM_ID)?.name).toBe('Spellful Team');
    expect(fixture.prepare('select post_id from community_conversation_sources').get()?.post_id).toBe(21);

    fixture.exec('update community_conversation_sources set post_id=22');
    const member = response();
    await conversation(req, member as unknown as Response);
    expect(member.json).toHaveBeenCalledWith({
      id: 22, title: 'A member question', author: 'Spellful Team', canReply: true, audience: 'public', allowReshares: true, preview: null, answered: false,
    });
    expect(mocks.query.mock.calls.every(([config]) => /^select /i.test(config.sql))).toBe(true);
  });
});
