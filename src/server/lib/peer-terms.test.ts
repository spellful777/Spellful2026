// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';

vi.mock('./auth-session.js', () => ({ getAuthSession: vi.fn(async () => ({ user: { id: 'member' } })) }));
vi.mock('../db/client.js', () => ({ db: { execute: vi.fn(async () => [[{ 1: 1 }]]) } }));

import { peerTermsGuard } from './peer-terms';

const send = async (method: string, path: string, body: Record<string, unknown>) => {
  const json = vi.fn();
  const res = { status: vi.fn(() => ({ json })), sendStatus: vi.fn() };
  const next = vi.fn();
  await peerTermsGuard({ method, path, body } as unknown as Request, res as unknown as Response, next);
  return { res, next };
};

beforeEach(() => vi.clearAllMocks());

it.each([
  ['/profile', { bio: 'kill yourself' }],
  ['/profile', { name: 'heil hitler' }],
  ['/profile', { profileStatus: 'kill yourself' }],
  ['/profile', { pronouns: 'heil hitler' }],
  ['/profile', { location: 'free porn' }],
  ['/profile', { practiceLabels: ['tarot', 'heil hitler'] }],
  ['/profile', { interestTags: ['heil hitler'] }],
  ['/account/profile', { witchPath: 'heil hitler' }],
])('stops harmful text on %s: %o', async (path, body) => {
  const { res, next } = await send('PATCH', path, body);
  expect(res.status).toHaveBeenCalledWith(422);
  expect(next).not.toHaveBeenCalled();
});

it('stops harmful text in an about me field', async () => {
  const { res, next } = await send('PUT', '/profile/identity', { fieldKey: 'personal_motto', value: 'kill yourself' });
  expect(res.status).toHaveBeenCalledWith(422);
  expect(next).not.toHaveBeenCalled();
});

it('lets an ordinary profile through', async () => {
  const { res, next } = await send('PATCH', '/profile', {
    bio: 'Hedge witch in Phoenix', profileStatus: 'Breaking curses all week', pronouns: 'she/they',
    location: 'Phoenix', interestTags: ['tarot', 'herbs'], practiceLabels: ['hedge witch'],
  });
  expect(next).toHaveBeenCalledOnce();
  expect(res.status).not.toHaveBeenCalled();
});
