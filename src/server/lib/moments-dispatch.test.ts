// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import type { SQL } from 'drizzle-orm';
import { runMomentsScheduler } from './moments-scheduler';

const mocks = vi.hoisted(() => ({
  execute: vi.fn(), send: vi.fn(), topics: vi.fn(),
  conn: { query: vi.fn(), release: vi.fn() },
}));
vi.mock('@/server/db/client.js', () => ({
  db: { execute: mocks.execute, $client: { getConnection: async () => mocks.conn } },
}));
vi.mock('@/server/email.js', () => ({ sendEmail: mocks.send }));
vi.mock('./moments-tokens.js', () => ({ createMomentsToken: async () => 'fixture' }));
vi.mock('./weekly-coven-digest.js', () => ({ loadDigestTopics: mocks.topics }));
vi.mock('./plus-entitlement.js', () => ({ getEntitlement: vi.fn() }));
vi.mock('./welcome-email.js', () => ({ retryWelcomeEmails: vi.fn() }));

const dialect = new MySqlDialect();
const sunday = new Date('2027-01-17T17:00:00Z');
function fixture(categories: string[], claim = true, count = 1, age = 10) {
  const members = Array.from({ length: count }, (_, i) => ({
    id: String(i), email: 'member' + i + '@example.invalid', joinedAt: new Date(+sunday - age * 86_400_000),
    timezone: 'America/Phoenix', birthDate: null, name: 'Member',
  }));
  const claims: string[] = [];
  mocks.execute.mockImplementation(async (statement: SQL) => {
    const query = dialect.sqlToQuery(statement).sql;
    if (query.includes('SELECT paused')) return [[{ paused: 0 }]];
    if (query.includes('SELECT u.id')) return [members];
    if (query.includes('SELECT dedup_key')) return [[]];
    if (query.includes('SELECT mc.category')) return [categories.map(category => ({ category }))];
    if (query.includes("SET status = 'sending'")) {
      claims.push(query);
      return [{ affectedRows: Number(claim) }];
    }
    return [{ affectedRows: 1 }];
  });
  return claims;
}

describe('dispatch with a simulated database and mail gateway', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.conn.query.mockResolvedValue([[{ acquired: 1 }]]);
    mocks.send.mockResolvedValue({ messageId: 'test-only' });
    mocks.topics.mockResolvedValue([{ name: 'Tarot', slug: 'tarot', posts: 3 }]);
  });

  it('prioritizes the first connection and checks both choices again at claim time', async () => {
    const claims = fixture(['community', 'discovery', 'weekly_digest']);
    expect(await runMomentsScheduler(sunday)).toMatchObject({ sent: 1, errors: 0 });
    expect(mocks.send.mock.calls[0][0].subject).toContain('Find your people');
    expect(claims[0]).toContain("category = 'community'");
    expect(claims[0]).toContain('email_verified = 1');
    expect(mocks.topics).not.toHaveBeenCalled();
  });

  it('does not send when the final database claim fails after consent changes', async () => {
    fixture(['weekly_digest'], false);
    expect(await runMomentsScheduler(sunday)).toMatchObject({ skipped: 1, errors: 0 });
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('only fetches topics once for all digest recipients and no other opt-ins', async () => {
    fixture(['community']);
    expect(await runMomentsScheduler(sunday)).toMatchObject({ skipped: 1, errors: 0 });
    expect(mocks.topics).not.toHaveBeenCalled();
    fixture(['weekly_digest'], true, 2);
    expect(await runMomentsScheduler(sunday)).toMatchObject({ sent: 2, errors: 0 });
    expect(mocks.topics).toHaveBeenCalledTimes(1);
    expect(mocks.send.mock.calls[0][0].text).toContain('3 public posts');
  });

  it('skips a quiet week before creating a send record and respects local hours', async () => {
    const claims = fixture(['weekly_digest']);
    expect(await runMomentsScheduler(new Date('2027-01-17T11:00:00Z'))).toMatchObject({ skipped: 1 });
    expect(mocks.topics).not.toHaveBeenCalled();
    mocks.topics.mockResolvedValue([]);
    expect(await runMomentsScheduler(sunday)).toMatchObject({ skipped: 1, errors: 0 });
    expect(mocks.topics).toHaveBeenCalledTimes(1);
    expect(claims).toHaveLength(0);
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
