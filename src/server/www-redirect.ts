import type { NextFunction, Request, Response } from 'express';

const STAY = 'spellful_www';
const YEAR = 365 * 24 * 60 * 60 * 1000;

/**
 * Send visitors and search engines from www to the one canonical address.
 *
 * Sign-in cookies and private message keys belong to the exact hostname they were made on. Moving a
 * member who uses www would sign them out and hide their message key, so a browser that has ever been
 * signed in here is remembered and left alone. Everyone else moves permanently.
 */
export function forwardWww(req: Request, res: Response, next: NextFunction) {
  if (req.hostname?.toLowerCase().replace(/\.$/, '') !== 'www.spellful.com') return next();
  if ((req.method !== 'GET' && req.method !== 'HEAD') || /^\/(?:api|\.well-known)(?:\/|$)/.test(req.path)) return next();
  const cookies = req.headers.cookie ?? '';
  if (/(?:^|;\s*)(?:__Secure-|__Host-)?better-auth\.session_token=/.test(cookies)) {
    res.cookie(STAY, '1', { maxAge: YEAR, httpOnly: true, secure: true, sameSite: 'lax' });
    return next();
  }
  if (cookies.split(/;\s*/).includes(STAY + '=1')) return next();
  res.vary('Cookie');
  // Browsers must ask again, in case this one later belongs to a member who uses www.
  res.set('Cache-Control', 'private, no-cache');
  res.redirect(301, 'https://spellful.com' + (req.originalUrl.startsWith('/') ? req.originalUrl : '/'));
}
