import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { user } from '@/server/db/schema.js';
import { eq } from 'drizzle-orm';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { getEntitlement } from '@/server/lib/plus-entitlement.js';
import {
  AvatarUploadError, avatarDirectory, normalizeAvatar, readAvatarUpload,
} from '@/server/lib/avatar-upload.js';

// Image decoding can be memory intensive. Keep one upload per member and at
// most two avatar conversions in flight on the shared hosting process.
const activeUploads = new Set<string>();

export default async function handler(req: Request, res: Response): Promise<void> {
  let temporary: string | undefined;
  let savedPath: string | undefined;
  let saved = false;
  let watchingDisconnect = false;
  let uploadingFor: string | undefined;
  const abort = new AbortController();
  const disconnect = () => { if (!res.writableEnded) abort.abort(); };

  try {
    const session = await getAuthSession(req);
    if (!session?.user?.id) { res.status(401).json({ error: 'Unauthorized' }); return; }
    if (!(await getEntitlement(session.user.id)).isPlus) {
      res.status(403).json({ error: 'Custom avatar upload requires Spellful Plus.', code: 'PLUS_REQUIRED' });
      return;
    }
    if (!db) throw new AvatarUploadError('Profile photo uploads are temporarily unavailable. Please try again.', 503);

    const image = await readAvatarUpload(req);
    if (activeUploads.has(session.user.id) || activeUploads.size >= 2) {
      throw new AvatarUploadError('A profile photo upload is already processing. Please try again in a moment.', 429);
    }
    uploadingFor = session.user.id;
    activeUploads.add(uploadingFor);
    res.once('close', disconnect);
    watchingDisconnect = true;
    abort.signal.throwIfAborted();
    const directory = avatarDirectory();
    try {
      await mkdir(directory, { recursive: true });
      temporary = await mkdtemp(join(tmpdir(), 'spellful-avatar-'));
    } catch {
      throw new AvatarUploadError('Profile photo uploads are temporarily unavailable. Please try again.', 503);
    }

    const input = join(temporary, 'original');
    const output = join(temporary, 'avatar.png');
    await writeFile(input, image, { flag: 'wx', mode: 0o600 });
    await normalizeAvatar(input, output, abort.signal);
    abort.signal.throwIfAborted();

    // A new immutable URL prevents browsers and the app from showing an old photo.
    // Persist only the decoded thumbnail; original device metadata is discarded.
    const filename = randomUUID() + '.png';
    savedPath = join(directory, filename);
    await writeFile(savedPath, await readFile(output), { flag: 'wx', mode: 0o644 });
    const url = '/airo-assets/uploads/avatars/' + filename;
    abort.signal.throwIfAborted();
    await db.update(user).set({ image: url, avatarPreset: '' }).where(eq(user.id, session.user.id));
    saved = true;
    res.set('Cache-Control', 'no-store').json({ url });
  } catch (error) {
    if (!abort.signal.aborted && !res.headersSent) {
      const known = error instanceof AvatarUploadError;
      res.status(known ? error.status : 500).json({
        error: known ? error.message : 'Your profile photo could not be saved. Please try again.',
      });
    }
  } finally {
    if (watchingDisconnect) res.off('close', disconnect);
    if (temporary) await rm(temporary, { recursive: true, force: true }).catch(() => {});
    if (savedPath && !saved) await rm(savedPath, { force: true }).catch(() => {});
    if (uploadingFor) activeUploads.delete(uploadingFor);
  }
}
