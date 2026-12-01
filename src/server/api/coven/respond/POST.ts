import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { covenConnections } from '@/server/db/schema.js';
import { eq, and } from 'drizzle-orm';
import { OWL_ID, OWL_PROFILE } from '@/lib/owl-identity';
import { deliverOwlMail } from '@/server/lib/community-owl.js';
import { getAuthSession } from '@/server/lib/auth-session.js';

export default async function handler(req: Request, res: Response) {
  try {
    if (!db) return res.status(503).json({ error: 'Database unavailable' });
    const session = await getAuthSession(req);
    if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });

    const { connectionId, action } = req.body as { connectionId: number; action: 'accept' | 'decline' };
    if (!connectionId || (action !== 'accept' && action !== 'decline')) return res.status(400).json({ error: 'connectionId and action required' });

    const status = action === 'accept' ? 'accepted' : 'declined';
    const ownedRequest = and(eq(covenConnections.id, connectionId), eq(covenConnections.receiverId, session.user.id));
    const changed = await db.transaction(async tx => {
      const [invitation] = await tx.select({ requester: covenConnections.requesterId, status: covenConnections.status })
        .from(covenConnections).where(ownedRequest).for('update');
      if (!invitation) return false;
      if (invitation.status !== 'pending') return invitation.status === status;
      await tx.update(covenConnections).set({ status }).where(ownedRequest);
      if (invitation.requester === OWL_ID && status === 'accepted') {
        await deliverOwlMail(tx, session.user.id,
          'Welcome to the Coven! I’m Hexley, your neighborhood owl. Visit my profile for commands, or mention @hexley in a post for a little wisdom. https://spellful.com' + OWL_PROFILE);
      }
      return true;
    });
    if (!changed) return res.status(409).json({ error: 'Request is no longer pending' });

    res.json({ ok: true });
  } catch (err) {
    console.error(JSON.stringify({ event: 'coven.respond.error', msg: String(err).slice(0, 120) }));
    res.status(500).json({ error: 'Failed to respond' });
  }
}