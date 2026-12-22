import { messagingDenial } from '@/server/lib/messaging-enforcement.js';
import { fanoutToUser } from '@/server/lib/sse-registry.js';
/**
 * POST /api/messages/:id/reactions
 * Toggle a reaction emoji on a message. Allowed: 👍 ❤️ ✨ 🌙
 * If the user already reacted with this emoji, it is removed (toggle).
 * Body: { emoji: string }
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { messageAccess } from '@/server/lib/dm-access.js';
import { sql } from 'drizzle-orm';

const ALLOWED_EMOJIS = ['👍', '❤️', '✨', '🌙', '🔮', '🕯️', '🌿', '⚡'];

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;

  const msgId = Number(req.params.id);
  if (!Number.isSafeInteger(msgId) || msgId <= 0) return res.status(400).json({ error: 'Invalid id' });

  const { emoji } = req.body as { emoji?: string };
  if (!emoji || !ALLOWED_EMOJIS.includes(emoji)) {
    return res.status(400).json({ error: `emoji must be one of: ${ALLOWED_EMOJIS.join(' ')}` });
  }

  const access = await messageAccess(myId, msgId);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  res.set('Cache-Control', 'private, no-store');

  const denial = await messagingDenial(myId, 'dm');
  if (denial || access.ctx.sendPolicy === 'deny') return res.status(403).json({ error: denial || 'Unavailable' });
  // Check if reaction already exists
  const existingRaw = await db.execute(sql`
    SELECT id FROM message_reactions
    WHERE message_id = ${msgId} AND user_id = ${myId} AND emoji = ${emoji}
    LIMIT 1
  `) as unknown as [{ id: number }[], unknown];

  // db.execute returns a [rows, fields] tuple — take the first element
  const rows = existingRaw[0] as { id: number }[];
  if (rows.length > 0) {
    // Toggle off
    await db.execute(sql`
      DELETE FROM message_reactions
      WHERE message_id = ${msgId} AND user_id = ${myId} AND emoji = ${emoji}
    `);
  } else {
    // Toggle on
    await db.execute(sql`
      INSERT INTO message_reactions (message_id, user_id, emoji, created_at)
      VALUES (${msgId}, ${myId}, ${emoji}, NOW())
    `);
  }
  for (const userId of [myId, access.ctx.peer]) {
    fanoutToUser(userId, { type: 'message_update', payload: {
      conversationId: access.msg.conversationId, messageId: msgId, action: 'reaction',
    } });
  }
  res.json({ ok: true, action: rows.length > 0 ? 'removed' : 'added', emoji });
}
