/** The old Account "everyone" option promised a request for first contact.
 * Only an explicit "open" selection in the unified settings opts out of that gate. */
export const accountMessageOptions = ['open', 'requests', 'coven', 'nobody', 'everyone'];
export const inboxMessageOptions = ['everyone', 'requests', 'connections', 'nobody'] as const;
export type InboxPermission = typeof inboxMessageOptions[number];

export function accountPermission(perm: string) {
  if (perm === 'everyone') return 'open';
  if (perm === 'connections') return 'coven';
  return perm === 'requests' ? 'requests' : 'nobody';
}

export function inboxPermission(account: string | null, inbox?: string | null): InboxPermission {
  const accountRank = account === 'open' ? 0
    : account === 'everyone' || account === 'requests' ? 1
      : account === 'coven' || account == null ? 2 : 3;
  const inboxRank = inbox == null ? 0 : inboxMessageOptions.indexOf(inbox as InboxPermission);
  return inboxMessageOptions[Math.max(accountRank, inboxRank === -1 ? 3 : inboxRank)];
}

export function contactPolicy(perm: InboxPermission, connected: boolean) {
  if (perm === 'nobody' || (perm === 'connections' && !connected)) return 'deny';
  return perm === 'requests' && !connected ? 'request' : 'allow';
}
