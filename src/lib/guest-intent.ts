/**
 * What a guest was doing when they chose to join.
 *
 * It stays on this device, expires after a day and is removed once used. localStorage is
 * deliberate: in-app browsers often reload the page while someone fetches their email code.
 */
export interface HeldTarot { kind: 'tarot'; title: string; spread: string; intention: string; cards: { id: number; reversed: boolean }[] }
export interface HeldChart {
  kind: 'chart'; unknownTime: boolean;
  form: Record<'name' | 'year' | 'month' | 'day' | 'hour' | 'minute' | 'city' | 'lat' | 'lon', string> & { zone?: string; fold?: string } & { utcOffset: number };
}
/** An answer goes to a known thread, or to the thread for a source such as a tarot card. */
export interface HeldReply { kind: 'reply'; postId?: number | null; source?: string; body: string; token: string }
export interface HeldVote { kind: 'vote'; postId: number; choice: number; label: string }
/** A finished reading, exactly as it will be saved. */
export interface GrimoireDraft { type: string; title: string; content: string; notes?: string; tags?: string; entryDate?: string; metadata?: Record<string, unknown> }
export interface HeldReading { kind: 'reading'; entry: GrimoireDraft }
export type GuestIntent = HeldReading | HeldTarot | HeldChart | HeldReply | HeldVote;

const key = (kind: GuestIntent['kind']) => 'spellful:held:' + kind;
const lifetime = 24 * 60 * 60 * 1000;

export function holdIntent(intent: GuestIntent) {
  try { localStorage.setItem(key(intent.kind), JSON.stringify({ intent, at: Date.now() })); return true; }
  catch { return false; }
}

export function peekIntent<K extends GuestIntent['kind']>(kind: K): Extract<GuestIntent, { kind: K }> | null {
  try {
    const raw = localStorage.getItem(key(kind));
    if (!raw) return null;
    const { intent, at } = JSON.parse(raw);
    const age = Date.now() - at;
    if (intent?.kind === kind && age >= 0 && age < lifetime) return intent;
    localStorage.removeItem(key(kind));
  } catch { /* Unreadable storage means nothing was held. */ }
  return null;
}

export function dropIntent(kind: GuestIntent['kind']) {
  try { localStorage.removeItem(key(kind)); } catch { /* It will expire. */ }
}
