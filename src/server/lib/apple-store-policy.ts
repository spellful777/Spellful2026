import { getSecret } from '#airo/secrets';

export type AppleStoreEnvironment = 'Production' | 'Sandbox';

export class ApplePurchasePolicyError extends Error {}

export function appleStoreEnvironment(): AppleStoreEnvironment {
  const mode = process.env.APPLE_STORE_ENVIRONMENT ?? 'Production';
  if (mode !== 'Production' && mode !== 'Sandbox') throw new Error('Invalid Apple store environment');
  return mode;
}

export function normalizeAppleEnvironment(value: unknown): AppleStoreEnvironment | null {
  if (typeof value !== 'string') return null;
  if (value.toLowerCase() === 'production') return 'Production';
  if (value.toLowerCase() === 'sandbox') return 'Sandbox';
  return null;
}

// App Review uses Sandbox purchases even when the app connects to production.
// Only dedicated, explicitly configured Spellful accounts can use that exception.
// Read each time so removing an account also removes its Sandbox entitlement.
export function appleSandboxReviewUsers(): Set<string> {
  const configured = getSecret('APPLE_SANDBOX_REVIEW_USER_IDS') ?? process.env.APPLE_SANDBOX_REVIEW_USER_IDS ?? '';
  if (typeof configured !== 'string') throw new Error('Invalid Apple review account configuration');
  return new Set(configured.split(',').map(value => value.trim()).filter(Boolean));
}

export function allowedAppleEnvironments(userId: string): AppleStoreEnvironment[] {
  const mode = appleStoreEnvironment();
  return mode === 'Production' && appleSandboxReviewUsers().has(userId)
    ? ['Production', 'Sandbox']
    : [mode];
}

export function assertAppleEnvironmentAllowed(userId: string, environment: unknown): AppleStoreEnvironment {
  const normalized = normalizeAppleEnvironment(environment);
  if (!normalized || !allowedAppleEnvironments(userId).includes(normalized)) {
    throw new ApplePurchasePolicyError('APPLE_ENVIRONMENT_NOT_ALLOWED');
  }
  return normalized;
}
