import { folkloreEntries, folklorePath } from '../lib/folklore-data';
// The route registry mirrors the router, including account screens. Only these
// static destinations have public content intended for search results.
import { seoRoutes, type SeoRoute } from '../lib/seo-routes';
import { ACADEMY_TOPICS } from '../lib/academy-data';
import { dreamSymbols } from '../lib/dream-symbols';
import { TAROT_CARDS, cardToSlug } from '../lib/tarot-data';
import { ZODIAC_SIGNS } from '../lib/zodiac-data';
import { generateFullMoonMoments } from '../lib/moon-phase-engine';

const publicPages = new Set([
  '/', '/about', '/astronomical-accuracy', '/astrology', '/astrology/aspects',
  '/astrology/celestial-time-machine', '/astrology/cosmic-connections', '/astrology/houses',
  '/astrology/planets', '/birth-chart', '/calendar', '/circles',
  '/community', '/community/announcements', '/community/suggestions', '/compatibility',
  '/creators', '/explore', '/herbs', '/horoscope', '/learn', '/moon-calendar', '/moon-ritual',
  '/moon/phases', '/numerology', '/organizations', '/plus', '/resources', '/runes',
  '/shadow-work', '/spells', '/tarot', '/witchtok', '/folklore', '/seo-guides',
]);

/** Monthly full-moon pages are based on actual calculated moments, not empty keyword pages. */
const monthNames = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const year = new Date().getUTCFullYear();
const fullMoonPages = [...new Set(generateFullMoonMoments(year, year + 1).map(event =>
  '/moon/full-moon/' + event.year + '/' + monthNames[event.month - 1]
))].map(path => ({path}));

export const publicSitemapRoutes: SeoRoute[] = [
  ...fullMoonPages,
  ...seoRoutes.filter(route => publicPages.has(route.path)).map(route => route.path === '/' ? {...route, images: ['/assets/media/welcome-altar.webp']} : route),
  ...seoRoutes.filter(route => route.path.startsWith('/seo-guides/'))
    .map(route => ({ ...route, path: route.path.replace(/\/$/, '') + '/' })),
  ...folkloreEntries.map(entry => ({ path: folklorePath(entry.slug) })),
  { path: '/dream-symbols' },
  ...dreamSymbols.map(symbol => ({ path: '/dream-symbols/' + symbol.slug })),
  ...ACADEMY_TOPICS.map(topic => ({ path: '/learn/' + topic.slug })),
  ...ACADEMY_TOPICS.flatMap(topic => topic.lessons.map(lesson => ({ path: '/learn/' + topic.slug + '/' + lesson.slug }))),
  { path: '/learn/tarot/first-reading' },
  ...TAROT_CARDS.map(card => ({ path: '/tarot/cards/' + cardToSlug(card.name), ...(card.image?.startsWith('/airo-assets/images/tarot/') ? {images: [card.image]} : {}) })),
  ...ZODIAC_SIGNS.map(sign => ({ path: '/astrology/' + sign.slug })),
  ...ZODIAC_SIGNS.map(sign => ({ path: '/horoscope/' + sign.slug, changefreq: 'daily' as const })),
];

const publicPaths = new Set(publicSitemapRoutes.map(route => route.path.replace(/\/+$/, '') || '/'));

export function isUtilityPage(pathname: string) {
  const path = pathname.replace(/\/+$/, '') || '/';
  // Database-backed spell and herb details are indexable ONLY after their route loader
  // confirms an approved record. All private, unknown and user-generated URLs
  // default to noindex, including account subpaths not in the route registry.
  return path === '/spells/submit' || (!publicPaths.has(path) && !/^\/(?:spells|herbs)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path));
}

export function isUtilityRequest(pathname: string, search: string) {
  if (isUtilityPage(pathname)) return true;
  const params = new URLSearchParams(search);
  // Marketing campaign parameters can consolidate to the canonical public page.
  // Member/feed controls and internal search results are not separate landing pages.
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/' || path === '/community') {
    if (['compose', 'feed', 'view', 'filter', 'tab', 'fromActivity'].some(key => params.has(key))) return true;
  }
  return ['q', 'search', 'airoShareToken'].some(key => params.has(key));
}
