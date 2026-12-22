import { and, eq, or } from 'drizzle-orm';
import { OWL_HANDLE } from '@/lib/owl-identity';
import { OWL_ID } from '@/lib/spellful-owl';
import { db } from '@/server/db/client.js';
import { communityBlocks, covenConnections, user, userFollows } from '@/server/db/schema.js';

export async function welcomeSpellbotMember(memberId: string) {
  if (memberId === OWL_ID) return;
  try {
    await db.transaction(async tx => {
      // Only new auth accounts are marked. Claim and deliver together so a retry
      // cannot recreate a declined invitation or a removed connection.
      const [claim] = await tx.update(user).set({ spellbotSignupPending: false })
        .where(and(eq(user.id, memberId), eq(user.spellbotSignupPending, true)));
      if (!claim.affectedRows) return;
      const [owl] = await tx.select({ id: user.id }).from(user)
        .where(and(eq(user.id, OWL_ID), eq(user.usernameNormalized, OWL_HANDLE)));
      if (!owl) throw new Error('Spellbot profile unavailable');
      const [blocked] = await tx.select({ id: communityBlocks.id }).from(communityBlocks).where(or(
        and(eq(communityBlocks.blockerId, memberId), eq(communityBlocks.blockedId, OWL_ID)),
        and(eq(communityBlocks.blockerId, OWL_ID), eq(communityBlocks.blockedId, memberId)),
      )).limit(1);
      if (blocked) return;
      await tx.insert(userFollows).values({ followerId: OWL_ID, followingId: memberId })
        .onDuplicateKeyUpdate({ set: { followerId: OWL_ID } });
      const [member] = await tx.select({ permission: user.invitePermission }).from(user).where(eq(user.id, memberId));
      if (member.permission === 'nobody') return;
      const [existing] = await tx.select({ id: covenConnections.id }).from(covenConnections).where(or(
        and(eq(covenConnections.requesterId, OWL_ID), eq(covenConnections.receiverId, memberId)),
        and(eq(covenConnections.requesterId, memberId), eq(covenConnections.receiverId, OWL_ID)),
      )).limit(1);
      if (!existing) await tx.insert(covenConnections).values({ requesterId: OWL_ID, receiverId: memberId, status: 'pending' });
    });
  } catch {
    // The transaction retained the pending flag. Authentication can proceed.
    console.error('spellbot.signup.retry_pending');
  }
}
