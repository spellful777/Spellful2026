export type NudgeKind = 'avatar' | 'signs' | 'interests' | 'bio' | 'moon';
export interface Nudge { kind: NudgeKind; signs?: { sunSign: string; moonSign: string; risingSign?: string }; topics?: string[] }
const key = 'spellful:nudge';
export const nudgeEvent = 'spellful:nudge';

/** Ask for one profile detail at the moment it becomes useful. The card itself shows each kind once per member. */
export function queueNudge(nudge: Nudge) {
  try { sessionStorage.setItem(key, JSON.stringify(nudge)); } catch { return; }
  window.dispatchEvent(new Event(nudgeEvent));
}
export function nextNudge(viewerId: string): Nudge | null {
  try {
    const nudge = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Nudge | null;
    return nudge && !localStorage.getItem(`spellful:nudged:${viewerId}:${nudge.kind}`) ? nudge : null;
  } catch { return null; }
}
export function finishNudge(viewerId: string, kind: NudgeKind) {
  try { sessionStorage.removeItem(key); localStorage.setItem(`spellful:nudged:${viewerId}:${kind}`, '1'); } catch { /* It may show again. */ }
}

const topicsFor = { tarot: 'Tarot', chart: 'Astrology', library: 'Herbalism' } as const;
/** The third different sitting with a tool is when interests start to mean something. */
export function noteToolUse(tool: keyof typeof topicsFor) {
  try {
    const used = JSON.parse(localStorage.getItem('spellful:tools-used') ?? '[]') as string[];
    const next = [...(Array.isArray(used) ? used : []), topicsFor[tool]].slice(-12);
    localStorage.setItem('spellful:tools-used', JSON.stringify(next));
    if (next.length >= 3) queueNudge({ kind: 'interests', topics: [...new Set(next)] });
  } catch { /* Optional. */ }
}

const askedKey = (viewerId: string) => `spellful:nudged:${viewerId}:visibility`;
export function visibilityAsked(viewerId: string) { try { return !!localStorage.getItem(askedKey(viewerId)); } catch { return true; } }
export function markVisibilityAsked(viewerId: string) { try { localStorage.setItem(askedKey(viewerId), '1'); } catch { /* It may ask again. */ } }
