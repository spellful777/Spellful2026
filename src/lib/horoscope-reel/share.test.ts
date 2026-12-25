import { describe, expect, it } from 'vitest';
import { bigThreeReel, horoscopeReel } from './share';
import { generateDailyHoroscope } from '../horoscope-engine';

describe('reel links', () => {
  it('puts only signs in the Big Three link', () => {
    const { link } = bigThreeReel({ sun: 'Sagittarius', moon: 'Cancer', rising: 'Libra' });
    expect(link).toBe('https://spellful.com/birth-chart?sun=Sagittarius&moon=Cancer&rising=Libra');
  });

  it('makes a new video when the signs or the day change', () => {
    const today = horoscopeReel(generateDailyHoroscope('Leo', '2026-12-25'));
    expect(today.link).toBe('https://spellful.com/horoscope?sign=Leo');
    expect(horoscopeReel(generateDailyHoroscope('Leo', '2026-12-26')).key).not.toBe(today.key);
    expect(bigThreeReel({ sun: 'Leo', moon: 'Aries' }).key).not.toBe(bigThreeReel({ sun: 'Leo', moon: 'Aries', rising: 'Leo' }).key);
  });
});
