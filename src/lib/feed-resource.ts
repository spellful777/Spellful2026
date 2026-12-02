import { z } from 'zod';
import type { SPARK_TOPICS } from './spark-topics';
type Topic = typeof SPARK_TOPICS[number];
const slug = '[a-z0-9]+(?:-[a-z0-9]+)*';
const staticRoutes: Record<string, Topic> = {
  '/tarot':'Tarot', '/runes':'Runes', '/horoscope':'Astrology', '/birth-chart':'Astrology',
  '/compatibility':'Astrology', '/astrology':'Astrology', '/astrology/planets':'Astrology',
  '/astrology/houses':'Astrology', '/astrology/aspects':'Astrology', '/astrology/cosmic-connections':'Astrology',
  '/astrology/live-sky':'Astrology', '/moon-calendar':'Moon Magic', '/moon-ritual':'Moon Magic',
  '/moon/phases':'Moon Magic', '/calendar':'Moon Magic', '/numerology':'Numerology',
  '/spells':'Spellwork', '/herbs':'Herbalism', '/folklore':'Wicca', '/dream-symbols':'Dream Work',
  '/resources':'Divination', '/learn':'Divination', '/shadow-work':'Shadow Work',
};
// Only explicitly allowed reference pages; no private account or journal links.
export function resourceTopic(path: string): Topic | undefined {
  if (!path.startsWith('/') || path.startsWith('//') || path.length > 400 || /[\\\u0000-\u0020\u007f]/u.test(path)) return;
  let url: URL;
  try { url = new URL(path, 'https://spellful.com'); } catch { return; }
  if (url.origin !== 'https://spellful.com' || url.pathname + url.search + url.hash !== path) return;
  const {pathname, searchParams, hash} = url;
  if (pathname === '/herbs' && url.search && !hash) {
    const keys = [...searchParams.keys()];
    const query = searchParams.get('q');
    const tab = searchParams.get('tab');
    if (keys.length !== 2 || keys.some(key => key !== 'q' && key !== 'tab') ||
        !query || query.length > 100 || /[\u0000-\u001f\u007f]/u.test(query) || (tab !== 'herbs' && tab !== 'candles')) return;
    return tab === 'candles' ? 'Candle Magic' : 'Herbalism';
  }
  if (url.search) return;
  if (hash) {
    if (pathname === '/resources' && /^#(?:tarot-suits|tarot-spreads|numerology|angel-numbers|spread-[a-z0-9-]+)$/.test(hash)) {
      return /^#(?:numerology|angel-numbers)$/.test(hash) ? 'Numerology' : 'Tarot';
    }
    return;
  }
  if (Object.hasOwn(staticRoutes, pathname)) return staticRoutes[pathname];
  if (pathname === '/spells/submit') return;
  const dynamic: [RegExp, Topic][] = [
    [new RegExp('^/spells/' + slug + '$'), 'Spellwork'],
    [new RegExp('^/folklore/' + slug + '$'), 'Wicca'],
    [new RegExp('^/dream-symbols/' + slug + '$'), 'Dream Work'],
    [new RegExp('^/tarot/cards/' + slug + '$'), 'Tarot'],
    [/^\/astrology\/(aries|taurus|gemini|cancer|leo|virgo|libra|scorpio|sagittarius|capricorn|aquarius|pisces)$/, 'Astrology'],
    [new RegExp('^/learn/' + slug + '(?:/' + slug + ')?$'), 'Divination'],
    [new RegExp('^/seo-guides/' + slug + '$'), 'Divination'],
  ];
  return dynamic.find(([pattern])=>pattern.test(pathname))?.[1];
}
export const feedResourceSchema = z.object({
  type: z.literal('resource'),
  path: z.string().max(400).refine(path => !!resourceTopic(path), 'Choose a public Spellful resource'),
  title: z.string().trim().min(1).max(160).refine(title => !/[\u0000-\u001f\u007f]/u.test(title)),
}).strict();
export type FeedResource = z.infer<typeof feedResourceSchema>;
