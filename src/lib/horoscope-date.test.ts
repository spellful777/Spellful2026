import { describe, expect, it } from 'vitest';
import { deviceHoroscopeRequest, formatHoroscopeDate, horoscopeDate } from './horoscope-date';

describe('local horoscope calendar day', () => {
  it.each([
    ['2026-12-02T00:03:00Z', 'America/Phoenix', '2026-12-01'],
    ['2026-12-02T06:59:59Z', 'America/Phoenix', '2026-12-01'],
    ['2026-12-02T07:00:00Z', 'America/Phoenix', '2026-12-02'],
    ['2026-07-01T06:59:59Z', 'America/Phoenix', '2026-06-30'],
    ['2026-07-01T07:00:00Z', 'America/Phoenix', '2026-07-01'],
    ['2026-07-01T04:00:00Z', 'America/New_York', '2026-07-01'],
    ['2026-12-01T05:00:00Z', 'America/New_York', '2026-12-01'],
    ['2026-12-01T15:00:00Z', 'Asia/Tokyo', '2026-12-02'],
    ['2026-12-01T18:30:00Z', 'Asia/Kolkata', '2026-12-02'],
    ['2026-12-31T11:00:00Z', 'Pacific/Auckland', '2027-01-01'],
    ['2026-12-02T00:01:00Z', 'Pacific/Honolulu', '2026-12-01'],
  ])('uses the correct day for %s in %s', (instant, zone, expected) => {
    expect(horoscopeDate(new Date(instant), zone)).toBe(expected);
  });
  it('safely falls back to UTC for invalid or missing zones', () => {
    for (const zone of [undefined, null, 'invalid/zone', ['America/Phoenix'], 'x'.repeat(101)]) {
      expect(horoscopeDate(new Date('2026-12-02T00:00:00Z'), zone)).toBe('2026-12-02');
    }
  });
  it('sends the device zone and formats the returned date without shifting it', () => {
    const request = deviceHoroscopeRequest(new Date('2026-12-02T00:03:00Z'));
    expect(new URL(request.url, 'https://spellful.com').searchParams.get('timeZone')).toBe(request.timeZone);
    expect(request.date).toBe(horoscopeDate(new Date('2026-12-02T00:03:00Z'), request.timeZone));
    expect(formatHoroscopeDate('2026-12-01')).toBe('Tuesday, December 1');
  });
});
