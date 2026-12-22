// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { getTableColumns, getTableName, type SQL } from 'drizzle-orm';
import { conversations, messages, messageRequests, conversationUserState } from '@/server/db/schema';

const fixture = vi.hoisted(() => ({
  database: undefined as DatabaseSync | undefined,
  viewer: 'recipient' as string | null,
  blocked: false,
}));
vi.mock('./auth-session.js', () => ({ getAuthSession: async () => fixture.viewer ? { user: { id: fixture.viewer } } : null }));
vi.mock('./block-check.js', () => ({ isBlocked: async () => fixture.blocked }));
vi.mock('@/server/db/client.js', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy');
  const { MySqlDialect } = await import('drizzle-orm/mysql-core');
  const adapter = drizzle(async (query, params) => {
    const statement = fixture.database!.prepare(query);
    statement.setReturnArrays(true);
    return { rows: statement.all(...params) };
  });
  return { db: {
    select: adapter.select.bind(adapter),
    execute: async (query: SQL) => {
      const compiled = new MySqlDialect().sqlToQuery(query);
      const sql = compiled.sql.replaceAll('NOW()', "'2026-11-30 12:00:00'");
      const statement = fixture.database!.prepare(sql);
      if (sql.trim().startsWith('UPDATE')) return [statement.run(...compiled.params as SQLInputValue[]), []];
      return [statement.all(...compiled.params as SQLInputValue[]), []];
    },
  } };
});

import handler from '../api/conversations/[id]/messages/GET';

async function request(query: Record<string, string> = {}, conversation = '1') {
  const output: { status: number; body?: any } = { status: 200 };
  const response = {
    set() { return response; },
    status(status: number) { output.status = status; return response; },
    json(body: unknown) { output.body = body; return response; },
  };
  await handler({ params: { id: conversation }, query } as unknown as Request<{ id: string }>, response as unknown as Response);
  return output;
}

beforeEach(() => {
  fixture.database?.close();
  fixture.database = new DatabaseSync(':memory:');
  fixture.viewer = 'recipient';
  fixture.blocked = false;
  for (const table of [conversations, messages, messageRequests, conversationUserState]) {
    const definitions = Object.values(getTableColumns(table)).map(column => `\`${column.name}\` ${column.dataType === 'number' || column.dataType === 'boolean' ? 'INTEGER' : 'TEXT'}`);
    fixture.database.exec(`CREATE TABLE \`${getTableName(table)}\` (${definitions.join(',')})`);
  }
  fixture.database.exec(`
    CREATE TABLE message_reactions (message_id INTEGER, emoji TEXT, user_id TEXT, created_at TEXT);
    INSERT INTO conversations(id, participant1_id, participant2_id) VALUES (1, 'sender', 'recipient'), (2, 'sender', 'someone-else');
  `);
  const insert = fixture.database.prepare(`INSERT INTO messages(id, conversation_id, sender_id, ciphertext, iv, status, system_message, created_at) VALUES (?, ?, 'sender', '', '', 'sent', ?, '2026-11-30 11:00:00')`);
  for (let i = 1; i <= 300; i++) insert.run(i, 1, `Message ${i}`);
  insert.run(999, 2, 'Other recipient only');
});
afterAll(() => fixture.database?.close());

describe('exact Messenger notification destinations', () => {
  it('loads an old target and a bounded chronological context beyond the newest page', async () => {
    const latest = await request();
    expect(latest.body.messages.map((message: { id: number }) => message.id)).not.toContain(70);
    const target = await request({ target: '70' });
    expect(target.status).toBe(200);
    expect(target.body.targetId).toBe(70);
    expect(target.body.messages).toHaveLength(100);
    expect(target.body.messages[0].id).toBe(21);
    expect(target.body.messages.at(-1).id).toBe(120);
    expect(target.body.messages.some((message: { id: number }) => message.id === 70)).toBe(true);
    expect(target.body).toMatchObject({ hasMore: true, hasNewer: true });
  });

  it('rejects a message from a different conversation without returning surrounding messages', async () => {
    expect(await request({ target: '999' })).toEqual({ status: 404, body: { error: 'Message unavailable' } });
    expect(await request({ target: '999' }, '2')).toEqual({ status: 403, body: { error: 'Forbidden' } });
  });

  it.each(['deleted_at = \'2026-11-30 11:01:00\'', "status = 'trashed'", "status = 'draft'"])('does not expose an unavailable target (%s)', async update => {
    fixture.database!.exec(`UPDATE messages SET ${update} WHERE id = 70`);
    expect((await request({ target: '70' })).status).toBe(404);
    expect(fixture.database!.prepare('SELECT read_at FROM messages WHERE id = 300').get()?.read_at).toBe(null);
  });

  it('does not resurrect a cleared message or expose a blocked conversation', async () => {
    fixture.database!.exec(`INSERT INTO conversation_user_state(user_id,conversation_id,cleared_through_message_id) VALUES ('recipient',1,80)`);
    expect((await request({ target: '70' })).status).toBe(404);
    fixture.blocked = true;
    expect((await request({ target: '100' })).status).toBe(404);
  });

  it('previews a pending request without marking it read and refuses declined requests', async () => {
    fixture.database!.exec(`INSERT INTO message_requests(id,conversation_id,requester_id,recipient_id,status) VALUES (1,1,'sender','recipient','pending')`);
    expect((await request({ target: '70' })).status).toBe(200);
    expect(fixture.database!.prepare('SELECT read_at FROM messages WHERE id = 70').get()?.read_at).toBe(null);
    fixture.database!.exec("UPDATE message_requests SET status = 'declined'");
    expect((await request({ target: '70' })).status).toBe(404);
  });

  it('requires authentication and validates target identifiers', async () => {
    expect((await request({ target: '-1' })).status).toBe(400);
    fixture.viewer = null;
    expect((await request({ target: '70' })).status).toBe(401);
  });
});
