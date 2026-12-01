export interface AccountSecurityStatus {
  hasPassword: boolean;
  twoFactorEnabled: boolean;
  privileged: boolean;
  requiresTwoFactor: boolean;
  mfaVerified: boolean;
  requiresMfaVerification: boolean;
  passwordResetRequired: boolean;
}

const STATUS_FIELDS = ['hasPassword', 'twoFactorEnabled', 'privileged', 'requiresTwoFactor', 'mfaVerified', 'requiresMfaVerification', 'passwordResetRequired'] as const;

export async function getAccountSecurity(signal?: AbortSignal): Promise<AccountSecurityStatus> {
  const response = await fetch('/api/account/security', { credentials: 'include', cache: 'no-store', signal });
  if (response.status === 401) throw new Error('Please sign in again to check your account security.');
  if (!response.ok) throw new Error('We couldn’t confirm your account security. Please try again.');
  const result: unknown = await response.json();
  if (!result || typeof result !== 'object' || !STATUS_FIELDS.every(field => typeof (result as Record<string, unknown>)[field] === 'boolean')) {
    throw new Error('We couldn’t confirm your account security. Please try again.');
  }
  return result as AccountSecurityStatus;
}
