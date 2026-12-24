import { createHash } from 'node:crypto';
import type { Font } from 'opentype.js';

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
export const postCardVersion = (card: PostCard) =>
  createHash('sha256').update(JSON.stringify([1, card.text, card.name, card.handle])).digest('hex').slice(0, 12);

export const xml = (value: string) => value.replace(/[&<>"]/g, char => `&#${char.charCodeAt(0)};`);
const bytes = (dataUrl: string) => Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');

async function loadRenderer() {
  const [{ initWasm, Resvg }, opentype, wasm, serif, sans, logo] = await Promise.all([
    import('@resvg/resvg-wasm'), import('opentype.js'),
    import('@resvg/resvg-wasm/index_bg.wasm?url&inline'),
    import('../assets/post-card/CormorantGaramond_600SemiBold.ttf?url&inline'),
    import('../assets/post-card/NotoSans_600SemiBold.ttf?url&inline'),
    import('../assets/post-card/logo.png?url&inline'),
  ]);
  await initWasm(bytes(wasm.default));
  const parse = opentype.parse ?? opentype.default.parse;
  const face = (family: string, file: string) => {
    const buffer = new Uint8Array(bytes(file));
    return { family, buffer, font: parse(buffer.buffer) };
  };
  return { Resvg, logo: logo.default, serif: face('Cormorant Garamond', serif.default), sans: face('Noto Sans', sans.default) };
}
let renderer: ReturnType<typeof loadRenderer> | undefined;
export function loadCardFonts() {
  // A failed load may be temporary, so do not remember it.
  return renderer ??= loadRenderer().catch(error => { renderer = undefined; throw error; });
}

/** PNG because Facebook and most networks refuse SVG previews. */
export async function drawCard(svg: string): Promise<Buffer> {
  const { Resvg, serif, sans } = await loadCardFonts();
  const image = new Resvg(svg, { font: { fontBuffers: [serif.buffer, sans.buffer], loadSystemFonts: false, defaultFontFamily: sans.family } });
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
export async function renderPostCard(card: PostCard): Promise<Buffer | null> {
  const key = postCardVersion(card);
  const known = cache.get(key);
  if (known) return known;
  const { logo, serif, sans } = await loadCardFonts();
  const text = cardText(card.text);
  const face = [serif, sans].find(({ font }) => covers(font, text));
  if (!text || !face) return null;

  const { size, lines } = layout(text, face.font);
  const step = size * lineHeight;
  const first = textBox.top + (textBox.height - lines.length * step) / 2 + size * .84;
  const name = cardText(card.name);
  const byline = [covers(sans.font, name) ? name : '', card.handle].filter(Boolean).join('  ');
  const author = wrapText(byline, line => sans.font.getAdvanceWidth(line, 30) <= 700)[0] ?? '';
  const { width, height } = postCardSize;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}">
<defs><radialGradient id="glow" cx="90%" cy="0%" r="90%"><stop offset="0" stop-color="#4B2F6B"/><stop offset="1" stop-color="#0D0A1A"/></radialGradient></defs>
<rect width="100%" height="100%" fill="url(#glow)"/>
<rect x="24" y="24" width="1152" height="582" rx="28" fill="none" stroke="#C9A646" stroke-opacity=".55" stroke-width="2"/>
<g font-family="${face.family}" font-weight="600" font-size="${size}" fill="#FFFFFF">${lines.map((line, index) =>
    `<text x="${left}" y="${(first + index * step).toFixed(1)}">${xml(line)}</text>`).join('')}</g>
<path d="M${left} 436h${textWidth}" stroke="#C9A646" stroke-opacity=".35" stroke-width="2"/>
<g font-family="Noto Sans" font-weight="600"><text x="${left}" y="502" font-size="30" fill="#FFFFFF">${xml(author)}</text>
<text x="${left}" y="548" font-size="26" fill="#D9B95B">Join the conversation on Spellful</text></g>
<image x="912" y="456" width="208" height="113" xlink:href="${logo}"/></svg>`;
  const png = await drawCard(svg);
  if (cache.size >= cacheLimit) cache.delete(cache.keys().next().value!);
  cache.set(key, png);
  return png;
}
