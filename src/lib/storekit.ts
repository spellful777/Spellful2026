import { Capacitor } from '@capacitor/core';
import { NativePurchases, PURCHASE_TYPE, type Transaction } from '@capgo/native-purchases';
import { purchaseAccountToken } from './purchase-account';

import { PLAY_BASE_PLAN, PLAY_PRODUCT } from './google-play';

export const PLUS_PRODUCT_ID = PLAY_PRODUCT;
const supported = () => ['ios', 'android'].includes(Capacitor.getPlatform());

export interface PlusProduct {
  productId: string;
  displayPrice: string;   // e.g. "$4.99" — localized by StoreKit
  displayName: string;
  description: string;
}

export interface PurchaseResult {
  ok: boolean;
  isPlus: boolean;
  status: string | null;
  expiresAt: string | null;
  environment: string;
  error?: string;
}

function failure(error: string): PurchaseResult {
  return { ok: false, isPlus: false, status: null, expiresAt: null, environment: 'unknown', error };
}

export async function fetchPlusProduct(): Promise<PlusProduct | null> {
  if (!supported()) return null;
  try {
    const { products } = await NativePurchases.getProducts({ productIdentifiers: [PLUS_PRODUCT_ID], productType: PURCHASE_TYPE.SUBS });
    const product = products.find(p => Capacitor.getPlatform() === 'android'
      ? p.planIdentifier === PLAY_PRODUCT && p.identifier === PLAY_BASE_PLAN && !p.offerId
      : p.identifier === PLUS_PRODUCT_ID);
    return product?.priceString ? {
      productId: PLUS_PRODUCT_ID, displayPrice: product.priceString,
      displayName: product.title, description: product.description,
    } : null;
  } catch {
    return null;
  }
}

async function deliver(transaction: Transaction): Promise<PurchaseResult> {
  if (Capacitor.getPlatform() === 'android') {
    if (transaction.productIdentifier !== PLAY_PRODUCT || !transaction.purchaseToken) return failure('NO_TRANSACTIONS');
    if (String(transaction.purchaseState) !== '1') return failure('PAYMENT_PENDING');
    return verifyWithServer('/api/plus/verify-google', { purchaseToken: transaction.purchaseToken });
  }
  if (!transaction.jwsRepresentation) return failure('NO_SIGNED_TRANSACTION');
  const result = await verifyWithServer('/api/plus/verify-purchase', { signedTransaction: transaction.jwsRepresentation });
  if (result.ok && transaction.needsFinish) {
    // The server has recorded this transaction. If StoreKit cannot finish it
    // yet, the existing unfinished-purchase pass will retry on the next visit.
    try { await NativePurchases.finishTransaction({ transactionId: transaction.transactionId }); }
    catch { /* Keep the verified entitlement. */ }
  }
  return result;
}

export async function purchasePlus(userId: string): Promise<PurchaseResult> {
  if (!supported()) return failure('NOT_NATIVE');
  try {
    const transaction = await NativePurchases.purchaseProduct({
      productIdentifier: PLUS_PRODUCT_ID, productType: PURCHASE_TYPE.SUBS,
      ...(Capacitor.getPlatform() === 'android' ? { planIdentifier: PLAY_BASE_PLAN } : {}),
      appAccountToken: await purchaseAccountToken(userId), autoAcknowledgePurchases: false,
    });
    return await deliver(transaction);
  } catch (error) {
    const message = String(error);
    return failure(/cancelled|canceled|SKErrorDomain error 2/i.test(message) ? 'USER_CANCELLED' : message);
  }
}

export async function restorePurchases(): Promise<PurchaseResult> {
  if (!supported()) return failure('NOT_NATIVE');
  try {
    await NativePurchases.restorePurchases();
    const { purchases } = await NativePurchases.getPurchases({ productType: PURCHASE_TYPE.SUBS, onlyCurrentEntitlements: true });
    let result = failure('NO_TRANSACTIONS');
    for (const transaction of purchases) {
      if (transaction.productIdentifier !== PLUS_PRODUCT_ID) continue;
      result = await deliver(transaction);
      if (result.ok && result.isPlus) break;
    }
    return result;
  } catch (error) {
    const message = String(error);
    return failure(/cancelled|canceled|SKErrorDomain error 2/i.test(message) ? 'USER_CANCELLED' : message);
  }
}

export async function retryUnfinishedPurchases(userId: string): Promise<void> {
  if (!supported()) return;
  const token = await purchaseAccountToken(userId);
  const { transactions } = await NativePurchases.getUnfinishedTransactions();
  for (const transaction of transactions) {
    if (transaction.productIdentifier === PLUS_PRODUCT_ID && transaction.appAccountToken?.toLowerCase() === token) {
      await deliver(transaction);
    }
  }
}

async function verifyWithServer(path: string, payload: Record<string, string>): Promise<PurchaseResult> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await res.json() as PurchaseResult & { error?: string };
    if (!res.ok) {
      return { ok: false, isPlus: false, status: null, expiresAt: null, environment: 'unknown', error: data.error ?? 'SERVER_ERROR' };
    }
    return data;
  } catch (e) {
    return { ok: false, isPlus: false, status: null, expiresAt: null, environment: 'unknown', error: String(e) };
  }
}
