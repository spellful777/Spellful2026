// @vitest-environment node
import { drizzle } from 'drizzle-orm/mysql-proxy';
import { beforeEach, expect, it, vi } from 'vitest';

const query = vi.hoisted(() => vi.fn());
vi.mock('@/server/db/client.js', () => ({ db: drizzle((...args) => query(...args)) }));
import { announceFirstPost, notifyFirstPost } from './first-post-notification';

beforeEach(() => { query.mockReset(); });

it('alerts only staff who can read the post, once per member', async () => {
  query.mockResolvedValueOnce({ rows: [['owner']] }).mockResolvedValueOnce({ rows: [{ insertId: 1 }] });
  await notifyFirstPost(7, 'newcomer');
  const [select, params] = query.mock.calls[0];
  expect(params).toEqual(expect.arrayContaining(['owner', 'admin', 'newcomer', 7]));
  expect(select).toContain('coven_connections');
  expect(select).toContain('earlier.reshare_of is null');
  expect(query.mock.calls[1][0]).toMatch(/^insert into `community_notifications`/);
  expect(query.mock.calls[1][1]).toEqual(expect.arrayContaining(['owner', 'newcomer', 7, 'first_post']));
});

it('writes nothing without a recipient and never fails the post', async () => {
  query.mockResolvedValueOnce({ rows: [] });
  await notifyFirstPost(7, 'newcomer');
  expect(query).toHaveBeenCalledOnce();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  query.mockRejectedValueOnce(new Error('offline'));
  await expect(announceFirstPost(7, 'newcomer')).resolves.toBeUndefined();
  expect(log).toHaveBeenCalledWith('community.first-post-notification.failed');
  log.mockRestore();
});
