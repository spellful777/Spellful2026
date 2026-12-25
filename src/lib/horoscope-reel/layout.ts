/**
 * Text rules for the 9:16 horoscope reel. Pure, so it can be tested without a canvas.
 * Units are a 360×640 grid; the video is drawn at three times that size.
 */
export type ReelFace = 'hook' | 'text' | 'itemItalic';
/** Width of `text` set in `face` at one unit of size. */
export type Measure = (text: string, face: ReelFace) => number;

export interface ReelLayout {
  hook: { size: number; lines: string[]; leading: number };
  reading: { size: number; lines: string[]; leading: number };
  item: { size: number; leading: number; do: string[]; dont: string[] };
  /** Extra space shared between the sections when the text is short. */
  air: number;
  /** Baseline of the last line, "Read yours at spellful.com". */
  bottom: number;
}

export const HOOK_BASELINE = 285;
/** The apps cover what is below this with the caption. */
export const REEL_BOTTOM = 536;
export const CALL_HEIGHT = 54;

function greedy(text: string, width: number, size: number, face: ReelFace, measure: Measure): string[] {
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
export function wrapBalanced(text: string, width: number, size: number, face: ReelFace, measure: Measure): string[] | null {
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

/** Whole sentences from the reading: its openings, longest first, with clean breaks before awkward ones. */
export function readingExcerpts(body: string, maxChars = 120): string[] {
  const text = body.replace(/\s+/g, ' ').trim();
  const sentences = text.match(/[^.!?]+[.!?]+["”’]?\s*/g) ?? [text];
  const all = sentences.map((_, index) => ({
    text: sentences.slice(0, index + 1).join('').trim(),
    clean: index === sentences.length - 1 || !CONTINUES.test(sentences[index + 1].trim()),
  })).reverse();
  const short = all.filter(option => option.text.length <= maxChars);
  // When even the first sentence is too long to show, a later one can stand in for it.
  const later = short.length ? [] : sentences.slice(1).map(sentence => sentence.trim()).filter(sentence => sentence.length <= maxChars && !CONTINUES.test(sentence));
  return [...short.filter(o => o.clean), ...short.filter(o => !o.clean), ...all.filter(o => o.text.length > maxChars).reverse()]
    .map(option => option.text).concat(later);
}

/** Largest arrangement that fits: one do, one don't, and as much of the reading as reads well on a phone. */
export function layoutReel(
  { headline, body, dos, donts }: { headline: string; body: string; dos: string[]; donts: string[] },
  measure: Measure,
): ReelLayout | null {
  let hook: ReelLayout['hook'] | null = null;
  for (let size = 32; size >= 21 && !hook; size -= 0.5) {
    const lines = wrapBalanced(headline.trim(), 274, size, 'hook', measure);
    if (lines && (lines.length === 1 ? size >= 26 : lines.length === 2 && size <= 28)) hook = { size, lines, leading: size * 0.98 };
  }
  if (!hook) return null;
  const readingTop = HOOK_BASELINE + (hook.lines.length - 1) * hook.leading + 27;

  for (const excerpt of readingExcerpts(body)) {
    for (let scale = 1; scale >= 0.76; scale -= 0.02) {
      const size = 21 * scale;
      const lines = wrapBalanced(excerpt, 274, size, 'text', measure);
      if (!lines || lines.length > 5) continue;
      const itemSize = 20.5 * Math.max(scale, 0.82);
      const first = (list: string[], width: number, face: ReelFace) => {
        for (const item of list) {
          const wrapped = wrapBalanced(item, width, itemSize, face, measure);
          if (wrapped && wrapped.length <= 2) return wrapped;
        }
        return null;
      };
      const left = first(dos, 132, 'text');
      const right = first(donts, 124, 'itemItalic');
      if (!left || !right) continue;
      const leading = itemSize * 1.02;
      const readingLeading = size * 1.13;
      const base = readingTop + (lines.length - 1) * readingLeading + 15 + 21 + 21
        + (Math.max(left.length, right.length) - 1) * leading + CALL_HEIGHT;
      const spare = REEL_BOTTOM - base;
      if (spare < 0) continue;
      const air = Math.min(spare / 5, 6);
      return {
        hook, air, bottom: base + 5 * air,
        reading: { size, lines, leading: readingLeading },
        item: { size: itemSize, leading, do: left, dont: right },
      };
    }
  }
  return null;
}
