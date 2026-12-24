import { embeddedZodiacIcon } from '@/lib/embedded-zodiac-icon';
import { bigThreeHeading, type BigThree, type ZodiacSign } from '@/lib/big-three-share';
import { cardText, covers, drawCard, loadCardFonts, postCardSize, wrapText, xml } from './post-card.js';

export type SharedCard = { cardId: string; reversed?: boolean; displayOrder?: number };

const { width, height } = postCardSize;
const art = import.meta.glob<string>('../assets/tarot-cards/*.jpg', { query: '?inline', import: 'default' });
const cardName = (id: string) => id.split('-').map(word => /^(of|the)$/.test(word) ? word : word[0].toUpperCase() + word.slice(1)).join(' ')
  .replace(/^the/, 'The');

const frame = (content: string) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}">
<defs><radialGradient id="glow" cx="90%" cy="0%" r="90%"><stop offset="0" stop-color="#4B2F6B"/><stop offset="1" stop-color="#0D0A1A"/></radialGradient></defs>
<rect width="100%" height="100%" fill="url(#glow)"/>
<rect x="24" y="24" width="1152" height="582" rx="28" fill="none" stroke="#C9A646" stroke-opacity=".55" stroke-width="2"/>
${content}</svg>`;

const cache = new Map<string, Buffer>();
async function remember(key: string, draw: () => Promise<Buffer>) {
  const known = cache.get(key);
  if (known) return known;
  const png = await draw();
  if (cache.size >= 60) cache.delete(cache.keys().next().value!);
  cache.set(key, png);
  return png;
}

/** The database driver may hand back a JSON column already parsed. */
export function savedCards<T extends SharedCard>(value: unknown): T[] {
  try {
    const cards = typeof value === 'string' ? JSON.parse(value) as unknown : value;
    return Array.isArray(cards) ? (cards as T[]).filter(card => typeof card?.cardId === 'string') : [];
  } catch { return []; }
}

/** Null when none of the cards has artwork. */
export async function renderTarotCard(title: string, saved: SharedCard[]): Promise<Buffer | null> {
  const cards = [...saved].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
    .filter(card => art[`../assets/tarot-cards/${card.cardId}.jpg`]);
  if (!cards.length) return null;
  return remember(JSON.stringify(['tarot', title, cards.map(card => [card.cardId, !!card.reversed])]), async () => {
    const { serif, sans, logo } = await loadCardFonts();
    const shown = cards.slice(0, 5);
    const images = await Promise.all(shown.map(card => art[`../assets/tarot-cards/${card.cardId}.jpg`]()));
    const words = cardText(title);
    const heading = words && covers(serif.font, words) ? words : 'My Tarot Reading';
    const fit = (text: string, font: typeof sans.font, size: number, room: number) => {
      const [line, more] = wrapText(text, part => font.getAdvanceWidth(part, size) <= room);
      return more ? line + '…' : line;
    };
    const w = 197, h = 340, gap = 20, top = 128;
    const start = (width - shown.length * w - (shown.length - 1) * gap) / 2;
    const names = shown.map(card => cardName(card.cardId) + (card.reversed ? ' reversed' : '')).join(' · ');
    const more = cards.length - shown.length;
    return drawCard(frame(`<text x="600" y="98" text-anchor="middle" font-family="${serif.family}" font-weight="600" font-size="54" fill="#FFFFFF">${xml(fit(heading, serif.font, 54, 1000))}</text>
${shown.map((card, index) => {
      const x = start + index * (w + gap);
      return `<image x="${x}" y="${top}" width="${w}" height="${h}" xlink:href="${images[index]}"${card.reversed ? ` transform="rotate(180 ${x + w / 2} ${top + h / 2})"` : ''}/>
<rect x="${x}" y="${top}" width="${w}" height="${h}" rx="4" fill="none" stroke="#C9A646" stroke-width="2"/>`;
    }).join('')}
