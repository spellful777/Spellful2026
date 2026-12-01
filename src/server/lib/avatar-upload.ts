import type { Request, Response } from 'express';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { isAbsolute, join, resolve } from 'node:path';
import { lstat, readdir, stat, unlink } from 'node:fs/promises';
import { mediaProcessors } from './spark-media-processing.js';
import { hasLiveAvatarReference, isUploadedAvatarFilename } from './avatar-references.js';
import { createMediaCleanupScheduler } from './media-cleanup.js';

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const LEGACY_DIRECTORY = '/shared-storage/public/assets/uploads/avatars';
const IMAGE_HELP = 'Choose a JPG, PNG, WebP, or GIF image.';
const run = promisify(execFile);
export const AVATAR_ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;

export class AvatarUploadError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

/** Configure an absolute persistent directory outside a replaceable build. */
export function avatarDirectory(): string {
  const configured = process.env.AVATAR_UPLOAD_DIR;
  if (configured && !isAbsolute(configured)) {
    throw new AvatarUploadError('Profile photo uploads are temporarily unavailable. Please try again.', 503);
  }
  return configured ? resolve(configured) : LEGACY_DIRECTORY;
}

export function avatarStorageRoots(): string[] {
  return [...new Set([avatarDirectory(), LEGACY_DIRECTORY])];
}

function isSupportedImage(bytes: Buffer): boolean {
  return (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    || bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    || (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')
    || /^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6));
}

/** Finish parsing before writing anything, including malformed/multiple-file requests. */
export async function readAvatarUpload(req: Request): Promise<Buffer> {
  if (!req.headers['content-type']?.toLowerCase().startsWith('multipart/form-data')) {
    throw new AvatarUploadError('Choose a photo to upload.', 400);
  }
  const busboy = (await import('busboy')).default;
  let parser: ReturnType<typeof busboy>;
  try {
    parser = busboy({ headers: req.headers, limits: { fileSize: MAX_AVATAR_BYTES + 1, files: 1, fields: 0, headerPairs: 30 } });
  } catch {
    throw new AvatarUploadError('The photo upload was incomplete. Please choose it again.', 400);
  }

  const bytes = await new Promise<Buffer>((resolveUpload, rejectUpload) => {
    const chunks: Buffer[] = [];
    let received = false;
    let receivedBytes = 0;
    let problem: AvatarUploadError | undefined;
    let settled = false;
    const finish = (error?: AvatarUploadError) => {
      if (settled) return;
      settled = true;
      req.off('aborted', onAbort);
      req.off('error', onAbort);
      if (error) rejectUpload(error);
      else resolveUpload(Buffer.concat(chunks));
    };
    const onAbort = () => {
      finish(new AvatarUploadError('The photo upload was interrupted. Please try again.', 400));
      req.unpipe(parser);
      parser.destroy();
    };
    req.once('aborted', onAbort);
    req.once('error', onAbort);
    parser.on('file', (field, file) => {
      received = true;
      if (field !== 'avatar') {
        problem = new AvatarUploadError('Choose one profile photo to upload.', 400);
        file.resume();
        return;
      }
      file.on('data', (chunk: Buffer) => {
        receivedBytes += chunk.length;
        if (receivedBytes > MAX_AVATAR_BYTES) problem = new AvatarUploadError('Image must be 5 MB or smaller.', 413);
        if (!problem) chunks.push(chunk);
      });
      file.on('limit', () => { problem = new AvatarUploadError('Image must be 5 MB or smaller.', 413); });
      file.on('error', () => finish(new AvatarUploadError('The photo upload was incomplete. Please try again.', 400)));
    });
    parser.on('filesLimit', () => { problem = new AvatarUploadError('Choose one profile photo at a time.', 400); });
    parser.on('fieldsLimit', () => { problem = new AvatarUploadError('Choose one profile photo to upload.', 400); });
    parser.on('error', () => finish(new AvatarUploadError('The photo upload was incomplete. Please try again.', 400)));
    parser.on('close', () => finish(problem ?? (!received ? new AvatarUploadError('Choose a photo to upload.', 400) : undefined)));
    req.pipe(parser);
  });
  if (!isSupportedImage(bytes)) throw new AvatarUploadError(IMAGE_HELP, 415);
  return bytes;
}

