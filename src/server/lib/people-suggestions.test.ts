// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { freshSuggestionFilter, publicDiscoveryEligible, covenSuggestionEligible } from './people-suggestions';

describe('People discovery suggestion fallback', () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    db.exec(`
      create table members(id text primary key, following integer, eligible integer, dismissed integer);
      insert into members values
        ('new-member',0,1,0),('followed-member',1,1,0),
        ('private-member',0,0,0),('blocked-member',1,0,0),
        ('dismissed-member',0,1,1);
    `);
  });
  afterEach(() => db.close());

  function suggested(resume = '') {
    const query = new MySqlDialect().sqlToQuery(sql`with candidates as (
      select id, following from members where eligible=1 and dismissed=0
    ) select id from candidates where ${freshSuggestionFilter(resume)} order by id`);
    return db.prepare(query.sql).all(...query.params as string[]).map(row => row.id);
  }

  it('prioritizes eligible new members without requiring interest choices', () => {
    expect(suggested()).toEqual(['new-member']);
  });
  it('returns already-followed eligible members when the new-member pool is exhausted', () => {
    db.exec("update members set following=1 where id='new-member'");
    expect(suggested()).toEqual(['followed-member','new-member']);
  });
  it('retains the just-followed account when returning from a profile', () => {
    expect(suggested('followed-member')).toEqual(['followed-member','new-member']);
  });
  it('never reintroduces a blocked, private or dismissed account to fill an empty list', () => {
    db.exec("update members set dismissed=1 where eligible=1");
    expect(suggested()).toEqual([]);
    expect(suggested('blocked-member')).toEqual([]);
    expect(suggested('private-member')).toEqual([]);
    expect(suggested('dismissed-member')).toEqual([]);
  });
});

describe('Privacy for discovery and Coven invitations', () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    db.function('regexp', (pattern, value) => typeof pattern === 'string' && typeof value === 'string' && new RegExp(pattern).test(value) ? 1 : 0);
    db.exec(`
      create table user(id text primary key, username text, is_internal_qa integer,
        profile_visibility text, discoverable integer, invite_permission text, name text default '',
        email text default '', is_admin integer default 0, platform_role text default 'member', account_type text default 'community_member');
      insert into user(id,username,is_internal_qa,profile_visibility,discoverable,invite_permission) values
        ('real-member','juniper',0,'public',1,'everyone'),
        ('legacy-qa','qa5e132674b7',1,'public',1,'everyone'),
        ('private-qa','qaec053f87b3',1,'private',0,'everyone'),
        ('private-member','private',0,'private',1,'everyone'),
        ('coven-member','coven',0,'coven',1,'everyone'),
        ('opted-out','optout',0,'public',0,'everyone'),
        ('no-invites','nobody',0,'public',1,'nobody'),
        ('no-handle',null,0,'public',1,'everyone'),
        ('blank-handle','',0,'public',1,'everyone'),
        ('unflagged-qa','qa5e132674b7',0,'public',1,'everyone'),
        ('unflagged-email','fixture',0,'public',1,'everyone');
      update user set name='Spellful iOS QA 1' where id='unflagged-qa';
      update user set email='spellful-ios-qa-0123456789abcdef@example.test' where id='unflagged-email';
    `);
  });
  afterEach(() => db.close());

  function eligible(predicate: ReturnType<typeof publicDiscoveryEligible>) {
    const query = new MySqlDialect().sqlToQuery(sql`select id from user where ${predicate} order by id`);
    return db.prepare(query.sql).all(...query.params.map(value => typeof value === 'boolean' ? Number(value) : value) as (string | number)[]).map(row => row.id);
  }

  it('never exposes even a flagged QA account with stale public and discoverable settings', () => {
    expect(eligible(publicDiscoveryEligible())).toEqual(['blank-handle', 'no-handle', 'no-invites', 'real-member']);
  });
  it('only recommends discoverable public members with a handle who accept invitations', () => {
    expect(eligible(covenSuggestionEligible())).toEqual(['real-member']);
  });
});
