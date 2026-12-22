import {productCount} from '@/server/lib/peer-metrics.js';
import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { selectRows } from '@/server/db/select-rows.js';
import { roomAvailable, usableInvitation } from '@/server/lib/group-access.js';
import { messagingConfig, messagingDenial } from '@/server/lib/messaging-enforcement.js';

export default async function handler(req: Request<{ id:string }>,res:Response) {
  const me=(await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({error:'Unauthorized'});
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id<=0) return res.status(400).json({error:'Invalid invitation'});
  const config=await messagingConfig();
  const denial=await messagingDenial(me,'group',config);
  if (denial) return res.status(403).json({error:denial});
  const groupId=await db.transaction(async tx=>{
    await tx.execute(sql`SELECT id FROM user WHERE id=${me} FOR UPDATE`);
    // Lock the same room as leave/invite before rechecking invitation state.
    await tx.execute(sql`SELECT id FROM group_conversations WHERE id=(
      SELECT group_id FROM group_invitations WHERE id=${id} AND invitee_id=${me}
    ) FOR UPDATE`);
    const [invitations]=await tx.execute(sql`SELECT gi.group_id,gc.history_policy FROM group_invitations gi
      JOIN group_conversations gc ON gc.id=gi.group_id
      WHERE gi.id=${id} AND ${usableInvitation(me)} FOR UPDATE`);
    const group=selectRows<{group_id:number;history_policy:string}>(invitations)[0];
    if (!group) return null;
    const room=group.group_id;
    const [members]=await tx.execute(sql`SELECT user_id FROM group_members
      WHERE group_id=${room} AND left_at IS NULL FOR UPDATE`);
    const active=selectRows<{user_id:string}>(members);
    if (active.length>=config.maxGroupSize || active.some(row=>row.user_id===me)
       || !await roomAvailable(tx,me,config.maxGroupsPerUser)) return null;

    // IDs, unlike second-resolution timestamps, keep earlier messages in the
    // same second private. An explicit rejoin also resets the old read cursor.
    const [join]=await tx.execute(sql`INSERT INTO group_messages (group_id,sender_id,content,system_message)
      VALUES (${room},${me},'', 'A new member joined the group')`);
    const cutoff=group.history_policy==='all' ? 0 : join.insertId-1;
    await tx.execute(sql`INSERT INTO group_members
      (group_id,user_id,role,history_after_id,last_read_message_id,history_visible_from)
      VALUES (${room},${me},'member',${cutoff},${join.insertId},IF(${group.history_policy}='all','1971-01-01',NOW()))
      ON DUPLICATE KEY UPDATE role='member',left_at=NULL,joined_at=NOW(),history_visible_from=VALUES(history_visible_from),
        history_after_id=VALUES(history_after_id),last_read_message_id=VALUES(last_read_message_id)`);
    await tx.execute(sql`UPDATE group_invitations SET status='accepted' WHERE id=${id}`);
    await tx.execute(sql`UPDATE group_conversations SET updated_at=NOW() WHERE id=${room}`);
    return room;
  });
  if (!groupId) return res.status(409).json({error:'Invitation unavailable or group limit reached.'});
  productCount(me,'membership_joined','group');
  return res.json({ok:true,groupId});
}
