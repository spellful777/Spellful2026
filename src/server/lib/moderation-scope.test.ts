// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import express, { type Request } from 'express';
import request from 'supertest';
import { sql, type SQL } from 'drizzle-orm';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({
  connection: undefined as import('node:sqlite').DatabaseSync | undefined,
  failAudit: false,
}));
vi.mock('@/server/lib/auth-session.js', () => ({ getAuthSession: async (req: Request) => {
  const id = req.get('x-test-member');
  return id ? { user: { id, platformRole: req.get('x-test-role') ?? 'moderator' } } : null;
} }));
vi.mock('@/server/db/client.js', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy');
  // Run the handlers' real MySQL-dialect SELECT predicates against a disposable
  // SQLite database. Only row locks and DEFAULT insertion syntax are translated;
  // this fixture does not claim to verify MySQL concurrency or a live deployment.
  const db = drizzle(async (statement, params, method) => {
    let query = statement.replace(/ for update$/i, '');
    if (method === 'all') {
      const rows = fixture.connection!.prepare(query).all(...params);
      return { rows: rows.map(row => Object.values(row)) };
    }
    if (/^insert into `community_mod_actions`/i.test(query) && fixture.failAudit) {
      throw new Error('Synthetic audit failure');
    }
    const insert = query.match(/^(insert into `\w+`) \(([^)]+)\) values \(([^)]+)\)$/i);
    if (insert) {
      const columns = insert[2].split(', '), values = insert[3].split(', ');
      query = `${insert[1]} (${columns.filter((_, i) => values[i] !== 'default').join(', ')}) values (${values.filter(value => value !== 'default').join(', ')})`;
    }
    const result = fixture.connection!.prepare(query).run(...params);
    return { rows: [{ insertId: Number(result.lastInsertRowid), affectedRows: Number(result.changes) }] };
  });
  Object.defineProperty(db, 'transaction', { value: async (run: (tx: typeof db) => Promise<unknown>) => {
    fixture.connection!.exec('begin');
    try { const result = await run(db); fixture.connection!.exec('commit'); return result; }
    catch (error) { fixture.connection!.exec('rollback'); throw error; }
  } });
  return { db };
});

import { moderationPostScope, moderationReplyScope, moderationReportScope } from './moderation-scope';
import { communityPosts, communityReplies } from '../db/schema';
import queue from '../api/admin/moderator/queue/GET';
import reportList from '../api/admin/community/reports/GET';
import resolveReport from '../api/admin/community/reports/[id]/PATCH';
import changePost from '../api/admin/community/posts/[id]/PATCH';
import changeReply from '../api/admin/community/replies/[id]/PATCH';
import modLog from '../api/admin/community/mod-log/GET';
import changeCategory from '../api/admin/community/categories/[id]/PATCH';
import announcement from '../api/admin/community/announcements/POST';
import badge from '../api/admin/community/badges/POST';

const app = express();
app.use(express.json());
app.get('/queue', queue);
app.get('/reports', reportList);
app.patch('/reports/:id', resolveReport);
app.patch('/posts/:id', changePost);
app.patch('/replies/:id', changeReply);
app.get('/mod-log', modLog);
app.patch('/categories/:id', changeCategory);
app.post('/announcements', announcement);
app.post('/badges', badge);

function execute(query: SQL) {
  const compiled = new MySqlDialect().sqlToQuery(query);
  return fixture.connection!.prepare(compiled.sql).all(...compiled.params as (string | number)[]);
}
function ids(query: SQL) { return execute(query).map(row => row.id); }
function asModerator(method: 'get' | 'patch' | 'post', path: string, role = 'moderator', member = 'mod-a') {
  return request(app)[method](path).set('x-test-member', member).set('x-test-role', role);
}

