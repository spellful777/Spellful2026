import { visibleGroupAuthor } from '@/server/lib/message-alert-policy.js';
import { messagingConfig, messagingDenial } from '@/server/lib/messaging-enforcement.js';
import { selectRows } from '@/server/db/select-rows';
// POST /api/groups/:id/messages — send a message to a group
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { sql } from 'drizzle-orm';
import { sendPushToUser } from '@/server/lib/push-notify.js';
import { fanoutToUser } from '@/server/lib/sse-registry.js';

export default async function handler(req: Request<{ id: string }>, res: Response): Promise<void> {
  const session = await getAuthSession(req);
  if (!session?.user?.id) { res.status(401).json({ error: 'Unauthorized' }); return; }
  if (!db) { res.status(503).json({ error: 'Database unavailable' }); return; }
  const userId = session.user.id;
  const groupId = Number(req.params.id);
  if (!Number.isSafeInteger(groupId) || groupId <= 0) { res.status(400).json({ error: 'Invalid group id' }); return; }

  const { content, replyToId, idempotencyKey } = req.body as {
    content?: string;
    replyToId?: number;
    idempotencyKey?: string;
  };

  if (typeof content !== "string" || !content.trim()) { res.status(400).json({ error: 'Message content is required' }); return; }
  const config=await messagingConfig();
  const denial=await messagingDenial(userId,'group',config);
  if (denial) { res.status(403).json({error:denial}); return; }
  if (content.length > config.maxMessageLength) { res.status(400).json({ error: 'Message too long' }); return; }

  if ((replyToId != null && (!Number.isSafeInteger(replyToId) || replyToId <= 0))
    || (idempotencyKey != null && (typeof idempotencyKey !== 'string' || !idempotencyKey || idempotencyKey.length > 128))) {
    res.status(400).json({error:'Invalid reply or message reference'}); return;
  }

  const outcome=await db.transaction(async tx=>{
    // Acquire the room before the membership, matching invitation and leave order.
    await tx.execute(sql`SELECT id FROM group_conversations WHERE id=${groupId} FOR UPDATE`);
    // Serialize retry detection with membership changes and insertion.
    const [members]=await tx.execute(sql`
      SELECT id FROM group_members WHERE group_id=${groupId} AND user_id=${userId} AND left_at IS NULL FOR UPDATE
    `);
    if (!selectRows(members).length) return null;
    if (idempotencyKey) {
      const [existing]=await tx.execute(sql`
        SELECT id, sender_id FROM group_messages WHERE group_id=${groupId} AND idempotency_key=${idempotencyKey}
      `);
      const prior=selectRows<{id:number;sender_id:string}>(existing)[0];
      if (prior) return prior.sender_id===userId ? {id:prior.id,duplicate:true} : null;
    }
    if (replyToId != null) {
      const [parent]=await tx.execute(sql`
        SELECT m.id FROM group_messages m JOIN group_members gm ON gm.group_id=m.group_id
        WHERE gm.user_id=${userId} AND m.group_id=${groupId} AND m.id=${replyToId}
          AND m.deleted_at IS NULL AND m.id>gm.history_after_id AND m.created_at>=gm.history_visible_from
          AND ${visibleGroupAuthor(userId,sql`m.sender_id`)}
      `);
      if (!selectRows(parent).length) return null;
    }
    const [result]=await tx.execute(sql`
      INSERT INTO group_messages (group_id,sender_id,content,reply_to_id,idempotency_key)
      VALUES (${groupId},${userId},${content.trim()},${replyToId ?? null},${idempotencyKey ?? null})
    `);
    await tx.execute(sql`UPDATE group_conversations SET updated_at=NOW() WHERE id=${groupId}`);
    await tx.execute(sql`DELETE FROM conversation_drafts WHERE user_id=${userId} AND group_id=${groupId}
      AND BINARY content = BINARY ${content}`);
    return {id:result.insertId,duplicate:false};
  });
  if (!outcome) { res.status(403).json({error:'Message or group unavailable'}); return; }
  const newMsgId=outcome.id;
  if (outcome.duplicate) { res.json({messageId:newMsgId,duplicate:true}); return; }

  // Push notifications + SSE fanout to all other group members
  const [memberRows] = await db.execute(sql`
    SELECT user_id FROM group_members
    WHERE group_id = ${groupId} AND user_id != ${userId} AND left_at IS NULL
    AND ${visibleGroupAuthor(sql`group_members.user_id`,sql`${userId}`)}
  `);
  const memberIds = (selectRows<{ user_id: string }>(memberRows)).map(r => r.user_id);

  for (const memberId of memberIds) {
    // SSE real-time fanout
    fanoutToUser(memberId, {
      type: 'group_message',
      payload: { groupId, senderId: userId, messageId: newMsgId },
    });
    // Push notification (fire-and-forget)
    if (config.pushNotificationsEnabled) void sendPushToUser(memberId, {
      title: 'Spellful', body: 'You have a new group message.',
      url: '/messages?group=' + groupId, groupId, senderId:userId,
    }).catch(() => undefined);
  }
  // Notify sender's other tabs
  fanoutToUser(userId, {
    type: 'group_message',
    payload: { groupId, senderId: userId, messageId: newMsgId, isMine: true },
  });

  res.status(201).json({ messageId: newMsgId });
}
