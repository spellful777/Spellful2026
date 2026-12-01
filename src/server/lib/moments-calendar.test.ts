// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getMoonEventsForYear, getOccasionsForDate, isBirthdayToday } from './moments-calendar';
import { gatewayFailure } from './email-failure';

describe('year-round Moments calendar', () => {
  it.each([2027, 2028])('includes both moon phases each month in %i', year => {
    const events = getMoonEventsForYear(year, 'America/Phoenix');
    for (let month = 1; month <= 12; month++) {
      const types = events.filter(e => Number(e.date.slice(5, 7)) === month).map(e => e.type);
      expect(types).toEqual(expect.arrayContaining(['new_moon', 'full_moon']));
    }
  });
  it('assigns a phase to the local date and keeps deterministic event keys', () => {
    const utc = getMoonEventsForYear(2027, 'UTC');
    const local = getMoonEventsForYear(2027, 'America/Phoenix');
    const shifted = local.find(e => !utc.some(other => other.type === e.type && other.date === e.date))!;
    expect(getOccasionsForDate(shifted.date, 'America/Phoenix').moonEvents).toContainEqual(shifted);
    expect(getOccasionsForDate(shifted.date, 'UTC').moonEvents).not.toContainEqual(shifted);
  });
  it('recognizes a leap-day birthday once each year for both saved date formats', () => {
    for (const birthday of ['02-29', '1992-02-29']) {
      expect(isBirthdayToday(birthday, '2027-02-28')).toBe(true);
      expect(isBirthdayToday(birthday, '2028-02-28')).toBe(false);
      expect(isBirthdayToday(birthday, '2028-02-29')).toBe(true);
    }
  });
  it('retries a rejected message and preserves uncertain handoffs for review', () => {
    expect(gatewayFailure(new Error('email send failed: fixture rejection')).status).toBe('failed');
    expect(gatewayFailure(new Error('email gateway unreachable: timed out')).status).toBe('unconfirmed');
    expect(gatewayFailure(new Error('email send succeeded but gateway returned no messageId')).status).toBe('unconfirmed');
  });
});
