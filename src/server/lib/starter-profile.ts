// A starter profile exposes only an already-authorized member identity.
export function profileLocator(raw: string) {
  if (raw.startsWith('~')) return { username: null, memberId: raw.slice(1) };
  const normalized = raw.toLowerCase();
  return { username: normalized === 'hexley' ? 'spellbot' : normalized, memberId: raw };
}

export function canViewStarterProfile(
  viewerId: string | null,
  access: { allowed: boolean; preview: boolean; connection?: { status: string | null } | null } | null,
) {
  if (!viewerId || !access || access.preview) return false;
  // An accepted or pending Coven connection already shows the member's name.
  return access.allowed || access.connection?.status === 'accepted' || access.connection?.status === 'pending';
}
