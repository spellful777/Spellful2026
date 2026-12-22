/** Legacy Account "everyone" required first-contact requests. Only a deliberate
 * "open" selection disables that gate. A Coven connection and a pair of follows
 * are distinct relationships, not nested levels of the same permission. */
export const accountMessageOptions = ['open', 'requests', 'mutuals', 'coven', 'nobody', 'everyone'];
export const inboxMessageOptions = ['everyone', 'requests', 'mutuals', 'connections', 'nobody'] as const;
export type InboxPermission = typeof inboxMessageOptions[number];

export function accountPermission(perm: string) {
  if (perm === 'everyone') return 'open';
  if (perm === 'connections') return 'coven';
  if (perm === 'mutuals') return 'mutuals';
  return perm === 'requests' ? 'requests' : 'nobody';
}

export function inboxPermission(account: string | null, inbox?: string | null): InboxPermission {
  const member = account ?? 'coven';
  const pref = inbox ?? 'everyone';
  if (!accountMessageOptions.includes(member) || !inboxMessageOptions.includes(pref as InboxPermission)
    || member === 'nobody' || pref === 'nobody') return 'nobody';
  const coven = member === 'coven' || pref === 'connections';
  const mutual = member === 'mutuals' || pref === 'mutuals';
  const requests = member === 'everyone' || member === 'requests' || pref === 'requests';
  // Inconsistent legacy or interrupted writes must not widen either audience.
  // A fresh selection saves the same audience to both representations atomically.
  if (mutual && (coven || requests)) return 'nobody';
  if (mutual) return 'mutuals';
  if (coven) return 'connections';
  return requests ? 'requests' : 'everyone';
}

export function contactPolicy(perm: InboxPermission, connected: boolean, mutual = false) {
  if (perm === 'nobody' || (perm === 'connections' && !connected) || (perm === 'mutuals' && !mutual)) return 'deny';
  return perm === 'requests' && !connected ? 'request' : 'allow';
}
