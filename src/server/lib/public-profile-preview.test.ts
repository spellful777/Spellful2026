// @vitest-environment node
import type { Request, Response } from 'express';
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ limit: vi.fn(), session: vi.fn(), blocked: vi.fn() }));
vi.mock('@/server/db/client.js', () => ({ db: { select: () => ({ from: () => ({ where: () => ({ limit: mocks.limit }) }) }) } }));
vi.mock('./auth-session.js', () => ({ getAuthSession: mocks.session }));
vi.mock('./block-check.js', () => ({ isBlocked: mocks.blocked, getBlockedUserIds: vi.fn() }));
import { profileLinkCard, publicProfilePreview } from './public-profile-preview';

const lydia = { id: 'a', name: 'Lydia 🌙', username: 'Moonwitch', profileVisibility: 'public', platformRole: 'member', deletionRequestedAt: null, bio: 'secret' };
const member = { headers: { cookie: 'better-auth.session_token=x' }, params: { username: 'moonwitch' } } as unknown as Request<{ username: string }>;
beforeEach(() => { vi.resetAllMocks(); mocks.blocked.mockResolvedValue(false); mocks.limit.mockResolvedValue([lydia]); });

it('shares only the name and username of a public profile', async () => {
  expect(await publicProfilePreview('moonwitch')).toEqual({ name: 'Lydia', username: 'Moonwitch',
    image: expect.stringMatching(/^\/api\/profile\/Moonwitch\/link-card\.png\?v=[0-9a-f]{12}$/) });
});
it.each([
  { profileVisibility: 'coven' }, { profileVisibility: 'private' }, { profileVisibility: null },
  { platformRole: 'banned' }, { deletionRequestedAt: new Date() }, { username: null },
])('shares nothing for %o, even when its owner opens the link', async change => {
  mocks.session.mockResolvedValue({ user: { id: 'a' } });
  mocks.limit.mockResolvedValue([{ ...lydia, ...change }]);
  expect(await publicProfilePreview('moonwitch')).toBeNull();
  expect(await publicProfilePreview('moonwitch', member)).toBeNull();
});
it('shares nothing across a block, by account ID, or for an unverified session', async () => {
  mocks.session.mockResolvedValue({ user: { id: 'b' } });
  mocks.blocked.mockResolvedValue(true);
  expect(await publicProfilePreview('moonwitch', member)).toBeNull();
  mocks.session.mockResolvedValue(null);
  expect(await publicProfilePreview('moonwitch', member)).toBeNull();
  expect(await publicProfilePreview('~a')).toBeNull();
});
it('draws the card, and refuses a private one', async () => {
  const res = { setHeader: vi.fn(), sendStatus: vi.fn(), send: vi.fn(), type: vi.fn().mockReturnThis(), redirect: vi.fn() };
  const visitor = { headers: {}, params: { username: 'moonwitch' } } as unknown as Request<{ username: string }>;
  await profileLinkCard(visitor, res as unknown as Response);
  expect(res.send.mock.calls[0][0].subarray(1, 4).toString()).toBe('PNG');
  mocks.limit.mockResolvedValue([{ ...lydia, profileVisibility: 'private' }]);
  await profileLinkCard(visitor, res as unknown as Response);
  expect(res.sendStatus).toHaveBeenCalledWith(404);
});
