// @vitest-environment node
import express from 'express';
import helmet from 'helmet';
import request from 'supertest';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ reference: vi.fn(), unlink: vi.fn() }));
vi.mock('@/server/db/client.js', () => ({ db: {} }));
vi.mock('./avatar-references.js', async importOriginal => ({
  ...await importOriginal<typeof import('./avatar-references.js')>(),
  hasLiveAvatarReference: fixture.reference,
}));
vi.mock('node:fs/promises', async importOriginal => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  return { ...real, unlink: (...args: Parameters<typeof real.unlink>) => fixture.unlink(...args) };
});
import { AVATAR_ORPHAN_GRACE_MS, cleanAvatarFiles, readAvatar } from './avatar-upload';

const filename = '12345678-1234-4321-8765-123456789abc.png';
const url = '/airo-assets/uploads/avatars/' + filename;
const app = express();
app.use(helmet());
app.get('/airo-assets/uploads/avatars/:filename', readAvatar);
let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'spellful-avatar-cleanup-'));
  vi.stubEnv('AVATAR_UPLOAD_DIR', root);
  fixture.reference.mockReset().mockResolvedValue(false);
  const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
  fixture.unlink.mockReset().mockImplementation(real.unlink);
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

async function oldFile(name = filename) {
  const file = join(root, name);
  await writeFile(file, Buffer.from('fixture image'));
  const old = new Date(Date.now() - AVATAR_ORPHAN_GRACE_MS - 1000);
  await utimes(file, old, old);
  return file;
}

it('removes only old recognized unreferenced regular files', async () => {
  const old = await oldFile();
  const fresh = join(root, '22345678-1234-4321-8765-123456789abc.jpg');
  await writeFile(fresh, 'new upload has not saved its reference yet');
  const unrelated = await oldFile('keep-me.png');
  const folder = join(root, '32345678-1234-4321-8765-123456789abc.png');
  await mkdir(folder);
  const link = join(root, '42345678-1234-4321-8765-123456789abc.png');
  await symlink(unrelated, link);
  await cleanAvatarFiles(root);
  expect(existsSync(old)).toBe(false);
  for (const path of [fresh, unrelated, folder, link]) expect(existsSync(path)).toBe(true);
  expect(fixture.reference).toHaveBeenCalledTimes(2);
  expect(fixture.unlink).toHaveBeenCalledExactlyOnceWith(old);
});

it('preserves existing references and references added before the final check', async () => {
  const file = await oldFile();
  fixture.reference.mockResolvedValue(true);
  await cleanAvatarFiles(root);
  fixture.reference.mockReset().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await cleanAvatarFiles(root);
  expect(existsSync(file)).toBe(true);
  expect(fixture.unlink).not.toHaveBeenCalled();
});

it('leaves files as durable retry state when the database or unlink fails', async () => {
  const file = await oldFile();
  fixture.reference.mockRejectedValueOnce(new Error('database unavailable'));
  await expect(cleanAvatarFiles(root)).rejects.toThrow('could not complete');
  expect(existsSync(file)).toBe(true);
  fixture.unlink.mockRejectedValueOnce(Object.assign(new Error('fixture permission failure'), { code: 'EACCES' }));
  await expect(cleanAvatarFiles(root)).rejects.toThrow('could not complete');
  expect(existsSync(file)).toBe(true);
  await cleanAvatarFiles(root);
  expect(existsSync(file)).toBe(false);
});

it('preserves a candidate whose bytes change during its reference check', async () => {
  const file = await oldFile();
  fixture.reference.mockImplementationOnce(async () => { await writeFile(file, 'new bytes'); return false; });
  await cleanAvatarFiles(root);
  expect(existsSync(file)).toBe(true);
  expect(fixture.unlink).not.toHaveBeenCalled();
});

it('serves only referenced photos and fails closed on a reference-check outage', async () => {
  await oldFile();
  const absent = await request(app).get(url).expect(404);
  expect(absent.headers['cache-control']).toContain('no-store');
  fixture.reference.mockResolvedValue(true);
  const present = await request(app).get(url).expect(200);
  expect(present.headers['cache-control']).toBe('private, no-store');
  expect(present.headers['cross-origin-resource-policy']).toBe('cross-origin');
  fixture.reference.mockRejectedValueOnce(new Error('offline'));
  const failed = await request(app).get(url).expect(503);
  expect(failed.headers['access-control-allow-origin']).toBeUndefined();
  expect(failed.headers['cache-control']).toContain('no-store');
});
