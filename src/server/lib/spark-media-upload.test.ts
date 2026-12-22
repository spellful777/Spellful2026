// @vitest-environment node
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import express, { type Request } from 'express';
import request from 'supertest';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import type { SQL } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

const persistence = vi.hoisted(() => ({
  rows: new Map<string, { id: string; userId: string; kind: 'photo' | 'video'; postId: null }>(),
  insert: vi.fn(), read: vi.fn(), remove: vi.fn(),
}));
vi.mock('./auth-session.js', () => ({
  getAuthSession: async (req: Request) => req.get('x-test-user') ? { user: { id: req.get('x-test-user') } } : null,
}));
// Replace only the database boundary. The real routes build their real Drizzle
// predicates; reads below evaluate the draft-owner fields against in-memory rows.
vi.mock('@/server/db/client.js', () => ({
  db: {
    insert: () => ({ values: persistence.insert }),
    delete: () => ({ where: persistence.remove }),
    select: () => ({ from: () => ({
      where: (condition: SQL) => ({ limit: () => persistence.read(condition, false) }),
      innerJoin: () => ({ where: (condition: SQL) => ({ limit: () => persistence.read(condition, true) }) }),
    }) }),
  },
}));

import { mediaProcessors } from './spark-media-processing';
import * as storageReadiness from './spark-media-readiness';
import { sparkMediaConfig, uploadSparkMedia, readSparkMedia, deleteSparkMedia } from './spark-media';

const run = promisify(execFile);
const app = express();
app.get('/api/community/spark-media/config', sparkMediaConfig);
// Do not parse the binary body: production streams it directly to private storage.
app.put('/api/community/spark-media/:id', uploadSparkMedia);
app.delete('/api/community/spark-media/:id', deleteSparkMedia);
app.get(['/api/community/spark-media/:id', '/api/community/spark-media/:id/poster'], readSparkMedia);

let fixtureRoot: string;
let storageRoot: string;
let image: Buffer;
const originalStorage = process.env.SPARK_MEDIA_DIR;
const originalEnabled = process.env.SPARK_MEDIA_UPLOADS_ENABLED;
const dialect = new MySqlDialect();

beforeAll(async () => {
  const [encoder] = await mediaProcessors();
  fixtureRoot = await mkdtemp(join(tmpdir(), 'spellful-upload-fixtures-'));
  const path = join(fixtureRoot, 'image.png');
  try {
    await run(encoder, ['-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=purple:s=64x64',
      '-frames:v', '1', '-threads', '1', path]);
    image = await readFile(path);
  } finally {
    await rm(fixtureRoot, { recursive: true, force: true });
  }
});

beforeEach(async () => {
  storageRoot = await mkdtemp(join(tmpdir(), 'spellful-upload-storage-'));
  process.env.SPARK_MEDIA_DIR = storageRoot;
  delete process.env.SPARK_MEDIA_UPLOADS_ENABLED;
  persistence.rows.clear();
  vi.clearAllMocks();
  persistence.insert.mockImplementation(async row => {
    persistence.rows.set(row.id, { ...row, postId: null });
  });
  persistence.read.mockImplementation(async (condition: SQL, joined: boolean) => {
    if (joined) return []; // Every fixture is a private draft with no associated post.
    const query = dialect.sqlToQuery(condition);
    // This deliberately supports only the route's simple draft predicate and
    // fails loudly if a future edit drops an ownership or unpublished check.
    expect(query.sql).toContain('`spark_media_uploads`.`id` = ?');
    expect(query.sql).toContain('`spark_media_uploads`.`user_id` = ?');
    expect(query.sql).toContain('`spark_media_uploads`.`post_id` is null');
    const [id, owner] = query.params;
    const row = persistence.rows.get(String(id));
    return row && row.userId === owner && row.postId === null ? [{ kind: row.kind }] : [];
  });
  persistence.remove.mockResolvedValue([{ affectedRows: 0 }]);
});

afterEach(async () => {
  vi.restoreAllMocks();
  if (originalStorage === undefined) delete process.env.SPARK_MEDIA_DIR;
  else process.env.SPARK_MEDIA_DIR = originalStorage;
  if (originalEnabled === undefined) delete process.env.SPARK_MEDIA_UPLOADS_ENABLED;
  else process.env.SPARK_MEDIA_UPLOADS_ENABLED = originalEnabled;
  await rm(storageRoot, { recursive: true, force: true });
});

function upload(id: string, body: Buffer, user = 'fixture-owner') {
  return request(app).put(`/api/community/spark-media/${id}?kind=photo`)
    .set('x-test-user', user).set('Content-Type', 'application/octet-stream').send(body);
}

it('reports enabled uploads with real processors and writable configured storage', async () => {
  const response = await request(app).get('/api/community/spark-media/config').expect(200);
  expect(response.body).toMatchObject({ enabled: true, photos: 4, photoBytes: 10 * 1024 * 1024,
    videoBytes: 50 * 1024 * 1024, videoSeconds: 30 });
  expect(response.headers['cache-control']).toBe('no-store');
  expect(JSON.stringify(response.body)).not.toContain(storageRoot);
});

