/** Browser endpoints belong to one live login at a time, including shared devices. */
import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { db } from '../../../db/client.js';
import { pushSubscriptions } from '../../../db/schema.js';
import { getAuthSession } from '../../../lib/auth-session.js';
import { and, eq } from 'drizzle-orm';

function validEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 4096) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      /^(?:fcm\.googleapis\.com|(?:[\w-]+\.)*push\.services\.mozilla\.com|(?:[\w-]+\.)*push\.apple\.com|(?:[\w-]+\.)*notify\.windows\.com)$/.test(url.hostname);
  } catch { return false; }
}

export default async function handler(req: Request, res: Response): Promise<void> {
  const account = await getAuthSession(req);
  const sessionId = account?.session?.id;
  const userId = account?.user?.id;
  res.setHeader('Cache-Control', 'private, no-store');
  if (!userId || !sessionId) { res.status(401).json({ error: 'Unauthorized' }); return; }
  if (req.body?.enabled === false) {
    await db.delete(pushSubscriptions).where(and(
      eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.sessionId, sessionId),
    ));
    res.json({ ok: true });
    return;
  }
  const { viewer, endpoint, keys } = req.body ?? {};
  if (viewer !== userId || !validEndpoint(endpoint) || typeof keys?.p256dh !== 'string' ||
      typeof keys?.auth !== 'string' || !/^[\w-]{80,100}={0,2}$/.test(keys.p256dh) ||
      !/^[\w-]{20,32}={0,2}$/.test(keys.auth)) {
    res.status(400).json({ error: 'Invalid subscription or changed account' });
    return;
  }
  // Unique, case-sensitive endpoint identity without indexing a long text column.
  const endpointHash = createHash('sha256').update(endpoint).digest('hex');
  const fields = { userId, sessionId, endpoint, endpointHash, p256dh: keys.p256dh, auth: keys.auth };
  try {
    await db.insert(pushSubscriptions).values(fields).onDuplicateKeyUpdate({ set: { ...fields, updatedAt: new Date() } });
    res.json({ ok: true });
  } catch {
    res.status(503).json({ error: 'Failed to save subscription' });
  }
}
