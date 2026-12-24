import { createHash } from 'node:crypto';
import type { Font } from 'opentype.js';
import { activeCardLooks, cardLookVersion, cardWordings, type CardLook } from '@/lib/card-look';
import { cardStyles, type Lettering } from './card-lettering.js';

export type PostCard = { text: string; name: string; handle: string };

export const postCardSize = { width: 1200, height: 630 };
const left = 80;
const textWidth = postCardSize.width - left * 2;
const textBox = { top: 96, height: 300 };
const lineHeight = 1.16;
const sizes = [92, 80, 70, 60, 52];

// Emoji have no outline in the text fonts. Leave them out instead of drawing empty boxes.
const emoji = /[#*0-9]\uFE0F?\u20E3|[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200B-\u200D\u{E0020}-\u{E007F}]|[\uFE0E\uFE0F]/gu;
export const cardText = (value: string) => value.replace(emoji, '').replace(/[\s\p{Cc}]+/gu, ' ').trim();

// Social networks cache by address, so new wording or a new name needs a new one.
export const postCardVersion = (card: PostCard, look: CardLook = activeCardLooks.post) =>
  createHash('sha256').update(JSON.stringify([cardLookVersion(look) || 1, card.text, card.name, card.handle])).digest('hex').slice(0, 12);

export const xml = (value: string) => value.replace(/[&<>"]/g, char => `&#${char.charCodeAt(0)};`);
const bytes = (dataUrl: string) => Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');

const faces = {
  serif: { family: 'Cormorant Garamond', weight: 600, italic: false, file: () => import('../assets/post-card/CormorantGaramond_600SemiBold.ttf?url&inline') },
  serifMedium: { family: 'Cormorant Garamond', weight: 500, italic: false, file: () => import('../assets/post-card/CormorantGaramond_500Medium.ttf?url&inline') },
  serifItalic: { family: 'Cormorant Garamond', weight: 500, italic: true, file: () => import('../assets/post-card/CormorantGaramond_500MediumItalic.ttf?url&inline') },
  raleway: { family: 'Raleway', weight: 500, italic: false, file: () => import('../assets/post-card/Raleway_500Medium.ttf?url&inline') },
  pirata: { family: 'Pirata One', weight: 400, italic: false, file: () => import('../assets/post-card/PirataOne_400Regular.ttf?url&inline') },
  noto: { family: 'Noto Sans', weight: 600, italic: false, file: () => import('../assets/post-card/NotoSans_600SemiBold.ttf?url&inline') },
};
export type FaceName = keyof typeof faces;
export type Face = { family: string; weight: number; italic: boolean; buffer: Uint8Array; font: Font };

/** Loads once. A failed load may be temporary, so it is not remembered. */
function once<T>(load: () => Promise<T>) {
  let loading: Promise<T> | undefined;
  return () => loading ??= load().catch(error => { loading = undefined; throw error; });
}
const loadRenderer = once(async () => {
  const [{ initWasm, Resvg }, wasm] = await Promise.all([import('@resvg/resvg-wasm'), import('@resvg/resvg-wasm/index_bg.wasm?url&inline')]);
  await initWasm(bytes(wasm.default));
  return Resvg;
});
const loadLogo = once(async () => (await import('../assets/post-card/logo.png?url&inline')).default);
const loadFace = Object.fromEntries(Object.entries(faces).map(([name, { file, ...face }]) => [name, once(async (): Promise<Face> => {
  const [opentype, source] = await Promise.all([import('opentype.js'), file()]);
  const buffer = new Uint8Array(bytes(source.default));
  return { ...face, buffer, font: (opentype.parse ?? opentype.default.parse)(buffer.buffer) };
})])) as Record<FaceName, () => Promise<Face>>;

export const faceAttributes = ({ family, weight, italic }: Face) =>
  `font-family="${family}" font-weight="${weight}"${italic ? ' font-style="italic"' : ''}`;

/** The logo, the fonts one style needs, and helpers that letter a line in it. */
export async function loadLettering(look: CardLook) {
  const style = cardStyles[look.style];
  const names = [...new Set<FaceName>([style.title.face, style.sign.face, style.label.face, style.line.face, style.invite.face, style.words, 'noto'])];
  const [logo, ...loaded] = await Promise.all([loadLogo(), ...names.map(name => loadFace[name]())]);
  const face = (name: FaceName) => loaded[names.indexOf(name)]!;
  const shown = (text: string, { caps }: { caps?: boolean }) => caps ? text.toUpperCase() : text;
  return {
    style, wording: cardWordings[look.wording], logo, faces: loaded, face,
    width: (text: string, lettering: Omit<Lettering, 'fill'>, size: number) => {
      const px = size * (lettering.scale ?? 1), line = shown(text, lettering);
      return face(lettering.face).font.getAdvanceWidth(line, px) + Array.from(line).length * px * (lettering.spacing ?? 0);
    },
    write: (text: string, lettering: Lettering, x: number, y: number, size: number, centered = false) => {
      const px = size * (lettering.scale ?? 1), spacing = px * (lettering.spacing ?? 0);
      // Spacing also follows the last letter, so centered lines move over by half of it.
      return `<text x="${centered ? x + spacing / 2 : x}" y="${y}"${centered ? ' text-anchor="middle"' : ''} ${faceAttributes(face(lettering.face))} font-size="${+px.toFixed(1)}"${spacing ? ` letter-spacing="${spacing.toFixed(1)}"` : ''} fill="${lettering.fill}">${xml(shown(text, lettering))}</text>`;
    },
  };
}

/** PNG because Facebook and most networks refuse SVG previews. */
export async function drawCard(svg: string, fonts: Face[]): Promise<Buffer> {
  const Resvg = await loadRenderer();
  const image = new Resvg(svg, { font: { fontBuffers: fonts.map(font => font.buffer), loadSystemFonts: false, defaultFontFamily: 'Noto Sans' } });
  try {
    const rendered = image.render();
    const png = Buffer.from(rendered.asPng());
    rendered.free();
    return png;
  } finally { image.free(); }
}

export const covers = (font: Font, text: string) => Array.from(text).every(char => font.charToGlyphIndex(char) > 0);

/** Wraps at words, splitting only a word that cannot fit on a line of its own. */
export function wrapText(text: string, fits: (line: string) => boolean): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (fits(next)) { line = next; continue; }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (line && !fits(line + char)) { lines.push(line); line = ''; }
      line += char;
    }
  }
  return line ? [...lines, line] : lines;
}

