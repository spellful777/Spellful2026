import { expect, it } from 'vitest';
import { cardToSlug, TAROT_CARDS } from './tarot-data';
import { defaultReadingAudience, parseSparkReading } from './spark-reading';
import { tarotFeedReading } from './tarot-feed';

it('prepares every daily card as a valid one-card preview with a Coven default', () => {
  for (const card of TAROT_CARDS) {
    const reading = tarotFeedReading('one-card', [{card, reversed: false}]);
    expect(parseSparkReading(reading)).toEqual(reading);
    expect(defaultReadingAudience(reading)).toBe('coven');
    expect(reading.cards).toEqual([{cardId: cardToSlug(card.name), displayOrder: 0, reversed: false}]);
  }
});

it('keeps card order and orientation but leaves private text out of community drafts', () => {
  const drawn = TAROT_CARDS.slice(0, 3).map((card, i) => ({
    card, reversed: i === 1, notes: 'private note', intention: 'private intention',
  }));
  const reading = tarotFeedReading('three-card', drawn);
  expect(parseSparkReading(reading)).toEqual(reading);
  expect(reading).toEqual({
    type: 'tarot', spreadType: 'three-card', includePositions: true, includeInterpretations: false,
    cards: drawn.map(({card, reversed}, displayOrder) => ({cardId: cardToSlug(card.name), reversed, displayOrder})),
  });
});