beforeEach(() => {
  fixture.connection = new DatabaseSync(':memory:');
  fixture.failAudit = false;
  fixture.connection.exec(`
    create table user(id text primary key, name text, username text, bio text);
    create table community_categories(id integer primary key, slug text);
    create table community_moderator_assignments(id integer primary key, user_id text, forum_slug text, expires_at text);
    create table community_posts(id integer primary key, category_id integer, user_id text, title text, is_hidden integer default 0, is_pinned integer default 0, is_locked integer default 0);
    create table community_replies(id integer primary key, post_id integer, user_id text, body text, is_hidden integer default 0);
    create table community_reports(id integer primary key, reporter_id text, target_type text, target_id integer, target_string_id text, reason text, details text, status text default 'pending', resolved_by text, resolved_at text, created_at text);
    create table community_mod_actions(id integer primary key, mod_id text, target_type text, target_id text, action text, reason text, created_at text default CURRENT_TIMESTAMP);
    create table community_welcome_pin(slot integer primary key, post_id integer);
    insert into user values ('reporter','Synthetic Reporter','synthetic-reporter',''),('author','Synthetic Author','synthetic-author','');
    insert into community_categories values (1,'tarot'),(2,'astrology'),(3,'moon');
    insert into community_moderator_assignments values
      (1,'mod-a','tarot',null),(2,'mod-b','astrology',null),
      (3,'expired','tarot','2000-01-01 00:00:00'),(4,'future','moon','2999-01-01 00:00:00');
    insert into community_posts(id,category_id,user_id,title) values
      (1,1,'author','Tarot post'),(2,2,'author','Astrology post'),(3,3,'author','Moon post');
    insert into community_replies(id,post_id,user_id,body) values
      (11,1,'author','Tarot reply'),(21,2,'author','Astrology reply'),(31,3,'author','Moon reply'),(99,999,'author','Orphan');
    insert into community_reports(id,reporter_id,target_type,target_id,reason,details,created_at) values
      (101,'reporter','post',1,'harassment','Tarot details','2026-01-01 00:00:00'),
      (102,'reporter','post',2,'harassment','Private astrology details','2026-02-01 00:00:00'),
      (103,'reporter','reply',11,'spam','Tarot reply details','2026-01-02 00:00:00'),
      (104,'reporter','reply',21,'spam','Private astrology reply details','2026-02-02 00:00:00'),
      (105,'reporter','profile',0,'harassment','Private profile details','2026-02-03 00:00:00'),
      (106,'reporter','post',999,'spam','Deleted target','2026-02-04 00:00:00'),
      (107,'reporter','reply',99,'spam','Orphan target','2026-02-05 00:00:00');
    update community_reports set target_string_id='author' where id=105;
  `);
});
afterEach(() => fixture.connection!.close());