/** Decode, orient, crop, and strip metadata instead of trusting a filename or MIME type. */
export async function normalizeAvatar(input: string, output: string, signal: AbortSignal): Promise<void> {
  let encoder: string, probeTool: string;
  try { [encoder, probeTool] = await mediaProcessors(); }
  catch { throw new AvatarUploadError('Profile photo uploads are temporarily unavailable. Please try again.', 503); }

  const options = { signal, timeout: 30_000, maxBuffer: 512 * 1024 };
  const formats = ['-protocol_whitelist', 'file', '-format_whitelist', 'jpeg_pipe,png_pipe,webp_pipe,gif,gif_pipe,apng'];
  try {
    const { stdout } = await run(probeTool, ['-v', 'error', ...formats, '-show_entries',
      'stream=codec_type,width,height', '-of', 'json', input], options);
    const probe = JSON.parse(stdout) as { streams?: { codec_type: string; width?: number; height?: number }[] };
    const picture = probe.streams?.find(stream => stream.codec_type === 'video');
    if (!picture?.width || !picture.height || picture.width * picture.height > 64_000_000) {
      throw new AvatarUploadError('Choose an image smaller than 64 megapixels.', 422);
    }
    await run(encoder, ['-nostdin', '-v', 'error', '-threads', '1', '-filter_threads', '1',
      ...formats, '-i', input, '-map', '0:v:0', '-map_metadata', '-1', '-an', '-sn',
      '-vf', 'scale=512:512:force_original_aspect_ratio=increase,crop=512:512,setsar=1,format=rgba',
      '-frames:v', '1', '-c:v', 'png', '-threads', '1', '-update', '1', '-y', output], options);
    const result = await stat(output);
    if (!result.size || result.size > MAX_AVATAR_BYTES) throw new Error('Invalid thumbnail');
  } catch (error) {
    if (error instanceof AvatarUploadError) throw error;
    throw new AvatarUploadError('This photo could not be read. ' + IMAGE_HELP, 422);
  }
}

/** Also serves previously saved UUID URLs after migrating to standalone hosting. */
export async function readAvatar(req: Request, res: Response): Promise<void> {
  // Previously these URLs were cached for a year. New responses must not keep
  // serving a deleted/replaced photo without checking its live references.
  res.set('Cache-Control', 'private, no-store');
  const filename = req.params.filename;
  if (!isUploadedAvatarFilename(filename)) {
    res.sendStatus(404); return;
  }
  let directories: string[];
  try {
    directories = avatarStorageRoots();
    if (!(await hasLiveAvatarReference(filename))) { res.sendStatus(404); return; }
  }
  catch { res.sendStatus(503); return; }
  for (const directory of directories) {
    const file = join(directory, filename);
    if (!(await lstat(file).catch(() => null))?.isFile()) continue;
    res.set('X-Content-Type-Options', 'nosniff');
    // Public profile photos must also load from the native app's local origin
    // and remain usable in public profile-share canvases. Upload/auth routes
    // retain the site's default same-origin resource policy.
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.set('Access-Control-Allow-Origin', '*');
    res.sendFile(file, { dotfiles: 'deny', cacheControl: false }, error => {
      if (error && !res.headersSent) {
        res.set('Cross-Origin-Resource-Policy', 'same-origin');
        res.set('Cache-Control', 'no-store');
        res.removeHeader('Access-Control-Allow-Origin');
        res.sendStatus(404);
      }
    });
    return;
  }
  res.sendStatus(404);
}

/**
 * Orphan files are the retry queue: database/read/unlink failures leave them in
 * place for the next sweep or server restart. Never remove files in a database
 * transaction, and never follow links or recurse through an avatar directory.
 */
export async function cleanAvatarFiles(directory: string, now = Date.now()): Promise<void> {
  const entries = await readdir(directory, { withFileTypes: true }).catch(error => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  });
  let failed = false;
  for (const entry of entries) {
    if (!entry.isFile() || !isUploadedAvatarFilename(entry.name)) continue;
    try {
      const file = join(directory, entry.name);
      const before = await lstat(file);
      if (!before.isFile() || now - before.mtimeMs < AVATAR_ORPHAN_GRACE_MS) continue;
      if (await hasLiveAvatarReference(entry.name)) continue;
      const current = await lstat(file);
      if (!current.isFile() || current.dev !== before.dev || current.ino !== before.ino ||
          current.mtimeMs !== before.mtimeMs || current.ctimeMs !== before.ctimeMs || current.size !== before.size) continue;
      // Conservatively recheck after filesystem work, preserving a reference
      // added while this candidate was being inspected.
      if (await hasLiveAvatarReference(entry.name)) continue;
      await unlink(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') failed = true;
    }
  }
  if (failed) throw new Error('Avatar cleanup could not complete');
}

const avatarCleanup = createMediaCleanupScheduler(async () => {
  const results = await Promise.allSettled(avatarStorageRoots().map(root => cleanAvatarFiles(root)));
  if (results.some(result => result.status === 'rejected')) throw new Error('Avatar cleanup could not complete');
}, 'avatar.cleanup.failed');

export const startAvatarCleanup = () => avatarCleanup.start();
export const stopAvatarCleanup = () => avatarCleanup.stop();
