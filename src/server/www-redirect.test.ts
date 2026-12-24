import type { Request, Response } from 'express';
import { expect, it, vi } from 'vitest';
import { forwardWww } from './www-redirect';

function visit(url: string, { host = 'www.spellful.com', cookie = '', method = 'GET' } = {}) {
  const res = { cookie: vi.fn(), vary: vi.fn(), set: vi.fn(), redirect: vi.fn() };
  const next = vi.fn();
  forwardWww({ hostname: host, headers: { cookie }, method, originalUrl: url, path: url.split('?')[0] } as unknown as Request, res as unknown as Response, next);
  return { ...res, next };
}

it('moves visitors and crawlers to the one address with their path and campaign intact', () => {
  for (const method of ['GET', 'HEAD']) {
    const { redirect, next } = visit('/tarot?utm_source=tiktok', { method });
    expect(redirect).toHaveBeenCalledWith(301, 'https://spellful.com/tarot?utm_source=tiktok');
    expect(next).not.toHaveBeenCalled();
  }
});

it('leaves the main address, other hosts, the API and submissions alone', () => {
  expect(visit('/tarot', { host: 'spellful.com' }).next).toHaveBeenCalled();
  expect(visit('/tarot', { host: 'staging.spellful.com' }).next).toHaveBeenCalled();
  expect(visit('/api/auth/callback').next).toHaveBeenCalled();
  expect(visit('/.well-known/apple-app-site-association').next).toHaveBeenCalled();
  expect(visit('/login', { method: 'POST' }).next).toHaveBeenCalled();
});

it('never strands a member whose sign-in and message key live on www, even after they sign out', () => {
  const signedIn = visit('/messages', { cookie: 'a=1; __Secure-better-auth.session_token=abc' });
  expect(signedIn.redirect).not.toHaveBeenCalled();
  expect(signedIn.cookie).toHaveBeenCalledWith('spellful_www', '1', expect.objectContaining({ secure: true, httpOnly: true }));
  const later = visit('/login', { cookie: 'spellful_www=1' });
  expect(later.redirect).not.toHaveBeenCalled();
  expect(later.next).toHaveBeenCalled();
});
