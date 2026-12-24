/** Fit a page summary to what search results show, ending on a whole sentence or word. */
export function searchSummary(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const sentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  if (sentence >= 70) return cut.slice(0, sentence + 1);
  return clean.slice(0, max - 1).replace(/\s+\S*$/, '').replace(/[\s,;:—–-]+$/, '') + '…';
}
