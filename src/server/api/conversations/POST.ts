import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { conversations, user, covenConnections, messageRequests, messagingPrivacySettings } from '@/server/db/schema.js';
import { and, eq, or, isNull, sql } from 'drizzle-orm';
import { unblockedPair } from '@/server/lib/message-alert-policy.js';
import { mutualFollowers } from '@/server/lib/dm-visibility.js';
import { contactPolicy, inboxPermission } from '@/server/lib/dm-permissions.js';
import { messagingDenial } from '@/server/lib/messaging-enforcement.js';

export default async function handler(req: Request, res: Response) {
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({ error: 'Unauthorized' });
  const recipient = req.body?.recipientId;
  if (typeof recipient !== 'string' || !recipient || recipient.length > 36 || recipient === me)
    return res.status(400).json({ error: 'Valid recipientId required' });
  const denial = await messagingDenial(me, 'dm');
  if (denial) return res.status(403).json({ error: denial });
  const [first, second] = [me, recipient].sort();
  const result = await db.transaction(async tx => {
    // A consistent lock order prevents duplicate first conversations from simultaneous starts.
    await tx.execute(sql`SELECT id FROM user WHERE id IN (${first},${second}) ORDER BY id FOR UPDATE`);
    const [member] = await tx.select({
      mutual: mutualFollowers(me, recipient),
      id: user.id, account: user.messagePermission, inbox: messagingPrivacySettings.whoCanMessage,
    }).from(user).leftJoin(messagingPrivacySettings, eq(messagingPrivacySettings.userId, user.id))
      .where(and(eq(user.id, recipient), isNull(user.deletionRequestedAt), unblockedPair(me, sql`${user.id}`))).limit(1);
    if (!member || member.id !== recipient) return null;
    const [connected] = await tx.select({ id: covenConnections.id }).from(covenConnections).where(and(
      eq(covenConnections.status, 'accepted'),
      or(and(eq(covenConnections.requesterId, first), eq(covenConnections.receiverId, second)),
        and(eq(covenConnections.requesterId, second), eq(covenConnections.receiverId, first))),
    )).limit(1);
    const policy = contactPolicy(inboxPermission(member.account, member.inbox), !!connected, !!Number(member.mutual));
    if (policy === 'deny') return null;
    const [existing] = await tx.select({ id: conversations.id, requestStatus: messageRequests.status })
      .from(conversations).leftJoin(messageRequests, eq(messageRequests.conversationId, conversations.id))
      .where(or(
        and(eq(conversations.participant1Id, first), eq(conversations.participant2Id, second)),
        and(eq(conversations.participant1Id, second), eq(conversations.participant2Id, first)),
      )).orderBy(conversations.id).limit(1);
    if (existing?.requestStatus === 'declined') return null;
    if (existing) return { ...existing, existing: true };
    const [inserted] = await tx.insert(conversations).values({ participant1Id: first, participant2Id: second });
    return { id: inserted.insertId, requestStatus: null, existing: false };
  });
  if (!result) return res.status(403).json({ error: 'This conversation is unavailable.' });
  return res.status(result.existing ? 200 : 201).json(result);
}
