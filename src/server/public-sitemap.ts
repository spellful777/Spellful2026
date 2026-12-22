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
]);

const utilityPaths = new Set(seoRoutes.map(route => route.path)
  .filter(path => !publicPages.has(path) && !path.startsWith('/seo-guides/')));

export function isUtilityPage(pathname: string) {
  const path = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return utilityPaths.has(path) || /^\/(?:account|admin|messages|community\/notifications)(?:\/|$)/.test(path);
}

export const publicSitemapRoutes: SeoRoute[] = [
  ...seoRoutes.filter(route => publicPages.has(route.path)),
  ...seoRoutes.filter(route => route.path.startsWith('/seo-guides/'))
    .map(route => ({ ...route, path: route.path.replace(/\/$/, '') + '/' })),
  ...folkloreEntries.map(entry => ({ path: folklorePath(entry.slug) })),
  { path: '/dream-symbols' },
  ...dreamSymbols.map(symbol => ({ path: '/dream-symbols/' + symbol.slug })),
  ...ACADEMY_TOPICS.map(topic => ({ path: '/learn/' + topic.slug })),
  { path: '/learn/tarot/first-reading' },
  ...TAROT_CARDS.map(card => ({ path: '/tarot/cards/' + cardToSlug(card.name) })),
  ...ZODIAC_SIGNS.map(sign => ({ path: '/astrology/' + sign.slug })),
];
