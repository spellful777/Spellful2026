import entries from './entries.json';
import notes from './cultural-notes.json';

export interface CulturalNote {
  tradition: string;
  kind: string;
  text: string;
  sourceTitle: string;
  url: string;
}

export interface DreamSymbol {
  slug: string;
  name: string;
  category: string;
  aliases: string[];
  themes: string[];
  reflection: string;
  prompt: string;
  notes: CulturalNote[];
}

function normalize(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

const notesByName = new Map<string, CulturalNote[]>();
for (const { symbols, ...note } of notes) {
  for (const name of symbols) {
    const existing = notesByName.get(name) ?? [];
    existing.push(note);
    notesByName.set(name, existing);
  }
}

export const dreamSymbols: DreamSymbol[] = entries.map(entry => ({
  ...entry,
  slug: normalize(entry.name).replace(/ /g, '-'),
  notes: notesByName.get(entry.name) ?? [],
})).sort((a, b) => a.name.localeCompare(b.name, 'en'));

export const categories = [...new Set(dreamSymbols.map(entry => entry.category))].sort();
export const traditions = [...new Set(notes.map(note => note.tradition))].sort();
export const SOURCED = 'all-sourced';
const ignoredWords = new Set(['a', 'an', 'the', 'of', 'in', 'my', 'i', 'dream', 'dreams', 'dreaming', 'about']);
const searchIndex = dreamSymbols.map(symbol => {
  const names = [symbol.name, ...symbol.aliases].map(normalize);
  const labels = normalize([symbol.category, ...symbol.themes, ...symbol.notes.map(note => note.tradition)].join(' '));
  const body = normalize([symbol.reflection, ...symbol.notes.map(note => note.text)].join(' '));
  return { symbol, names, labels, words: (names.join(' ') + ' ' + labels + ' ' + body).split(' ') };
});

export function findSymbols(search: string, category: string, tradition: string): DreamSymbol[] {
  const words = normalize(search).split(' ').filter(word => word && !ignoredWords.has(word));
  const phrase = words.join(' ');
  const ranked: { symbol: DreamSymbol; rank: number }[] = [];
  for (const { symbol, names, labels, words: indexWords } of searchIndex) {
    if (category && symbol.category !== category) continue;
    if (tradition === SOURCED && !symbol.notes.length) continue;
    if (tradition && tradition !== SOURCED && !symbol.notes.some(note => note.tradition === tradition)) continue;
    if (!words.every(word => indexWords.some(indexWord => indexWord.startsWith(word)))) continue;

    let rank = 4;
    if (phrase) {
      if (names[0] === phrase) rank = 0;
      else if (names.includes(phrase)) rank = 1;
      else if (names.some(name => name.includes(phrase))) rank = 2;
      else if (labels.includes(phrase)) rank = 3;
    }
    ranked.push({ symbol, rank });
  }
  return ranked.sort((a, b) => a.rank - b.rank).map(match => match.symbol);
}
