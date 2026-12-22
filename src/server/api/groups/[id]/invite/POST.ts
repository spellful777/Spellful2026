import { canInvite } from '@/server/lib/group-access.js';
import { messagingConfig, messagingDenial } from '@/server/lib/messaging-enforcement.js';
import { selectRows } from '@/server/db/select-rows';
// POST /api/groups/:id/invite — invite a user to a group
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { sql } from 'drizzle-orm';

export default async function handler(req: Request<{ id: string }>, res: Response): Promise<void> {
  const session = await getAuthSession(req);
  if (!session?.user?.id) { res.status(401).json({ error: 'Unauthorized' }); return; }
  if (!db) { res.status(503).json({ error: 'Database unavailable' }); return; }
  const userId = session.user.id;
  const groupId = parseInt(req.params.id, 10);
  if (isNaN(groupId)) { res.status(400).json({ error: 'Invalid group id' }); return; }

  const { inviteeId } = req.body as { inviteeId?: string };
  if (!inviteeId) { res.status(400).json({ error: 'inviteeId is required' }); return; }

  // Verify inviter is a member
  const [membership] = await db.execute(sql`
    SELECT 1 FROM group_members WHERE group_id = ${groupId} AND user_id = ${userId} AND left_at IS NULL
  `);
  if (!(selectRows<unknown>(membership)).length) { res.status(403).json({ error: 'Not a member of this group' }); return; }

  const config=await messagingConfig();
  const denial=await messagingDenial(userId,'group',config);
  if (denial || typeof inviteeId !== 'string' || !await canInvite(db,userId,[inviteeId])) {
    res.status(403).json({error:denial ?? 'Cannot invite this member'}); return;
  }

  // Check if already a member
  const [alreadyMember] = await db.execute(sql`
    SELECT 1 FROM group_members WHERE group_id = ${groupId} AND user_id = ${inviteeId} AND left_at IS NULL
  `);
  if ((selectRows<unknown>(alreadyMember)).length) {
    res.status(409).json({ error: 'User is already a member' }); return;
  }

  // Check member limit
  const [countRows] = await db.execute(sql`
    SELECT COUNT(*) AS cnt FROM group_members WHERE group_id = ${groupId} AND left_at IS NULL
  `);
  if (Number((selectRows<{ cnt: number }>(countRows))[0]?.cnt ?? 0) >= config.maxGroupSize) {
    res.status(400).json({ error: 'Group is at maximum capacity' }); return;
  }

  await db.execute(sql`
    INSERT INTO group_invitations (group_id, inviter_id, invitee_id)
    VALUES (${groupId}, ${userId}, ${inviteeId})
    ON DUPLICATE KEY UPDATE inviter_id = ${userId}, status = 'pending', updated_at = NOW()
  `);

  res.status(201).json({ ok: true });
}
