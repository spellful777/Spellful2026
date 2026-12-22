import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { blockedText, filterMessage } from '@/server/lib/community-filter.js';
import { db } from '@/server/db/client.js';
import { canInvite, roomAvailable } from '@/server/lib/group-access.js';
import { messagingConfig, messagingDenial } from '@/server/lib/messaging-enforcement.js';

export default async function handler(req: Request, res: Response) {
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({error:'Unauthorized'});
  const { name, description='', memberIds, historyPolicy='from_join' } = req.body ?? {};
  if (typeof name!=='string' || !name.trim() || name.length>120 || typeof description!=='string' ||
      description.length>300 || !['from_join','all'].includes(historyPolicy) ||
      !Array.isArray(memberIds) || memberIds.some(id=>typeof id!=='string' || !id || id.length>36)) {
    return res.status(400).json({error:'Invalid group details'});
  }
  if (blockedText(name,description)) return res.status(422).json({error:filterMessage});
  const targets = [...new Set<string>(memberIds.filter(id=>id!==me))];
  const config = await messagingConfig();
  const denial = await messagingDenial(me,'group',config);
  if (denial) return res.status(403).json({error:denial});
  if (!targets.length || targets.length >= config.maxGroupSize) {
    return res.status(400).json({error:'Choose between 1 and ' + (config.maxGroupSize-1) + ' people to invite.'});
  }
  const groupId = await db.transaction(async tx=>{
    await tx.execute(sql`SELECT id FROM user WHERE id=${me} FOR UPDATE`);
    if (!await roomAvailable(tx,me,config.maxGroupsPerUser) || !await canInvite(tx,me,targets)) return null;
    const [result]=await tx.execute(sql`
      INSERT INTO group_conversations (name,description,created_by,history_policy)
      VALUES (${name.trim()},${description.trim()},${me},${historyPolicy})`);
    const id=result.insertId;
    await tx.execute(sql`INSERT INTO group_members (group_id,user_id,role) VALUES (${id},${me},'admin')`);
    await tx.execute(sql`INSERT INTO group_invitations (group_id,inviter_id,invitee_id)
      VALUES ${sql.join(targets.map(target=>sql`(${id},${me},${target})`),sql`, `)}`);
    await tx.execute(sql`INSERT INTO group_messages (group_id,sender_id,content,system_message)
      VALUES (${id},${me},'', 'Group created')`);
    return id;
  });
  if (!groupId) return res.status(403).json({error:'Group limit reached or a member cannot be invited.'});
  return res.status(201).json({groupId,name:name.trim(),invited:targets.length});
}