<g font-family="${sans.family}" font-weight="600"><text x="80" y="526" font-size="24" fill="#FFFFFF">${xml(fit((more ? `+${more} more · ` : '') + names, sans.font, 24, 800))}</text>
<text x="80" y="566" font-size="24" fill="#D9B95B">Pull your own cards on Spellful</text></g>
<image x="936" y="484" width="184" height="100" xlink:href="${logo}"/>`));
  });
}

const signColors: Record<ZodiacSign, string> = {
  Aries: '#E8734A', Taurus: '#7DB87D', Gemini: '#F5D76E', Cancer: '#A8C8E8', Leo: '#E8A84A', Virgo: '#9DB87D',
  Libra: '#D4A8D4', Scorpio: '#D07A9E', Sagittarius: '#E87A4A', Capricorn: '#A9BC98', Aquarius: '#7DB8D4', Pisces: '#9B8BD4',
};

export function renderBigThree(signs: BigThree): Promise<Buffer> {
  return remember(JSON.stringify(['big-three', signs.sun, signs.moon, signs.rising ?? null]), async () => {
    const { serif, sans, logo } = await loadCardFonts();
    const entries: [string, ZodiacSign][] = [['Sun', signs.sun], ['Moon', signs.moon]];
    if (signs.rising) entries.push(['Rising', signs.rising]);
    const start = (width - entries.length * 360 + 40) / 2;
    const panels = entries.map(([label, sign], index) => {
      const x = start + index * 360, center = x + 160;
      return `<rect x="${x}" y="140" width="320" height="320" rx="20" fill="#1A1530" stroke="${signColors[sign]}" stroke-opacity=".7" stroke-width="2"/>
<image x="${center - 64}" y="164" width="128" height="128" xlink:href="${embeddedZodiacIcon(sign)}"/>
<text x="${center}" y="345" font-family="${sans.family}" font-size="26" fill="#C8BFE8">${label}</text>
<text x="${center}" y="412" font-family="${serif.family}" font-size="58" fill="${signColors[sign]}">${sign}</text>`;
    }).join('');
    return drawCard(frame(`<g font-weight="600" text-anchor="middle"><text x="600" y="104" font-family="${serif.family}" font-size="62" fill="#FFFFFF">My ${bigThreeHeading(signs)}</text>
${panels}</g>
<text x="80" y="546" font-family="${sans.family}" font-weight="600" font-size="28" fill="#D9B95B">Cast your free birth chart on Spellful</text>
<image x="936" y="484" width="184" height="100" xlink:href="${logo}"/>`));
  });
}

export function renderHoroscopeCard(sign: ZodiacSign): Promise<Buffer> {
  return remember('horoscope ' + sign, async () => {
    const { serif, sans, logo } = await loadCardFonts();
    return drawCard(frame(`<image x="110" y="150" width="300" height="300" xlink:href="${embeddedZodiacIcon(sign)}"/>
<g font-weight="600"><text x="480" y="225" font-family="${sans.family}" font-size="32" fill="#C8BFE8">Daily horoscope</text>
<text x="476" y="350" font-family="${serif.family}" font-size="128" fill="${signColors[sign]}">${sign}</text>
<text x="480" y="420" font-family="${sans.family}" font-size="32" fill="#FFFFFF">See what today holds</text>
<text x="80" y="546" font-family="${sans.family}" font-size="28" fill="#D9B95B">Read your sign free on Spellful</text></g>
<image x="936" y="484" width="184" height="100" xlink:href="${logo}"/>`));
  });
}

export function renderProfileCard(name: string, username: string): Promise<Buffer> {
  return remember(JSON.stringify(['profile', name, username]), async () => {
    const { serif, sans, logo } = await loadCardFonts();
    const words = cardText(name);
    const shown = words && covers(serif.font, words) ? words : username;
    const size = [128, 104, 84, 68].find(value => serif.font.getAdvanceWidth(shown, value) <= 1000) ?? 68;
    const [line, more] = wrapText(shown, part => serif.font.getAdvanceWidth(part, size) <= 1000);
    return drawCard(frame(`<g font-weight="600"><text x="80" y="170" font-family="${sans.family}" font-size="32" fill="#C8BFE8">Meet</text>
<text x="76" y="300" font-family="${serif.family}" font-size="${size}" fill="#FFFFFF">${xml(more ? line + '…' : line)}</text>
<text x="80" y="368" font-family="${sans.family}" font-size="34" fill="#D9B95B">@${xml(username)}</text>
<text x="80" y="546" font-family="${sans.family}" font-size="28" fill="#FFFFFF">Follow along on Spellful, free for every witch</text></g>
<image x="936" y="484" width="184" height="100" xlink:href="${logo}"/>`));
  });
}
