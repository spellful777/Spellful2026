import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { preparePush, requestPushPermission, retireBrowserPush, subscribeToPush } from './pwa';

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
    vi.stubGlobal('navigator', { serviceWorker: { register: async () => reg } });
    vi.mocked(reg.pushManager.getSubscription).mockResolvedValue(existing as unknown as PushSubscription);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('does not request permission when the server has no push configuration', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false });
    expect(await preparePush(new AbortController().signal)).toBeNull();
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it('reports a failed server subscription rather than a false success', async () => {
    vi.stubGlobal('Notification', { permission: 'granted', requestPermission });
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ publicKey: 'test' }) })
      .mockResolvedValueOnce({ ok: false });
    const { signal } = new AbortController();
    const setup = await preparePush(signal);
    expect(await subscribeToPush(setup!, 'member', signal)).toBe(false);
  });

  it('prepares without permission, then asks synchronously during the opt-in gesture', async () => {
    const { signal } = new AbortController();
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ publicKey: 'test' }) })
      .mockResolvedValueOnce({ ok: true });
    const setup = await preparePush(signal);
    expect(requestPermission).not.toHaveBeenCalled();
    expect(await subscribeToPush(setup!, 'member', signal)).toBe(false);
    expect(requestPermission).not.toHaveBeenCalled();
    requestPermission.mockImplementationOnce(async () => {
      vi.stubGlobal('Notification', { permission: 'granted', requestPermission });
      return 'granted';
    });
    const saved = requestPushPermission(setup!, 'member', signal);
    expect(requestPermission).toHaveBeenCalledOnce();
    expect(await saved).toBe(true);
    expect(fetchMock).toHaveBeenLastCalledWith('/api/push/subscribe', expect.objectContaining({
      body: JSON.stringify({ ...existing.toJSON(), viewer: 'member' }),
    }));
  });

  it('will not prompt or subscribe for a signed-out or changed viewer', async () => {
    const abort = new AbortController();
    const setup = { reg, publicKey: 'test' };
    expect(await requestPushPermission(setup, '', abort.signal)).toBe(false);
    abort.abort();
    expect(await requestPushPermission(setup, 'former', abort.signal)).toBe(false);
    expect(requestPermission).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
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
    const { signal } = new AbortController();
    const setup = await preparePush(signal);
    expect(await subscribeToPush(setup!, 'member', signal)).toBe(true);
    expect(requestPermission).not.toHaveBeenCalled();
  });
});
