// @vitest-environment node
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { expect, it } from 'vitest';
import { OWL_ID } from '@/lib/owl-identity';
import { authorOfficial } from './official-author';

it('recognizes Hexley’s system account while preserving role-based badges and the legacy admin fallback', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('create table user (id text, platform_role text, is_admin integer)');
    const insert = db.prepare('insert into user values (?, ?, ?)');
    const { sql, params } = new MySqlDialect().sqlToQuery(authorOfficial);
    const read = db.prepare('select ' + sql + ' as official from user');
    for (const [id, role, legacy, expected] of [
      [OWL_ID, 'member', 0, 1], [OWL_ID, null, 0, 1], [OWL_ID, null, null, 1],
      ['hexley', 'member', 0, 0], ['spellbot', 'member', 0, 0],
      ['member-id', 'owner', 0, 1], ['member-id', 'admin', 0, 1],
      ['member-id', 'moderator', 1, 0], ['member-id', 'support', 0, 0],
      ['member-id', 'member', 1, 0], ['member-id', 'official', 0, 0],
      ['member-id', null, 1, 1], ['member-id', null, 0, 0], ['member-id', null, null, 0],
    ] as const) {
      db.exec('delete from user');
      insert.run(id, role, legacy);
      expect(read.get(...params as SQLInputValue[])?.official).toBe(expected);
    }
  } finally {
    db.close();
  }
});
