// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Environment, VerificationException, VerificationStatus } from '@apple/app-store-server-library';
import { appleVerificationStatus, verifyAppleNotification, verifyApplePurchase } from './apple-verification';
import { allowedAppleEnvironments, ApplePurchasePolicyError, assertAppleEnvironmentAllowed } from './apple-store-policy';

const checks = vi.hoisted(() => ({
  productionTransaction: vi.fn(), sandboxTransaction: vi.fn(),
  productionNotification: vi.fn(), sandboxNotification: vi.fn(),
  configurations: [] as Array<{ online: boolean; environment: string; bundleId: string; appId?: number }>,
}));
vi.mock('#airo/secrets', () => ({ getSecret: () => undefined }));
vi.mock('@apple/app-store-server-library', async importOriginal => {
  const actual = await importOriginal<typeof import('@apple/app-store-server-library')>();
  return {
    ...actual,
    SignedDataVerifier: class {
      constructor(_roots: unknown, online: boolean, private environment: string, bundleId: string, appId?: number) {
        checks.configurations.push({ online, environment, bundleId, appId });
      }
      verifyAndDecodeTransaction(value: string) {
        return (this.environment === 'Production' ? checks.productionTransaction : checks.sandboxTransaction)(value);
      }
      verifyAndDecodeNotification(value: string) {
        return (this.environment === 'Production' ? checks.productionNotification : checks.sandboxNotification)(value);
      }
    },
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('APPLE_APP_ID', '123456789');
  vi.stubEnv('APPLE_STORE_ENVIRONMENT', 'Production');
  vi.stubEnv('APPLE_SANDBOX_REVIEW_USER_IDS', 'review-member');
  checks.productionTransaction.mockResolvedValue({ environment: Environment.PRODUCTION });
  checks.sandboxTransaction.mockResolvedValue({ environment: Environment.SANDBOX });
});
afterEach(() => vi.unstubAllEnvs());

describe('verified Apple environments', () => {
  it('uses Production for regular purchases and keeps certificate/revocation checks enabled', async () => {
    await expect(verifyApplePurchase('signed-production', 'ordinary-member')).resolves.toMatchObject({ environment: 'Production' });
    expect(checks.sandboxTransaction).not.toHaveBeenCalled();
    expect(checks.configurations).toContainEqual({ online: true, environment: 'Production', bundleId: 'com.spellful.app', appId: 123456789 });
  });

  it('rejects a regular member’s Sandbox purchase even when review is enabled for another account', async () => {
    const mismatch = new VerificationException(VerificationStatus.INVALID_ENVIRONMENT);
    checks.productionTransaction.mockRejectedValue(mismatch);
    await expect(verifyApplePurchase('signed-sandbox', 'ordinary-member')).rejects.toBe(mismatch);
    expect(checks.sandboxTransaction).not.toHaveBeenCalled();
  });

  it('re-verifies an allowlisted reviewer’s Sandbox transaction with Apple’s Sandbox verifier', async () => {
    checks.productionTransaction.mockRejectedValue(new VerificationException(VerificationStatus.INVALID_ENVIRONMENT));
    await expect(verifyApplePurchase('signed-sandbox', 'review-member')).resolves.toMatchObject({ environment: 'Sandbox' });
    expect(checks.productionTransaction).toHaveBeenCalledWith('signed-sandbox');
    expect(checks.sandboxTransaction).toHaveBeenCalledWith('signed-sandbox');
    expect(checks.configurations).toContainEqual({ online: true, environment: 'Sandbox', bundleId: 'com.spellful.app', appId: 123456789 });
  });

  it.each([VerificationStatus.VERIFICATION_FAILURE, VerificationStatus.INVALID_CERTIFICATE, VerificationStatus.INVALID_APP_IDENTIFIER, VerificationStatus.RETRYABLE_VERIFICATION_FAILURE])(
    'does not downgrade purchase verification failure %s to Sandbox', async status => {
      const failure = new VerificationException(status);
      checks.productionTransaction.mockRejectedValue(failure);
      await expect(verifyApplePurchase('invalid', 'review-member')).rejects.toBe(failure);
      expect(checks.sandboxTransaction).not.toHaveBeenCalled();
    },
  );

  it('propagates a failure from Sandbox verification without granting the reviewer access', async () => {
    checks.productionTransaction.mockRejectedValue(new VerificationException(VerificationStatus.INVALID_ENVIRONMENT));
    checks.sandboxTransaction.mockRejectedValue(new VerificationException(VerificationStatus.INVALID_CERTIFICATE));
    await expect(verifyApplePurchase('invalid', 'review-member')).rejects.toMatchObject({ status: VerificationStatus.INVALID_CERTIFICATE });
  });

  it('preserves isolated Sandbox deployments without accepting Production purchases there', async () => {
    vi.stubEnv('APPLE_STORE_ENVIRONMENT', 'Sandbox');
    vi.stubEnv('APPLE_SANDBOX_REVIEW_USER_IDS', '');
    await expect(verifyApplePurchase('signed-sandbox', 'test-member')).resolves.toMatchObject({ environment: 'Sandbox' });
    expect(checks.productionTransaction).not.toHaveBeenCalled();
    expect(() => assertAppleEnvironmentAllowed('test-member', 'Production')).toThrow(ApplePurchasePolicyError);
  });

  it('removes the reviewer exception immediately when its server allowlist entry is removed', () => {
    expect(allowedAppleEnvironments('review-member')).toEqual(['Production', 'Sandbox']);
    vi.stubEnv('APPLE_SANDBOX_REVIEW_USER_IDS', '');
    expect(allowedAppleEnvironments('review-member')).toEqual(['Production']);
    expect(() => assertAppleEnvironmentAllowed('review-member', 'sandbox')).toThrow(ApplePurchasePolicyError);
    expect(() => assertAppleEnvironmentAllowed('review-member', 'Xcode')).toThrow(ApplePurchasePolicyError);
  });

  it('requires the numeric production app identifier before trying either verifier', async () => {
    vi.stubEnv('APPLE_APP_ID', '');
    await expect(verifyApplePurchase('signed', 'review-member')).rejects.toThrow('Missing numeric Apple app ID');
    expect(checks.sandboxTransaction).not.toHaveBeenCalled();
  });
});

describe('Apple notification verification', () => {
  it('verifies Sandbox envelopes that omit the production app ID only when review is configured', async () => {
    checks.productionNotification.mockRejectedValue(new VerificationException(VerificationStatus.INVALID_APP_IDENTIFIER));
    checks.sandboxNotification.mockResolvedValue({ data: { environment: 'Sandbox', signedTransactionInfo: 'verified-inner' } });
    const result = await verifyAppleNotification('signed-envelope');
    expect(result.notification.data?.environment).toBe('Sandbox');
    await result.verifier.verifyAndDecodeTransaction('verified-inner');
    expect(checks.sandboxTransaction).toHaveBeenCalledWith('verified-inner');
  });

  it('does not try Sandbox notifications when no reviewer is configured', async () => {
    vi.stubEnv('APPLE_SANDBOX_REVIEW_USER_IDS', '');
    checks.productionNotification.mockRejectedValue(new VerificationException(VerificationStatus.INVALID_ENVIRONMENT));
    await expect(verifyAppleNotification('signed-envelope')).rejects.toMatchObject({ status: VerificationStatus.INVALID_ENVIRONMENT });
    expect(checks.sandboxNotification).not.toHaveBeenCalled();
  });

  it('does not retry a notification’s invalid signature', async () => {
    checks.productionNotification.mockRejectedValue(new VerificationException(VerificationStatus.VERIFICATION_FAILURE));
    await expect(verifyAppleNotification('invalid-envelope')).rejects.toMatchObject({ status: VerificationStatus.VERIFICATION_FAILURE });
    expect(checks.sandboxNotification).not.toHaveBeenCalled();
  });

  it('distinguishes forbidden accounts, invalid signatures, and retryable Apple failures', () => {
    expect(appleVerificationStatus(new ApplePurchasePolicyError('forbidden'))).toBe(403);
    expect(appleVerificationStatus(new VerificationException(VerificationStatus.VERIFICATION_FAILURE))).toBe(400);
    expect(appleVerificationStatus(new VerificationException(VerificationStatus.RETRYABLE_VERIFICATION_FAILURE))).toBe(503);
  });
});
