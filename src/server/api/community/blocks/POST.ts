import {safetyCount} from '@/server/lib/peer-metrics.js';
/**
 * POST /api/community/blocks
 * Block a user. Idempotent — safe to call if already blocked.
 * Side effects:
 *   - Removes any existing Coven connection in either direction
 *   - Cancels any pending Coven invitations in either direction
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { fanoutToUser } from '@/server/lib/sse-registry.js';
import { communityBlocks, covenConnections, conversations, messageRequests } from '@/server/db/schema.js';
import { eq, and, or } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  if (!db) return res.status(503).json({ error: 'Database unavailable' });

  const { userId } = req.body as { userId?: string };
  if (!userId || typeof userId !== 'string' || userId.length > 36) return res.status(400).json({ error: 'userId required' });
  if (userId === session.user.id) return res.status(400).json({ error: 'Cannot block yourself' });

  const myId = session.user.id;

  const result = await db.transaction(async tx => {
    const threads = await tx.select({ id: conversations.id }).from(conversations)
      .where(or(
        and(eq(conversations.participant1Id, myId), eq(conversations.participant2Id, userId)),
        and(eq(conversations.participant1Id, userId), eq(conversations.participant2Id, myId)),
      )).for('update');
    const [existing] = await tx.select({ id: communityBlocks.id }).from(communityBlocks)
      .where(and(eq(communityBlocks.blockerId, myId), eq(communityBlocks.blockedId, userId))).limit(1).for('update');
    if (!existing) await tx.insert(communityBlocks).values({ blockerId: myId, blockedId: userId })
      .onDuplicateKeyUpdate({ set: { blockerId: myId } });
    await tx.delete(covenConnections).where(or(
      and(eq(covenConnections.requesterId, myId), eq(covenConnections.receiverId, userId)),
      and(eq(covenConnections.requesterId, userId), eq(covenConnections.receiverId, myId)),
    ));
    await tx.update(messageRequests).set({ status: 'declined' }).where(and(
      eq(messageRequests.status, 'pending'), or(
        and(eq(messageRequests.requesterId, myId), eq(messageRequests.recipientId, userId)),
        and(eq(messageRequests.requesterId, userId), eq(messageRequests.recipientId, myId)),
      ),
    ));
    return {threads,created:!existing};
  });
  if(result.created)safetyCount('block_saved','profile');
  for (const { id } of result.threads) {
    // Only invalidate the thread. Do not disclose which participant blocked the other.
    for (const viewer of [myId, userId]) {
      fanoutToUser(viewer, { type: 'message_update', payload: { conversationId: id, messageId: 0, action: 'clear' } });
    }
  }
  res.json({ blocked: true });
}
