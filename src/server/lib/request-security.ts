import type { NextFunction, Request, Response } from 'express';

type OriginEnvironment = Record<string, string | undefined>;

// Trust individual applications, never the shared hosting provider's domain.
const APPLICATION_ORIGINS = [
  'https://spellful.com',
  'https://www.spellful.com',
  'https://avh0nx8j7l.c39.airoapp.ai',
  'https://avh0nx8j7l.preview.c39.airoapp.ai',
];

function webOrigin(value: string, development: boolean): string | null {
  try {
    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.hostname.includes('*')) return null;
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (local && !development) return null;
    if (url.protocol !== 'https:' && !(development && local && url.protocol === 'http:')) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function configuredOrigins(env: OriginEnvironment): string[] {
  const development = env.NODE_ENV === 'development';
  const result = new Set(APPLICATION_ORIGINS);
  for (const value of [env.BETTER_AUTH_URL, ...(env.SPELLFUL_TRUSTED_ORIGINS ?? '').split(',')]) {
    if (!value?.trim()) continue;
    const origin = webOrigin(value.trim(), development);
    if (origin) result.add(origin);
  }
  return [...result];
}

export function isTrustedRequestOrigin(origin: string, env: OriginEnvironment = process.env): boolean {
  const normalized = webOrigin(origin, env.NODE_ENV === 'development');
  if (!normalized || normalized !== origin) return false;
  if (configuredOrigins(env).includes(normalized)) return true;
  if (env.NODE_ENV !== 'development') return false;
  return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(normalized).hostname);
}

export function getTrustedAuthOrigins(
  request?: globalThis.Request,
  env: OriginEnvironment = process.env,
): string[] {
  const origins = configuredOrigins(env);
  const origin = request?.headers.get('origin');
  if (origin && isTrustedRequestOrigin(origin, env) && !origins.includes(origin)) origins.push(origin);
  return origins;
}

function requestPath(req: Request): string {
  return (req.originalUrl || req.url || '').split('?')[0].replace(/\/+$/, '') || '/';
}

function isProviderCallback(path: string): boolean {
  // Apple's form_post callback is verified by the provider's state/nonce checks.
  return path === '/api/auth/callback/apple';
}

function isSignedWebhook(path: string): boolean {
  // The handler verifies the signed notification and transaction before writes.
  return path === '/api/plus/apple-notify';
}

export function requireTrustedApiRequest(req: Request, res: Response, next: NextFunction): void {
  const path = requestPath(req);
  if (/^\/api\/(?:account|auth|admin)(?:\/|$)/.test(path)) {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Pragma', 'no-cache');
    res.vary('Cookie');
  }
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) return next();
  if (isProviderCallback(path) || isSignedWebhook(path)) return next();

  const origin = req.get('origin');
  if (origin) {
    // Native multipart uploads retain their WebView transport. Native JSON auth
    // requests instead use CapacitorHttp with the configured HTTPS app origin.
    const nativeOrigin = origin === 'capacitor://localhost' && !path.startsWith('/api/auth/');
    if (isTrustedRequestOrigin(origin) || nativeOrigin) return next();
    res.status(403).json({ error: 'This request could not be verified. Please open Spellful and try again.' });
    return;
  }

  const site = req.get('sec-fetch-site');
  if (site === 'cross-site' || site === 'same-site') {
    res.status(403).json({ error: 'This request could not be verified. Please open Spellful and try again.' });
    return;
  }
  if (site === 'same-origin') return next();

  const referer = req.get('referer');
  if (referer) {
    try {
      if (isTrustedRequestOrigin(new URL(referer).origin)) return next();
    } catch {
      // Malformed referrers do not establish a trusted request origin.
    }
  }
  // Cookie-free API clients can make public requests without browser metadata.
  if (!req.get('cookie') && !site && !referer) return next();
  res.status(403).json({ error: 'This request could not be verified. Please open Spellful and try again.' });
}

export function requireJsonAuthRequest(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase()) || isProviderCallback(requestPath(req))) return next();
  const contentType = req.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (contentType === 'application/json') return next();
  res.status(415).json({ error: 'Please submit this request from Spellful.' });
}
