// @vitest-environment node
import { constants } from 'node:fs';
import { access, mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSparkMediaReadiness, getSparkMediaStorageRoots, resolveSparkMediaStorage } from './spark-media-readiness';

let fixture: string;
beforeEach(async () => { fixture = await mkdtemp(join(tmpdir(), 'spellful-media-readiness-')); });
afterEach(async () => { await rm(fixture, { recursive: true, force: true }); });

describe('media storage resolution', () => {
  it('uses an explicit absolute directory without probing or falling back to another mount', () => {
    const exists = vi.fn(() => true);
    const root = join(fixture, 'persistent', 'private', 'spark-media');
    expect(resolveSparkMediaStorage({ env: { SPARK_MEDIA_DIR: root }, exists })).toBe(root);
    expect(getSparkMediaStorageRoots({ env: { SPARK_MEDIA_DIR: root }, exists })).toEqual([root]);
    expect(exists).not.toHaveBeenCalled();
    for (const configured of ['', 'relative/uploads']) {
      expect(resolveSparkMediaStorage({ env: { SPARK_MEDIA_DIR: configured }, exists })).toBeNull();
      expect(getSparkMediaStorageRoots({ env: { SPARK_MEDIA_DIR: configured }, exists })).toEqual([]);
    }
    expect(exists).not.toHaveBeenCalled();
  });

  it('prefers the private mount and retains the mounted legacy root for existing media', async () => {
    const privateRoot = join(fixture, 'private');
    const sharedRoot = join(fixture, 'shared-storage');
    const options = { env: {}, privateRoot, sharedRoot };
    expect(resolveSparkMediaStorage(options)).toBeNull();
    expect(getSparkMediaStorageRoots(options)).toEqual([]);
    await mkdir(sharedRoot);
    expect(getSparkMediaStorageRoots(options)).toEqual([join(sharedRoot, 'private', 'spark-media')]);
    await mkdir(privateRoot);
    expect(getSparkMediaStorageRoots(options)).toEqual([
      join(privateRoot, 'spark-media'), join(sharedRoot, 'private', 'spark-media'),
    ]);
    expect(resolveSparkMediaStorage(options)).toBe(join(privateRoot, 'spark-media'));
    expect(resolveSparkMediaStorage({
      env: {}, privateRoot: 'relative-private', sharedRoot: 'relative-shared', exists: () => true,
    })).toBeNull();
  });
});

