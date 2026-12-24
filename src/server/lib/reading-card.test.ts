// @vitest-environment node
import { existsSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { bigThreeLink, parseBigThree } from '@/lib/big-three-share';
import { TAROT_CARDS, cardToSlug } from '@/lib/tarot-data';
import { horoscopeLink, parseSign } from '@/lib/horoscope-share';
import { renderBigThree, renderHoroscopeCard, renderProfileCard, renderTarotCard, savedCards } from './reading-card';

function check(png: Buffer | null, name: string) {
  expect(png?.subarray(1, 4).toString()).toBe('PNG');
  expect([png?.readUInt32BE(16), png?.readUInt32BE(20)]).toEqual([1200, 630]);
  if (process.env.CARD_PREVIEW_DIR) writeFileSync(`${process.env.CARD_PREVIEW_DIR}/${name}.png`, png!);
}
it('has artwork for every card in the deck', () => {
  expect(TAROT_CARDS.filter(card => !existsSync(`src/server/assets/tarot-cards/${cardToSlug(card.name)}.jpg`)).map(card => card.name)).toEqual([]);
});
it('draws a tarot reading as a PNG', async () => {
  const cards = ['the-fool', 'ace-of-cups', 'ten-of-pentacles'].map((cardId, displayOrder) => ({ cardId, displayOrder, reversed: displayOrder === 1 }));
  check(await renderTarotCard('My Past, Present & Future Tarot Reading', cards), 'tarot3');
  check(await renderTarotCard('満月', [...cards, ...cards, ...cards, ...cards].slice(0, 10)), 'tarot10');
  check(await renderTarotCard('My Daily Card', cards.slice(0, 1)), 'tarot1');
});
it('declines a reading without known cards', async () => {
  expect(await renderTarotCard('Hello', [{ cardId: '../../secret' }])).toBeNull();
});
it('reads saved cards whether or not the driver parsed them', () => {
  const cards = [{ cardId: 'the-fool' }];
  expect(savedCards(cards)).toEqual(cards);
  expect(savedCards(JSON.stringify(cards))).toEqual(cards);
  expect([savedCards('{'), savedCards(null), savedCards({})]).toEqual([[], [], []]);
});
it('draws a big three and accepts only real signs', async () => {
  const signs = parseBigThree(key => ({ sun: 'leo', moon: ' Sagittarius ', rising: 'Capricorn' } as Record<string, string>)[key])!;
  expect(signs).toEqual({ sun: 'Leo', moon: 'Sagittarius', rising: 'Capricorn' });
  expect(bigThreeLink(signs)).toBe('https://spellful.com/birth-chart?sun=Leo&moon=Sagittarius&rising=Capricorn');
  check(await renderBigThree(signs), 'big3');
  const noTime = parseBigThree(key => ({ sun: 'Leo', moon: 'Pisces' } as Record<string, string>)[key])!;
  expect(bigThreeLink(noTime)).toBe('https://spellful.com/birth-chart?sun=Leo&moon=Pisces');
  check(await renderBigThree(noTime), 'big2');
  expect(parseBigThree(key => key === 'rising' ? 'nonsense' : 'Leo')).toBeNull();
  expect(parseBigThree(key => key === 'moon' ? '<svg>' : 'Leo')).toBeNull();
  expect(parseBigThree(key => key === 'moon' ? ['Leo'] : 'Leo')).toBeNull();
});
it('draws a horoscope card and accepts only real signs', async () => {
  for (const sign of ['Leo', 'Sagittarius'] as const) check(await renderHoroscopeCard(sign), 'horoscope-' + sign);
  expect(['leo', ' Aries ', '<svg>', ['Leo'], null].map(parseSign)).toEqual(['Leo', 'Aries', null, null, null]);
  expect(horoscopeLink('Leo')).toBe('https://spellful.com/horoscope?sign=Leo');
});
it('draws a profile card for short, long and unsupported names', async () => {
  check(await renderProfileCard('Lydia', 'witchygoth90'), 'profile-short');
  check(await renderProfileCard('Seraphina Nightshade of the Whispering Willows & Co', 'seraphina_nightshade'), 'profile-long');
  check(await renderProfileCard('満月', 'mangetsu'), 'profile-other');
});
