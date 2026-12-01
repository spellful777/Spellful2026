// @vitest-environment node
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import type { SQL } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ transaction: vi.fn(), rm: vi.fn(),
  rows: new Map<string, { postId: number | null; replyId: number | null }>() }));
vi.mock('@/server/db/client.js', () => ({ db: { transaction: fixture.transaction } }));
vi.mock('node:fs/promises', async importOriginal => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  return { ...real, rm: (...args: Parameters<typeof real.rm>) => fixture.rm(...args) };
});
import { cleanSparkMedia } from './spark-media';

const id = '12345678-1234-4321-8765-123456789abc';
const dialect = new MySqlDialect();
let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'spellful-spark-cleanup-'));
  fixture.rows.clear();
  fixture.transaction.mockReset().mockImplementation(async run => run({
    select: () => ({ from: () => ({ where: (condition: SQL) => ({ limit: () => ({ for: async (lock: string) => {
      expect(lock).toBe('update');
      const requested = String(dialect.sqlToQuery(condition).params[0]);
      const row = fixture.rows.get(requested);
      return row ? [row] : [];
    } }) }) }) }),
    delete: () => ({ where: async (condition: SQL) => { fixture.rows.delete(String(dialect.sqlToQuery(condition).params[0])); } }),
  }));
  const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
  fixture.rm.mockReset().mockImplementation(real.rm);
});
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

async function oldDirectory() {
  const directory = join(root, id);
  await mkdir(directory);
  await writeFile(join(directory, 'photo.jpg'), 'fixture photo');
  const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  await utimes(directory, old, old);
  return directory;
}

it('keeps post and reply attachments but removes a cascaded account orphan', async () => {
  const directory = await oldDirectory();
  fixture.rows.set(id, { postId: 1, replyId: null });
  await cleanSparkMedia(root);
  expect(existsSync(directory)).toBe(true);
  fixture.rows.set(id, { postId: null, replyId: 2 });
  await cleanSparkMedia(root);
  expect(existsSync(directory)).toBe(true);
  fixture.rows.delete(id);
  await cleanSparkMedia(root);
  expect(existsSync(directory)).toBe(false);
});

it('keeps orphan files on database failure and retries their removal later', async () => {
  const directory = await oldDirectory();
  fixture.transaction.mockRejectedValueOnce(new Error('offline'));
  await expect(cleanSparkMedia(root)).rejects.toThrow('offline');
  expect(existsSync(directory)).toBe(true);
  await cleanSparkMedia(root);
  expect(existsSync(directory)).toBe(false);
});

it('retries a leftover file after its draft row committed but file removal failed', async () => {
  const directory = await oldDirectory();
  fixture.rows.set(id, { postId: null, replyId: null });
  fixture.rm.mockRejectedValueOnce(new Error('fixture filesystem outage'));
  await expect(cleanSparkMedia(root)).rejects.toThrow('outage');
  expect(fixture.rows.has(id)).toBe(false);
  expect(existsSync(directory)).toBe(true);
  await cleanSparkMedia(root);
  expect(existsSync(directory)).toBe(false);
});

it('ignores new directories, unrelated names and symlinks', async () => {
  const fresh = join(root, id);
  await mkdir(fresh);
  const unrelated = join(root, 'not-a-media-id');
  await mkdir(unrelated);
  const old = new Date(0);
  await utimes(unrelated, old, old);
  const link = join(root, '22345678-1234-4321-8765-123456789abc');
  await symlink(unrelated, link);
  await cleanSparkMedia(root);
  expect(fixture.transaction).not.toHaveBeenCalled();
  for (const path of [fresh, unrelated, link]) expect(existsSync(path)).toBe(true);
});
