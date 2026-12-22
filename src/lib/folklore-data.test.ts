import { describe, expect, it } from 'vitest';
import { dailyFolklore, folkloreCategories, folkloreEntries, folklorePath, folkloreSearch } from './folklore-data';

describe('public folklore library', () => {
  it('has unique, URL-safe entries with sources in all eight categories', () => {
    expect(folkloreCategories).toHaveLength(8);
    expect(folkloreEntries.length).toBeGreaterThanOrEqual(11);
    expect(new Set(folkloreEntries.map(entry => entry.slug)).size).toBe(folkloreEntries.length);
    for (const entry of folkloreEntries) {
      expect(entry.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(entry.sourceUrl).toMatch(/^https:\/\//);
      expect(entry.summary.length).toBeGreaterThan(100);
      expect(folklorePath(entry.slug)).toBe('/folklore/' + entry.slug);
      expect(folkloreSearch(entry.title)).toContain(entry);
    }
  });
  it('filters by search and category without changing the catalog', () => {
    expect(folkloreSearch('  TAROT ')).toContainEqual(expect.objectContaining({ slug: 'tarot-history' }));
    expect(folkloreSearch('rowan', 'Nature & Animal Folklore')).toHaveLength(1);
    expect(folkloreSearch('zzzz-not-a-story')).toEqual([]);
    expect(folkloreSearch('')).toHaveLength(folkloreEntries.length);
  });
  it('rotates daily in UTC', () => {
    const date = new Date('2026-12-01T00:00:00Z');
    expect(dailyFolklore(date)).toEqual(dailyFolklore(new Date('2026-12-01T23:59:59Z')));
    expect(dailyFolklore(date)).not.toEqual(dailyFolklore(new Date('2026-12-02T00:00:00Z')));
  });
});
