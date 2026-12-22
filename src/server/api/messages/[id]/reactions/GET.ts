/**
 * GET /api/messages/:id/reactions
 * Returns all reactions for a message, grouped by emoji.
 * Response: { reactions: { emoji: string; count: number; userIds: string[] }[] }
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { messageAccess } from '@/server/lib/dm-access.js';
import { sql } from 'drizzle-orm';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;

  const msgId = Number(req.params.id);
  if (!Number.isSafeInteger(msgId) || msgId <= 0) return res.status(400).json({ error: 'Invalid id' });

  const access = await messageAccess(myId, msgId);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  res.set('Cache-Control', 'private, no-store');

  const rawResult = await db.execute(sql`
    SELECT emoji, user_id
    FROM message_reactions
    WHERE message_id = ${msgId}
    ORDER BY created_at ASC
  `) as unknown as [{ emoji: string; user_id: string }[], unknown];

  // db.execute returns a [rows, fields] tuple — take the first element
  const rawRows = rawResult[0] as { emoji: string; user_id: string }[];

  // Group by emoji
  const grouped: Record<string, string[]> = {};
  for (const row of rawRows) {
    if (!grouped[row.emoji]) grouped[row.emoji] = [];
    grouped[row.emoji].push(row.user_id);
  }

  const reactions = Object.entries(grouped).map(([emoji, userIds]) => ({
    emoji,
    count: userIds.length,
    userIds,
  }));

  res.json({ reactions });
}
