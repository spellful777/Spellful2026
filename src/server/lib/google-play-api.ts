import { importPKCS8, SignJWT } from 'jose';
import { PLAY_BASE_PLAN, PLAY_PACKAGE, PLAY_PRODUCT } from '@/lib/google-play';

const publisher = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/' + PLAY_PACKAGE + '/purchases/';
const oauth = 'https://oauth2.googleapis.com/token';
let cached: { value: string; until: number } | undefined;

export class PlayError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function accessToken() {
  if (cached && cached.until > Date.now()) return cached.value;
  const email = process.env.GOOGLE_PLAY_CLIENT_EMAIL;
  const pem = process.env.GOOGLE_PLAY_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!email || !pem) throw new PlayError(503, 'PLAY_NOT_CONFIGURED');
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/androidpublisher' })
    .setProtectedHeader({ alg: 'RS256' }).setIssuer(email).setAudience(oauth).setIssuedAt().setExpirationTime('1h')
    .sign(await importPKCS8(pem, 'RS256'));
  const response = await fetch(oauth, { method: 'POST', signal: AbortSignal.timeout(12000),
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  if (!response.ok) throw new PlayError(503, 'PLAY_AUTH_UNAVAILABLE');
  const result = await response.json();
  if (typeof result.access_token !== 'string') throw new PlayError(503, 'PLAY_AUTH_UNAVAILABLE');
  cached = { value: result.access_token, until: Date.now() + (Math.min(3600, Number(result.expires_in)) - 60) * 1000 };
  return cached.value;
}

export interface PlaySubscription {
  subscriptionState?: string;
  externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
  lineItems?: { productId?: string; expiryTime?: string; offerDetails?: { basePlanId?: string } }[];
  acknowledgementState?: string;
  linkedPurchaseToken?: string;
  testPurchase?: object;
}

export async function readPlaySubscription(token: string): Promise<PlaySubscription> {
  const response = await fetch(publisher + 'subscriptionsv2/tokens/' + encodeURIComponent(token), {
    headers: { Authorization: 'Bearer ' + await accessToken() }, signal: AbortSignal.timeout(12000) });
  if ([404, 410].includes(response.status)) throw new PlayError(400, 'UNKNOWN_PURCHASE');
  if (!response.ok) throw new PlayError(503, 'PLAY_VALIDATION_UNAVAILABLE');
  return response.json();
}

export async function acknowledgePlaySubscription(token: string) {
  const url = publisher + 'subscriptions/' + PLAY_PRODUCT + '/tokens/' + encodeURIComponent(token) + ':acknowledge';
  const response = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(12000),
    headers: { Authorization: 'Bearer ' + await accessToken(), 'Content-Type': 'application/json' }, body: '{}' });
  if (!response.ok) throw new PlayError(503, 'ACKNOWLEDGEMENT_PENDING');
}

export function playTestUser(userId: string) {
  return (process.env.GOOGLE_PLAY_TEST_USER_IDS ?? '').split(',').map(id => id.trim()).includes(userId);
}

export function interpretPlaySubscription(purchase: PlaySubscription, expectedAccount: string) {
  if (purchase.externalAccountIdentifiers?.obfuscatedExternalAccountId !== expectedAccount) {
    throw new PlayError(403, 'ACCOUNT_MISMATCH');
  }
  const line = purchase.lineItems?.find(item => item.productId === PLAY_PRODUCT && item.offerDetails?.basePlanId === PLAY_BASE_PLAN);
  if (!line) throw new PlayError(400, 'UNKNOWN_PRODUCT');
  const state = purchase.subscriptionState;
  const active = ['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_CANCELED', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD'].includes(state ?? '');
  const expiresAt = line.expiryTime ? new Date(line.expiryTime) : null;
  if ((active && !expiresAt) || (expiresAt && !Number.isFinite(expiresAt.getTime()))) throw new PlayError(400, 'INVALID_EXPIRY');
  const status = active ? (state === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD' ? 'grace_period' : 'active') :
    state === 'SUBSCRIPTION_STATE_PENDING' ? 'pending' : 'inactive';
  return { status, expiresAt, isTest: purchase.testPurchase != null };
}
