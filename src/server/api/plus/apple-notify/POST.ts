import type { Request, Response } from 'express';
import { upsertSubscription } from '@/server/lib/plus-entitlement.js';
import { verifyAppleNotification, appleVerificationStatus } from '@/server/lib/apple-verification';
import { ApplePurchasePolicyError, assertAppleEnvironmentAllowed, normalizeAppleEnvironment } from '@/server/lib/apple-store-policy';
import { db } from '@/server/db/client.js';
import { user, plusSubscriptions } from '@/server/db/schema.js';
import { eq } from 'drizzle-orm';
import { purchaseAccountToken } from '@/lib/purchase-account';

function mapNotificationTypeToStatus(
  notificationType: string,
  subtype?: string,
): string | undefined {
  switch (notificationType) {
    case 'SUBSCRIBED':
    case 'DID_RENEW':
      return 'active';
    case 'DID_FAIL_TO_RENEW':
      return subtype === 'GRACE_PERIOD' ? 'grace_period' : 'expired';
    case 'EXPIRED':
      return 'expired';
    case 'REVOKE':
      return 'refunded';
    case 'REFUND':
      return 'refunded';
    case 'GRACE_PERIOD_EXPIRED':
      return 'expired';
    default:
      return undefined;
  }
}

// ── Handler ────────────────────────────────────────────────────────────────────

export default async function handler(req: Request, res: Response): Promise<void> {
  try {
    const signedPayload = req.body?.signedPayload;
    if (typeof signedPayload !== 'string') { res.sendStatus(400); return; }
    const { verifier, notification } = await verifyAppleNotification(signedPayload);
    const data = notification.data;
    if (!data?.signedTransactionInfo) { res.sendStatus(200); return; }
    const txn = await verifier.verifyAndDecodeTransaction(data.signedTransactionInfo);
    const status = mapNotificationTypeToStatus(notification.notificationType ?? '', notification.subtype);
    if (!status || txn.productId !== 'com.spellful.plus.monthly' || !txn.originalTransactionId || !txn.expiresDate) {
      res.sendStatus(200); return;
    }
    if (!notification.signedDate) { res.sendStatus(400); return; }
    const renewal = data.signedRenewalInfo ? await verifier.verifyAndDecodeRenewalInfo(data.signedRenewalInfo) : null;
    if (renewal?.originalTransactionId && renewal.originalTransactionId !== txn.originalTransactionId) {
      res.sendStatus(400); return;
    }
    const expiresAt = txn.expiresDate ? new Date(txn.expiresDate) : null;
    const cancelledAt = txn.revocationDate ? new Date(txn.revocationDate) : null;

    // Ownership is established only by the authenticated purchase/restore route.
    // Never let a notification attach a new transaction to an arbitrary account.
    const [existing] = await db.select({ userId: plusSubscriptions.userId, environment: plusSubscriptions.environment }).from(plusSubscriptions)
      .where(eq(plusSubscriptions.appleOriginalTransactionId, txn.originalTransactionId)).limit(1);
    if (!existing) { res.sendStatus(503); return; }
    const userId = existing.userId;
    const environment = assertAppleEnvironmentAllowed(userId, txn.environment);
    if (normalizeAppleEnvironment(existing.environment) !== environment ||
      (txn.appAccountToken && txn.appAccountToken.toLowerCase() !== await purchaseAccountToken(userId))) {
      throw new ApplePurchasePolicyError('APPLE_TRANSACTION_BINDING_MISMATCH');
    }
    const [account] = await db.select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
    // The purchase endpoint may still be binding the transaction to a user.
    if (!account) { res.sendStatus(503); return; }
    await upsertSubscription({
      userId,
      appleOriginalTransactionId: txn.originalTransactionId,
      appleProductId: txn.productId,
      status,
      environment,
      expiresAt,
      gracePeriodUntil: status === 'grace_period' && renewal?.gracePeriodExpiresDate ? new Date(renewal.gracePeriodExpiresDate) : null,
      cancelledAt,
      signedDate: notification.signedDate,
      rawNotificationPayload: signedPayload.slice(0, 4000),
    });

    res.sendStatus(200);
  } catch (error) {
    res.sendStatus(appleVerificationStatus(error));
  }
}
