import { cardToSlug, type TarotCard } from './tarot-data';
import type { SharedReading } from './shared-reading';

// Project only the cards. Private intentions, notes, and the card descriptions
// never enter a community draft. The composer can add meanings on request.
export function tarotFeedReading(
  spreadType: string,
  cards: ReadonlyArray<{ card: Pick<TarotCard, 'name'>; reversed: boolean }>,
): SharedReading {
  return {
    type: 'tarot',
    spreadType,
    includePositions: true,
    includeInterpretations: false,
    cards: cards.map(({ card, reversed }, displayOrder) => ({
      cardId: cardToSlug(card.name), reversed, displayOrder,
    })),
  };
}