function layout(text: string, font: Font) {
  for (const size of sizes) {
    const fits = (line: string) => font.getAdvanceWidth(line, size) <= textWidth;
    const lines = wrapText(text, fits);
    const limit = Math.floor(textBox.height / (size * lineHeight));
    if (lines.length <= limit) return { size, lines };
    if (size !== sizes.at(-1)) continue;
    const shown = lines.slice(0, limit);
    let last = shown[limit - 1];
    while (last && !fits(last + '…')) last = last.slice(0, -1);
    shown[limit - 1] = last.replace(/[\s,.;:–—-]+$/u, '') + '…';
    return { size, lines: shown };
  }
  throw new Error('Unreachable card size');
}

const cache = new Map<string, Buffer>();
const cacheLimit = 60;

/** Null when the text cannot be drawn. */
export async function renderPostCard(card: PostCard, look: CardLook = activeCardLooks.post): Promise<Buffer | null> {
  const key = postCardVersion(card, look);
  const known = cache.get(key);
  if (known) return known;
  const { logo, style, wording, faces, face: named, write } = await loadLettering(look);
  const noto = named('noto');
  const text = cardText(card.text);
  const face = [named(style.words), noto].find(({ font }) => covers(font, text));
  if (!text || !face) return null;

  const { size, lines } = layout(text, face.font);
  const step = size * lineHeight;
  const first = textBox.top + (textBox.height - lines.length * step) / 2 + size * .84;
  const name = cardText(card.name);
  // Noto Sans knows more alphabets, so it stands in for a name the style's own font cannot write.
  const small = [named(style.line.face), noto].find(({ font }) => covers(font, name + card.handle)) ?? noto;
  const bylineSize = 30 * (small === noto ? 1 : style.line.scale ?? 1);
  const byline = [covers(small.font, name) ? name : '', card.handle].filter(Boolean).join('  ');
  const author = wrapText(byline, line => small.font.getAdvanceWidth(line, bylineSize) <= 700)[0] ?? '';
  const { width, height } = postCardSize;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}">
<defs><radialGradient id="glow" cx="90%" cy="0%" r="90%"><stop offset="0" stop-color="#4B2F6B"/><stop offset="1" stop-color="#0D0A1A"/></radialGradient></defs>
<rect width="100%" height="100%" fill="url(#glow)"/>
<rect x="24" y="24" width="1152" height="582" rx="28" fill="none" stroke="#C9A646" stroke-opacity=".55" stroke-width="2"/>
<g ${faceAttributes(face)} font-size="${size}" fill="#FFFFFF">${lines.map((line, index) =>
    `<text x="${left}" y="${(first + index * step).toFixed(1)}">${xml(line)}</text>`).join('')}</g>
<path d="M${left} 436h${textWidth}" stroke="#C9A646" stroke-opacity=".35" stroke-width="2"/>
<text x="${left}" y="502" ${faceAttributes(small)} font-size="${bylineSize}" fill="#FFFFFF">${xml(author)}</text>
${write(wording.postInvite, style.invite, left, 548, 26)}
<image x="912" y="456" width="208" height="113" xlink:href="${logo}"/></svg>`;
  const png = await drawCard(svg, faces);
  if (cache.size >= cacheLimit) cache.delete(cache.keys().next().value!);
  cache.set(key, png);
  return png;
}
