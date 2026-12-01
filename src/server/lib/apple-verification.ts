import { Environment, SignedDataVerifier, VerificationException, VerificationStatus } from '@apple/app-store-server-library';
import { X509Certificate } from 'node:crypto';
import appleRoot from '../certificates/AppleRootCA-G3.pem?raw';
import { getSecret } from '#airo/secrets';
import { allowedAppleEnvironments, ApplePurchasePolicyError, appleSandboxReviewUsers, appleStoreEnvironment, assertAppleEnvironmentAllowed, type AppleStoreEnvironment } from './apple-store-policy';

const verifiers = new Map<string, SignedDataVerifier>();

export function appleVerifier(mode: AppleStoreEnvironment = appleStoreEnvironment()) {
  const appId = Number(getSecret('APPLE_APP_ID') ?? process.env.APPLE_APP_ID);
  if (mode === Environment.PRODUCTION && (!Number.isSafeInteger(appId) || appId <= 0)) throw new Error('Missing numeric Apple app ID');
  const cacheKey = `${mode}:${appId || ''}`;
  let verifier = verifiers.get(cacheKey);
  if (verifier) return verifier;
  verifier = new SignedDataVerifier([new X509Certificate(appleRoot).raw], true, mode as Environment, 'com.spellful.app', appId || undefined);
  verifiers.set(cacheKey, verifier);
  return verifier;
}

export async function verifyApplePurchase(signedTransaction: string, userId: string) {
  const primary = appleStoreEnvironment();
  try {
    const transaction = await appleVerifier(primary).verifyAndDecodeTransaction(signedTransaction);
    assertAppleEnvironmentAllowed(userId, transaction.environment);
    return transaction;
  } catch (error) {
    // Retry only an environment mismatch, never a failed signature/certificate.
    if (primary !== 'Production' || !allowedAppleEnvironments(userId).includes('Sandbox') ||
      !(error instanceof VerificationException) || error.status !== VerificationStatus.INVALID_ENVIRONMENT) throw error;
    const transaction = await appleVerifier('Sandbox').verifyAndDecodeTransaction(signedTransaction);
    assertAppleEnvironmentAllowed(userId, transaction.environment);
    return transaction;
  }
}

export async function verifyAppleNotification(signedPayload: string) {
  const primary = appleStoreEnvironment();
  try {
    const verifier = appleVerifier(primary);
    return { verifier, notification: await verifier.verifyAndDecodeNotification(signedPayload) };
  } catch (error) {
    // Sandbox envelopes can omit appAppleId, which Apple's Production verifier
    // checks before environment. A second verifier still checks Apple's signature,
    // bundle ID and Sandbox environment. The handler MUST then require an existing
    // transaction bound to an allowlisted account before applying any notification.
    if (primary !== 'Production' || appleSandboxReviewUsers().size === 0 ||
      !(error instanceof VerificationException) ||
      ![VerificationStatus.INVALID_ENVIRONMENT, VerificationStatus.INVALID_APP_IDENTIFIER].includes(error.status)) throw error;
    const verifier = appleVerifier('Sandbox');
    return { verifier, notification: await verifier.verifyAndDecodeNotification(signedPayload) };
  }
}

export function appleVerificationStatus(error: unknown): number {
  if (error instanceof ApplePurchasePolicyError) return 403;
  return error instanceof VerificationException && error.status !== VerificationStatus.RETRYABLE_VERIFICATION_FAILURE ? 400 : 503;
}
