import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { saveMemberSettings } from '@/server/lib/dm-settings.js';
import { inboxMessageOptions } from '@/server/lib/dm-permissions.js';

export default async function handler(req: Request, res: Response) {
  const id = (await getAuthSession(req))?.user?.id;
  if (!id) return res.status(401).json({ error: 'Unauthorized' });
  const body = req.body ?? {};
  const visibility = ['everyone', 'connections', 'nobody'];
  const patch: Record<string, string | boolean> = {};
  for (const [field, allowed] of Object.entries({
    whoCanMessage: [...inboxMessageOptions], presenceVisibility: visibility, groupInvitePermission: visibility,
  })) {
    if (body[field] === undefined) continue;
    if (!allowed.includes(body[field])) return res.status(400).json({ error: 'Invalid privacy preference' });
    patch[field] = body[field];
  }
  for (const field of ['showReadReceipts', 'showTypingIndicators', 'allowVoiceMessages', 'notificationPreview']) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== 'boolean') return res.status(400).json({ error: 'Invalid privacy preference' });
    patch[field] = body[field];
  }
  if (!Object.keys(patch).length) return res.status(400).json({ error: 'No settings selected' });
  await saveMemberSettings(id, {}, patch);
  res.json({ ok: true });
}
