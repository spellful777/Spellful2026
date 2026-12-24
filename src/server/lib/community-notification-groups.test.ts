// @vitest-environment node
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
    // MySQL TIMESTAMP compares zero fractional seconds equally; SQLite stores
    // these fixture dates as text, so normalize Drizzle's .000 suffix.
    const bindings = params.map(value => typeof value === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.000$/.test(value)
      ? value.slice(0, -4) : typeof value === 'boolean' ? Number(value) : value);
    if (method === 'all') return { rows: statement.all(...bindings).map(Object.values) };
    const result = statement.run(...bindings);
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
import notificationDetails from '@/server/api/community/notifications/[id]/GET';
import readNotifications from '@/server/api/community/notifications/read/POST';
import { livePresenceAudience, memberPresence } from './messaging-presence';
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
  state.database.function('json_unquote', value => typeof value === 'number' ? String(value) : value);
  state.database.exec(`
    create table user(id text primary key, name text, username text, image text,
      profile_visibility text, deletion_requested_at text, platform_role text, notification_preferences text, message_permission text default 'everyone', hide_online_status integer default 0);
    create table user_presence(user_id text, last_seen text);
    create table messaging_privacy_settings(user_id text, who_can_message text, presence_visibility text);
    create table community_categories(id integer primary key, is_active integer, members_only integer);
    create table community_forum_memberships(category_id integer, user_id text);
    create table community_posts(id integer primary key, user_id text, audience text, category_id integer,
      is_hidden integer default 0, original_spark_id integer, original_reply_id integer,
      spark_reading text, type text default 'spark', title text, created_at text default '2026-11-30 16:00:00');
    create table community_replies(id integer primary key, post_id integer, parent_id integer,
      user_id text, is_hidden integer, body text);
    CREATE TABLE peer_hides(viewer_id TEXT,member_id TEXT);
    create table community_blocks(blocker_id text, blocked_id text);
    create table user_follows(follower_id text, following_id text);
    create table coven_connections(requester_id text, receiver_id text, status text);
    create table community_mutes(user_id text, post_id integer);
    create table community_feed_cursors(user_id text, last_seen_at text);
    create table community_notifications(id integer primary key, user_id text, type text, actor_id text,
      post_id integer, reply_id integer, message text default 'activity', is_read integer default 0,
      created_at text default '2026-11-30 16:00:00');
    create table conversations(id integer primary key, participant1_id text, participant2_id text);
    create table messages(id integer primary key, conversation_id integer, sender_id text, read_at text,
      status text default 'sent', system_message text, deleted_at text, created_at text default '2026-11-30 16:00:00');
    create table conversation_user_state(conversation_id integer, user_id text, cleared_through_message_id integer, is_hidden integer default 0, is_muted integer default 0);
    create table message_user_hidden(user_id text, message_id integer);
    create table group_members(group_id integer, user_id text, left_at text, last_read_message_id integer, history_after_id integer, history_visible_from text default '2026-01-01');
    create table group_messages(id integer, group_id integer, sender_id text, deleted_at text, created_at text default '2026-12-01');
    create table group_user_state(group_id integer, user_id text, is_muted integer);
    create table message_requests(id integer primary key, recipient_id text, status text, conversation_id integer);

    insert into user(id,name,username,image,profile_visibility,deletion_requested_at,platform_role) values ('reader','Reader','reader',null,'public',null,'member'),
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
    insert into messages(id,conversation_id,sender_id,read_at) values (1,1,'writer',null);
    insert into conversations values (10,'reader','other');
    insert into messages(id,conversation_id,sender_id,read_at) values (101,10,'other',null);
    insert into message_requests(id,recipient_id,status,conversation_id) values (1,'reader','pending',10);
    insert into community_feed_cursors values ('reader','2026-01-01 00:00:00');
  `);
});

afterEach(() => {
  state.database?.close();
  state.database = null;
});

describe('private presence', () => {
  it('applies the same rules on standard presence reads and live events', async () => {
    const db = state.database!;
    db.prepare("insert into user_presence values ('writer',?)").run(new Date().toISOString());
    db.exec("insert into messaging_privacy_settings values ('writer','everyone','connections')");
    expect((await memberPresence('reader', ['writer'])).writer).toEqual({ online: false, lastSeen: null });
    expect(await livePresenceAudience('writer')).toEqual([]);
    db.exec("insert into coven_connections values ('writer','reader','accepted')");
    expect((await memberPresence('reader', ['writer'])).writer.online).toBe(true);
    expect(await livePresenceAudience('writer')).toEqual([{ id: 'reader' }]);
    db.exec("update user set hide_online_status=1 where id='writer'");
    expect(await livePresenceAudience('writer')).toEqual([]);
    db.exec("update user set hide_online_status=0; insert into community_blocks values ('writer','reader')");
    expect((await memberPresence('reader', ['writer'])).writer.lastSeen).toBeNull();
    expect(await livePresenceAudience('writer')).toEqual([]);
  });
});

