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
  const groupId = Number(req.params.id);
  if (!Number.isSafeInteger(groupId) || groupId <= 0) { res.status(400).json({ error: 'Invalid group id' }); return; }

  const inviteeId = req.body?.inviteeId;
  if (typeof inviteeId !== 'string' || !inviteeId || inviteeId.length > 36 || inviteeId === userId) {
    res.status(400).json({ error: 'Invalid invitee' }); return;
  }

  const config = await messagingConfig();
  const denial = await messagingDenial(userId, 'group', config);
  if (denial) { res.status(403).json({ error: denial }); return; }

  const result = await db.transaction(async tx => {
    // Serialize invitations with departures and role transfers. A departing
    // inviter must not leave a new invitation valid after they have left.
    await tx.execute(sql`SELECT id FROM group_conversations WHERE id=${groupId} FOR UPDATE`);
    const [members] = await tx.execute(sql`SELECT user_id FROM group_members
      WHERE group_id=${groupId} AND left_at IS NULL FOR UPDATE`);
    const active = selectRows<{user_id: string}>(members);
    if (!active.some(row => row.user_id === userId) || !await canInvite(tx, userId, [inviteeId])) return 403;
    if (active.some(row => row.user_id === inviteeId) || active.length >= config.maxGroupSize) return 409;
    await tx.execute(sql`INSERT INTO group_invitations (group_id, inviter_id, invitee_id)
      VALUES (${groupId}, ${userId}, ${inviteeId})
      ON DUPLICATE KEY UPDATE inviter_id=${userId}, status='pending', updated_at=NOW()`);
    return 201;
  });
  if (result !== 201) { res.status(result).json({ error: 'Cannot invite this member' }); return; }
  res.status(201).json({ ok: true });
}
