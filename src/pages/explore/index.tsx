import { dailyFolklore, folkloreEntries, folklorePath } from '@/lib/folklore-data';
import ExploreSocial from '@/components/ExploreSocial';
import { useSession } from '@/lib/auth/auth-client';
/**
 * /explore — Unified Explore landing page.
 * Search first, then categories, recently visited, favorites, recommended topics.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { motion } from 'motion/react';
import {
  Search, Star, Moon, Sparkles, Leaf, GraduationCap,
  Globe, BookOpen, Scroll, Heart, CalendarDays, Layers, Eclipse,
  ChevronRight, ChevronDown, X,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import exploreCompass from '@/assets/explore-compass.webp';

// ─── Category data ────────────────────────────────────────────────────────────

interface ExploreItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  desc: string;
  tags?: string[];
}

interface ExploreCategory {
  id: string;
  label: string;
  color: string;
  items: ExploreItem[];
}

const CATEGORIES: ExploreCategory[] = [
  {
    id: 'divination',
    label: 'Divination',
    color: 'hsl(var(--primary))',
    items: [
      { label: 'Tarot', href: '/tarot', icon: <Star className="w-5 h-5" />, desc: '78-card readings & spreads', tags: ['tarot', 'cards', 'reading', 'spread'] },
      { label: 'Runes', href: '/runes', icon: <Layers className="w-5 h-5" />, desc: 'Elder Futhark readings', tags: ['runes', 'elder futhark', 'divination'] },
      { label: 'Numerology', href: '/numerology', icon: <Scroll className="w-5 h-5" />, desc: 'Life path & destiny numbers', tags: ['numerology', 'numbers', 'life path'] },
    ],
  },
  {
    id: 'moon',
    label: 'Moon & Sky',
    color: 'hsl(var(--accent))',
    items: [
      { label: 'Moon Rituals', href: '/moon-ritual', icon: <Moon className="w-5 h-5" />, desc: '48 rituals across 8 phases', tags: ['moon', 'ritual', 'lunar', 'phase'] },
      { label: 'Moon Calendar', href: '/moon-calendar', icon: <CalendarDays className="w-5 h-5" />, desc: 'Lunar phases & timing', tags: ['moon', 'calendar', 'lunar', 'phase'] },
      { label: 'Astrology', href: '/astrology', icon: <Star className="w-5 h-5" />, desc: 'Planets, houses & aspects', tags: ['astrology', 'planets', 'zodiac', 'houses'] },
      { label: 'Birth Chart', href: '/birth-chart', icon: <Globe className="w-5 h-5" />, desc: 'Natal wheel & synastry', tags: ['birth chart', 'natal', 'synastry', 'astrology'] },
      { label: 'Horoscope', href: '/horoscope', icon: <Star className="w-5 h-5" />, desc: 'Daily cosmic guidance', tags: ['horoscope', 'daily', 'zodiac'] },
    ],
  },
  {
    id: 'spellcraft',
    label: 'Spellcraft',
    color: 'hsl(var(--primary))',
    items: [
      { label: 'Spell Library', href: '/spells', icon: <Sparkles className="w-5 h-5" />, desc: 'Curated spells by intention', tags: ['spells', 'magic', 'ritual', 'intention'] },
      { label: 'Herbs & Crystals', href: '/herbs', icon: <Leaf className="w-5 h-5" />, desc: 'Magical correspondences', tags: ['herbs', 'crystals', 'correspondences', 'plants'] },
    ],
  },
  {
    id: 'inner',
    label: 'Inner Work',
    color: 'hsl(var(--secondary))',
    items: [
      { label: 'Dream Symbol Library', href: '/dream-symbols', icon: <BookOpen className="w-5 h-5" />, desc: 'Dream meanings across cultures', tags: ['dream', 'symbol', 'dictionary', 'sleep', 'interpretation', 'animals', 'death'] },
      { label: 'Dream Journal', href: '/dream-journal', icon: <BookOpen className="w-5 h-5" />, desc: 'Encrypted dream records', tags: ['dream', 'journal', 'sleep', 'subconscious'] },
      { label: 'Compatibility', href: '/compatibility', icon: <Heart className="w-5 h-5" />, desc: 'Synastry & connections', tags: ['compatibility', 'synastry', 'relationships'] },
      { label: 'Shadow Work', href: '/shadow-work', icon: <Eclipse className="w-5 h-5" />, desc: 'Guided self-reflection', tags: ['inner work', 'journal', 'growth', 'boundaries', 'reflection', 'self-compassion'] },
    ],
  },
  {
    id: 'learn',
    label: 'Learn',
    color: 'hsl(var(--accent))',
    items: [
      { label: 'Spellful Academy', href: '/learn', icon: <GraduationCap className="w-5 h-5" />, desc: '25 free guided lessons', tags: ['learn', 'academy', 'lessons', 'beginner'] },
      { label: 'Folklore Library', href: '/folklore', icon: <BookOpen className="w-5 h-5" />, desc: 'Mythology, folk magic & seasonal traditions', tags: ['folklore', 'witchcraft', 'mythology', 'deities', 'folk magic', 'history', 'witchtok'] },
      { label: 'Resources', href: '/resources', icon: <BookOpen className="w-5 h-5" />, desc: 'Guides, spreads & references', tags: ['resources', 'guides', 'reference'] },
    ],
  },
];

const ALL_ITEMS: ExploreItem[] = CATEGORIES.flatMap((c) => c.items);

const RECENT_KEY = 'spellful_explore_recent';
const MAX_RECENT = 5;

function getRecent(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}

function addRecent(key: string, href: string) {
  try {
    const prev = getRecent(key).filter((h) => h !== href);
    localStorage.setItem(key, JSON.stringify([href, ...prev].slice(0, MAX_RECENT)));
  } catch { /* ignore */ }
}

