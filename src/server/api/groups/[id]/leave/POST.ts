import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { handOverGroup } from '@/server/lib/group-handover.js';
import { fanoutToUser } from '@/server/lib/sse-registry.js';
import { sql } from 'drizzle-orm';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({ error: 'Unauthorized' });
  const groupId = Number(req.params.id);
  if (!Number.isSafeInteger(groupId) || groupId <= 0) return res.status(400).json({ error: 'Invalid group id' });

  const left = await db.transaction(async tx => {
    if (!await handOverGroup(tx, groupId, me)) return false;
    await tx.execute(sql`UPDATE group_members SET left_at = NOW(), role = 'member'
      WHERE group_id = ${groupId} AND user_id = ${me} AND left_at IS NULL`);
    await tx.execute(sql`UPDATE group_invitations SET status = 'declined'
      WHERE group_id = ${groupId} AND status = 'pending' AND (inviter_id=${me} OR invitee_id=${me})`);
    await tx.execute(sql`DELETE FROM conversation_drafts WHERE user_id=${me} AND group_id=${groupId}`);
    await tx.execute(sql`INSERT INTO group_messages (group_id, sender_id, content, system_message)
      VALUES (${groupId}, ${me}, '', 'A member left the group')`);
    return true;
  });
  if (!left) return res.status(404).json({ error: 'Group unavailable' });
  fanoutToUser(me, { type: 'group_message', payload: { groupId } });
  return res.json({ ok: true });
}
