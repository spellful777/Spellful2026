import { natalWheelSvg } from './natal-wheel';
import { describe, expect, it } from 'vitest';
import { findTopic, topicPath } from './spark-topics';
import { parseSparkReading, readingTopic, defaultReadingAudience, horoscopeSnapshot } from './spark-reading';
import { projectTarot } from './shared-reading';

const chart = { type: 'natal', ascendant: 22, houses: Array.from({ length: 12 }, (_, index) => index * 30),
  planets: Array.from({ length: 10 }, (_, index) => index * 32) } as const;
const tarot = { type: 'tarot', spreadType: 'one-card', includePositions: true, includeInterpretations: false,
  cards: [{ cardId: 'the-fool', reversed: true, displayOrder: 0 }] } as const;

describe('Spark reading projections', () => {
  it('rejects private natal inputs and generates a wheel without metadata or raw inputs', () => {
    expect(parseSparkReading({ ...chart, birthDate: '1990-10-10', birthplace: 'Test place' })).toBeNull();
    expect(parseSparkReading({ ...chart, planets: [9000] })).toBeNull();
    const approved = parseSparkReading(chart);
    const { ascendant: _ascendant, houses: _houses, ...noTime } = chart;
    const untimed = parseSparkReading(noTime);
    expect(untimed).toEqual(noTime);
    if (untimed?.type === 'natal') expect(natalWheelSvg(untimed)).not.toMatch(/NaN|undefined/);
    expect(approved?.type).toBe('natal');
    if (approved?.type !== 'natal') throw Error('Missing natal projection');
    const svg = natalWheelSvg(approved);
    expect(svg).toMatch(/^<svg /);
    expect(svg.match(/<image /g)).toHaveLength(12);
    expect(svg).toContain('<title>Aries</title>');
    expect(svg.replace(/href="[^"]*"/g, '')).not.toMatch(/metadata|latitude|longitude|birth|date|location|<script/i);
  });

  it('uses the canonical spread, reversal and optional standard meaning, never private text', () => {
    expect(parseSparkReading({ ...tarot, notes: 'Confidential' })).toBeNull();
    expect(parseSparkReading({ ...tarot, question: 'Private question' })).toBeNull();
    expect(parseSparkReading({ ...tarot, spreadType: 'unknown' })).toBeNull();
    const spread = parseSparkReading(tarot);
    expect(spread?.type).toBe('tarot');
    if (spread?.type !== 'tarot') throw Error('Missing tarot projection');
    expect(projectTarot(spread)?.[0]).toMatchObject({ name: 'The Fool', reversed: true, interpretation: undefined });
    expect(projectTarot({ ...spread, includeInterpretations: true })?.[0].interpretation).toBeTruthy();
  });

  it('shares only selected rune and planetary results', () => {
    const daily = { type: 'runes', spread: 'daily', stones: [{ symbol: 'ᚠ', reversed: true }] };
    expect(parseSparkReading(daily)).toEqual(daily);
    expect(parseSparkReading({ ...daily, intention: 'Personal reflection' })).toBeNull();
    expect(parseSparkReading({ ...daily, spread: 'wisdom' })).toBeNull();
    const planet = { type: 'planet', planet: 'venus', sign: 'Aries' };
    expect(parseSparkReading(planet)).toEqual(planet);
    expect(parseSparkReading({ ...planet, birthTime: '01:00' })).toBeNull();
    expect(parseSparkReading({ ...planet, planet: 'unknown' })).toBeNull();
  });

  it('uses the same topic URLs for existing profile interests and Spark labels', () => {
    expect(findTopic('moon-magic')).toBe('Moon Magic');
    expect(findTopic('  astrology ')).toBe('Astrology');
    expect(topicPath('Shadow Work')).toBe('/explore/topics/shadow-work');
    expect(findTopic('Unknown')).toBeUndefined();
  });
});

it('accepts public resource cards and rejects private paths, external URLs and extra personal data', () => {
  const resource = { type:'resource', title:'A candle ritual', path:'/spells/candle-ritual' };
  expect(parseSparkReading(resource)).toEqual(resource);
  for (const path of ['/dream-journal','/grimoire?entry=42','/account','/messages','/spells/submit','//evil.test/a','https://evil.test/a','/spells/../grimoire','/spells/abc?token=private','/herbs?tab=herbs&q=Rose&secret=x']) {
    expect(parseSparkReading({...resource,path})).toBeNull();
  }
  expect(parseSparkReading({...resource,notes:'private'})).toBeNull();
  expect(parseSparkReading({...resource,path:'/herbs?tab=herbs&q=Rose+mary'})).not.toBeNull();
  expect(readingTopic(parseSparkReading(resource))).toBe('Spellwork');
  expect(defaultReadingAudience(parseSparkReading(resource))).toBe('public');
});
it('labels all supported reading types and defaults personal charts and tarot to Coven', () => {
  const forecast = horoscopeSnapshot({sign:'Sagittarius',date:'2026-12-01',headline:'A little magic',body:'Take a moment to reflect.'});
  expect(readingTopic(parseSparkReading(forecast))).toBe('Astrology');
  expect(defaultReadingAudience(parseSparkReading(forecast))).toBe('public');
  expect(defaultReadingAudience(parseSparkReading(chart))).toBe('coven');
  expect(defaultReadingAudience(parseSparkReading(tarot))).toBe('coven');
  expect(readingTopic(parseSparkReading({type:'runes',spread:'daily',stones:[{symbol:'ᚠ',reversed:false}]}))).toBe('Runes');
  expect(readingTopic(parseSparkReading({type:'numerology',label:'Expression',number:11}))).toBe('Numerology');
});