describe('forum-scoped moderation authorization', () => {
  it('restricts post and reply access to the target forum, independently of common authors', () => {
    expect(ids(sql`select id from community_posts where ${moderationPostScope('mod-a', false, communityPosts.id)} order by id`)).toEqual([1]);
    expect(ids(sql`select id from community_replies where ${moderationReplyScope('mod-a', false, communityReplies.id)} order by id`)).toEqual([11]);
    expect(ids(sql`select id from community_reports where ${moderationReportScope('mod-a', false)} order by id`)).toEqual([101,103]);
  });

  it('rejects absent, expired and revoked assignments and unresolvable targets', () => {
    for (const member of ['unassigned', 'expired', "mod-a' OR 1=1 --"]) {
      expect(ids(sql`select id from community_reports where ${moderationReportScope(member, false)}`)).toEqual([]);
    }
    expect(ids(sql`select id from community_posts where ${moderationPostScope('future', false, communityPosts.id)}`)).toEqual([3]);
    fixture.connection!.exec("delete from community_moderator_assignments where user_id='mod-a'");
    expect(ids(sql`select id from community_reports where ${moderationReportScope('mod-a', false)}`)).toEqual([]);
  });

  it('retains global access for administrators, including profile and removed-target reports', () => {
    expect(ids(sql`select id from community_reports where ${moderationReportScope('admin', true)} order by id`))
      .toEqual([101,102,103,104,105,106,107]);
  });

  it('filters the actual queue before pagination and resolves reply categories', async () => {
    const first = await asModerator('get', '/queue?limit=1').expect(200);
    expect(first.body.reports.map((row: { id: number }) => row.id)).toEqual([103]);
    expect(first.body).toMatchObject({ hasMore: true, assignedForums: ['tarot'] });
    expect(first.body.reports[0].categorySlug).toBe('tarot');
    const second = await asModerator('get', '/queue?limit=1&offset=1').expect(200);
    expect(second.body.reports.map((row: { id: number }) => row.id)).toEqual([101]);
    expect(second.body.hasMore).toBe(false);
  });

  it('applies the same protection to the alternate report-list endpoint', async () => {
    const list = await asModerator('get', '/reports').expect(200);
    expect(list.body.map((row: { id: number }) => row.id)).toEqual([103,101]);
    expect(JSON.stringify(list.body)).not.toContain('Private');
    const none = await asModerator('get', '/queue', 'moderator', 'expired').expect(200);
    expect(none.body.reports).toEqual([]);
  });

  it.each(['/reports/104', '/reports/105', '/posts/2', '/replies/21'])('denies direct target mutation outside the forum: %s', async path => {
    await asModerator('patch', path).send(path.startsWith('/reports') ? { status: 'resolved' } : { isHidden: true }).expect(404);
    expect(execute(sql`select id from community_mod_actions`)).toEqual([]);
    expect(execute(sql`select id from community_posts where is_hidden=1`)).toEqual([]);
    expect(execute(sql`select id from community_reports where status='resolved'`)).toEqual([]);
  });

  it('allows assigned moderation and writes its audit atomically', async () => {
    await asModerator('patch', '/posts/1').send({ isHidden: true }).expect(200);
    await asModerator('patch', '/replies/11').send({ isHidden: true }).expect(200);
    await asModerator('patch', '/reports/103').send({ status: 'resolved' }).expect(200);
    expect(execute(sql`select target_type, target_id, action from community_mod_actions order by id`)).toEqual([
      { target_type: 'post', target_id: '1', action: 'hide' },
      { target_type: 'reply', target_id: '11', action: 'hide' },
      { target_type: 'report', target_id: '103', action: 'resolved' },
    ]);
  });

  it('does not keep a moderation change if its audit write fails', async () => {
    fixture.failAudit = true;
    await asModerator('patch', '/reports/101').send({ status: 'resolved' }).expect(500);
    expect(execute(sql`select status from community_reports where id=101`)).toEqual([{ status: 'pending' }]);
  });

  it.each(['admin','owner'])('preserves %s access across forums and platform profile reports', async role => {
    await asModerator('patch', '/posts/2', role).send({ isHidden: true }).expect(200);
    await asModerator('patch', '/replies/21', role).send({ isHidden: true }).expect(200);
    await asModerator('patch', '/reports/105', role).send({ status: 'resolved' }).expect(200);
    expect((await asModerator('get', '/queue', role).expect(200)).body.assignedForums).toBe('all');
  });

  it('keeps ordinary members out even if a stale forum assignment exists', async () => {
    await asModerator('get', '/queue', 'member').expect(403);
    await asModerator('get', '/reports', 'member').expect(403);
    await asModerator('patch', '/posts/1', 'member').send({ isHidden: true }).expect(403);
    await request(app).get('/queue').expect(403);
  });

  it('reserves global controls and the full audit log for administrators', async () => {
    await asModerator('get', '/mod-log').expect(403);
    await asModerator('patch', '/categories/2').send({ isActive: false }).expect(403);
    await asModerator('post', '/announcements').send({ title: 'Test', body: 'Test' }).expect(403);
    await asModerator('post', '/badges').send({ userId: 'author', badgeSlug: 'verified' }).expect(403);
    await asModerator('patch', '/posts/1').send({ welcomePinned: true }).expect(403);
  });
});
