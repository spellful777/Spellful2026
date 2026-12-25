import { describe, expect, it } from 'vitest';
import { compass, moonEquatorial, moonLatitude, moonSign, moonView } from './moon-sky';

const PHOENIX = { lat: 33.448, lon: -112.074 };
const SYDNEY = { lat: -33.868, lon: 151.207 };

describe('moon in one person\'s sky', () => {
  it('matches the worked example in Meeus chapter 47', () => {
    const date = new Date('1992-04-12T00:00:00Z');
    expect(Math.abs(moonLatitude(date) + 3.229)).toBeLessThan(0.1);
    const { ra, dec } = moonEquatorial(date);
    expect(Math.abs(ra - 134.688)).toBeLessThan(0.2);
    expect(Math.abs(dec - 13.768)).toBeLessThan(0.2);
    expect(moonSign(date)).toBe('Leo');
  });

  it('finds tonight\'s moonrise when the moon is down', () => {
    const view = moonView(new Date('2026-12-25T20:10:00Z'), PHOENIX);
    expect(view.up).toBe(false);
    const hour = (view.rises!.getTime() - Date.parse('2026-12-25T07:00:00Z')) / 3_600_000;
    expect(hour).toBeGreaterThan(18);
    expect(hour).toBeLessThan(21);
  });

  it('leans left as it rises, right as it sets, and turns over in the southern hemisphere', () => {
    const rise = moonView(new Date('2026-12-25T20:10:00Z'), PHOENIX).rises!.getTime();
    const rising = moonView(new Date(rise + 1_800_000), PHOENIX);
    const setting = moonView(new Date(rise + 13 * 3_600_000), PHOENIX);
    expect(rising.up && setting.up).toBe(true);
    expect(compass(rising.azimuth)).toMatch(/east/);
    expect(compass(setting.azimuth)).toMatch(/west/);
    expect(rising.tilt).toBeGreaterThan(20);
    expect(setting.tilt).toBeLessThan(-20);
    const south = moonView(new Date('2026-12-25T15:00:00Z'), SYDNEY);
    expect(south.up).toBe(true);
    expect(Math.abs(south.tilt)).toBeGreaterThan(120);
  });
});
