/** Guest prompts lead with joining. The signup page also signs in existing members by email code. */
export function joinPath(redirect?: string | null, from?: string) {
  const query = new URLSearchParams();
  if (from) query.set('from', from);
  if (redirect) query.set('redirect', redirect);
  const search = query.toString();
  return '/signup' + (search ? '?' + search : '');
}