describe('media upload readiness', () => {
  it('creates a private directory, verifies real access, and preserves existing uploads on repeated checks', async () => {
    const root = join(fixture, 'private', 'spark-media');
    const processors = vi.fn(async () => ['ffmpeg', 'ffprobe']);
    const options = { env: { SPARK_MEDIA_DIR: root }, processors };
    expect(await getSparkMediaReadiness(options)).toEqual({ status: 'ready', enabled: true, root });
    expect((await stat(root)).isDirectory()).toBe(true);
    expect((await stat(root)).mode & 0o077).toBe(0);
    await access(root, constants.W_OK | constants.X_OK);
    const existing = join(root, 'existing-upload.jpg');
    await writeFile(existing, 'existing attachment');
    expect((await getSparkMediaReadiness(options)).enabled).toBe(true);
    expect(await readFile(existing, 'utf8')).toBe('existing attachment');
    expect(processors).toHaveBeenCalledTimes(2);
  });

  it('honors disabled uploads before probing storage or launching media tools', async () => {
    const exists = vi.fn(() => true);
    const makeDirectory = vi.fn(async () => {});
    const processors = vi.fn(async () => {});
    expect(await getSparkMediaReadiness({
      env: { SPARK_MEDIA_UPLOADS_ENABLED: 'false' }, exists, mkdir: makeDirectory, processors,
    })).toEqual({ status: 'disabled', enabled: false, root: null });
    expect(exists).not.toHaveBeenCalled();
    expect(makeDirectory).not.toHaveBeenCalled();
    expect(processors).not.toHaveBeenCalled();
  });

  it('writes to the primary private mount when both private and legacy mounts are usable', async () => {
    const privateRoot = join(fixture, 'private');
    const sharedRoot = join(fixture, 'shared-storage');
    await mkdir(privateRoot);
    await mkdir(sharedRoot);
    const processors = vi.fn(async () => {});
    expect(await getSparkMediaReadiness({ env: {}, privateRoot, sharedRoot, processors }))
      .toEqual({ status: 'ready', enabled: true, root: join(privateRoot, 'spark-media') });
    expect((await stat(join(privateRoot, 'spark-media'))).isDirectory()).toBe(true);
    await expect(stat(join(sharedRoot, 'private', 'spark-media'))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(processors).toHaveBeenCalledTimes(1);
  });

  it('supports the legacy private shared directory when the primary mount is absent', async () => {
    const privateRoot = join(fixture, 'absent-private');
    const sharedRoot = join(fixture, 'shared-storage');
    await mkdir(sharedRoot);
    const processors = vi.fn(async () => {});
    const root = join(sharedRoot, 'private', 'spark-media');
    expect(await getSparkMediaReadiness({ env: {}, privateRoot, sharedRoot, processors }))
      .toEqual({ status: 'ready', enabled: true, root });
    expect((await stat(root)).isDirectory()).toBe(true);
    await expect(stat(privateRoot)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(processors).toHaveBeenCalledTimes(1);
  });

  it('falls back to a writable legacy mount when primary write access fails, then recovers', async () => {
    const privateRoot = join(fixture, 'private');
    const sharedRoot = join(fixture, 'shared-storage');
    await mkdir(privateRoot);
    await mkdir(sharedRoot);
    const primary = join(privateRoot, 'spark-media');
    const legacy = join(sharedRoot, 'private', 'spark-media');
    let primaryReadOnly = true;
    const checkAccess = vi.fn(async (directory: string, mode: number) => {
      if (directory === primary && primaryReadOnly) throw new Error('private mount is read-only');
      await access(directory, mode);
    });
    const processors = vi.fn(async () => {});
    const options = { env: {}, privateRoot, sharedRoot, access: checkAccess, processors };
    expect(await getSparkMediaReadiness(options)).toEqual({ status: 'ready', enabled: true, root: legacy });
    expect(checkAccess.mock.calls.map(([directory]) => directory)).toEqual([primary, legacy]);
    expect(processors).toHaveBeenCalledTimes(1);
    const existing = join(legacy, 'existing-upload.jpg');
    await writeFile(existing, 'legacy attachment');
    primaryReadOnly = false;
    expect(await getSparkMediaReadiness(options)).toEqual({ status: 'ready', enabled: true, root: primary });
    expect(await readFile(existing, 'utf8')).toBe('legacy attachment');
    expect(getSparkMediaStorageRoots(options)).toEqual([primary, legacy]);
    expect(processors).toHaveBeenCalledTimes(2);
  });

  it('never falls back from an explicitly configured unusable directory to a mounted default', async () => {
    const privateRoot = join(fixture, 'private');
    const sharedRoot = join(fixture, 'shared-storage');
    await mkdir(privateRoot);
    await mkdir(sharedRoot);
    const root = join(fixture, 'configured-file');
    await writeFile(root, 'not a directory');
    const processors = vi.fn(async () => {});
    expect(await getSparkMediaReadiness({ env: { SPARK_MEDIA_DIR: root }, privateRoot, sharedRoot, processors }))
      .toEqual({ status: 'storage_unavailable', enabled: false, root });
    await expect(stat(join(privateRoot, 'spark-media'))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(processors).not.toHaveBeenCalled();
  });

  it('reports missing or invalid storage without creating an implicit temporary upload directory', async () => {
    const makeDirectory = vi.fn(async () => {});
    const processors = vi.fn(async () => {});
    for (const env of [{}, { SPARK_MEDIA_DIR: 'relative/uploads' }, { SPARK_MEDIA_DIR: '' }]) {
      expect(await getSparkMediaReadiness({
        env, privateRoot: join(fixture, 'missing-private'), sharedRoot: join(fixture, 'missing-shared'),
        mkdir: makeDirectory, processors,
      })).toEqual({ status: 'storage_not_configured', enabled: false, root: null });
    }
    expect(makeDirectory).not.toHaveBeenCalled();
    expect(processors).not.toHaveBeenCalled();
  });

  it('classifies a real unusable storage path and recovers after it is repaired', async () => {
    const root = join(fixture, 'storage');
    await writeFile(root, 'a file cannot be an upload directory');
    const processors = vi.fn(async () => {});
    const options = { env: { SPARK_MEDIA_DIR: root }, processors };
    expect(await getSparkMediaReadiness(options)).toEqual({ status: 'storage_unavailable', enabled: false, root });
    expect(processors).not.toHaveBeenCalled();
    await rm(root);
    expect(await getSparkMediaReadiness(options)).toEqual({ status: 'ready', enabled: true, root });
    expect((await stat(root)).isDirectory()).toBe(true);
  });

  it('checks write and traversal permission and suppresses private filesystem errors', async () => {
    const root = join(fixture, 'storage');
    const checkAccess = vi.fn(async () => { throw new Error('private host configuration must not escape'); });
    const processors = vi.fn(async () => {});
    const result = await getSparkMediaReadiness({
      env: { SPARK_MEDIA_DIR: root }, access: checkAccess, processors,
    });
    expect(result).toEqual({ status: 'storage_unavailable', enabled: false, root });
    expect(checkAccess).toHaveBeenCalledWith(root, constants.W_OK | constants.X_OK);
    expect(processors).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain('private host configuration');
  });

  it('reports missing processors separately from storage and recovers on a later check', async () => {
    const root = join(fixture, 'storage');
    const processors = vi.fn()
      .mockRejectedValueOnce(new Error('private registry credentials must not escape'))
      .mockResolvedValue(['ffmpeg', 'ffprobe']);
    const options = { env: { SPARK_MEDIA_DIR: root }, processors };
    const result = await getSparkMediaReadiness(options);
    expect(result).toEqual({ status: 'processing_unavailable', enabled: false, root });
    expect(JSON.stringify(result)).not.toContain('private registry');
    expect(await getSparkMediaReadiness(options)).toEqual({ status: 'ready', enabled: true, root });
    expect(processors).toHaveBeenCalledTimes(2);
  });
});
