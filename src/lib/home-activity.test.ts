import { describe, expect, it } from 'vitest';
import { generateDailyHoroscope } from './horoscope-engine';
import { horoscopeSnapshot, parseSparkReading } from './spark-reading';
import { mobileDestination } from './mobile-navigation';

describe('Home mobile navigation', () => {
  it.each([
    ['/command-center', '', 'Profile'], ['/community/new', '?kind=spark', 'Create'],
    ['/community', '?view=friends', 'Home'], ['/community', '', 'Home'], ['/circles', '', 'Coven'],
    ['/', '', 'Home'], ['/', '?feed=following', 'Home'], ['/', '?feed=explore', 'Home'],
    ['/explore', '', 'Discover'], ['/community', '?view=groups', 'Coven'],
    ['/explore/topics/astrology', '', 'Discover'], ['/spells/candle-ritual', '', 'Discover'],
    ['/community/discover', '', 'Discover'], ['/community/post/17', '', 'Coven'],
    ['/community', '?view=coven&tab=requests', 'Coven'], ['/messages', '', 'Coven'],
    ['/dream-journal', '', 'Profile'], ['/grimoire', '?sparks=favorite', 'Profile'],
    ['/account/profile', '', 'Profile'], ['/u/member', '?tab=about', 'Profile'],
    ['/login', '?redirect=%2Fcommunity%3Fview%3Dcoven', 'Coven'],
    ['/login', '?redirect=%2F%3Ffeed%3Dfollowing', 'Home'],
  ])('uses the parent destination for %s %s', (path, search, tab) => expect(mobileDestination(path, search)).toBe(tab));
});

describe('shared horoscope', () => {
  it('keeps the four approved fields and survives a change to the daily forecast', () => {
    const yesterday = generateDailyHoroscope('Cancer', '2026-11-25');
    const extra = { ...yesterday, birthDate: '1990-06-25', birthTime: '14:02', birthPlace: 'Private place' };
    const snapshot = horoscopeSnapshot(extra);
    expect(Object.keys(snapshot).sort()).toEqual(['body', 'date', 'headline', 'sign', 'type']);
    expect(parseSparkReading(extra)).toBeNull();
    expect(parseSparkReading({ ...snapshot, planetNote: yesterday.planetNote })).toBeNull();
    const tomorrow = generateDailyHoroscope('Cancer', '2026-11-26');
    expect(parseSparkReading(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot);
    expect(snapshot).not.toEqual(horoscopeSnapshot(tomorrow));
  });
});
