import { afterEach, expect, it, vi } from 'vitest';

const { nativeRequest, platform } = vi.hoisted(() => ({ nativeRequest: vi.fn(), platform: vi.fn() }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: platform },
  CapacitorHttp: { request: nativeRequest },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  nativeRequest.mockReset();
});

it.each(['ios', 'android'])('uses the same native transport for sign-in and session lookup on %s', async os => {
  platform.mockReturnValue(os);
  const originalFetch = vi.fn();
  vi.stubGlobal('fetch', originalFetch);
  nativeRequest.mockResolvedValue({
    status: 200,
    headers: { 'content-type': 'application/json', 'set-cookie': 'private=value; HttpOnly' },
    data: { user: { id: 'test' } },
  });
  const { uploadedMediaUrl } = await import('../native-api');
  const signIn = await fetch('https://spellful.com/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"email":"qa@example.invalid","password":"test fixture password"}',
  });
  expect(signIn.headers.has('set-cookie')).toBe(false);
  const session = await fetch('/api/auth/get-session');
  expect(await session.json()).toEqual({ user: { id: 'test' } });
  expect(nativeRequest.mock.calls.map(([request]) => request.method)).toEqual(['POST', 'GET']);
  expect(nativeRequest.mock.calls[0][0].headers.origin).toBe('https://spellful.com');
  await fetch('/api/conversations?limit=50');
  expect(nativeRequest.mock.calls[2][0].url).toBe('https://spellful.com/api/conversations?limit=50');
  expect(uploadedMediaUrl('/airo-assets/uploads/avatars/example.png'))
    .toBe('https://spellful.com/airo-assets/uploads/avatars/example.png');
  expect(uploadedMediaUrl('/assets/media/bundled.png')).toBe('/assets/media/bundled.png');
  expect(originalFetch).not.toHaveBeenCalled();
});

it('uses the authenticated native transport for horoscope reads, feed posts and their receipts', async () => {
  const originalFetch = vi.fn().mockResolvedValue(Response.json({}));
  vi.stubGlobal('fetch', originalFetch);
  nativeRequest.mockResolvedValue({ status: 201, headers: { 'content-type': 'application/json' }, data: { id: 42 } });
  await import('../native-api');
  await fetch('/api/horoscope/today');
  const payload = { type: 'spark', sparkReading: { type: 'horoscope' }, audience: 'coven' };
  const receipt = await fetch('/api/community/posts', {
    method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  expect(await receipt.json()).toEqual({ id: 42 });
  await fetch('/api/community/posts?kind=spark&filter=following');
  await fetch('/api/community/posts/42');
  expect(nativeRequest.mock.calls.map(([request]) => [request.method, request.url])).toEqual([
    ['GET','https://spellful.com/api/horoscope/today'],
    ['POST','https://spellful.com/api/community/posts'],
    ['GET','https://spellful.com/api/community/posts?kind=spark&filter=following'],
    ['GET','https://spellful.com/api/community/posts/42'],
  ]);
  expect(JSON.parse(nativeRequest.mock.calls[1][0].data)).toEqual(payload);
  expect(originalFetch).not.toHaveBeenCalled();
  // Do not send file uploads or binary chart images through the JSON bridge.
  await fetch('/api/community/posts/42/chart.svg');
  expect(originalFetch).toHaveBeenCalledOnce();
});

it('uses the signed-in native transport only for GIPHY configuration GET requests', async () => {
  const originalFetch = vi.fn().mockResolvedValue(new Response('{}'));
  vi.stubGlobal('fetch', originalFetch);
  nativeRequest.mockResolvedValue({
    status: 200, headers: { 'content-type': 'application/json' }, data: { browserKey: 'fixture-key' },
  });
  await import('../native-api');
  const config = await fetch('https://spellful.com/api/community/gif-gallery', { credentials: 'include' });
  expect(await config.json()).toEqual({ browserKey: 'fixture-key' });
  expect(nativeRequest).toHaveBeenCalledWith(expect.objectContaining({
    url: 'https://spellful.com/api/community/gif-gallery', method: 'GET',
    headers: expect.objectContaining({ origin: 'https://spellful.com' }),
  }));
  await fetch('/api/community/gif-gallery', { method: 'POST' });
  await fetch('/api/community/spark-media/config');
  await fetch('https://api.giphy.com/v1/gifs/trending');
  expect(nativeRequest).toHaveBeenCalledTimes(1);
  expect(originalFetch).toHaveBeenCalledTimes(3);
});

it('uses the sign-in session for member actions and isolates third-party URLs', async () => {
  const browser = vi.fn().mockResolvedValue(new Response('{}'));
  vi.stubGlobal('fetch', browser);
  nativeRequest.mockResolvedValue({ status: 200, headers: {'content-type':'application/json'}, data: {ok:true} });
  await import('../native-api');
  await fetch('/api/account/delete');
  await fetch('/api/account/delete', {method:'DELETE'});
  for (const path of ['plus/verify-purchase', 'community/blocks', 'community/reports', 'push/apple', 'coven/request']) {
    await fetch('/api/' + path, {method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  }
  await fetch('https://outside.invalid/api/push/apple',{method:'POST'});
  expect(nativeRequest).toHaveBeenCalledTimes(7);
  expect(browser).toHaveBeenCalledTimes(1);
  for (const [req] of nativeRequest.mock.calls) expect(req.url).toMatch(/^https:\/\/spellful\.com\/api\//);
});

it('uses the Android sign-in session for purchase verification and Plus access', async () => {
  platform.mockReturnValue('android');
  vi.stubGlobal('fetch', vi.fn());
  nativeRequest.mockResolvedValue({ status: 200, headers: { 'content-type': 'application/json' }, data: {} });
  await import('../native-api');
  const body = JSON.stringify({ purchaseToken: 'test-token' });
  await fetch('/api/plus/verify-google', { method: 'POST', body });
  await fetch('/api/plus/entitlement');
  expect(nativeRequest.mock.calls.map(([request]) => [request.method, request.url])).toEqual([
    ['POST', 'https://spellful.com/api/plus/verify-google'],
    ['GET', 'https://spellful.com/api/plus/entitlement'],
  ]);
  expect(nativeRequest.mock.calls[0][0].data).toBe(body);
});