// ─── Search results ───────────────────────────────────────────────────────────

function SearchResults({ query, onNavigate }: { query: string; onNavigate: (href: string) => void }) {
  const q = query.toLowerCase().trim();
  const folkloreItems: ExploreItem[] = folkloreEntries.map(entry => ({ label: entry.title, href: folklorePath(entry.slug), icon: <BookOpen className="w-5 h-5" />, desc: entry.culture + ' · ' + entry.category, tags: [...entry.tags, entry.category.toLowerCase(), entry.culture.toLowerCase()] }));
  const results = [...ALL_ITEMS, ...folkloreItems].filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.desc.toLowerCase().includes(q) ||
      item.tags?.some((t) => t.includes(q)),
  );

  if (results.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-base mb-2" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
          No results for "{query}"
        </p>
        <p className="text-sm" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
          Try searching for tarot, moon, herbs, spells, or astrology.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs uppercase tracking-widest mb-1" style={{ color: 'hsl(var(--primary))', fontFamily: 'var(--font-sans)' }}>
        {results.length} result{results.length !== 1 ? 's' : ''}
      </p>
      {results.map((item) => (
        <motion.div
          key={item.href}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
        >
          <Link
            to={item.href}
            onClick={() => onNavigate(item.href)}
            className="flex items-center gap-3 px-4 py-3 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
          >
            <span
              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: 'hsl(var(--primary) / 0.12)', color: 'hsl(var(--primary))' }}
            >
              {item.icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
                {item.label}
              </p>
              <p className="text-xs truncate" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
                {item.desc}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'hsl(var(--muted-foreground))' }} />
          </Link>
        </motion.div>
      ))}
    </div>
  );
}

// ─── Category section ─────────────────────────────────────────────────────────

