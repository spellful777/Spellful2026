// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { expect, it } from 'vitest';
import { authorOfficial } from './official-author';

it('derives official status from the author’s current platform role, with the legacy admin fallback', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('create table user (platform_role text, is_admin integer)');
    const insert = db.prepare('insert into user values (?, ?)');
    const { sql } = new MySqlDialect().sqlToQuery(authorOfficial);
    const read = db.prepare('select ' + sql + ' as official from user');
    for (const [role, legacy, expected] of [
      ['owner', 0, 1], ['admin', 0, 1], ['moderator', 1, 0], ['support', 0, 0],
      ['member', 1, 0], ['official', 0, 0], [null, 1, 1], [null, 0, 0], [null, null, 0],
    ] as const) {
      db.exec('delete from user');
      insert.run(role, legacy);
      expect(read.get()?.official).toBe(expected);
    }
  } finally {
    db.close();
  }
});
