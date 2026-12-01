/** Shared validation for new passwords. Existing passwords can still sign in. */
export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_GUIDANCE = 'Use 15–128 characters. A long, unique passphrase works well. Spaces and password managers are welcome.';

export function validatePasswordFormat(password: string): string | null {
  const length = Array.from(password).length;
  if (length < PASSWORD_MIN_LENGTH) return `Use at least ${PASSWORD_MIN_LENGTH} characters for your new password.`;
  if (length > PASSWORD_MAX_LENGTH) return `Use no more than ${PASSWORD_MAX_LENGTH} characters for your new password.`;
  return null;
}
