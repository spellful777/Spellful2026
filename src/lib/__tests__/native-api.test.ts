import { afterEach, expect, it, vi } from 'vitest';

const { nativeRequest } = vi.hoisted(() => ({ nativeRequest: vi.fn() }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => 'ios' },
  CapacitorHttp: { request: nativeRequest },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  nativeRequest.mockReset();
});

it('uses the same native transport for email sign-in and session lookup', async () => {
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

it('uses the authenticated native cookie jar for account JSON reads and changes', async () => {
  const originalFetch = vi.fn();
  vi.stubGlobal('fetch', originalFetch);
  nativeRequest.mockResolvedValue({ status: 200, headers: { 'content-type': 'application/json' }, data: { ok: true } });
  await import('../native-api');
  await fetch('/api/account/security');
  await fetch('/api/account/password', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword: 'fixture', newPassword: 'a longer fixture passphrase' }),
  });
  await fetch('/api/account/sessions/fixture', { method: 'DELETE' });
  expect(nativeRequest.mock.calls.map(([value]) => value.method)).toEqual(['GET', 'POST', 'DELETE']);
  expect(nativeRequest.mock.calls.map(([value]) => value.url)).toEqual([
    'https://spellful.com/api/account/security',
    'https://spellful.com/api/account/password',
    'https://spellful.com/api/account/sessions/fixture',
  ]);
  for (const [value] of nativeRequest.mock.calls) expect(value.headers.origin).toBe('https://spellful.com');
  expect(originalFetch).not.toHaveBeenCalled();
});

it('preserves multipart uploads and leaves unrelated origins with ordinary fetch', async () => {
  const originalFetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', originalFetch);
  await import('../native-api');
  const form = new FormData();
  form.append('avatar', new Blob(['synthetic-image'], { type: 'image/png' }), 'fixture.png');
  await fetch('/api/account/avatar', { method: 'POST', body: form });
  expect(originalFetch).toHaveBeenCalledWith('https://spellful.com/api/account/avatar', {
    credentials: 'include', method: 'POST', body: form,
  });
  await fetch('https://unrelated.example.invalid/api/account/security');
  expect(originalFetch).toHaveBeenLastCalledWith('https://unrelated.example.invalid/api/account/security', undefined);
  expect(nativeRequest).not.toHaveBeenCalled();
});
