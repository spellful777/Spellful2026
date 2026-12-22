// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { sql, type SQL } from 'drizzle-orm';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { followingFeedAuthor, followingFeedIncludesOwn, postAudienceAllows, visibleReplyCount, readableReplies } from './community-post-access';

describe('community post and reply audiences', () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    db.exec(`
      create table user(id text primary key, profile_visibility text, deletion_requested_at text, platform_role text);
      create table community_categories(id integer primary key, is_active integer, members_only integer);
      create table community_forum_memberships(category_id integer, user_id text);
      create table community_posts(id integer primary key, user_id text, audience text, category_id integer, is_hidden integer default 0);
      create table community_replies(id integer primary key, post_id integer, parent_id integer, user_id text, is_hidden integer);
      create table peer_hides(viewer_id text, member_id text);
      create table community_blocks(blocker_id text, blocked_id text);
      create table user_follows(follower_id text, following_id text);
      create table coven_connections(requester_id text, receiver_id text, status text);

      insert into community_categories values (1,1,0),(2,1,1),(3,0,0);
      insert into user values ('reader','private',null,'member'),('author','public',null,'member'),
        ('friend','coven',null,'member'),('pending','public',null,'member'),('private','private',null,'member'),
        ('blocked','public',null,'member'),('banned','public',null,'banned'),('gone','public','2026-01-01','member');
      insert into community_posts(id,user_id,audience,category_id) values
        (1,'author','public',1),(2,'author','coven',1),(3,'friend','coven',1),(4,'pending','coven',1),
        (5,'private','public',1),(6,'blocked','public',1),(7,'banned','public',1),(8,'gone','public',1),
        (9,'author',null,1),(10,'author','public',2),(11,'author','public',3),(12,'reader','private',1),
        (13,'unknown','public',1),(14,'author','mystery',1);
      insert into community_posts values (15,'author','public',1,1);
      alter table community_posts add column original_spark_id integer;
      alter table community_posts add column original_reply_id integer;
      insert into user_follows values ('reader','author'),('reader','blocked');
      insert into coven_connections values ('friend','reader','accepted'),('reader','pending','pending');
      insert into community_blocks values ('blocked','reader');
      insert into community_replies values (1,1,null,'author',0),(2,1,1,'pending',0),
        (3,1,1,'author',1),(4,1,3,'author',0),(5,1,null,'private',0),(6,1,5,'author',0),
        (7,1,null,'blocked',0),(8,1,7,'author',0),(9,1,null,'gone',0),(10,2,1,'author',0);
    `);
  });
  afterEach(() => db.close());

  function values(query: SQL) {
    const compiled = new MySqlDialect().sqlToQuery(query);
    return db.prepare(compiled.sql).all(...compiled.params as (string | number)[]).map(row => row.value);
  }

  function posts(viewer?: string, following = false) {
    return values(sql`select id as value from community_posts where is_hidden = 0
      and ${postAudienceAllows(viewer)} and ${viewer && following ? followingFeedAuthor(viewer) : sql`true`}
      order by id`);
  }

  it('opens explicitly public posts from visible authors and public forums to guests', () => {
    expect(posts()).toEqual([1,6]);
  });

  it('respects friendship, follow choices, blocks and account visibility independently', () => {
    db.exec("insert into community_posts (id,user_id,audience,category_id) values (17,'reader','coven',1),(18,'pending','public',1)");
    expect(posts('reader')).toEqual([1,3,12,17,18]);
    expect(posts('reader', true)).toEqual([1,3]);
    db.exec("insert into user_follows values ('reader','friend')");
    expect(posts('reader', true)).toEqual([1,3]);
    db.exec("delete from user_follows where follower_id = 'reader' and following_id = 'friend'");
    expect(posts('reader', true)).toEqual([1,3]);
  });

  it('includes the author’s newly shared Coven result in Following while retaining peer access restrictions', () => {
    db.exec("insert into community_posts (id,user_id,audience,category_id) values (17,'reader','coven',1)");
    const following = (viewer: string) => values(sql`select id as value from community_posts where is_hidden=0 and ${postAudienceAllows(viewer)} and ${followingFeedIncludesOwn(viewer)} order by id`);
    expect(following('reader')).toEqual([1,3,12,17]);
    expect(following('friend')).not.toContain(17);
    expect(posts()).not.toContain(17);
    db.exec("update user set profile_visibility='coven' where id='reader'");
    expect(following('friend')).toContain(17);
    expect(following('pending')).not.toContain(17);
    expect(posts()).not.toContain(17);
  });

  it('removes an embedded reply when the source, its parent, or its author becomes inaccessible', () => {
    db.exec("insert into community_posts(id,user_id,audience,category_id,original_spark_id,original_reply_id) values(16,'author','public',1,1,2)");
    expect(posts()).toContain(16);
    db.exec('update community_replies set is_hidden=1 where id=1');
    expect(posts()).not.toContain(16);
    db.exec("update community_replies set is_hidden=0 where id=1; update user set profile_visibility='private' where id='pending'");
    expect(posts()).not.toContain(16);
  });

  it('keeps replies to quote posts shareable while retaining every source conversation', () => {
    db.exec(`
      insert into community_posts(id,user_id,audience,category_id,original_spark_id,original_reply_id) values
        (16,'author','public',1,1,2),(17,'author','public',1,16,12),(18,'author','public',1,17,null);
      insert into community_replies values (11,16,null,'author',0),(12,16,11,'pending',0);
    `);
    expect(posts()).toEqual(expect.arrayContaining([16,17,18]));
    db.exec('update community_replies set is_hidden=1 where id=11');
    expect(posts()).toContain(16);
    expect(posts()).not.toContain(17);
    expect(posts()).not.toContain(18);
    db.exec('update community_replies set is_hidden=0 where id=11; update community_posts set is_hidden=1 where id=1');
    for (const id of [16,17,18]) expect(posts()).not.toContain(id);
  });

  it('intersects the audience of a reply quote with all earlier source posts', () => {
    db.exec(`
      insert into community_posts(id,user_id,audience,category_id,original_spark_id,original_reply_id) values
        (16,'author','public',1,1,null),(17,'pending','public',1,16,11);
      insert into community_replies values (11,16,null,'pending',0);
      update community_posts set audience='coven' where id=1;
    `);
    for (const id of [16,17]) {
      expect(posts()).not.toContain(id);
      expect(posts('reader')).not.toContain(id);
    }
    db.exec("insert into coven_connections values('author','reader','accepted')");
    expect(posts('reader')).toEqual(expect.arrayContaining([16,17]));
    db.exec('update community_posts set category_id=2 where id=1');
    expect(posts('reader')).not.toContain(17);
    db.exec("insert into community_forum_memberships values(2,'reader')");
    expect(posts('reader')).toContain(17);
    db.exec("update user set profile_visibility='private' where id='author'");
    expect(posts('reader')).not.toContain(17);
  });

  it('excludes orphaned and cyclic reference chains instead of treating them as public roots', () => {
    db.exec(`
      insert into community_posts(id,user_id,audience,category_id,original_spark_id) values
        (16,'author','public',1,999),(17,'author','public',1,18),(18,'author','public',1,17);
    `);
    for (const id of [16,17,18]) expect(posts()).not.toContain(id);
  });

  it('requires forum membership even when a viewer follows the author', () => {
    db.exec("insert into community_forum_memberships values (2,'reader')");
    expect(posts('reader', true)).toEqual([1,3,10]);
    expect(posts()).toEqual([1,6]);
  });

  it('keeps hidden members and their descendants out of a scoped permalink snapshot', () => {
    db.exec(`
      insert into community_replies values (11,1,2,'author',0),(12,2,null,'author',0);
      insert into peer_hides values ('reader','pending');
    `);
    const scoped = (viewer?: string) => values(sql`select id as value from community_replies
      where id in (${readableReplies(viewer, 1)}) order by id`);
    expect(scoped()).toEqual([1,2,7,8,11]);
    expect(scoped('reader')).toEqual([1]);
    db.exec("insert into peer_hides values ('reader','author')");
    expect(posts('reader')).not.toContain(1);
    expect(scoped('reader')).toEqual([]);
  });

  it('counts only replies connected to a readable root in the same post', () => {
    const replies = (viewer?: string) => values(sql`select id as value from community_replies
      where id in (${readableReplies(viewer)}) order by id`);
    const count = (viewer?: string) => values(sql`select ${visibleReplyCount(viewer)} as value from community_posts where id = 1`);
    expect(replies()).toEqual([1,2,7,8]);
    expect(count()).toEqual([4]);
    expect(replies('reader')).toEqual([1,2]);
    expect(count('reader')).toEqual([2]);
  });
});
