/** The name to greet a member by. Null when they never gave one; a username is not a first name. */
export function firstName(name?: string | null): string | null {
  const words = (name ?? '').replace(/\p{Cc}/gu, ' ').trim().split(/\s+/).filter(Boolean);
  // "The Moon Witch" is a title, so keep it whole rather than greeting someone as "The".
  const greeting = /^(the|a|an)$/i.test(words[0] ?? '') ? words.join(' ') : words[0];
  return greeting?.slice(0, 50) || null;
}
