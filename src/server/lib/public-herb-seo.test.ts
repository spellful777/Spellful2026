import { expect, it, vi } from 'vitest';
vi.mock('../db/client', () => ({ db: {} }));
import rows from '../db/library/herbs.json';
import { herbSlug, type HerbEntry } from '../../lib/herb-page';
import { searchSummary } from '../../lib/search-summary';
import { herbPage } from './public-herb-seo';

const herbs = rows as unknown as HerbEntry[];

it('gives every library entry its own readable address', () => {
  const slugs = herbs.map(herb => herbSlug(herb.name));
  expect(new Set(slugs).size).toBe(herbs.length);
  expect(slugs).toEqual(expect.arrayContaining(['rosemary', 'st-johns-wort', 'dragons-blood']));
});

it('finds one entry with related ones, and nothing for an unknown or unsafe address', () => {
  const page = herbPage(herbs, 'rosemary')!;
  expect(page.herb.name).toBe('Rosemary');
  expect(page.related).toHaveLength(6);
  expect(page.related.map(herb => herb.name)).not.toContain('Rosemary');
  expect(herbPage(herbs, 'unknown-herb')).toBeNull();
  expect(herbPage(herbs, '../rosemary')).toBeNull();
});

it('shortens search summaries at a sentence or word', () => {
  expect(searchSummary('Short.')).toBe('Short.');
  const long = searchSummary('word '.repeat(80));
  expect(long.length).toBeLessThanOrEqual(158);
  expect(long).toMatch(/word…$/);
  const first = 'A first sentence that is long enough to stand alone as a summary of the page.';
  expect(searchSummary(first + ' ' + 'x'.repeat(200))).toBe(first);
});
