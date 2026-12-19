import { folkloreEntries, folklorePath } from '../lib/folklore-data';
// The route registry mirrors the router, including account screens. Only these
// static destinations have public content intended for search results.
import { seoRoutes, type SeoRoute } from '../lib/seo-routes';
import { ACADEMY_TOPICS } from '../lib/academy-data';
import { dreamSymbols } from '../lib/dream-symbols';
import { TAROT_CARDS, cardToSlug } from '../lib/tarot-data';
import { ZODIAC_SIGNS } from '../lib/zodiac-data';

const publicPages = new Set([
  '/', '/about', '/astronomical-accuracy', '/astrology', '/astrology/aspects',
  '/astrology/celestial-time-machine', '/astrology/cosmic-connections', '/astrology/houses',
  '/astrology/planets', '/birth-chart', '/calendar', '/circles',
  '/community', '/community/announcements', '/community/suggestions', '/compatibility',
  '/creators', '/explore', '/herbs', '/learn', '/moon-calendar', '/moon-ritual',
  '/moon/phases', '/numerology', '/organizations', '/plus', '/resources', '/runes',
  '/shadow-work', '/spells', '/tarot', '/witchtok', '/folklore',
  '/seo-guides',
]);

const sitemapCandidates: SeoRoute[] = [
  ...seoRoutes.filter(route => publicPages.has(route.path)),
  ...seoRoutes.filter(route => route.path.startsWith('/seo-guides/'))
    .map(route => ({ ...route, path: route.path.replace(/\/$/, '') + '/' })),
  ...folkloreEntries.map(entry => ({ path: folklorePath(entry.slug) })),
  { path: '/dream-symbols' },
  { path: '/seo-guides' },
  ...dreamSymbols.map(symbol => ({ path: '/dream-symbols/' + symbol.slug })),
  ...ACADEMY_TOPICS.map(topic => ({ path: '/learn/' + topic.slug })),
  { path: '/learn/tarot/first-reading' },
  ...TAROT_CARDS.map(card => ({ path: '/tarot/cards/' + cardToSlug(card.name) })),
  ...ZODIAC_SIGNS.map(sign => ({ path: '/astrology/' + sign.slug })),
];

/** The sitemap is the allowlist of verified, evergreen public reference paths. */
export const publicSitemapRoutes: SeoRoute[] = [...new Map(
  sitemapCandidates.map(route => [route.path, route] as const),
).values()];
const publicIndexPaths = new Set(publicSitemapRoutes.map(route => normalizePath(route.path)));
function normalizePath(pathname: string): string {
  return pathname.toLowerCase().replace(/\/+$/, '') || '/';
}

export function isUtilityPage(pathname: string): boolean {
  const path = normalizePath(pathname);
  // Public legal notices remain discoverable without being promoted in the sitemap.
  if (path === '/privacy' || path === '/terms') return false;
  // Other routes are deliberately excluded (profiles, community posts, shared
  // readings, signed-in screens, client-only spell details and moon event pages).
  // This is an indexing policy, not authorization.
  return !publicIndexPaths.has(path);
}

/** Dynamic reference routes with known data should not return soft 404s. */
export function isUnknownPublicReference(pathname: string): boolean {
  const path = normalizePath(pathname);
  return /^\/(?:tarot\/cards|astrology|dream-symbols|folklore|seo-guides|learn)\/[^/]+$/.test(path) &&
    !publicIndexPaths.has(path) &&
    !['/astrology/live-sky'].includes(path);
}
