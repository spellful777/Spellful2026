// Keep the editor and API in sync with profile_guestbook_entries.text.
export const GUESTBOOK_LIMIT = 300;
export function maySignGuestbook(policy: unknown, inCoven: boolean) {
  return policy === 'everyone' || policy === 'members' || (policy === 'coven' && inCoven);
}
export function validGuestbookText(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim() && value.length <= GUESTBOOK_LIMIT;
}
