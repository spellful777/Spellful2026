import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestPushPermission, retireBrowserPush } from './pwa';

describe('optional browser push registration', () => {
  const requestPermission = vi.fn();
  const fetchMock = vi.fn();
  const existing = { toJSON: () => ({ endpoint: 'https://example.invalid/push', keys: { auth: 'test', p256dh: 'test' } }) };
  const reg = { pushManager: { getSubscription: vi.fn(async () => existing) } } as unknown as ServiceWorkerRegistration;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('Notification', { permission: 'default', requestPermission });
    vi.stubGlobal('PushManager', function PushManager() {});
    vi.stubGlobal('fetch', fetchMock);
    vi.mocked(reg.pushManager.getSubscription).mockResolvedValue(existing as unknown as PushSubscription);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('does not request permission when the server has no push configuration', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false });
    expect(await requestPushPermission(reg)).toBe(false);
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it('reports a failed server subscription rather than a false success', async () => {
    vi.stubGlobal('Notification', { permission: 'granted', requestPermission });
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ publicKey: 'test' }) })
      .mockResolvedValueOnce({ ok: false });
    expect(await requestPushPermission(reg)).toBe(false);
  });

  it('closes displayed alerts and revokes browser delivery on sign-out', async () => {
    const unsubscribe = vi.fn(async () => true);
    const close = vi.fn();
    const registration = {
      pushManager: { getSubscription: async () => ({ unsubscribe }) },
      getNotifications: async () => [{ close }],
    };
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => registration } });
    fetchMock.mockResolvedValueOnce({ ok: true });
    await retireBrowserPush();
    expect(fetchMock).toHaveBeenCalledWith('/api/push/subscribe', expect.objectContaining({ body: JSON.stringify({ enabled: false }) }));
    expect(close).toHaveBeenCalledOnce();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('reports success only after the subscription is saved', async () => {
    vi.stubGlobal('Notification', { permission: 'granted', requestPermission });
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ publicKey: 'test' }) })
      .mockResolvedValueOnce({ ok: true });
    expect(await requestPushPermission(reg)).toBe(true);
  });
});
