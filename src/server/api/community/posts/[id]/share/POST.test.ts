// @vitest-environment node
import { drizzle } from 'drizzle-orm/mysql-proxy';
import express from 'express';
import request from 'supertest';
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ session: vi.fn(), query: vi.fn() }));
vi.mock('@/server/lib/auth-session.js', () => ({ getAuthSession: mocks.session }));
vi.mock('@/server/db/client.js', () => ({ db: drizzle((...args) => mocks.query(...args)) }));
import handler from './POST';

const app = express();
app.post('/api/community/posts/:id/share', handler);
const share = () => request(app).post('/api/community/posts/7/share');
const statements = () => mocks.query.mock.calls.map(([sql]) => String(sql));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({ user: { id: 'member' } });
});

it('counts a share without reading community_posts inside its own update', async () => {
  mocks.query.mockImplementation(async (sql: string) => ({ rows: sql.startsWith('select') ? [[7]] : [{ affectedRows: 1 }] }));
  expect((await share()).body).toEqual({ ok: true });
  const update = statements().find(sql => sql.startsWith('update'));
  expect(update).toContain('share_count');
  // MySQL rejects this with ER_UPDATE_TABLE_USED.
  expect(update).not.toContain('select');
});

it('does not count shares of posts the member cannot see', async () => {
  mocks.query.mockResolvedValue({ rows: [] });
  expect((await share()).status).toBe(404);
  expect(statements().some(sql => sql.startsWith('update'))).toBe(false);
});
