// @vitest-environment node
import { drizzle } from 'drizzle-orm/mysql-proxy';
import { beforeEach, expect, it, vi } from 'vitest';

const query = vi.hoisted(() => vi.fn());
const sendEmail = vi.hoisted(() => vi.fn(async (_mail: Record<string, unknown>) => ({ messageId: '1' })));
vi.mock('@/server/email.js', () => ({ sendEmail }));
vi.mock('@/server/db/client.js', () => ({ db: drizzle((...args) => query(...args)) }));
import { announceFirstPost, notifyFirstPost } from './first-post-notification';

beforeEach(() => { query.mockReset(); sendEmail.mockClear(); });

it('alerts only staff who can read the post, once per member', async () => {
  query.mockResolvedValueOnce({ rows: [['owner', 'owner@example.test', 0]] }).mockResolvedValueOnce({ rows: [{ insertId: 1 }] });
  await notifyFirstPost(7, 'newcomer');
  const [select, params] = query.mock.calls[0];
  expect(params).toEqual(expect.arrayContaining(['owner', 'admin', 'newcomer', 7]));
  expect(select).toContain('coven_connections');
  expect(select).toContain('earlier.reshare_of is null');
  expect(query.mock.calls[1][0]).toMatch(/^insert into `community_notifications`/);
  expect(query.mock.calls[1][1]).toEqual(expect.arrayContaining(['owner', 'newcomer', 7, 'first_post']));
  expect(sendEmail).not.toHaveBeenCalled();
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

it('emails staff who want it, with the name kept as plain text', async () => {
  query.mockResolvedValueOnce({ rows: [['owner', 'owner@example.test', 1], ['admin', 'admin@example.test', 0]] })
    .mockResolvedValueOnce({ rows: [{ insertId: 1 }] }).mockResolvedValueOnce({ rows: [['<b>Ivy</b>\r\nBcc: x', 'ivy']] });
  await notifyFirstPost(7, 'newcomer');
  expect(sendEmail).toHaveBeenCalledOnce();
  const mail = sendEmail.mock.calls[0][0];
  expect(mail).toMatchObject({ to: 'owner@example.test', subject: '<b>Ivy</b> Bcc: x shared their first post' });
  expect(mail.html).not.toContain('<b>Ivy');
  expect(mail.text).toContain('https://spellful.com/community/post/7');
});

it('keeps the alert when the mail service is down', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  sendEmail.mockRejectedValueOnce(new Error('offline'));
  query.mockResolvedValueOnce({ rows: [['owner', 'owner@example.test', 1]] })
    .mockResolvedValueOnce({ rows: [{ insertId: 1 }] }).mockResolvedValueOnce({ rows: [['Ivy', 'ivy']] });
  await expect(notifyFirstPost(7, 'newcomer')).resolves.toBeUndefined();
  await vi.waitFor(() => expect(log).toHaveBeenCalledWith('community.first-post-email.failed'));
  log.mockRestore();
});
