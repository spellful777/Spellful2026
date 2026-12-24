// @vitest-environment node
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from './GET';
import { generateDailyHoroscope } from '../../../../lib/horoscope-engine';

const fixture = vi.hoisted(() => ({ signedIn: true }));
vi.mock('../../../lib/auth-session.js', () => ({
  getAuthSession: async () => fixture.signedIn ? { user: { id: 'horoscope-fixture' } } : null,
}));
vi.mock('../../../db/client.js', () => ({
  db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => [
    { birthDate: '1990-12-10', sunSign: 'Sagittarius', moonSign: null, risingSign: null },
  ] }) }) }) },
}));
vi.mock('../../../db/schema.js', () => ({ user: { id: {} } }));
vi.mock('drizzle-orm', () => ({ eq: () => true }));

const app = express();
app.get('/api/horoscope/today', handler);

beforeEach(() => {
  fixture.signedIn = true;
  // Only fake Date; leave real networking timers running for Supertest.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-02T00:03:00Z'));
});
afterEach(() => { vi.useRealTimers(); });

describe('daily horoscope API local calendar day', () => {
  it('generates the actual December 1 content for Phoenix while Tokyo receives December 2', async () => {
    const phoenix = await request(app).get('/api/horoscope/today').query({ timeZone: 'America/Phoenix' }).expect(200);
    const tokyo = await request(app).get('/api/horoscope/today').query({ timeZone: 'Asia/Tokyo' }).expect(200);
    expect(phoenix.body).toEqual(generateDailyHoroscope('Sagittarius', '2026-12-01', null, null));
    expect(tokyo.body).toEqual(generateDailyHoroscope('Sagittarius', '2026-12-02', null, null));
    expect(phoenix.headers['cache-control']).toBe('private, no-store');
  });
  it('rolls over exactly at Phoenix midnight', async () => {
    vi.setSystemTime(new Date('2026-12-02T06:59:59Z'));
    const previous = await request(app).get('/api/horoscope/today').query({ timeZone: 'America/Phoenix' }).expect(200);
    expect(previous.body.date).toBe('2026-12-01');
    vi.setSystemTime(new Date('2026-12-02T07:00:00Z'));
    const next = await request(app).get('/api/horoscope/today').query({ timeZone: 'America/Phoenix' }).expect(200);
    expect(next.body.date).toBe('2026-12-02');
  });
  it('uses UTC for older clients and invalid or repeated time zones', async () => {
    for (const query of ['', '?timeZone=not/a/zone', '?timeZone=America%2FPhoenix&timeZone=Asia%2FTokyo']) {
      const result = await request(app).get('/api/horoscope/today' + query).expect(200);
      expect(result.body.date).toBe('2026-12-02');
    }
  });
  it('continues to require an authenticated member', async () => {
    fixture.signedIn = false;
    await request(app).get('/api/horoscope/today').query({ timeZone: 'America/Phoenix' }).expect(401);
  });
  it('gives a visitor the general reading for a real sign only', async () => {
    fixture.signedIn = false;
    const leo = await request(app).get('/api/horoscope/today?timeZone=UTC&sign=Leo').expect(200);
    expect(leo.body).toEqual(generateDailyHoroscope('Leo', '2026-12-02'));
    await request(app).get('/api/horoscope/today?timeZone=UTC&sign=nonsense').expect(401);
  });
  it('keeps a member on their own reading whatever the link says', async () => {
    const mine = await request(app).get('/api/horoscope/today?timeZone=UTC&sign=Leo').expect(200);
    expect(mine.body.sign).toBe('Sagittarius');
  });
});
