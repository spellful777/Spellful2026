// @vitest-environment node
import express from 'express';
import helmet from 'helmet';
import request from 'supertest';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ session: vi.fn(), entitlement: vi.fn(), set: vi.fn(), where: vi.fn() }));
vi.mock('./auth-session.js', () => ({ getAuthSession: mocks.session }));
vi.mock('./plus-entitlement.js', () => ({ getEntitlement: mocks.entitlement }));
vi.mock('@/server/db/client.js', () => ({ db: { update: () => ({ set: mocks.set }) } }));
import uploadAvatar from '../api/account/avatar/POST';
import { MAX_AVATAR_BYTES, readAvatar } from './avatar-upload';

// Actual 24 × 16 photo: non-square images from a device must work.
const photo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABgAAAAQCAIAAACDRijCAAAAHElEQVR4nGPsc1nLQA3ARBVTRg0aNWjUoBFsEAAeTAGfJs26LgAAAABJRU5ErkJggg==', 'base64');
const otherPhotos = [
  { extension: 'jpg', data: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDFooor6Q9kKKKKAP/Z' },
  { extension: 'webp', data: 'UklGRkIAAABXRUJQVlA4IDYAAADQAgCdASoYABAAPm0skkWkIqGYBABABsSgB2AAEDYAAP7rNv//8Q50OdDmYz/+rqMvyPAAAAA=' },
  { extension: 'gif', data: 'R0lGODdhGAAQAIEAAI5ErQAAAAAAAAAAACwAAAAAGAAQAEAIIgABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatxoMCAAOw==' },
];
const app = express();
app.use(helmet());
app.post('/api/account/avatar', uploadAvatar);
app.get('/airo-assets/uploads/avatars/:filename', readAvatar);
let directory: string;

beforeEach(async () => {
  vi.clearAllMocks();
  directory = await mkdtemp(join(tmpdir(), 'spellful-avatar-test-'));
  vi.stubEnv('AVATAR_UPLOAD_DIR', directory);
  mocks.session.mockResolvedValue({ user: { id: 'free-member' } });
  mocks.entitlement.mockResolvedValue({ isPlus: false });
  mocks.where.mockResolvedValue(undefined);
  mocks.set.mockReturnValue({ where: mocks.where });
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

// These tests launch real decoders; leave room for shared CI worker contention.
describe('device avatar uploads', { timeout: 20_000 }, () => {
  it('rejects signed-out uploads without saving a file or changing a profile', async () => {
    mocks.session.mockResolvedValue(null);
    expect((await request(app).post('/api/account/avatar').attach('avatar', photo, 'photo.png')).status).toBe(401);
    expect(mocks.set).not.toHaveBeenCalled();
    expect(await readdir(directory)).toEqual([]);
  });

  it.each(['free-member', 'plus-member'])('saves and serves a device photo for %s without a subscription check', async id => {
    mocks.session.mockResolvedValue({ user: { id } });
    mocks.entitlement.mockResolvedValue({ isPlus: id === 'plus-member' });
    const result = await request(app).post('/api/account/avatar')
      .attach('avatar', photo, { filename: 'phone-photo.png', contentType: 'application/octet-stream' });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(mocks.entitlement).not.toHaveBeenCalled();
    expect(result.body.url).toMatch(/^\/airo-assets\/uploads\/avatars\/[0-9a-f-]+\.png$/);
    expect(mocks.set).toHaveBeenCalledWith({ image: result.body.url, avatarPreset: '' });
    const image = await request(app).get(result.body.url);
    expect(image.status).toBe(200);
    expect(image.headers['content-type']).toContain('image/png');
    expect(image.headers['x-content-type-options']).toBe('nosniff');
    expect(image.headers['cache-control']).toContain('immutable');
    expect(image.body.subarray(1, 4).toString()).toBe('PNG');
    expect(image.body.readUInt32BE(16)).toBe(512);
    expect(image.body.readUInt32BE(20)).toBe(512);
    expect((await request(app).head(result.body.url)).status).toBe(200);
    expect(await readdir(directory)).toEqual([result.body.url.split('/').at(-1)]);
  });

  it('accepts no new photos while uploads are off', async () => {
    vi.stubEnv('AVATAR_UPLOADS_ENABLED', 'false');
    const result = await request(app).post('/api/account/avatar').attach('avatar', photo, 'photo.png');
    expect(result.status).toBe(503);
    expect(result.body.error).toContain('Spellful artwork');
    expect(mocks.set).not.toHaveBeenCalled();
    expect(await readdir(directory)).toEqual([]);
  });

  it('lets a free member replace a photo with a fresh URL and clears the old preset', async () => {
    const first = await request(app).post('/api/account/avatar').attach('avatar', photo, 'first.png').expect(200);
    const next = await request(app).post('/api/account/avatar').attach('avatar', photo, 'second.png').expect(200);
    expect(next.body.url).not.toBe(first.body.url);
    expect(mocks.set).toHaveBeenLastCalledWith({ image: next.body.url, avatarPreset: '' });
    expect(mocks.entitlement).not.toHaveBeenCalled();
  });

  it('keeps previously saved UUID avatar URLs readable and rejects other paths', async () => {
    const filename = '12345678-1234-4321-8765-123456789abc.png';
    await writeFile(join(directory, filename), photo);
    expect((await request(app).get('/airo-assets/uploads/avatars/' + filename)).body).toEqual(photo);
    expect((await request(app).get('/airo-assets/uploads/avatars/not-an-avatar.png')).status).toBe(404);
    expect((await request(app).get('/airo-assets/uploads/avatars/%2E%2E%2Fprivate.png')).status).toBe(404);
  });

  it('allows public avatar reads from the native app origin without weakening upload headers', async () => {
    const filename = '12345678-1234-4321-8765-123456789abc.png';
    await writeFile(join(directory, filename), photo);
    const image = await request(app).get('/airo-assets/uploads/avatars/' + filename)
      .set('Origin', 'capacitor://localhost');
    expect(image.status).toBe(200);
    expect(image.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(image.headers['access-control-allow-origin']).toBe('*');
    expect(image.headers['x-content-type-options']).toBe('nosniff');
    const missing = await request(app).get('/airo-assets/uploads/avatars/not-found.png');
    expect(missing.headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(missing.headers['access-control-allow-origin']).toBeUndefined();
    mocks.session.mockResolvedValue(null);
    const upload = await request(app).post('/api/account/avatar').attach('avatar', photo, 'photo.png');
    expect(upload.status).toBe(401);
    expect(upload.headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(upload.headers['access-control-allow-origin']).toBeUndefined();
  });

  it.each(otherPhotos)('decodes a genuine $extension photo into a browser-compatible avatar', async ({ extension, data }) => {
    const result = await request(app).post('/api/account/avatar')
      .attach('avatar', Buffer.from(data, 'base64'), 'device-photo.' + extension);
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    const image = await request(app).get(result.body.url);
    expect(image.headers['content-type']).toContain('image/png');
    expect(image.body.readUInt32BE(16)).toBe(512);
    expect(image.body.readUInt32BE(20)).toBe(512);
  });

  it('rejects forged image data and does not silently rename HEIC bytes to JPEG', async () => {
    const forged = await request(app).post('/api/account/avatar')
      .attach('avatar', Buffer.from('<svg onload="alert(1)"></svg>'), { filename: 'photo.png', contentType: 'image/png' });
    expect(forged.status).toBe(415);
    const heic = await request(app).post('/api/account/avatar')
      .attach('avatar', Buffer.from('0000ftypheic0000'), { filename: 'photo.heic', contentType: 'image/heic' });
    expect(heic.status).toBe(415);
    const truncated = await request(app).post('/api/account/avatar').attach('avatar', photo.subarray(0, 20), 'broken.png');
    expect(truncated.status).toBe(422);
    expect(mocks.set).not.toHaveBeenCalled();
    expect(await readdir(directory)).toEqual([]);
  });

  it('rejects oversize, extra-file, and malformed multipart uploads without saving', async () => {
    const large = await request(app).post('/api/account/avatar')
      .attach('avatar', Buffer.alloc(MAX_AVATAR_BYTES + 1, 1), 'large.png');
    expect(large.status).toBe(413);
    const multiple = await request(app).post('/api/account/avatar')
      .attach('avatar', photo, 'first.png').attach('avatar', photo, 'second.png');
    expect(multiple.status).toBe(400);
    const malformed = await request(app).post('/api/account/avatar').set('content-type', 'multipart/form-data').send('broken');
    expect(malformed.status).toBe(400);
    const missing = await request(app).post('/api/account/avatar').field('caption', 'no photo');
    expect(missing.status).toBe(400);
    expect(mocks.set).not.toHaveBeenCalled();
    expect(await readdir(directory)).toEqual([]);
  });

  it('retains the old profile and removes the new file when saving fails', async () => {
    mocks.where.mockRejectedValueOnce(new Error('database write failed'));
    const result = await request(app).post('/api/account/avatar').attach('avatar', photo, 'photo.png');
    expect(result.status).toBe(500);
    expect(result.body.error).toBe('Your profile photo could not be saved. Please try again.');
    // Response delivery and finally cleanup are asynchronous to one another.
    await vi.waitFor(async () => expect(await readdir(directory)).toEqual([]), { timeout: 5_000 });
  });

  it('prevents a second upload from racing a member’s pending profile save', async () => {
    let complete: () => void = () => {};
    mocks.where.mockReturnValueOnce(new Promise<void>(resolve => { complete = resolve; }));
    const first = request(app).post('/api/account/avatar').attach('avatar', photo, 'first.png').then(result => result);
    try {
      await vi.waitFor(() => expect(mocks.set).toHaveBeenCalledOnce(), { timeout: 10_000 });
      const second = await request(app).post('/api/account/avatar').attach('avatar', photo, 'second.png');
      expect(second.status).toBe(429);
      expect(mocks.set).toHaveBeenCalledOnce();
    } finally {
      complete();
      expect((await first).status).toBe(200);
    }
  });
});
