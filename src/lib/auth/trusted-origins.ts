/** Exact origin allowlist; never grant trust to a request-supplied wildcard host. */
export interface AuthOriginEnvironment {
  NODE_ENV?: string;
  BETTER_AUTH_URL?: string;
  BETTER_AUTH_TRUSTED_ORIGINS?: string;
  AIRO_PREVIEW?: string;
}

export function getTrustedAuthOrigins(env: AuthOriginEnvironment): string[] {
  const origins = new Set(['https://spellful.com', 'https://www.spellful.com']);
  const candidates = [
    env.BETTER_AUTH_URL ?? '',
    ...(env.BETTER_AUTH_TRUSTED_ORIGINS ?? '').split(','),
    ...(env.AIRO_PREVIEW === 'true' ? ['https://avh0nx8j7l.c39.airoapp.ai'] : []),
  ];
  for (const candidate of candidates) {
    const raw = candidate.trim();
    if (!raw || raw.includes('*')) continue;
    try {
      const url = new URL(raw);
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
      if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) continue;
      if (local) {
        if (env.NODE_ENV !== 'production' && ['http:', 'https:'].includes(url.protocol)) origins.add(url.origin);
      } else if (url.protocol === 'https:') {
        origins.add(url.origin);
      }
    } catch { /* Invalid configuration must not introduce trust. */ }
  }
  return [...origins];
}