it('rejects an unauthenticated binary upload before creating files or rows', async () => {
  const id = randomUUID();
  await request(app).put(`/api/community/spark-media/${id}?kind=photo`)
    .set('Content-Type', 'application/octet-stream').send(image).expect(401);
  expect(persistence.insert).not.toHaveBeenCalled();
  expect(existsSync(join(storageRoot, id))).toBe(false);
});

it('streams a real authenticated photo to disk and records its owner only after processing', async () => {
  const id = randomUUID();
  const response = await upload(id, image).expect(201);
  expect(response.body).toMatchObject({ id, kind: 'photo' });
  expect(persistence.rows.get(id)).toEqual({ id, userId: 'fixture-owner', kind: 'photo', postId: null });
  const bytes = await readFile(join(storageRoot, id, 'photo.jpg'));
  expect(bytes.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
  expect((await stat(join(storageRoot, id, 'photo.jpg'))).size).toBeGreaterThan(0);
  expect(existsSync(join(storageRoot, id, 'original'))).toBe(false);
});

it('serves a private draft only to its owner over HTTP', async () => {
  const id = randomUUID();
  await upload(id, image).expect(201);
  const response = await request(app).get(`/api/community/spark-media/${id}?draft=1`)
    .set('x-test-user', 'fixture-owner').expect(200).expect('Content-Type', /image\/jpeg/);
  expect(response.headers['cache-control']).toBe('private, no-store');
  expect(response.headers['x-content-type-options']).toBe('nosniff');
  expect(Buffer.isBuffer(response.body)).toBe(true);
  expect(response.body).toEqual(await readFile(join(storageRoot, id, 'photo.jpg')));
  await request(app).get(`/api/community/spark-media/${id}?draft=1`)
    .set('x-test-user', 'different-member').expect(404);
  await request(app).get(`/api/community/spark-media/${id}?draft=1`).expect(404);
  await request(app).get(`/api/community/spark-media/${id}`).set('x-test-user', 'fixture-owner').expect(404);
});

it('reads legacy media when the new primary directory has no file, retaining the owner check', async () => {
  const id = randomUUID();
  await upload(id, image).expect(201);
  vi.spyOn(storageReadiness, 'getSparkMediaStorageRoots')
    .mockReturnValue([join(storageRoot, 'missing-primary'), storageRoot]);
  const response = await request(app).get(`/api/community/spark-media/${id}?draft=1`)
    .set('x-test-user', 'fixture-owner').expect(200).expect('Content-Type', /image\/jpeg/);
  expect(response.body).toEqual(await readFile(join(storageRoot, id, 'photo.jpg')));
  expect(response.headers['cache-control']).toBe('private, no-store');
  await request(app).get(`/api/community/spark-media/${id}?draft=1`)
    .set('x-test-user', 'different-member').expect(404);
});

it('deletes a draft from the legacy root only after its owner removes the database record', async () => {
  const id = randomUUID();
  await upload(id, image).expect(201);
  vi.spyOn(storageReadiness, 'getSparkMediaStorageRoots')
    .mockReturnValue([join(storageRoot, 'missing-primary'), storageRoot]);
  persistence.remove.mockImplementation(async (condition: SQL) => {
    const query = dialect.sqlToQuery(condition);
    expect(query.sql).toContain('`spark_media_uploads`.`user_id` = ?');
    expect(query.sql).toContain('`spark_media_uploads`.`post_id` is null');
    const [requestedId, owner] = query.params;
    const row = persistence.rows.get(String(requestedId));
    if (!row || row.userId !== owner || row.postId !== null) return [{ affectedRows: 0 }];
    persistence.rows.delete(String(requestedId));
    return [{ affectedRows: 1 }];
  });
  await request(app).delete(`/api/community/spark-media/${id}`)
    .set('x-test-user', 'different-member').expect(204);
  expect(persistence.rows.has(id)).toBe(true);
  expect(existsSync(join(storageRoot, id, 'photo.jpg'))).toBe(true);
  await request(app).delete(`/api/community/spark-media/${id}`)
    .set('x-test-user', 'fixture-owner').expect(204);
  expect(persistence.rows.has(id)).toBe(false);
  expect(existsSync(join(storageRoot, id))).toBe(false);
});

it('rejects invalid media without a database row and removes temporary upload bytes', async () => {
  const id = randomUUID();
  await upload(id, Buffer.from('not an image')).expect(422);
  expect(persistence.insert).not.toHaveBeenCalled();
  expect(persistence.rows.size).toBe(0);
  await expect.poll(() => existsSync(join(storageRoot, id))).toBe(false);
});

it('rejects oversize photo requests before writing media', async () => {
  const id = randomUUID();
  await upload(id, Buffer.alloc(10 * 1024 * 1024 + 1)).expect(413);
  expect(persistence.insert).not.toHaveBeenCalled();
  expect(existsSync(join(storageRoot, id))).toBe(false);
});

it('returns unavailable when uploads are explicitly disabled', async () => {
  process.env.SPARK_MEDIA_UPLOADS_ENABLED = 'false';
  const id = randomUUID();
  const config = await request(app).get('/api/community/spark-media/config').expect(200);
  expect(config.body.enabled).toBe(false);
  const response = await upload(id, image).expect(503);
  expect(response.body.error).toContain('temporarily unavailable');
  expect(persistence.insert).not.toHaveBeenCalled();
  expect(existsSync(join(storageRoot, id))).toBe(false);
});
