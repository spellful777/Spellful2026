import { visibleGroupAuthor } from '@/server/lib/message-alert-policy.js';
import { selectRows } from '@/server/db/select-rows';
// GET /api/groups/:id/messages — fetch messages for a group conversation
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { sql } from 'drizzle-orm';

export default async function handler(req: Request<{ id: string }>, res: Response): Promise<void> {
  const session = await getAuthSession(req);
  if (!session?.user?.id) { res.status(401).json({ error: 'Unauthorized' }); return; }
  if (!db) { res.status(503).json({ error: 'Database unavailable' }); return; }
  const userId = session.user.id;
  const groupId = Number(req.params.id);
  if (!Number.isSafeInteger(groupId) || groupId <= 0) { res.status(400).json({ error: 'Invalid group id' }); return; }

  const before = req.query.before ? Number(req.query.before) : null;
  if (before !== null && (!Number.isSafeInteger(before) || before < 1)) {
    res.status(400).json({error:'Invalid cursor'}); return;
  }
  const [membership] = await db.execute(sql`SELECT 1 FROM group_members
    WHERE group_id=${groupId} AND user_id=${userId} AND left_at IS NULL`);
  if (!selectRows(membership).length) { res.status(404).json({ error: 'Group unavailable' }); return; }
  const limit = 50;
  const [rows] = await db.execute(sql`
        SELECT
          gm.id,
          gm.group_id AS groupId,
          gm.sender_id AS senderId,
          IF(gm.deleted_at IS NOT NULL, NULL, gm.content) AS content,
          gm.system_message AS systemMessage,
          gm.reply_to_id AS replyToId,
          gm.edited_at AS editedAt,
          gm.deleted_at AS deletedAt,
          gm.created_at AS createdAt,
          u.name AS senderName,
          u.image AS senderImage,
          u.username AS senderUsername
        FROM group_messages gm
        INNER JOIN user u ON u.id = gm.sender_id
        INNER JOIN group_members viewer ON viewer.group_id=gm.group_id
          AND viewer.user_id=${userId} AND viewer.left_at IS NULL
        WHERE gm.group_id = ${groupId}
          AND gm.id > viewer.history_after_id AND gm.created_at >= viewer.history_visible_from
          AND ${visibleGroupAuthor(userId,sql`gm.sender_id`)}
          ${before ? sql`AND gm.id < ${before}` : sql``}
        ORDER BY gm.id DESC
        LIMIT ${limit + 1}
      `);
  const page = selectRows<Record<string, unknown>>(rows);
  const hasMore = page.length > limit;
  const messages = page.slice(0, limit).reverse();
  const oldestId = messages.length ? (messages[0] as { id: number }).id : null;

  res.json({ messages, hasMore, oldestId });
}
