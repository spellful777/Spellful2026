// @vitest-environment node
import express, { type Request } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/server/lib/auth-session', () => ({
  getAuthSession: async (req: Request) => req.get('x-test-user') ? { user: { id: 'fixture-member' } } : null,
}));
import handler from './GET';

const app = express();
app.get('/api/community/gif-gallery', handler);
const previous = process.env.VITE_GIPHY_API_KEY;
beforeEach(() => { process.env.VITE_GIPHY_API_KEY = ' fixture-runtime-key '; });
afterEach(() => {
  if (previous === undefined) delete process.env.VITE_GIPHY_API_KEY;
  else process.env.VITE_GIPHY_API_KEY = previous;
});

it('requires a member session before returning browser configuration', async () => {
  const response = await request(app).get('/api/community/gif-gallery').expect(401);
  expect(response.text).not.toContain('fixture-runtime-key');
  expect(response.headers['cache-control']).toBe('private, no-store');
});

it('reads the current runtime setting for every request rather than a compiled value', async () => {
  const first = await request(app).get('/api/community/gif-gallery').set('x-test-user', 'member').expect(200);
  expect(first.body).toEqual({ browserKey: 'fixture-runtime-key' });
  process.env.VITE_GIPHY_API_KEY = 'fixture-updated-key';
  const second = await request(app).get('/api/community/gif-gallery').set('x-test-user', 'member').expect(200);
  expect(second.body).toEqual({ browserKey: 'fixture-updated-key' });
  expect(second.headers['cache-control']).toBe('private, no-store');
});

it.each([undefined, '   '])('returns a safe unavailable status for an absent runtime setting (%s)', async value => {
  if (value === undefined) delete process.env.VITE_GIPHY_API_KEY;
  else process.env.VITE_GIPHY_API_KEY = value;
  const response = await request(app).get('/api/community/gif-gallery').set('x-test-user', 'member').expect(503);
  expect(response.body).toEqual({ error: 'GIPHY is temporarily unavailable.' });
  expect(response.headers['cache-control']).toBe('private, no-store');
});
