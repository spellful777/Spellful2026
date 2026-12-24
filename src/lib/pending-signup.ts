/** Remembers an emailed code request while someone leaves the app to read it. Matches the code's 10-minute life. */
export interface PendingSignup { email: string; redirect: string | null; from: string | null; sentAt: number }
const key = 'spellful:pending-signup';
const life = 10 * 60 * 1000;
export function savePendingSignup(pending: Omit<PendingSignup, 'sentAt'>) {
  try { localStorage.setItem(key, JSON.stringify({ ...pending, sentAt: Date.now() })); } catch { /* The open page still works. */ }
}
export function pendingSignup(): PendingSignup | null {
  try {
    const pending = JSON.parse(localStorage.getItem(key) ?? 'null') as PendingSignup | null;
    const age = Date.now() - (pending?.sentAt ?? 0);
    if (pending?.email && age >= 0 && age < life) return pending;
    localStorage.removeItem(key);
  } catch { /* Nothing to restore. */ }
  return null;
}
export function clearPendingSignup() { try { localStorage.removeItem(key); } catch { /* It expires. */ } }