function CategorySection({ category, onNavigate }: { category: ExploreCategory; onNavigate: (href: string) => void }) {
  return (
    <details className="explore-directory-group">
      <summary>{category.label}<ChevronDown size={17} aria-hidden="true"/></summary>
      <div className="explore-directory-grid grid grid-cols-1 gap-2">
        {category.items.map((item, i) => (
          <motion.div
            key={item.href}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.18, delay: i * 0.04 }}
          >
            <Link
              to={item.href}
              onClick={() => onNavigate(item.href)}
              className="explore-tool flex items-center gap-3 px-4 py-3 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
            >
              <span
                className="explore-tool-icon w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: `${category.color.replace(')', ' / 0.12)')}`, color: category.color }}
              >
                {item.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
                  {item.label}
                </p>
                <p className="text-xs truncate" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
                  {item.desc}
                </p>
              </div>
              <ChevronRight aria-hidden="true" className="explore-tool-chevron w-4 h-4 shrink-0" style={{ color: 'hsl(var(--muted-foreground))' }} />
            </Link>
          </motion.div>
        ))}
      </div>
    </details>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function ExplorePage() {
  const {session, isPending} = useSession();
  const viewer = session?.user.id;
  const recentKey = viewer ? RECENT_KEY + ':member:' + viewer : RECENT_KEY + ':guest';
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Touch browsers can defer :active until release while distinguishing taps from scrolls.
  useEffect(() => {
    let pressed: HTMLElement | null = null;
    function clearPress() {
      pressed?.removeAttribute('data-explore-pressed');
      pressed = null;
    }
    function onPointerDown(event: PointerEvent) {
      if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return;
      clearPress();
      const control = event.target.closest<HTMLElement>('a[href], button:enabled, summary, input[type="search"]:enabled');
      if (!control || control.matches('[aria-disabled="true"]') ||
          !control.closest('.explore-page, nav[aria-label="Mobile bottom navigation"]')) return;
      pressed = control;
      control.setAttribute('data-explore-pressed', '');
    }

    const listeners = new AbortController();
    const options = { capture: true, passive: true, signal: listeners.signal };
    document.addEventListener('pointerdown', onPointerDown, options);
    document.addEventListener('pointerup', clearPress, options);
    document.addEventListener('pointercancel', clearPress, options);
    window.addEventListener('blur', clearPress, options);
    return () => {
      listeners.abort();
      clearPress();
    };
  }, []);

  useEffect(() => {
    setRecent(getRecent(recentKey));
  }, [recentKey]);

  const handleNavigate = useCallback((href: string) => {
    addRecent(recentKey,href);
    setRecent(getRecent(recentKey));
  }, [recentKey]);

  const clearQuery = useCallback(() => {
    setQuery('');
    inputRef.current?.focus();
  }, []);

  const recentItems = recent
    .map((href) => ALL_ITEMS.find((item) => item.href === href))
    .filter((item): item is ExploreItem => item !== undefined);

  const isSearching = query.trim().length > 0;

  return (
    <>
      <Helmet>
        <title>Explore — Spellful</title>
        <meta name="description" content="Search and explore tarot, moon rituals, spells, herbs, astrology, and more on Spellful." />
        <meta property="og:title" content="Explore — Spellful" />
        <meta property="og:description" content="Search and explore tarot, moon rituals, spells, herbs, astrology, and more on Spellful." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://spellful.com/explore" />
        <meta property="og:image" content="https://spellful.com/airo-assets/images/pages/og-image" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Explore — Spellful" />
        <meta name="twitter:description" content="Search and explore tarot, moon rituals, spells, herbs, astrology, and more on Spellful." />
        <meta name="twitter:image" content="https://spellful.com/airo-assets/images/pages/og-image" />
      </Helmet>

      <main className="explore-page min-h-screen" style={{ background: 'hsl(var(--background))' }}>
        {!isPending && <ExploreSocial key={viewer ?? 'guest'} viewer={viewer}/>}
        {/* Header */}
        <div
          className="explore-resource-header px-4 pt-4 pb-3"
          style={{
            background: 'hsl(var(--background) / 0.96)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            borderBottom: '1px solid hsl(var(--border))',
          }}
        >
          <h1 className="explore-heading">
            <img className="explore-compass" src={exploreCompass} width={672} height={226} alt="Explore" />
            <span className="explore-starlight" aria-hidden="true" />
          </h1>

          {/* Search bar */}
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
              style={{ color: 'hsl(var(--muted-foreground))' }}
              aria-hidden="true"
            />
            <Input
              ref={inputRef}
              type="search"
              placeholder="Search Spellful"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-11 pl-9 pr-9 text-base"
              style={{
                background: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                color: 'hsl(var(--foreground))',
                fontFamily: 'var(--font-sans)',
              }}
              aria-label="Search Spellful"
            />
            {query && (
              <button
                onClick={clearQuery}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="explore-resources px-4 pt-5 flex flex-col gap-8">
          {isSearching ? (
            <SearchResults query={query} onNavigate={handleNavigate} />
          ) : (
            <>
              <section aria-labelledby="explore-shortcut-title">
                <h3 id="explore-shortcut-title" className="text-sm text-muted-foreground">
                  {recentItems.length ? 'Recently used' : 'Popular'}
                </h3>
                <div className="flex flex-wrap gap-x-5">
                  {(recentItems.length ? recentItems.slice(0, 3) : [
                    { label: 'Tarot', href: '/tarot' }, { label: 'Moon Calendar', href: '/moon-calendar' },
                    { label: 'Spell Library', href: '/spells' },
                  ]).map(item => <Link key={item.href} className="resource-chip" to={item.href}
                    onClick={() => handleNavigate(item.href)}>{item.label}</Link>)}
                </div>
              </section>

              <section aria-label="Folklore of the day">
                <Link to={folklorePath(dailyFolklore().slug)} className="block rounded-xl border border-primary/30 bg-card p-4" onClick={() => handleNavigate(folklorePath(dailyFolklore().slug))}>
                  <span className="text-xs uppercase tracking-widest text-primary">Folklore of the day</span>
                  <h2 className="mt-1 font-heading text-xl">{dailyFolklore().title}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{dailyFolklore().culture}</p>
                </Link>
              </section>
              {/* All categories */}
              {CATEGORIES.map((cat) => (
                <CategorySection key={cat.id} category={cat} onNavigate={handleNavigate} />
              ))}
            </>
          )}
        </div>
      </main>
    </>
  );
}
