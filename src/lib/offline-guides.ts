// Only bundled public guide IDs can be persisted here. Never pass a Grimoire
// entry, reading, API response, account identifier or free text to storage.
export const publicGuides = [
  { id: 'spreads', title: 'Tarot spreads' },
  { id: 'major', title: 'Major Arcana' },
  { id: 'cups', title: 'Cups' },
  { id: 'wands', title: 'Wands' },
  { id: 'swords', title: 'Swords' },
  { id: 'pentacles', title: 'Pentacles' },
] as const;

export type GuideId = (typeof publicGuides)[number]['id'];
export const guideStorageKey = 'spellful:offline:public-guides:v1';

function allowedIds(value: unknown): GuideId[] {
  if (!Array.isArray(value)) return [];
  const selected = new Set<unknown>(value);
  return publicGuides.map(({ id }) => id).filter((id) => selected.has(id));
}

export function readGuideIds(): GuideId[] {
  try {
    return allowedIds(JSON.parse(localStorage.getItem(guideStorageKey) || '[]'));
  } catch {
    return [];
  }
}

export function saveGuideIds(selection: readonly GuideId[]): boolean {
  try {
    const ids = allowedIds(selection);
    if (ids.length) localStorage.setItem(guideStorageKey, JSON.stringify(ids));
    else localStorage.removeItem(guideStorageKey);
    return true;
  } catch {
    return false;
  }
}
