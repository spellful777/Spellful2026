import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { visibleGroupAuthor } from '@/server/lib/message-alert-policy.js';

export default async function handler(req:Request<{id:string}>,res:Response) {
  const me=(await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({error:'Unauthorized'});
  const room=Number(req.params.id);
  const through=req.body?.throughId;
  if (![room,through].every(n=>Number.isSafeInteger(n) && n>0)) return res.status(400).json({error:'Invalid read position'});
  const [result] = await db.execute(sql`UPDATE group_members gm JOIN group_messages m ON m.group_id=gm.group_id
    SET gm.last_read_message_id=GREATEST(gm.last_read_message_id,m.id)
    WHERE gm.group_id=${room} AND gm.user_id=${me} AND gm.left_at IS NULL
      AND m.id=${through} AND m.id>gm.history_after_id AND m.created_at>=gm.history_visible_from
      AND ${visibleGroupAuthor(me, sql`m.sender_id`)}`);
  if (!result.affectedRows) {
    const [rows] = await db.execute(sql`SELECT 1 FROM group_members WHERE group_id=${room}
      AND user_id=${me} AND left_at IS NULL AND last_read_message_id>=${through}`);
    if (!Array.isArray(rows) || !rows.length) return res.status(404).json({error:'Group message unavailable'});
  }
  return res.json({ok:true,throughId:through});
}
