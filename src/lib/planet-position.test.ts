import { describe, expect, it } from 'vitest';
import { calculateChart } from './astro-calculator';
import { getUpcomingEvents } from './astro-feed';

describe('birth chart positions', () => {
  // Published natal chart: Albert Einstein, Ulm, 14 March 1879, 11:30 local mean time (UTC+0:40).
  const chart = calculateChart(1879, 3, 14, 11, 30, 48.4, 9.98, 40 / 60);
  it.each([
    ['sun', 'Pisces', 23], ['moon', 'Sagittarius', 14], ['mercury', 'Aries', 3], ['venus', 'Aries', 16], ['mars', 'Capricorn', 26],
    ['jupiter', 'Aquarius', 27], ['saturn', 'Aries', 4], ['uranus', 'Virgo', 1], ['neptune', 'Taurus', 7], ['pluto', 'Taurus', 24],
  ] as const)('places %s in %s', (key, sign, degree) => {
    expect(chart[key].sign).toBe(sign);
    expect(Math.abs(chart[key].degree - degree)).toBeLessThanOrEqual(1);
  });

  it('keeps Mercury and Venus as close to the Sun as they appear from Earth', () => {
    for (let i = 0; i < 400; i++) {
      const day = new Date(Date.UTC(1950, 0, 1) + i * 73 * 86_400_000);
      const c = calculateChart(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), 12, 0, 0, 0, 0);
      const apart = (lon: number) => Math.abs(((lon - c.sun.longitude + 540) % 360) - 180);
      expect(apart(c.mercury.longitude)).toBeLessThan(29);
      expect(apart(c.venus.longitude)).toBeLessThan(48.5);
    }
  });

  it('uses twelve equal houses from the Ascendant, as the houses guide says', () => {
    const c = calculateChart(1994, 4, 5, 12, 0, 51.5, -0.1, 1);
    c.houses.forEach((cusp, i) => expect((cusp - c.houses[0]! + 360) % 360).toBeCloseTo(i * 30, 6));
    for (const key of ['sun', 'moon', 'mercury', 'mars', 'saturn', 'midheaven'] as const)
      expect(c[key].house).toBe(Math.floor(((c[key].longitude - c.ascendant.longitude + 360) % 360) / 30) + 1);
  });
});

it('lists the published 2026 Mercury and Venus stations', () => {
  const events = [new Date(2026, 0, 1), new Date(2026, 5, 15)].flatMap(from => getUpcomingEvents(from, 400));
  const near = (kind: string, date: string) => events.some(event => event.kind === kind &&
    Math.abs(event.date.getTime() - Date.parse(date + 'T12:00:00Z')) < 1.5 * 86_400_000);
  for (const [kind, date] of [['mercury_retro', '2026-02-26'], ['mercury_direct', '2026-03-20'], ['mercury_retro', '2026-06-29'],
    ['mercury_direct', '2026-07-23'], ['mercury_retro', '2026-10-24'], ['mercury_direct', '2026-11-13'],
    ['venus_retro', '2026-10-03'], ['venus_direct', '2026-11-14']]) expect([kind, date, near(kind!, date!)]).toEqual([kind, date, true]);
});
