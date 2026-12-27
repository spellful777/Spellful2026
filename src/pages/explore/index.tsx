import { dailyFolklore, folkloreEntries, folklorePath } from '@/lib/folklore-data';
import ExploreSocial from '@/components/ExploreSocial';
import { useSession } from '@/lib/auth/auth-client';
/**
 * /explore — Unified Explore landing page.
 * Search first, then categories, recently visited, favorites, recommended topics.
 */

import { Fragment, useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { motion } from 'motion/react';
import {
  Search, Star, Moon, Sparkles, Leaf, GraduationCap,
  Globe, BookOpen, Scroll, Heart, CalendarDays, Layers, Eclipse,
  ChevronRight, ChevronDown, X, ArrowRight, Library,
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
  icon: React.ReactNode;
  preview: string;
  items: ExploreItem[];
}

const CATEGORIES: ExploreCategory[] = [
  {
    id: 'divination',
    label: 'Divination',
    icon: <Star />,
    preview: 'Tarot · Runes · Numerology',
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
    icon: <Moon />,
    preview: 'Astrology · Birth charts · Moon rituals',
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
    icon: <Sparkles />,
    preview: 'Spells · Herbs & crystals',
    color: 'hsl(var(--primary))',
    items: [
      { label: 'Spell Library', href: '/spells', icon: <Sparkles className="w-5 h-5" />, desc: 'Curated spells by intention', tags: ['spells', 'magic', 'ritual', 'intention'] },
      { label: 'Herbs & Crystals', href: '/herbs', icon: <Leaf className="w-5 h-5" />, desc: 'Magical correspondences', tags: ['herbs', 'crystals', 'correspondences', 'plants'] },
    ],
  },
  {
    id: 'inner',
    label: 'Inner Work',
    icon: <Eclipse />,
    preview: 'Dreams · Shadow Work · Compatibility',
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
    icon: <GraduationCap />,
    preview: 'Academy · Folklore',
    color: 'hsl(var(--accent))',
    items: [
      { label: 'Spellful Academy', href: '/learn', icon: <GraduationCap className="w-5 h-5" />, desc: '25 free guided lessons', tags: ['learn', 'academy', 'lessons', 'beginner'] },
      { label: 'Folklore Library', href: '/folklore', icon: <BookOpen className="w-5 h-5" />, desc: 'Mythology, folk magic & seasonal traditions', tags: ['folklore', 'witchcraft', 'mythology', 'deities', 'folk magic', 'history', 'witchtok'] },
    ],
  },
  {
    id: 'resources',
    label: 'Resources',
    color: 'hsl(var(--primary))',
    icon: <Library />,
    preview: 'Guides · Spreads · References',
    items: [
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

function CategoryGrid({ onNavigate }: { onNavigate: (href: string) => void }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  return (
    <section aria-labelledby="explore-craft-title">
      <h2 id="explore-craft-title" className="explore-section-title">Explore the Craft</h2>
      <div className="explore-category-grid">
        {Array.from({ length: Math.ceil(CATEGORIES.length / 2) }, (_, row) => {
          const categories = CATEGORIES.slice(row * 2, row * 2 + 2);
          return (
            <Fragment key={categories[0].id}>
              {categories.map(category => {
                const isOpen = expanded === category.id;
                const contents = <>
                  <span className="explore-category-icon" aria-hidden="true">{category.icon}</span>
                  <span className="explore-category-name">{category.label}</span>
                  <span className="explore-category-preview">{category.preview}</span>
                  {category.items.length === 1
                    ? <ArrowRight className="explore-category-chevron" size={16} aria-hidden="true" />
                    : <ChevronDown className="explore-category-chevron" size={16} aria-hidden="true" />}
                </>;
                return category.items.length === 1
                  ? <Link key={category.id} className="explore-category-card" to={category.items[0].href}
                      onClick={() => onNavigate(category.items[0].href)}>{contents}</Link>
                  : <button key={category.id} type="button" className="explore-category-card"
                      aria-expanded={isOpen} aria-controls={'explore-category-' + category.id}
                      onClick={() => setExpanded(isOpen ? null : category.id)}>{contents}</button>;
              })}
              {categories.filter(category => category.items.length > 1).map(category => (
                <div key={category.id} id={'explore-category-' + category.id} className="explore-category-panel"
                  hidden={expanded !== category.id}>
                  <h3 className="explore-panel-title">{category.label}</h3>
                  <div className="explore-panel-tools">
                    {category.items.map(item => (
                      <Link key={item.href} to={item.href} onClick={() => onNavigate(item.href)}
                        aria-label={`${item.label} ${item.desc}`} className="explore-panel-tool">
                        <span className="explore-tool-symbol" aria-hidden="true">{item.icon}</span>
                        <span className="min-w-0 flex-1">
                          <span className="explore-tool-name">{item.label}</span>
                          <span className="explore-tool-description">{item.desc}</span>
                        </span>
                        <ChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}

function FolkloreArt({ category }: { category: string }) {
  const Symbol = /seasonal|moon/i.test(category) ? Moon : /symbols|omens/i.test(category) ? Star :
    /magic|deities|spirits/i.test(category) ? Sparkles : BookOpen;
  return <span className="explore-folklore-art" aria-hidden="true">
    <span className="explore-folklore-card explore-folklore-card-back"><Star size={23} /></span>
    <span className="explore-folklore-card explore-folklore-card-front"><Symbol size={31} /></span>
    <Sparkles className="explore-folklore-stars" size={22} />
  </span>;
}

// ─── Main page ────────────────────────────────────────────────────────────────

const SHORT_NAMES: Record<string, string> = { '/moon-calendar': 'Moon', '/spells': 'Spells', '/herbs': 'Herbs' };
const POPULAR = ['/tarot', '/birth-chart', '/horoscope', '/moon-calendar', '/spells', '/herbs']
  .map(href => ALL_ITEMS.find(item => item.href === href)).filter((item): item is ExploreItem => !!item);

export default function ExplorePage() {
  const {session, isPending} = useSession();
  const viewer = session?.user.id;
  const recentKey = viewer ? RECENT_KEY + ':member:' + viewer : RECENT_KEY + ':guest';
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<{ key: string; paths: string[] }>({ key: '', paths: [] });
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
    if (!isPending) setRecent({ key: recentKey, paths: getRecent(recentKey) });
  }, [recentKey, isPending]);

  const handleNavigate = useCallback((href: string) => {
    if (isPending) return;
    addRecent(recentKey, href);
    setRecent({ key: recentKey, paths: getRecent(recentKey) });
  }, [recentKey, isPending]);

  const clearQuery = useCallback(() => {
    setQuery('');
    inputRef.current?.focus();
  }, []);

  const recentItems = (!isPending && recent.key === recentKey ? recent.paths : [])
    .map((href) => ALL_ITEMS.find((item) => item.href === href))
    .filter((item): item is ExploreItem => item !== undefined);
  // Full rows of two, so nothing scrolls sideways or sits alone.
  const shortcuts = recentItems.slice(0, recentItems.length >= 4 ? 4 : Math.min(recentItems.length, 2));

  const isSearching = query.trim().length > 0;
  
  const folklore = dailyFolklore();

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
        {/* Header */}
        <div
          className="explore-resource-header explore-redesign-header"
          style={{
            background: 'hsl(var(--background) / 0.96)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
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
              placeholder="Search your magical world..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-11 pl-9 pr-14 text-base"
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
                className="absolute right-0 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="explore-resources explore-redesign-content flex flex-col">
          {isSearching ? (
            <SearchResults query={query} onNavigate={handleNavigate} />
          ) : (
            <>
              <section aria-labelledby="explore-popular-title">
                <h2 id="explore-popular-title" className="explore-section-title">Popular tools</h2>
                <div className="grid grid-cols-3 gap-2">
                  {POPULAR.map(item => <Link key={item.href} to={item.href} onClick={() => handleNavigate(item.href)}
                    className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border border-primary/30 bg-card px-1 py-2 text-center text-sm font-medium text-foreground hover:border-primary focus-visible:outline focus-visible:outline-primary">
                    <span aria-hidden="true" className="text-primary">{item.icon}</span>{SHORT_NAMES[item.href] ?? item.label}
                  </Link>)}
                </div>
              </section>

              {shortcuts.length > 0 && <section aria-labelledby="explore-shortcut-title">
                <h2 id="explore-shortcut-title" className="explore-section-title">Continue your journey</h2>
                <div className="explore-shortcut-grid" role="group" aria-label="Recently used tools">
                  {shortcuts.map(item => <Link key={item.href} className="explore-shortcut-card" to={item.href}
                    onClick={() => handleNavigate(item.href)}>
                    <span aria-hidden="true">{item.icon}</span><span className="truncate">{item.label}</span>
                  </Link>)}
                </div>
              </section>}

              <section aria-label="Folklore of the day">
                <Link to={folklorePath(folklore.slug)} className="explore-folklore-feature" onClick={() => handleNavigate(folklorePath(folklore.slug))}>
                  <span className="explore-folklore-copy">
                    <span className="explore-folklore-eyebrow">Folklore of the day</span>
                    <span className="explore-folklore-title">{folklore.title}</span>
                    <span className="explore-folklore-culture">{folklore.culture}</span>
                    <span className="explore-folklore-cta">Discover the story <ArrowRight size={15} aria-hidden="true" /></span>
                  </span>
                  <FolkloreArt category={folklore.category} />
                </Link>
              </section>

              <CategoryGrid onNavigate={handleNavigate} />

              <section aria-labelledby="explore-start-title">
          <h2 id="explore-start-title" className="mb-2 text-sm font-semibold text-foreground">New to Spellful? Start here</h2>
          <div className="grid grid-cols-3 gap-2">
            {[
              { href: '/learn/tarot/first-reading', icon: Star, title: 'First reading' },
              { href: '/circles?view=practice', icon: Moon, title: 'Weekly ritual' },
              { href: '/community/discover', icon: Heart, title: 'Find your Coven' },
            ].map(({href, icon: Icon, title}) => <Link key={href} to={href} onClick={() => handleNavigate(href)}
              className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg border border-border bg-card px-1 py-2 text-center text-xs font-medium text-foreground hover:border-primary focus-visible:outline focus-visible:outline-primary">
              <Icon size={18} className="text-primary" aria-hidden="true"/>{title}
            </Link>)}
          </div>
        </section>
            </>
          )}
        </div>
        {!isSearching && <nav aria-label="Discover community" className="mx-auto grid max-w-2xl grid-cols-3 px-3 text-center text-sm font-medium text-primary">
          <Link className="inline-flex min-h-11 items-center justify-center" to="/community/discover">People</Link>
          {viewer && <Link className="inline-flex min-h-11 items-center justify-center" to="/community/discover?settings=interests">Interests</Link>}
          <Link className="inline-flex min-h-11 items-center justify-center" to="/circles">Circles</Link>
          <Link className="inline-flex min-h-11 items-center justify-center" to="/circles?view=practice">Weekly ritual</Link>
          <Link className="inline-flex min-h-11 items-center justify-center" to="/community?view=forums">Forums</Link>
          <Link className="inline-flex min-h-11 items-center justify-center" to="/grimoire">My Grimoire</Link>
        </nav>}
        {!isPending && <div hidden={isSearching}><ExploreSocial key={viewer ?? 'guest'} viewer={viewer} /></div>}
      </main>
    </>
  );
}
