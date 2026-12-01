import { createHash } from 'node:crypto';
import { APIError } from 'better-auth/api';
import { validatePasswordFormat } from '@/lib/password-policy';

const COMMON_PASSWORDS = new Set([
  'passwordpassword', 'passwordpasswordpassword', '123456789012345',
  '1234567890123456', '12345678901234567890', 'qwertyuiopasdfgh',
  'qwertyuiopasdfghjkl', 'iloveyouiloveyou', 'spellfulspellful',
  'spellfulpassword', 'spellfulpassword123', 'thisismypassword',
]);

export function isCommonPassword(password: string): boolean {
  const candidate = password.normalize('NFKC').toLowerCase();
  return COMMON_PASSWORDS.has(candidate) || /^(.)\1+$/u.test(candidate);
}

export class PasswordCheckUnavailable extends Error {
  constructor() {
    super('Password screening is temporarily unavailable. Please try again in a moment.');
    this.name = 'PasswordCheckUnavailable';
  }
}

/** Only a five-character hash prefix leaves this server, never a password,
 * complete hash, email address or user ID. SHA-1 is used for range lookup only;
 * Better Auth's password storage continues to use its secure password hasher. */
export async function isCompromisedPassword(password: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  const digest = createHash('sha1').update(password.normalize('NFKC'), 'utf8').digest('hex').toUpperCase();
  try {
    const response = await fetcher(`https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true', 'User-Agent': 'Spellful Password Security' },
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });
    if (!response.ok) throw new PasswordCheckUnavailable();
    const body = await response.text();
    if (!body || body.length > 2_000_000) throw new PasswordCheckUnavailable();
    let matched = false;
    let entries = 0;
    for (const line of body.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const match = /^([A-Fa-f0-9]{35}):([0-9]+)$/.exec(line);
      if (!match) throw new PasswordCheckUnavailable();
      const count = Number(match[2]);
      if (!Number.isSafeInteger(count)) throw new PasswordCheckUnavailable();
      entries++;
      if (match[1].toUpperCase() === digest.slice(5) && count > 0) matched = true;
    }
    if (!entries) throw new PasswordCheckUnavailable();
    return matched;
  } catch {
    throw new PasswordCheckUnavailable();
  }
}

export async function assertNewPasswordAllowed(password: unknown): Promise<void> {
  if (typeof password !== 'string') throw new APIError('BAD_REQUEST', { code: 'INVALID_PASSWORD', message: 'Please enter your new password.' });
  const formatError = validatePasswordFormat(password);
  if (formatError) throw new APIError('BAD_REQUEST', { code: 'INVALID_PASSWORD', message: formatError });
  if (isCommonPassword(password)) throw new APIError('BAD_REQUEST', { code: 'PASSWORD_COMPROMISED', message: 'Choose a more unique password. This password is too common.' });
  let compromised: boolean;
  try { compromised = await isCompromisedPassword(password); }
  catch {
    throw new APIError('SERVICE_UNAVAILABLE', { code: 'PASSWORD_CHECK_UNAVAILABLE', message: 'We could not check this new password right now. Please try again in a moment.' });
  }
  if (compromised) throw new APIError('BAD_REQUEST', { code: 'PASSWORD_COMPROMISED', message: 'This password appears in known data breaches. Please choose a different, unique password.' });
}
