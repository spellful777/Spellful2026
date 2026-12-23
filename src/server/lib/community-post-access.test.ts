import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { followsPostAuthor, postAudienceAllows, publicSparkAudienceAllows } from './community-post-access';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

// Exercise the generated predicates with real rows and bound parameters.
describe('community post audience', () => {
  function posts(viewer?: string, publicSparksOnly = false) {
    const db = new DatabaseSync(':memory:');
    try {
      db.exec(`
        create table community_posts(user_id text, audience text, circle_id int, category_id int default 1, original_spark_id int);
        create table user(id text, profile_visibility text);
        create table community_categories(id int, is_active int, members_only int);
        create table community_forum_memberships(category_id int, user_id text);
        insert into community_categories values (1,1,0),(2,1,1),(3,0,0);
        insert into community_forum_memberships values (2,'insider');
        create table circle_memberships(circle_id int, user_id text, status text);
        insert into circle_memberships values (7,'reader','active'),(8,'reader','pending');
        create table community_blocks(blocker_id text, blocked_id text);
        create table user_follows(follower_id text, following_id text);
        create table coven_connections(requester_id text, receiver_id text, status text);
        insert into community_posts(user_id,audience,circle_id) values ('reader','coven',null),('ally','coven',null),('other','public',null),
          ('pending','coven',null),('stranger','coven',null),('blocked','public',null),('blocker','public',null),
          ('circlemate','public',7),('invitation','public',8),('outsider','public',9);
        insert into community_posts(user_id,audience,circle_id,category_id) values ('forumwriter','public',null,2),('inactive','public',null,3);
        insert into community_posts(user_id,audience,original_spark_id) values ('reposter','public',12);
        insert into user values ('other','public'),('circlemate','public'),('forumwriter','public'),('inactive','public'),('reposter','public'),('blocked','private');
        insert into community_blocks values ('reader','blocked'),('blocker','reader');
        insert into coven_connections values ('ally','reader','accepted'),('reader','pending','pending');
        insert into user_follows values ('reader','ally'),('reader','stranger');
      `);
      const order = viewer ? followsPostAuthor(viewer) : sql`0 + 0`;
      const query = new MySqlDialect().sqlToQuery(sql`select user_id from community_posts
        where ${publicSparksOnly ? publicSparkAudienceAllows() : postAudienceAllows(viewer)} order by ${order} desc, user_id`);
      return db.prepare(query.sql).all(...query.params as string[]).map(row => row.user_id);
    } finally {
      db.close();
    }
  }
  it('prioritizes followed authors after enforcing blocks and accepted membership', () => {
    expect(posts('reader')).toEqual(['ally', 'circlemate', 'other', 'reader', 'reposter']);
  });
  it('requires active forum membership even when a post has a public audience', () => {
    expect(posts('reader')).not.toContain('forumwriter');
    expect(posts('insider')).toContain('forumwriter');
    expect(posts('insider')).not.toContain('inactive');
  });
  it('keeps community posts inside the sign-in boundary', () => {
    expect(posts()).toEqual([]);
  });
  it('opens only standalone Sparks from public profiles in publicly readable forums', () => {
    expect(posts(undefined, true)).toEqual(['other']);
  });
});
