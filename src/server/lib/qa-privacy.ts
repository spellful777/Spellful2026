// Internal QA identities are retained for testing but must never be discoverable.
// The generated email pattern is the same as qa/ios/provision.py.
export const QA_EMAIL_PATTERN = '^spellful-ios-qa-[0-9a-f]{16}@[^@]+$';
export const QA_NAME_PATTERN = '^spellful (ios )?qa [0-9]+$';
export const QA_USERNAME_PATTERN = '^qa[0-9a-f]{10}$';

export const qaPrivacy = {
  profileVisibility: 'private',
  discoverable: false,
  searchIndexed: false,
} as const;

export function isAutomatedQaEmail(email: string): boolean {
  return new RegExp(QA_EMAIL_PATTERN, 'i').test(email.trim());
}

// For an existing fixture, the exact numbered Spellful QA label plus a missing
// or generated QA username is also accepted during the startup backfill. A
// generic name containing "QA" or a username beginning with "qa" is not enough.
export function isLegacyQaIdentity(name: string | null, username: string | null): boolean {
  return new RegExp(QA_NAME_PATTERN, 'i').test(name?.trim() ?? '') &&
    (!username || new RegExp(QA_USERNAME_PATTERN, 'i').test(username));
}
