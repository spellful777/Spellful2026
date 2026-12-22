// @vitest-environment node
import { expect, it, vi } from 'vitest';
import type { Connection } from 'mysql2/promise';
import { initializeCommunityHelp } from './community-help.mjs';

function fixture(existing: {rules: number; faq: number; glossary: number}, failInsert = false) {
  const execute = vi.fn(async () => []);
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('GET_LOCK')) return [[{acquired: 1}]];
    if (sql.includes('SELECT EXISTS')) return [[existing]];
    if (failInsert && sql.startsWith('INSERT')) throw new Error('Write failed');
    return [];
  });
  return {execute, query, beginTransaction: vi.fn(), commit: vi.fn(), rollback: vi.fn()};
}

it('seeds only missing help sections, including when moderators have unpublished existing rows', async () => {
  const db = fixture({rules: 1, faq: 0, glossary: 1});
  await initializeCommunityHelp(db as unknown as Connection);
  expect(db.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO community_faq'), expect.any(Array));
  expect(db.query).not.toHaveBeenCalledWith(expect.stringContaining('INSERT INTO community_glossary'), expect.anything());
  expect(db.execute).not.toHaveBeenCalledWith(expect.stringContaining('INSERT INTO community_rules'), expect.anything());
  expect(db.commit).toHaveBeenCalledOnce();
  expect(db.query).toHaveBeenLastCalledWith(expect.stringContaining('RELEASE_LOCK'));
});

it('rolls back incomplete defaults and releases the startup lock', async () => {
  const db = fixture({rules: 0, faq: 0, glossary: 0}, true);
  await expect(initializeCommunityHelp(db as unknown as Connection)).rejects.toThrow('Write failed');
  expect(db.rollback).toHaveBeenCalledOnce();
  expect(db.commit).not.toHaveBeenCalled();
  expect(db.query).toHaveBeenLastCalledWith(expect.stringContaining('RELEASE_LOCK'));
});
