// @vitest-environment node
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { bigThreeImage } from '@/lib/big-three-share';
import { horoscopeImage } from '@/lib/horoscope-share';
import { cardWordings, withCardLook, type CardLook, type CardStyleName, type CardWordingName } from '@/lib/card-look';
import { cardStyles } from './card-lettering';
import { loadLettering, postCardVersion, renderPostCard } from './post-card';
import { renderBigThree, renderHoroscopeCard, renderTarotCard } from './reading-card';

const styles = Object.keys(cardStyles) as CardStyleName[], wordings = Object.keys(cardWordings) as CardWordingName[];
const post = { text: 'The new moon is a quiet place to begin again.', name: 'Luna', handle: '@luna' };

it('keeps shared addresses for the original look and changes them for any other', () => {
  const url = 'https://spellful.com/a?sign=Leo';
  expect(withCardLook(url, { style: 'classic', wording: 'current' })).toBe(url);
  expect(withCardLook(url, { style: 'site', wording: 'magic' })).toBe(url + '&v=site-magic');
  expect(withCardLook('https://spellful.com/a', { style: 'site', wording: 'magic' })).toBe('https://spellful.com/a?v=site-magic');
  const versions = styles.flatMap(style => wordings.map(wording => postCardVersion(post, { style, wording })));
  expect(new Set(versions).size).toBe(versions.length);
});
it('gives birth charts the engraved look and other cards the site look, at new addresses', async () => {
  const signs = { sun: 'Leo', moon: 'Pisces' } as const;
  expect(bigThreeImage(signs)).toBe('https://spellful.com/api/birth-chart/og-image?sun=Leo&moon=Pisces&v=engraved-current');
  expect(horoscopeImage('Leo')).toBe('https://spellful.com/api/horoscope/og-image?sign=Leo&v=site-current');
  expect((await renderHoroscopeCard('Leo')).equals(await renderHoroscopeCard('Leo', { style: 'site', wording: 'current' }))).toBe(true);
  expect(postCardVersion(post)).toBe(postCardVersion(post, { style: 'site', wording: 'current' }));
  expect((await renderBigThree(signs)).equals(await renderBigThree(signs, { style: 'engraved', wording: 'current' }))).toBe(true);
});
it('fits every wording beside the logo in every style', async () => {
  for (const style of styles) for (const wording of wordings) {
    const { width, wording: words, style: look } = await loadLettering({ style, wording });
    for (const [text, size] of [[words.bigThreeInvite, 28], [words.horoscopeInvite, 28], [words.tarotInvite, 24], [words.postInvite, 26]] as const)
      expect(width(text, look.invite, size), `${style} ${text}`).toBeLessThan(820);
    for (const heading of ['Big Three', 'Sun and Moon']) expect(width(words.bigThree(heading), look.title, 62)).toBeLessThan(1000);
    expect(width('Sagittarius', look.sign, 58)).toBeLessThan(300);
    expect(width('Sagittarius', look.sign, 128)).toBeLessThan(680);
  }
});
it('draws every card in every style', async () => {
  const cards = ['the-high-priestess', 'the-moon', 'ace-of-cups'].map((cardId, displayOrder) => ({ cardId, displayOrder }));
  // CARD_PREVIEW_DIR saves every wording too, to compare them by eye.
  const dir = process.env.CARD_PREVIEW_DIR;
  const looks: CardLook[] = styles.flatMap(style => (dir ? wordings : ['current' as const]).map(wording => ({ style, wording })));
  for (const look of looks) {
    const drawn = {
      chart: await renderBigThree({ sun: 'Sagittarius', moon: 'Sagittarius', rising: 'Pisces' }, look),
      horoscope: await renderHoroscopeCard('Sagittarius', look),
      tarot: await renderTarotCard('My Past, Present & Future', cards, look), post: await renderPostCard(post, look),
    };
    for (const [kind, png] of Object.entries(drawn)) {
      expect(png?.subarray(1, 4).toString()).toBe('PNG');
      if (dir) writeFileSync(`${dir}/${kind}-${look.style}-${look.wording}.png`, png!);
    }
  }
}, 60_000);