describe('shared Activity unread counts', () => {
  it('counts visible sent rows and pending requests separately after hiding, clearing, declining and blocking', async () => {
    state.database!.exec(`
      insert into messages(id,conversation_id,sender_id,status,deleted_at) values
        (102,1,'writer','draft',null),(103,1,'writer','trashed',null),
        (104,1,'writer','sent','today'),(105,1,'writer','sent',null),(106,10,'other','sent',null);
      insert into message_user_hidden values ('reader',105);
      insert into conversation_user_state values (1,'reader',1,0,0);
    `);
    expect((await getCounts()).summary).toMatchObject({ messages: 0, requests: 1, alertRequests: 1 });
    state.database!.exec("update user set message_permission='nobody' where id='reader'");
    expect((await getCounts()).summary.requests).toBe(0);
    state.database!.exec("update user set message_permission='everyone' where id='reader'; update message_requests set status='declined'");
    expect((await getCounts()).summary).toMatchObject({ messages: 0, requests: 0 });
    state.database!.exec("update message_requests set status='pending'; insert into community_blocks values ('other','reader')");
    expect((await getCounts()).summary).toMatchObject({ messages: 0, requests: 0 });
  });

  it('keeps badges when muted while dropping alert counts, including groups and global opt-out', async () => {
    state.database!.exec(`
      insert into conversation_user_state values (1,'reader',0,0,1);
      insert into group_members(group_id,user_id,left_at,last_read_message_id,history_after_id) values (20,'reader',null,3,2), (22,'reader','yesterday',0,0);
      insert into group_messages(id,group_id,sender_id,deleted_at) values (3,20,'writer',null),(4,20,'writer',null),(5,22,'writer',null);
    `);
    expect((await getCounts()).summary).toMatchObject({ messages: 1, requests: 1, groups: 1, alertMessages: 1 });
    state.database!.exec(`update user set notification_preferences='{"messages":false}' where id='reader'`);
    expect((await getCounts()).summary).toMatchObject({ messages: 1, groups: 1, alertMessages: 0, alertRequests: 0 });
    state.database!.exec("update group_members set last_read_message_id=4");
    expect((await getCounts()).summary.groups).toBe(0);
  });

  it('uses one count for a grouped like in both the list and footer summary', async () => {
    const data = await getCounts();
    expect(data.list.unread).toBe(2);
    expect(data.list.notifications).toHaveLength(2);
    expect(data.summary).toEqual({ messages: 1, requests: 1, groups: 0, alertMessages: 1, alertRequests: 1, community: 2, newPosts: 1, total: 5 });
    expect(data.summaryResponse.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  });

  it('marks only the current user’s notifications read and retains messages, requests, and unseen posts', async () => {
    expect(await read({})).toEqual({ ok: true, unread: 0 });
    const data = await getCounts();
    expect(data.list.unread).toBe(0);
    expect(data.list.notifications.every((item: { isRead: boolean }) => item.isRead)).toBe(true);
    expect(data.summary).toEqual({ messages: 1, requests: 1, groups: 0, alertMessages: 1, alertRequests: 1, community: 0, newPosts: 1, total: 3 });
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
      type: 'unavailable', postId: null, replyId: null, actorName: null, actorUsername: null, actorImage: null, href: null,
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


describe('Activity direct destinations', () => {
  function owlFixture() {
    state.database!.exec(`
      insert into user(id,name,username,image,profile_visibility,deletion_requested_at,platform_role) values ('spellful-community-owl','Hexley','hexley',null,'public',null,'member');
      insert into conversations values (2,'reader','spellful-community-owl'),(3,'other','spellful-community-owl');
      insert into messages(id,conversation_id,sender_id,system_message) values
        (2,2,'spellful-community-owl','Your private answer'),
        (3,3,'spellful-community-owl','Someone else’s private answer');
    `);
  }

  function addOwlNotice(message: string) {
    state.database!.prepare(`insert into community_notifications(id,user_id,type,actor_id,message)
      values (5,'reader','owl','spellful-community-owl',?)`).run(message);
  }

  async function notice() {
    const data = await getCounts();
    return data.list.notifications.find((row: {id: number}) => row.id === 5);
  }

  it('keeps moderation warnings visible and opens their details instead of applications', async () => {
    state.database!.exec("insert into community_notifications(id,user_id,type,message) values (5,'reader','mod_notice','Messaging has been restricted.')");
    expect(await notice()).toMatchObject({ href: '/community/notifications/5', message: 'Messaging has been restricted.' });
  });

  it('opens the exact reply and post represented by each notification', async () => {
    const data = await getCounts();
    expect(data.list.notifications.find((row: {id: number}) => row.id === 3)).toMatchObject({
      href: '/community/post/1#reply-1', destinationLabel: 'View reply',
    });
    expect(data.list.notifications.find((row: {id: number}) => row.id === 2)).toMatchObject({
      href: '/community/post/1', destinationLabel: 'View post',
    });
  });

  it('opens the saved Hexley message and removes routing metadata from the preview', async () => {
    owlFixture();
    addOwlNotice('You have a new message from Hexley.\n/messages?conversation=2&message=2');
    expect(await notice()).toMatchObject({
      type: 'owl', href: '/messages?conversation=2&message=2', message: 'You have a new message from Hexley.',
      destinationLabel: 'View message',
    });
  });

  it('does not expose another member’s message through a saved destination', async () => {
    owlFixture();
    addOwlNotice('Someone else’s private answer\n/messages?conversation=3&message=3');
    expect(await notice()).toMatchObject({
      type: 'unavailable', href: null, actorName: null, actorUsername: null, message: 'This activity is unavailable.',
    });
  });

  it.each([
    `insert into conversation_user_state values (2,'reader',2,0,0)`,
    `update messages set status='trashed' where id=2`,
    `update messages set deleted_at='2026-11-30 16:01:00' where id=2`,
    `insert into message_requests values (2,'reader','declined',2)`,
    `insert into message_user_hidden values ('reader',2)`,
    `insert into community_blocks values ('reader','spellful-community-owl')`,
  ])('suppresses a message after access is removed (%s)', async mutation => {
    owlFixture();
    addOwlNotice('Your private answer\n/messages?conversation=2&message=2');
    state.database!.exec(mutation);
    expect(await notice()).toMatchObject({type:'unavailable',href:null,actorName:null,message:'This activity is unavailable.'});
  });

  it('recovers a unique legacy delivered message without linking to newer unrelated mail', async () => {
    owlFixture();
    state.database!.exec(`insert into messages(id,conversation_id,sender_id,system_message,created_at)
      values (4,2,'spellful-community-owl','A newer unrelated answer','2026-11-30 16:01:00')`);
    addOwlNotice('You have a new message from Hexley. Open your Inbox.');
    expect(await notice()).toMatchObject({href:'/messages?conversation=2&message=2'});
  });

  it('does not guess a message when a legacy notification has multiple candidate messages', async () => {
    owlFixture();
    state.database!.exec(`insert into messages(id,conversation_id,sender_id,system_message)
      values (4,2,'spellful-community-owl','Another answer at the same time')`);
    addOwlNotice('You have a new message from Hexley. Open your Inbox.');
    expect(await notice()).toMatchObject({type:'owl',href:'/community/notifications/5'});
  });

  it('keeps old notification-only support updates readable without inventing a missing DM', async () => {
    owlFixture();
    addOwlNotice('Your question reached the team privately.');
    expect(await notice()).toMatchObject({type:'owl',href:'/community/notifications/5',message:'Your question reached the team privately.'});
  });

  it('opens a valid Hexley resource and strips its routing suffix', async () => {
    owlFixture();
    addOwlNotice('Your lunar almanac is here.\n/moon-calendar');
    expect(await notice()).toMatchObject({href:'/moon-calendar',message:'Your lunar almanac is here.',destinationLabel:'Open resource'});
  });

  it.each(['//example.com', '/\\example.com', '/api/account/delete'])('does not turn an unsafe resource suffix into a link (%s)', async path => {
    owlFixture();
    addOwlNotice('A resource\n'+path);
    expect(await notice()).toMatchObject({href:'/community/notifications/5'});
  });

  it('routes application decisions to the signed-in member’s application history', async () => {
    state.database!.exec(`insert into community_notifications(id,user_id,type,message)
      values (5,'reader','mod_notice','Your application was approved.')`);
    expect(await notice()).toMatchObject({href:'/account/applications',destinationLabel:'View application'});
  });

  it('loads the actual recipient-owned support update without marking it read or creating mail', async () => {
    owlFixture();
    addOwlNotice('That one’s beyond my bookshelf. I’ve passed your question to the Spellful team.');
    const res = response();
    await notificationDetails({params:{id:'5'}} as Request<{id:string}>, res as unknown as Response);
    expect(res.json).toHaveBeenCalledWith({notification:expect.objectContaining({
      id:5,type:'owl',message:'That one’s beyond my bookshelf. I’ve passed your question to the Spellful team.',
      href:'/community/notifications/5',isRead:false,
    })});
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control','private, no-store');
    expect(state.database!.prepare('select is_read from community_notifications where id=5').get()?.is_read).toBe(0);
    expect(state.database!.prepare('select count(*) as n from messages').get()?.n).toBe(4);
  });

  it.each(['4','999'])('hides a foreign or missing notification detail (%s)', async id => {
    const res = response();
    await notificationDetails({params:{id}} as Request<{id:string}>, res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({error:'This activity is unavailable.'});
  });

  it('rechecks access before showing an existing detail URL', async () => {
    state.database!.exec(`update community_posts set is_hidden=1 where id=1`);
    const res = response();
    await notificationDetails({params:{id:'3'}} as Request<{id:string}>, res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({error:'This activity is unavailable.'});
  });

  it('requires a session for the private detail endpoint', async () => {
    state.viewer = null;
    const res = response();
    await notificationDetails({params:{id:'3'}} as Request<{id:string}>, res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(401);
  });
});
