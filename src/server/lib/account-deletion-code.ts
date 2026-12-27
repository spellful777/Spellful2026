import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { account, user, verification } from '@/server/db/schema.js';
import { getSecret } from '#airo/secrets';

/** Lets members who joined with an email code or a sign-in provider confirm deletion without a password. */
const hour = 60 * 60 * 1000;
const validFor = 10 * 60 * 1000;
export const maxSends = 3;
export const maxAttempts = 5;

export type Challenge = { hash: string; expires: number; sends: number; attempts: number; window: number };

const rowId = (userId: string) => 'del-' + createHash('sha256').update('spellful-account-deletion:' + userId).digest('hex').slice(0, 32);

function secret(): string {
  const value = getSecret('BETTER_AUTH_SECRET');
  if (typeof value !== 'string' || !value) throw new Error('Deletion codes are unavailable');
  return value;
}

/** Bound to the member and session, so a code cannot be used from another login. */
export function hashCode(key: string, userId: string, sessionId: string, code: string): string {
  return createHmac('sha256', key).update(JSON.stringify(['delete-account', userId, sessionId, code])).digest('hex');
}

export function readChallenge(value: string | undefined, now: number): Challenge | null {
  if (!value) return null;
  try {
    const data = JSON.parse(value) as Challenge;
    const valid = typeof data.hash === 'string' && [data.expires, data.sends, data.attempts, data.window].every(Number.isFinite);
    return valid && now - data.window < hour ? data : null;
  } catch { return null; }
}

/** Limits count across codes for an hour, so asking for another code does not add guesses. */
export function nextChallenge(previous: Challenge | null, hash: string, now: number): Challenge | null {
  if (previous && (previous.sends >= maxSends || previous.attempts >= maxAttempts)) return null;
  return { hash, expires: now + validFor, sends: (previous?.sends ?? 0) + 1, attempts: previous?.attempts ?? 0, window: previous?.window ?? now };
}

export function codeMatches(challenge: Challenge, hash: string, now: number): boolean {
  if (challenge.expires <= now || challenge.attempts >= maxAttempts) return false;
  const expected = Buffer.from(challenge.hash, 'hex');
  const actual = Buffer.from(hash, 'hex');
  return expected.length === actual.length && expected.length > 0 && timingSafeEqual(expected, actual);
}

export async function deletionMethod(userId: string): Promise<'password' | 'code'> {
  const [credential] = await db.select({ id: account.id }).from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'credential'))).limit(1);
  return credential ? 'password' : 'code';
}

export async function sendDeletionCode(userId: string, sessionId: string): Promise<'sent' | 'limited'> {
  const id = rowId(userId);
  const code = String(randomInt(0, 100_000_000)).padStart(8, '0');
  const hash = hashCode(secret(), userId, sessionId, code);
  const email = await db.transaction(async tx => {
    // The member row serializes requests even before a code exists.
    const [member] = await tx.select({ email: user.email }).from(user).where(eq(user.id, userId)).limit(1).for('update');
    if (!member) return null;
    const [row] = await tx.select({ value: verification.value }).from(verification).where(eq(verification.id, id)).limit(1);
    const now = Date.now();
    const challenge = nextChallenge(readChallenge(row?.value, now), hash, now);
    if (!challenge) return null;
    const saved = { value: JSON.stringify(challenge), expiresAt: new Date(challenge.window + hour) };
    await tx.insert(verification).values({ id, identifier: 'spellful:account-deletion:' + userId, ...saved })
      .onDuplicateKeyUpdate({ set: saved });
    return member.email;
  });
  if (!email) return 'limited';
  const { sendEmail } = await import('./send-email.js');
  const { buildEmailHtml, buildEmailText } = await import('./email-template.js');
  const heading = 'Confirm account deletion';
  const paragraphs = [
    'Enter this code in Spellful to schedule your account for deletion.',
    `<strong style="display:block;text-align:center;font-size:32px;letter-spacing:0.18em;color:#F4D37D;background:#2B2140;border:1px solid #6D5893;border-radius:8px;padding:16px 8px;margin:8px 0 4px;">${code}</strong>`,
    'This code expires in 10 minutes. After you confirm, you have 30 days to cancel.',
  ];
  const footerNote = 'If you didn’t request this, don’t share the code. Your account has not been changed.';
  await sendEmail({
    to: email, subject: 'Your Spellful account deletion code',
    html: buildEmailHtml({ heading, paragraphs, footerNote }),
    text: buildEmailText({ heading, paragraphs: paragraphs.map(line => line.replace(/<[^>]+>/g, '')), footerNote }),
  });
  return 'sent';
}

/** A correct code is used up. A wrong one is counted before the answer is returned. */
export async function redeemDeletionCode(userId: string, sessionId: string, code: string): Promise<boolean> {
  const id = rowId(userId);
  const hash = hashCode(secret(), userId, sessionId, code);
  return db.transaction(async tx => {
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1).for('update');
    const [row] = await tx.select({ value: verification.value }).from(verification).where(eq(verification.id, id)).limit(1);
    const now = Date.now();
    const challenge = readChallenge(row?.value, now);
    if (!challenge) return false;
    if (codeMatches(challenge, hash, now)) {
      await tx.delete(verification).where(eq(verification.id, id));
      return true;
    }
    await tx.update(verification).set({ value: JSON.stringify({ ...challenge, attempts: challenge.attempts + 1 }) }).where(eq(verification.id, id));
    return false;
  });
}
