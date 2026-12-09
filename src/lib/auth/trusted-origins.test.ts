import { describe, expect, it } from 'vitest';
import { getTrustedAuthOrigins } from './trusted-origins';

describe('trusted authentication origins', () => {
  it('trusts exact production origins without arbitrary preview or loopback hosts', () => {
    const origins = getTrustedAuthOrigins({ NODE_ENV: 'production' });
    expect(origins).toEqual(['https://spellful.com', 'https://www.spellful.com']);
    expect(origins).not.toContain('https://unrelated.airoapp.ai');
    expect(origins).not.toContain('http://localhost:5173');
  });
  it('accepts exact configured HTTPS staging origin', () => {
    const origins = getTrustedAuthOrigins({ NODE_ENV: 'production', BETTER_AUTH_URL: 'https://staging.spellful.com', AIRO_PREVIEW: 'true' });
    expect(origins).toContain('https://staging.spellful.com');
    expect(origins).toContain('https://avh0nx8j7l.c39.airoapp.ai');
  });
  it('rejects wildcard, insecure, credentialed and path-based origins', () => {
    const origins = getTrustedAuthOrigins({ NODE_ENV: 'production', BETTER_AUTH_TRUSTED_ORIGINS: 'https://*.airoapp.ai,http://example.com,https://user:pass@example.com,https://example.com/path,http://localhost:5173' });
    expect(origins).toEqual(['https://spellful.com', 'https://www.spellful.com']);
  });
  it('allows an explicitly configured local development origin', () => {
    expect(getTrustedAuthOrigins({ NODE_ENV: 'development', BETTER_AUTH_URL: 'http://localhost:5173' })).toContain('http://localhost:5173');
  });
});
