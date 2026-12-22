import { afterEach, expect, it, vi } from 'vitest';
import { type GuideId, guideStorageKey, readGuideIds, saveGuideIds } from './offline-guides';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(guideStorageKey);
});

it('starts off and persists only the explicit public guide allowlist', () => {
  expect(readGuideIds()).toEqual([]);
  expect(localStorage.getItem(guideStorageKey)).toBeNull();
  const untrusted = ['major', 'major', 'entry', 'post', { content: 'private words' }] as unknown as GuideId[];
  expect(saveGuideIds(untrusted)).toBe(true);
  expect(localStorage.getItem(guideStorageKey)).toBe('["major"]');
  expect(readGuideIds()).toEqual(['major']);
});

it('ignores corrupt or unknown selections and clears the key on opt-out', () => {
  localStorage.setItem(guideStorageKey, '{');
  expect(readGuideIds()).toEqual([]);
  localStorage.setItem(guideStorageKey, '["cups", "unknown", "cups", 42]');
  expect(readGuideIds()).toEqual(['cups']);
  expect(saveGuideIds([])).toBe(true);
  expect(localStorage.getItem(guideStorageKey)).toBeNull();
});

it('reports blocked changes instead of claiming they were saved', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  expect(saveGuideIds(['spreads'])).toBe(false);
  expect(readGuideIds()).toEqual([]);
});
