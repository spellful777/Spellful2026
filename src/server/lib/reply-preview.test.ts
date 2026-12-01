// @vitest-environment node
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { sql } from 'drizzle-orm';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { expect, it } from 'vitest';
import { communityReplies, user } from '@/server/db/schema';
import { replyPreviewFields } from './reply-preview';

it('reads current appearance for existing replies and preserves each author’s selection', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      create table user (id text primary key, avatar_frame text, avatar_preset text);
      create table community_replies (id integer primary key, user_id text);
      insert into user values ('one', 'amethyst', 'default-hat-purple'), ('two', 'golden', 'default-hat-white');
      insert into community_replies values (1, 'one'), (2, 'one'), (3, 'two');
    `);
    const query = new MySqlDialect().sqlToQuery(sql`
      select ${replyPreviewFields.id} as id, ${replyPreviewFields.userId} as userId,
        ${replyPreviewFields.authorFrame} as authorFrame, ${replyPreviewFields.authorPreset} as authorPreset
      from ${communityReplies} inner join ${user} on ${communityReplies.userId} = ${user.id}
      order by ${communityReplies.id}
    `);
    const read = () => db.prepare(query.sql).all(...query.params as SQLInputValue[]);
    expect(read()).toEqual([
      { id: 1, userId: 'one', authorFrame: 'amethyst', authorPreset: 'default-hat-purple' },
      { id: 2, userId: 'one', authorFrame: 'amethyst', authorPreset: 'default-hat-purple' },
      { id: 3, userId: 'two', authorFrame: 'golden', authorPreset: 'default-hat-white' },
    ]);

    const change = db.prepare('update user set avatar_frame = ?, avatar_preset = ? where id = ?');
    change.run('emerald', 'default-hat-green', 'one');
    expect(read()).toEqual([
      { id: 1, userId: 'one', authorFrame: 'emerald', authorPreset: 'default-hat-green' },
      { id: 2, userId: 'one', authorFrame: 'emerald', authorPreset: 'default-hat-green' },
      { id: 3, userId: 'two', authorFrame: 'golden', authorPreset: 'default-hat-white' },
    ]);

    change.run('', 'default-hat-green', 'one');
    expect(read()).toEqual([
      { id: 1, userId: 'one', authorFrame: '', authorPreset: 'default-hat-green' },
      { id: 2, userId: 'one', authorFrame: '', authorPreset: 'default-hat-green' },
      { id: 3, userId: 'two', authorFrame: 'golden', authorPreset: 'default-hat-white' },
    ]);
  } finally {
    db.close();
  }
});
