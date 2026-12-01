// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ select: vi.fn(), privacy: vi.fn(), send: vi.fn(), vapid: vi.fn() }));
vi.mock('../db/client.js', () => ({ db: { select: mocks.select } }));
vi.mock('#airo/secrets', () => ({ getSecret: () => 'synthetic-test-key' }));
vi.mock('web-push', () => ({ default: { sendNotification: mocks.send, setVapidDetails: mocks.vapid } }));
import { sendPushToUser } from './push-notify';

const payload = { title: 'Private conversation', body: 'Private message content', url: '/messages/fixture' };
const privatePayload = { title: 'Spellful', body: 'You have a new notification', url: payload.url };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.select.mockImplementation((fields?: unknown) => fields
    ? { from: () => ({ where: () => ({ limit: mocks.privacy }) }) }
    : { from: () => ({ where: () => Promise.resolve([{ id: 'fixture', endpoint: 'https://push.example.invalid/fixture', p256dh: 'fixture', auth: 'fixture' }]) }) });
  mocks.send.mockResolvedValue(undefined);
});

it('sends generic activity if the privacy lookup fails', async () => {
  mocks.privacy.mockRejectedValue(new Error('synthetic database unavailable'));
  await sendPushToUser('synthetic-member', payload);
  expect(JSON.parse(mocks.send.mock.calls[0][1])).toEqual(privatePayload);
});

it('sends generic activity if the privacy record is missing', async () => {
  mocks.privacy.mockResolvedValue([]);
  await sendPushToUser('synthetic-member', payload);
  expect(JSON.parse(mocks.send.mock.calls[0][1])).toEqual(privatePayload);
});

it('honors private lock-screen previews', async () => {
  mocks.privacy.mockResolvedValue([{ notifPreviewPrivate: true }]);
  await sendPushToUser('synthetic-member', payload);
  expect(JSON.parse(mocks.send.mock.calls[0][1])).toEqual(privatePayload);
});

it('includes message content only when the preference explicitly permits it', async () => {
  mocks.privacy.mockResolvedValue([{ notifPreviewPrivate: false }]);
  await sendPushToUser('synthetic-member', payload);
  expect(JSON.parse(mocks.send.mock.calls[0][1])).toEqual(payload);
});
