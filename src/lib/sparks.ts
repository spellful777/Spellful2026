export const SPARK_LIMIT = 280;

const characters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function countSparkCharacters(text: string) {
  return Array.from(characters.segment(text)).length;
}

export function sparkBodyHtml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
