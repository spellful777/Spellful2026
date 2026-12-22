// @vitest-environment node
import { getTableConfig } from 'drizzle-orm/mysql-core';
import type { Connection } from 'mysql2/promise';
import { expect, it, vi } from 'vitest';
import { ensureConversationStateKey } from './conversation-state.js';
import { conversationUserState } from './schema.js';

function fixture(hasKey = false, fail = false) {
  const query = vi.fn(async (sql: string, _args?: unknown[]) => {
    if (sql.includes('STATISTICS')) return [hasKey ? [{}] : []];
    if (sql.includes('GET_LOCK')) return [[{ acquired: 1 }]];
    if (sql.includes('HAVING COUNT(*) > 1')) return [[{ user_id: 'reader', conversation_id: 5 }]];
    if (fail && sql.includes('DELETE')) throw new Error('Write failed');
    return [];
  });
  const execute = vi.fn(async (sql: string, _args?: unknown[]) =>
    sql.includes('FOR UPDATE') ? [[
      { id: 12, cleared_through_message_id: 0 },
      { id: 11, cleared_through_message_id: 42 },
    ]] : []);
  return { query, execute, beginTransaction: vi.fn(), commit: vi.fn(), rollback: vi.fn() };
}

it('creates one state per member and conversation on fresh installations', () => {
  const index = getTableConfig(conversationUserState).indexes.find(i => i.config.name === 'uq_cus_user_conv');
  expect(index?.config.unique).toBe(true);
  expect(index?.config.columns).toEqual([conversationUserState.userId, conversationUserState.conversationId]);
});

it('skips installations already enforcing the unique key', async () => {
  const db = fixture(true);
  await ensureConversationStateKey(db as unknown as Connection);
  expect(db.query).toHaveBeenCalledOnce();
  expect(db.execute).not.toHaveBeenCalled();
});

it('keeps the latest settings and greatest history cutoff when repairing duplicate state', async () => {
  const db = fixture();
  await ensureConversationStateKey(db as unknown as Connection);
  expect(db.execute).toHaveBeenCalledWith(expect.stringContaining('updated_at DESC, id DESC FOR UPDATE'), ['reader', 5]);
  expect(db.execute).toHaveBeenCalledWith(expect.stringContaining('UPDATE conversation_user_state'), [42, 12]);
  expect(db.query).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM conversation_user_state'), [[11]]);
  expect(db.commit).toHaveBeenCalledOnce();
  expect(db.execute).toHaveBeenLastCalledWith(expect.stringContaining('ADD UNIQUE KEY'));
  expect(db.query).toHaveBeenLastCalledWith(expect.stringContaining('RELEASE_LOCK'));
});

it('rolls back incomplete conversation state changes and releases the lock', async () => {
  const db = fixture(false, true);
  await expect(ensureConversationStateKey(db as unknown as Connection)).rejects.toThrow('Write failed');
  expect(db.rollback).toHaveBeenCalledOnce();
  expect(db.commit).not.toHaveBeenCalled();
  expect(db.query).toHaveBeenLastCalledWith(expect.stringContaining('RELEASE_LOCK'));
});
