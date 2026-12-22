import { describe, expect, it } from 'vitest';
import { createShakeDetector, swipeMonth } from './ritual-motion';
import { dailyTarotId } from './daily-tarot';

describe('motion controls', () => {
  const right = { x: 16, y: 0, z: 0 };
  const left = { x: -16, y: 0, z: 0 };

  it('ignores incomplete samples, gravity, isolated bumps and delayed reversals', () => {
    const detect = createShakeDetector();
    expect(detect(null, 0)).toBe(false);
    expect(detect({ x: null, y: 12, z: 0 }, 10)).toBe(false);
    expect(detect({ x: 0, y: 0, z: 9.81 }, 100)).toBe(false);
    expect(detect(right, 200)).toBe(false);
    expect(detect(right, 300)).toBe(false);
    expect(detect(left, 900)).toBe(false);
  });

  it('fires once for opposed impulses, even when shaking continues', () => {
    const detect = createShakeDetector();
    expect(detect(right, 0)).toBe(false);
    expect(detect(left, 30)).toBe(false);
    expect(detect(left, 140)).toBe(true);
    expect(detect(right, 240)).toBe(false);
    expect(detect(left, 350)).toBe(false);
  });

  it('turns one month per horizontal swipe and ignores taps, vertical or slow travel', () => {
    expect(swipeMonth(-90, 8, 170)).toBe(1);
    expect(swipeMonth(80, -12, 180)).toBe(-1);
    expect(swipeMonth(3, 4, 100)).toBe(0);
    expect(swipeMonth(75, -95, 300)).toBe(0);
    expect(swipeMonth(88, 3, 1100)).toBe(0);
  });
});

describe('daily widget card', () => {
  it('uses the local day and agrees with the widget across the year boundary', () => {
    expect(dailyTarotId(new Date(2026, 0, 1))).toBe(72);
    expect(dailyTarotId(new Date(2026, 11, 31, 23, 59))).toBe(20);
    expect(dailyTarotId(new Date(2027, 0, 1))).toBe(37);
  });

  it('features all 78 cards before repeating, including over daylight saving changes', () => {
    const deck = Array.from({ length: 78 }, (_, i) => dailyTarotId(new Date(2026, 1, 1 + i)));
    expect(new Set(deck).size).toBe(78);
    expect(Math.min(...deck)).toBe(0);
    expect(Math.max(...deck)).toBe(77);
  });
});
