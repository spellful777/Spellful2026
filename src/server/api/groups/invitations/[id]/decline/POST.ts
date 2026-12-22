// POST /api/groups/invitations/:id/decline — decline a group invitation
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { sql } from 'drizzle-orm';

export default async function handler(req: Request<{ id: string }>, res: Response): Promise<void> {
  const session = await getAuthSession(req);
  if (!session?.user?.id) { res.status(401).json({ error: 'Unauthorized' }); return; }
  if (!db) { res.status(503).json({ error: 'Database unavailable' }); return; }
  const userId = session.user.id;
  const invitationId = Number(req.params.id);
  if (!Number.isSafeInteger(invitationId) || invitationId <= 0) { res.status(400).json({ error: 'Invalid invitation id' }); return; }

  const [changed] = await db.execute(sql`
    UPDATE group_invitations SET status = 'declined', updated_at = NOW()
    WHERE id = ${invitationId} AND invitee_id = ${userId} AND status = 'pending'
  `);
  if (!changed.affectedRows) { res.status(404).json({error:'Invitation unavailable'}); return; }
  res.json({ok:true});
}
