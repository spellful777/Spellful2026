import { createHash } from 'node:crypto';
import { and, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { db } from '@/server/db/client';
import { googlePlaySubscriptions as subscriptions } from '@/server/db/schema';
import { purchaseAccountToken } from '@/lib/purchase-account';
import { acknowledgePlaySubscription, interpretPlaySubscription, PlayError, playTestUser, readPlaySubscription } from './google-play-api';

const fingerprint = (token: string) => createHash('sha256').update(token).digest('hex');

export async function getGooglePlayEntitlement(userId: string) {
  const [row] = await db.select().from(subscriptions).where(and(
    eq(subscriptions.userId, userId), playTestUser(userId) ? undefined : eq(subscriptions.isTest, false),
    inArray(subscriptions.status, ['active', 'grace_period']), gt(subscriptions.expiresAt, new Date()),
  )).orderBy(desc(subscriptions.expiresAt)).limit(1);
  if (!row) return null;
  const isGracePeriod = row.status === 'grace_period';
  return { isPlus: true, status: row.status, expiresAt: row.expiresAt, isGracePeriod,
    gracePeriodUntil: isGracePeriod ? row.expiresAt : null, environment: row.isTest ? 'GooglePlayTest' : 'GooglePlay' };
}

// Only the fingerprint is retained. Play supplies the token again on restore and each lifecycle event.
export async function reconcilePlayPurchase(token: string, signedInUser?: string) {
  if (typeof token !== 'string' || !token.length || token.length > 4096) throw new PlayError(400, 'INVALID_TOKEN');
  const tokenHash = fingerprint(token);
  const checkedAt = Date.now();
  const purchase = await readPlaySubscription(token);
  const linkedHash = purchase.linkedPurchaseToken ? fingerprint(purchase.linkedPurchaseToken) : undefined;
  let owner = signedInUser;
  if (!owner) {
    const [known] = await db.select({ userId: subscriptions.userId }).from(subscriptions)
      .where(inArray(subscriptions.tokenHash, linkedHash ? [tokenHash, linkedHash] : [tokenHash])).limit(1);
    owner = known?.userId;
    if (!owner) return; // First delivery is bound by an authenticated purchase or restore.
  }
  const userId = owner;
  const state = interpretPlaySubscription(purchase, await purchaseAccountToken(userId));
  if (state.isTest && !playTestUser(userId)) throw new PlayError(403, 'TEST_ACCOUNT_REQUIRED');
  await db.transaction(async tx => {
    await tx.insert(subscriptions).values({ tokenHash, userId, ...state, checkedAt })
      .onDuplicateKeyUpdate({ set: { tokenHash: sql`token_hash` } });
    const [bound] = await tx.select().from(subscriptions).where(eq(subscriptions.tokenHash, tokenHash)).limit(1).for('update');
    if (bound.userId !== userId || bound.isTest !== state.isTest) throw new PlayError(403, 'ACCOUNT_MISMATCH');
    if (checkedAt >= bound.checkedAt) {
      await tx.update(subscriptions).set({ ...state, checkedAt }).where(eq(subscriptions.tokenHash, tokenHash));
    }
    if (linkedHash && state.status === 'active') {
      await tx.update(subscriptions).set({ status: 'replaced', checkedAt })
        .where(and(eq(subscriptions.tokenHash, linkedHash), eq(subscriptions.userId, userId)));
    }
  });
  if (purchase.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING' &&
      ['active', 'grace_period'].includes(state.status) && state.expiresAt && state.expiresAt.getTime() > Date.now()) {
    await acknowledgePlaySubscription(token);
  }
}
