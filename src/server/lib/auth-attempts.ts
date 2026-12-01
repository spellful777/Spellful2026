import { createHmac } from 'node:crypto';
import { APIError } from 'better-auth/api';
import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client';
import { getSecret } from '#airo/secrets';

let lastCleanup = 0;

export function authAttemptKey(bucket: string): string {
  const secret = getSecret('BETTER_AUTH_SECRET');
  if (typeof secret !== 'string' || !secret) throw new Error('Authentication is unavailable');
  return createHmac('sha256', secret).update(`spellful-auth-attempt\0${bucket}`).digest('hex');
}

/** Database counters stay effective across restarts and server instances. */
export async function consumeAuthAttempt(bucket: string, max: number, windowSeconds: number): Promise<boolean> {
  if (!Number.isSafeInteger(max) || max < 1 || !Number.isSafeInteger(windowSeconds) || windowSeconds < 1) throw new Error('Invalid authentication limit');
  try {
    if (!db) throw new Error('Authentication is unavailable');
    const key = authAttemptKey(bucket);
    await db.execute(sql`INSERT INTO auth_attempts (bucket_key, attempts, expires_at)
      VALUES (${key}, 1, TIMESTAMPADD(SECOND, ${windowSeconds}, UTC_TIMESTAMP()))
      ON DUPLICATE KEY UPDATE
        attempts = IF(expires_at <= UTC_TIMESTAMP(), 1, LEAST(attempts + 1, 1000000)),
        expires_at = IF(expires_at <= UTC_TIMESTAMP(), TIMESTAMPADD(SECOND, ${windowSeconds}, UTC_TIMESTAMP()), expires_at)`);
    const [rows] = await db.execute(sql`SELECT attempts FROM auth_attempts WHERE bucket_key = ${key}`);
    const count = Number((rows as unknown as Array<{ attempts: number }>)[0]?.attempts);
    if (!Number.isSafeInteger(count) || count < 1) throw new Error('Invalid authentication counter');
    if (Date.now() - lastCleanup > 300_000) {
      lastCleanup = Date.now();
      void db.execute(sql`DELETE FROM auth_attempts WHERE expires_at < TIMESTAMPADD(HOUR, -1, UTC_TIMESTAMP())`)
        .catch(() => { console.error(JSON.stringify({ event: 'auth.attempt_cleanup.unavailable' })); });
    }
    return count <= max;
  } catch {
    throw new APIError('SERVICE_UNAVAILABLE', { code: 'AUTH_SECURITY_UNAVAILABLE', message: 'Sign-in protection is temporarily unavailable. Please try again shortly.' });
  }
}

export async function clearAuthAttempts(bucket: string): Promise<void> {
  if (!db) return;
  await db.execute(sql`DELETE FROM auth_attempts WHERE bucket_key = ${authAttemptKey(bucket)}`);
}

export function credentialAttemptBucket(email: string): string {
  return `credential:${email.trim().toLowerCase()}`;
}
