// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { freshSuggestionFilter } from './people-suggestions';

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
