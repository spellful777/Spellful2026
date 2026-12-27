import { expect, it } from 'vitest';
import { zodiacSigns } from './big-three-share';
import { bigThreeLine, BIG_THREE_LINES, planetMeaning, type ChartPlanet } from './placement-meanings';

const planets: ChartPlanet[] = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];

it('never repeats a Sun, Moon or Rising line, even when all three share a sign', () => {
  const lines = (['sun', 'moon', 'rising'] as const).flatMap(place => zodiacSigns.map(sign => bigThreeLine(place, sign).toLowerCase()));
  expect(new Set(lines).size).toBe(36);
});

it('never speaks in the first person', () => {
  for (const signs of Object.values(BIG_THREE_LINES)) for (const lines of Object.values(signs))
    expect(lines.join(' ')).not.toMatch(/\b(?:I|me|my|mine|myself)\b/i);
});

it('keeps every line short enough for the shared video', () => {
  for (const signs of Object.values(BIG_THREE_LINES)) for (const lines of Object.values(signs)) for (const line of lines)
    expect(line.length).toBeLessThanOrEqual(26);
});

it('gives each planet its own reading in every sign', () => {
  const readings = planets.flatMap(planet => zodiacSigns.map(sign => planetMeaning(planet, sign)));
  expect(readings.every(Boolean)).toBe(true);
  expect(new Set(readings).size).toBe(120);
});
