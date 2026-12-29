import { expect, it, vi } from 'vitest';
vi.mock('@/server/db/client.js', () => ({ db: {} }));
vi.mock('#airo/secrets', () => ({ getSecret: () => 'test-secret' }));
import { codeMatches, hashCode, maxAttempts, maxSends, nextChallenge, readChallenge } from './account-deletion-code';

const now = 1_800_000_000_000;
const hash = hashCode('key', 'member', 'session', '12345678');

it('accepts the emailed code only for the same member and session, before it expires', () => {
  const challenge = nextChallenge(null, hash, now)!;
  expect(codeMatches(challenge, hash, now)).toBe(true);
  expect(codeMatches(challenge, hash, now + 10 * 60 * 1000)).toBe(false);
  for (const other of [hashCode('key', 'other', 'session', '12345678'), hashCode('key', 'member', 'other', '12345678'), hashCode('key', 'member', 'session', '87654321')])
    expect(codeMatches(challenge, other, now)).toBe(false);
});

it('keeps guesses and sends limited when another code is requested', () => {
  const tried = { ...nextChallenge(null, hash, now)!, attempts: maxAttempts - 1 };
  expect(nextChallenge(tried, hash, now)!.attempts).toBe(maxAttempts - 1);
  expect(nextChallenge({ ...tried, attempts: maxAttempts }, hash, now)).toBeNull();
  expect(nextChallenge({ ...tried, sends: maxSends }, hash, now)).toBeNull();
  expect(codeMatches({ ...tried, attempts: maxAttempts }, hash, now)).toBe(false);
});

it('stores a value the database column can hold and starts over after an hour', () => {
  const value = JSON.stringify(nextChallenge(null, hash, now));
  expect(value.length).toBeLessThanOrEqual(255);
  expect(readChallenge(value, now)).toMatchObject({ hash, sends: 1 });
  expect(readChallenge(value, now + 60 * 60 * 1000)).toBeNull();
  expect(readChallenge('not json', now)).toBeNull();
});
