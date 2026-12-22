import { describe, expect, it } from 'vitest';
import { connectionReading, covenChartSchema, localReadingDay, type CovenChart } from './coven-reading';
const mine: CovenChart = { kind: 'timed', Sun: 241, Mercury: 252, Venus: 270, Moon: 88 };
const theirs: CovenChart = { kind: 'timed', Sun: 19, Mercury: 350, Venus: 306, Moon: 14 };
describe('Coven chart readings', () => {
  it('distinguishes measured separation, exact angle and orb across Aries zero', () => {
    const r = connectionReading(mine, theirs, 0);
    expect(r.yours).toEqual({ body: 'Mercury', position: '12° Sagittarius' });
    expect(r.theirs).toEqual({ body: 'Moon', position: '14° Aries' });
    expect(r.aspect).toEqual({ name: 'Trine', separation: 122, ideal: 120, orb: 2 });
  });
  it('uses a sign-only reading when either chart lacks a birth time', () => {
    const r = connectionReading(mine, { kind: 'sign', sign: 'Aries' }, 4);
    expect(r.aspect).toBeNull();
    expect(r.yours.position).toBe('Sagittarius');
    expect(r.theirs.position).toBe('Aries');
  });
  it('rejects private fields, impossible coordinates, and extra precision on sign-only charts', () => {
    for (const chart of [{ ...mine, birthDate: '2000-01-01' }, { ...mine, Sun: 360 }, { ...mine, Moon: -1 },
      { kind: 'sign', sign: 'Virgo', Sun: 168 }, { kind: 'sign', sign: 'invalid' }]) {
      expect(covenChartSchema.safeParse(chart).success).toBe(false);
    }
  });
  it('rolls over on the local calendar and handles invalid IANA zones', () => {
    const date = new Date('2026-12-09T06:59:59Z');
    expect(localReadingDay(date, 'America/Phoenix').day).toBe('2026-12-08');
    expect(localReadingDay(new Date(+date + 1000), 'America/Phoenix').day).toBe('2026-12-09');
    expect(localReadingDay(date, 'bad/zone').day).toBe('2026-12-09');
  });
});
