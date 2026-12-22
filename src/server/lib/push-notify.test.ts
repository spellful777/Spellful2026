// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';

const testPush = vi.hoisted(() => ({
  emit: vi.fn(), preview: vi.fn(), subscriptions: vi.fn(), secret: vi.fn(),
}));
vi.mock('#airo/secrets', () => ({ getSecret: testPush.secret }));
vi.mock('web-push', () => ({ default: { setVapidDetails: vi.fn(), sendNotification: testPush.emit } }));
vi.mock('../db/client.js', () => ({
  db: { select: (fields?: unknown) => ({
    from: () => ({ where: () => fields ? { limit: testPush.preview } : testPush.subscriptions() }),
  }) },
}));

const alert = { title: 'A private sender', body: 'Personal message', url: '/messages?id=42' };
beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  testPush.secret.mockReturnValue('mock');
  testPush.preview.mockResolvedValue([{ notifPreviewPrivate: false }]);
  testPush.subscriptions.mockResolvedValue([{ endpoint: 'https://example.invalid' }]);
});

it('reports missing configuration or registrations without claiming delivery', async () => {
  const { sendPushToUser } = await import('./push-notify');
  testPush.secret.mockReturnValueOnce(null);
  expect(await sendPushToUser('viewer', alert)).toBe('unconfigured');
  testPush.subscriptions.mockResolvedValueOnce([]);
  expect(await sendPushToUser('viewer', alert)).toBe('no-subscriptions');
  expect(testPush.emit).not.toHaveBeenCalled();
});

it('reports rejection and only confirms a successful submission to the provider', async () => {
  const { sendPushToUser } = await import('./push-notify');
  testPush.emit.mockRejectedValueOnce({statusCode: 503}).mockResolvedValueOnce({});
  expect(await sendPushToUser('viewer', alert)).toBe('failed');
  expect(await sendPushToUser('viewer', alert)).toBe('accepted');
  expect(JSON.parse(testPush.emit.mock.calls[1][1])).toEqual(alert);
});

it('keeps notification previews private when preferences cannot be read', async () => {
  const { sendPushToUser } = await import('./push-notify');
  testPush.preview.mockRejectedValueOnce(new Error('Unavailable'));
  testPush.emit.mockResolvedValue({});
  await sendPushToUser('viewer', alert);
  expect(JSON.parse(testPush.emit.mock.calls[0][1])).toEqual({
    title: 'Spellful', body: 'You have a new notification', url: '/messages',
  });
});
