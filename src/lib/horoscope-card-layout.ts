/**
 * Text rules for the 1080×1920 horoscope share card. Pure, so it can be tested without a canvas.
 * Units are a 360×640 grid; the canvas is drawn at three times that size.
 */
export const CARD_SCALE = 3;
export const CARD_BOTTOM = 542;

export type CardFace = 'hook' | 'text' | 'item' | 'itemItalic';
/** Width of `text` set in `face` at one unit of size. */
export type Measure = (text: string, face: CardFace) => number;

export interface CardLayout {
  hook: { size: number; lines: string[]; leading: number };
  reading: { size: number; lines: string[]; leading: number };
  items: { size: number; leading: number; gap: number; do: string[][]; dont: string[][] };
  /** Extra space shared between the sections when the text is short. */
  air: number;
  /** Bottom edge of the text, never past CARD_BOTTOM. */
  bottom: number;
}

const HOOK_TOP = 285;

function greedy(text: string, width: number, size: number, face: CardFace, measure: Measure): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next, face) * size > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Wraps in the fewest lines, then evens them out. Null when a single word is too wide. */
export function wrapBalanced(text: string, width: number, size: number, face: CardFace, measure: Measure): string[] | null {
  const fits = (lines: string[], limit: number) => lines.every(line => measure(line, face) * size <= limit);
  let best = greedy(text, width, size, face, measure);
  if (!fits(best, width)) return null;
  const count = best.length;
  for (let narrower = width - 4; narrower > width * 0.5; narrower -= 4) {
    const lines = greedy(text, narrower, size, face, measure);
    if (lines.length > count || !fits(lines, narrower)) break;
    best = lines;
  }
  return best;
}

const CONTINUES = /^(It|That|This|They|Those|These|But|And|Not|Just|Or|Because|Which|So|Then|Neither|Both|Instead)\b/;

/** Openings of the reading that end on a full sentence, longest first; clean breaks before awkward ones. */
export function readingExcerpts(body: string, maxChars = 165): string[] {
  const text = body.replace(/\s+/g, ' ').trim();
  const sentences = text.match(/[^.!?]+[.!?]+["”’]?\s*/g) ?? [text];
  const all = sentences.map((_, index) => ({
    text: sentences.slice(0, index + 1).join('').trim(),
    clean: index === sentences.length - 1 || !CONTINUES.test(sentences[index + 1].trim()),
  })).reverse();
  const short = all.filter(option => option.text.length <= maxChars);
  return [...short.filter(o => o.clean), ...short.filter(o => !o.clean), ...all.filter(o => o.text.length > maxChars).reverse()]
    .map(option => option.text);
}

/** Largest arrangement that fits. Shrinks a little first, then shortens the reading, then the lists. */
export function layoutHoroscopeCard(
  { headline, body, dos, donts }: { headline: string; body: string; dos: string[]; donts: string[] },
  measure: Measure,
): CardLayout | null {
  let hook: CardLayout['hook'] | null = null;
  for (let size = 32; size >= 21 && !hook; size -= 0.5) {
    const lines = wrapBalanced(headline.trim(), 274, size, 'hook', measure);
    if (lines && (lines.length === 1 ? size >= 26 : lines.length === 2 && size <= 28)) hook = { size, lines, leading: size * 0.98 };
  }
  if (!hook) return null;
  const readingTop = HOOK_TOP + (hook.lines.length - 1) * hook.leading + 27;

  for (const count of [3, 2, 1]) {
    for (const excerpt of readingExcerpts(body)) {
      for (let scale = 1; scale >= 0.8; scale -= 0.02) {
        const size = 21 * scale;
        const lines = wrapBalanced(excerpt, 274, size, 'text', measure);
        if (!lines || lines.length > 5) continue;
        const itemSize = 17.8 * Math.max(scale, 0.86);
        const wrapAll = (list: string[], width: number, face: CardFace) => {
          const wrapped = list.slice(0, count).map(item => wrapBalanced(item, width, itemSize, face, measure));
          return wrapped.every((item): item is string[] => item !== null && item.length <= 2) ? wrapped : null;
        };
        const left = wrapAll(dos, 130, 'item');
        const right = wrapAll(donts, 124, 'itemItalic');
        if (!left || !right) continue;
        const leading = itemSize * 1.02;
        const gap = itemSize * 0.4;
        const height = (list: string[][]) => list.reduce((sum, item) => sum + item.length * leading, 0) + Math.max(0, list.length - 1) * gap;
        const readingLeading = size * 1.13;
        const base = readingTop + (lines.length - 1) * readingLeading + 15 + 21 + 21
          + Math.max(height(left), height(right)) - leading;
        const spare = CARD_BOTTOM - base;
        if (spare < 0) continue;
        const air = Math.min(spare / 4, 9);
        return {
          hook, air, bottom: base + 4 * air,
          reading: { size, lines, leading: readingLeading },
          items: { size: itemSize, leading, gap, do: left, dont: right },
        };
      }
    }
  }
  return null;
}
