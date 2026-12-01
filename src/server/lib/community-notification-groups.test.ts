import { DatabaseSync } from 'node:sqlite';
import type { Request, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  database: null as DatabaseSync | null,
  viewer: 'reader' as string | null,
  afterWrite: null as (() => void) | null,
}));

// Execute the routes' actual Drizzle SQL against an isolated fixture. The proxy
// supplies MySQL's row format without contacting a live database.
vi.mock('@/server/db/client.js', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy');
  return { db: drizzle(async (sql, params, method) => {
    const statement = state.database!.prepare(sql);
    if (method === 'all') return { rows: statement.all(...params).map(Object.values) };
    const result = statement.run(...params);
    const afterWrite = state.afterWrite;
    state.afterWrite = null;
    afterWrite?.();
    return { rows: [{ insertId: Number(result.lastInsertRowid), affectedRows: Number(result.changes) }] };
  }) };
});
vi.mock('@/server/lib/auth-session.js', () => ({
  getAuthSession: async () => state.viewer ? { user: { id: state.viewer } } : null,
}));

import notifications from '@/server/api/community/notifications/GET';
import readNotifications from '@/server/api/community/notifications/read/POST';
import summary from '@/server/api/notifications/summary/GET';

function response() {
  const res = { json: vi.fn(), setHeader: vi.fn(), status: vi.fn(), sendStatus: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

async function getCounts() {
  const listResponse = response();
  await notifications({ query: {} } as Request, listResponse as unknown as Response);
  const summaryResponse = response();
  await summary({} as Request, summaryResponse as unknown as Response);
  return {
    list: listResponse.json.mock.calls[0]![0],
    summary: summaryResponse.json.mock.calls[0]![0],
    summaryResponse,
  };
}

async function read(body: Record<string, unknown>) {
  const res = response();
  await readNotifications({ body } as Request, res as unknown as Response);
  return res.json.mock.calls[0]?.[0];
}

beforeEach(() => {
  state.viewer = 'reader';
  state.afterWrite = null;
  state.database = new DatabaseSync(':memory:');
  state.database.function('json_unquote', value => value);
  state.database.exec(`
    create table user(id text primary key, name text, username text, image text,
      profile_visibility text, deletion_requested_at text, platform_role text);
    create table community_categories(id integer primary key, is_active integer, members_only integer);
    create table community_forum_memberships(category_id integer, user_id text);
    create table community_posts(id integer primary key, user_id text, audience text, category_id integer,
      is_hidden integer default 0, original_spark_id integer, original_reply_id integer,
      spark_reading text, type text default 'spark', title text, created_at text default '2026-11-30 16:00:00');
    create table community_replies(id integer primary key, post_id integer, parent_id integer,
      user_id text, is_hidden integer, body text);
    create table community_blocks(blocker_id text, blocked_id text);
    create table user_follows(follower_id text, following_id text);
    create table coven_connections(requester_id text, receiver_id text, status text);
    create table community_mutes(user_id text, post_id integer);
    create table community_feed_cursors(user_id text, last_seen_at text);
    create table community_notifications(id integer primary key, user_id text, type text, actor_id text,
      post_id integer, reply_id integer, message text default 'activity', is_read integer default 0,
      created_at text default '2026-11-30 16:00:00');
    create table conversations(id integer primary key, participant1_id text, participant2_id text);
    create table messages(id integer primary key, conversation_id integer, sender_id text, read_at text);
    create table message_requests(id integer primary key, recipient_id text, status text);

    insert into user values ('reader','Reader','reader',null,'public',null,'member'),
      ('writer','Writer','writer',null,'public',null,'member'),
      ('other','Other','other',null,'public',null,'member');
    insert into community_categories values (1,1,0);
    insert into community_posts(id,user_id,audience,category_id) values (1,'writer','public',1),(2,'reader','public',1);
    insert into community_replies values (1,1,null,'writer',0,'A reply'),(2,2,null,'writer',0,'A response');
    insert into community_notifications(id,user_id,type,actor_id,post_id,reply_id) values
      (1,'reader','conversation_post_like','writer',1,null),
      (2,'reader','conversation_post_like','other',1,null),
      (3,'reader','direct_reply','writer',1,1),
      (4,'other','direct_reply','writer',1,1);
    insert into conversations values (1,'reader','writer');
    insert into messages values (1,1,'writer',null);
    insert into message_requests values (1,'reader','pending');
    insert into community_feed_cursors values ('reader','2026-01-01 00:00:00');
  `);
});

afterEach(() => {
  state.database?.close();
  state.database = null;
});

describe('shared Activity unread counts', () => {
  it('uses one count for a grouped like in both the list and footer summary', async () => {
    const data = await getCounts();
    expect(data.list.unread).toBe(2);
    expect(data.list.notifications).toHaveLength(2);
    expect(data.summary).toEqual({ messages: 1, requests: 1, community: 2, newPosts: 1, total: 5 });
    expect(data.summaryResponse.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  });

  it('marks only the current user’s notifications read and retains messages, requests, and unseen posts', async () => {
    expect(await read({})).toEqual({ ok: true, unread: 0 });
    const data = await getCounts();
    expect(data.list.unread).toBe(0);
    expect(data.list.notifications.every((item: { isRead: boolean }) => item.isRead)).toBe(true);
    expect(data.summary).toEqual({ messages: 1, requests: 1, community: 0, newPosts: 1, total: 3 });
    expect(state.database!.prepare('select is_read from community_notifications where id = 4').get()?.is_read).toBe(0);
  });

  it('acknowledges a seen like group without swallowing a later like in the same group', async () => {
    state.database!.exec(`insert into community_notifications(id,user_id,type,actor_id,post_id)
      values (5,'reader','conversation_post_like','writer',1)`);
    expect(await read({ ids: [2] })).toEqual({ ok: true, unread: 2 });
    expect(state.database!.prepare('select id from community_notifications where user_id = ? and is_read = 0 order by id')
      .all('reader').map(row => row.id)).toEqual([3,5]);
    expect(await read({ ids: [5] })).toEqual({ ok: true, unread: 1 });
    const data = await getCounts();
    expect(data.list.unread).toBe(1);
    expect(data.summary.community).toBe(1);
  });

  it('preserves unavailable placeholders and excludes inaccessible or legacy like events consistently', async () => {
    state.database!.exec(`
      insert into community_posts(id,user_id,audience,category_id,is_hidden) values (3,'writer','public',1,1);
      insert into community_notifications(id,user_id,type,actor_id,post_id) values
        (5,'reader','reply','writer',3),
        (6,'reader','conversation_post_like','writer',3),
        (7,'reader','like','writer',1);
    `);
    const data = await getCounts();
    expect(data.list.unread).toBe(3);
    expect(data.summary.community).toBe(3);
    expect(data.list.notifications.find((item: { id: number }) => item.id === 5)).toMatchObject({
      type: 'unavailable', postId: null, replyId: null, actorName: null, actorUsername: null, actorImage: null,
    });
    expect(data.list.notifications.map((item: { id: number }) => item.id)).toEqual([5,3,2]);
    expect(await read({})).toEqual({ ok: true, unread: 0 });
  });

  it('returns the authoritative remaining count on the conversation acknowledgement path', async () => {
    state.database!.exec(`insert into community_notifications(id,user_id,type,actor_id,post_id,reply_id) values
      (5,'reader','reply','writer',2,2),(6,'reader','reply','writer',2,2)`);
    expect(await read({ conversationPostId: 2, throughId: 5 })).toEqual({ ok: true, unread: 3 });
    expect(state.database!.prepare('select is_read from community_notifications where id = 5').get()?.is_read).toBe(1);
    expect(state.database!.prepare('select is_read from community_notifications where id = 6').get()?.is_read).toBe(0);
  });

  it('reports new activity arriving after the update rather than returning a hard-coded zero', async () => {
    state.afterWrite = () => state.database!.exec(`insert into community_notifications(id,user_id,type,actor_id,post_id,reply_id)
      values (5,'reader','direct_reply','writer',1,1)`);
    expect(await read({})).toEqual({ ok: true, unread: 1 });
    const data = await getCounts();
    expect(data.list.unread).toBe(1);
    expect(data.summary.community).toBe(1);
  });

  it('rejects unauthenticated reads before changing any notification state', async () => {
    state.viewer = null;
    const res = response();
    await readNotifications({ body: {} } as Request, res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(state.database!.prepare('select count(*) as unread from community_notifications where is_read = 0').get()?.unread).toBe(4);
  });
});
