import { ReadingFeedShare } from '@/components/ReadingFeedShare';
/**
 * /runes — Spellful Runes Discovery Center
 *
 * Redesign per Spellful_Runes_Improvement_Plan.txt:
 * - Hero with eyebrow, headline, anchor CTAs
 * - Sticky page nav (Cast · History · Library · How to Read · Rune Magic)
 * - Cast Runes: three named spreads, optional intention field, cast animation,
 *   individual reveals, reading summary
 * - History & Mythology: substantial article + interactive timeline
 * - Rune Library: all 24 Elder Futhark in three aettir, expandable profiles
 * - How to Read Runes: beginner guide
 * - Rune Magic: contemporary practice articles
 *
 * Historical accuracy notes:
 * - Rune names are reconstructed; directly attested names come from later sources
 * - Elder Futhark predates the Viking Age; Vikings used Younger Futhark (16 chars)
 * - Modern spreads (1/3/5 rune) are contemporary, not historically documented
 * - Reversals are a modern convention, not a universal or ancient requirement
 * - The blank rune is NOT part of the historical Elder Futhark alphabet
 * - Bindrune magical use: historical evidence exists; many modern designs are new
 */

import { feel, useSensory } from '@/lib/sensory';
import { useRitualMotion } from '@/hooks/use-ritual-motion';
import { useState, useRef, useCallback, useEffect } from 'react';
import { useSession } from '@/lib/auth/auth-client';
import { Helmet } from '@dr.pogodin/react-helmet';
import { motion, AnimatePresence } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BookOpen, Sparkles, ChevronDown, ChevronUp, Info, Search } from 'lucide-react';
import { runes } from 'virtual:content';

// ─── Elder Futhark data ────────────────────────────────────────────────────

import { FIRST_AETT, SECOND_AETT, THIRD_AETT, ALL_RUNES, SPREADS, type RuneData, type SpreadId } from '@/lib/rune-data';

// ─── Utility ───────────────────────────────────────────────────────────────

function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    // eslint-disable-next-line security/detect-object-injection
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ─── Sub-components ────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-medium tracking-wide mb-1" style={{ color: 'hsl(var(--primary))' }}>
      {children}
    </p>
  );
}

function RuneStone({ symbol, size = 'md', reversed = false, faceDown = false, onClick }: {
  symbol: string; size?: 'sm' | 'md' | 'lg'; reversed?: boolean; faceDown?: boolean; onClick?: () => void;
}) {
  const sizes = { sm: 'w-10 h-10 text-xl', md: 'w-16 h-16 text-3xl', lg: 'w-20 h-20 text-4xl' };
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); } : undefined}
      className={`${sizes[size]} rounded-xl flex items-center justify-center flex-shrink-0 transition-all select-none
        ${onClick ? 'cursor-pointer hover:scale-105 active:scale-95' : ''}`}
      style={{
        background: faceDown
          ? 'hsl(var(--muted))'
          : 'linear-gradient(135deg, hsl(var(--card)) 0%, hsl(var(--muted)) 100%)',
        border: '1px solid hsl(var(--border))',
        boxShadow: '0 2px 8px hsl(var(--background) / 0.6)',
        transform: reversed ? 'rotate(180deg)' : undefined,
      }}>
      {faceDown
        ? <span style={{ color: 'hsl(var(--muted-foreground) / 0.4)', fontSize: '1.5rem' }}>ᚠ</span>
        : <span style={{ color: 'hsl(var(--primary))' }}>{symbol}</span>}
    </div>
  );
}

function RuneLibraryCard({ rune }: { rune: RuneData }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border overflow-hidden"
      style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}>
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-4 px-4 py-3 text-left hover:opacity-80 transition-opacity"
        aria-expanded={open}>
        <RuneStone symbol={rune.symbol} size="sm" />
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm" style={{ color: 'hsl(var(--foreground))' }}>
            {rune.name}
            <span className="font-normal ml-1.5 text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
              {rune.altSpellings}
            </span>
          </p>
          <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
            {rune.position} · {rune.phonetic}
          </p>
        </div>
        <div className="flex flex-wrap gap-1 max-w-[120px] justify-end hidden sm:flex">
          {rune.keywords.slice(0, 2).map(k => (
            <span key={k} className="text-xs px-1.5 py-0.5 rounded-full"
              style={{ background: 'hsl(var(--primary) / 0.12)', color: 'hsl(var(--primary))' }}>
              {k}
            </span>
          ))}
        </div>
        {open
          ? <ChevronUp className="w-4 h-4 flex-shrink-0" style={{ color: 'hsl(var(--muted-foreground))' }} />
          : <ChevronDown className="w-4 h-4 flex-shrink-0" style={{ color: 'hsl(var(--muted-foreground))' }} />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="px-4 pb-5 space-y-3" style={{ borderTop: '1px solid hsl(var(--border))' }}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
                <div>
                  <SectionLabel>Historical meaning</SectionLabel>
                  <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>{rune.historicalMeaning}</p>
                </div>
                <div>
                  <SectionLabel>Modern spiritual meaning</SectionLabel>
                  <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>{rune.modernMeaning}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <p className="text-xs font-medium mb-1" style={{ color: 'hsl(var(--accent-rose, var(--destructive)))' }}>Shadow</p>
                  <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>{rune.shadow}</p>
                </div>
                <div>
                  <p className="text-xs font-medium mb-1" style={{ color: 'hsl(var(--accent))' }}>
                    Contemporary magical use
                    <span className="ml-1 font-normal" style={{ color: 'hsl(var(--muted-foreground))' }}>(modern)</span>
                  </p>
                  <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>{rune.modernMagic}</p>
                </div>
              </div>
              {rune.noReversed && (
                <p className="text-xs italic" style={{ color: 'hsl(var(--muted-foreground) / 0.7)' }}>
                  Note: This rune is often considered non-reversible in modern practice due to its symmetry or the nature of its energy. Conventions vary.
                </p>
              )}
              <div className="rounded-xl p-3 space-y-2"
                style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}>
                <p className="text-xs font-medium not-italic" style={{ color: 'hsl(var(--foreground))' }}>
                  💭 {rune.reflectionQ}
                </p>
                <p className="text-xs italic leading-relaxed">Journal: {rune.journalPrompt}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────

export default function RunesPage() {
  // Cast state
  const [selectedSpread, setSelectedSpread] = useState<SpreadId>('daily');
  const [intention, setIntention] = useState('');
  const [drawn, setDrawn] = useState<Array<{ rune: RuneData; reversed: boolean }>>([]);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [isCasting, setIsCasting] = useState(false);
  const { animations } = useSensory();
  const castTimer = useRef<number | null>(null);
  const scrollTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (castTimer.current !== null) window.clearTimeout(castTimer.current);
    if (scrollTimer.current !== null) window.clearTimeout(scrollTimer.current);
  }, []);
  const resultsRef = useRef<HTMLDivElement>(null);

  const [expandedCards, setExpandedCards] = useState<Set<number>>(new Set());
  const [grimSaving, setGrimSaving] = useState(false);
  const [grimSaved, setGrimSaved] = useState(false);
  const [grimError, setGrimError] = useState<string | null>(null);

  // Library state
  const [librarySearch, setLibrarySearch] = useState('');
  const [openAett, setOpenAett] = useState<'first' | 'second' | 'third' | null>('first');

  const { data: session } = useSession();
  const spread = SPREADS.find(s => s.id === selectedSpread)!;

  async function saveToGrimoire() {
    if (!session?.user) return;
    setGrimSaving(true);
    setGrimError(null);
    try {
      const spreadObj = SPREADS.find(s => s.id === selectedSpread)!;
      const content = drawn.map((d, i) => {
        const pos = spreadObj.positions[i] ?? ('Rune ' + (i + 1));
        const reversedNote = d.reversed ? ' (Reversed)' : '';
        const meaning = d.reversed ? d.rune.shadow : d.rune.modernMeaning;
        return pos + ': ' + d.rune.name + reversedNote + '\n' + meaning;
      }).join('\n\n');
      const res = await fetch('/api/grimoire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          type: 'rune',
          title: spreadObj.name + ' Rune Reading',
          content,
          notes: intention ? 'Intention: ' + intention : '',
          tags: 'runes,' + drawn.map(d => d.rune.name.toLowerCase()).join(','),
          entryDate: new Date().toISOString().split('T')[0],
          metadata: {
            spreadId: selectedSpread,
            spreadName: spreadObj.name,
            intention,
            runes: drawn.map((d, i) => ({
              position: i + 1,
              positionLabel: spreadObj.positions[i],
              name: d.rune.name,
              symbol: d.rune.symbol,
              reversed: d.reversed,
              keywords: d.rune.keywords,
            })),
          },
        }),
      });
      if (!res.ok) throw new Error('Failed to save');
      setGrimSaved(true);
      feel('save');
    } catch {
      setGrimError('Could not save to Grimoire. Please try again.');
    } finally {
      setGrimSaving(false);
    }
  }

  const castRunes = useCallback(() => {
    if (castTimer.current !== null) return;
    feel('runes');
    setIsCasting(true);
    setDrawn([]);
    setRevealed(new Set());
    setExpandedCards(new Set());
    setGrimSaved(false);
    setGrimError(null);
    castTimer.current = window.setTimeout(() => {
      castTimer.current = null;
      const shuffled = shuffleArray(ALL_RUNES).slice(0, spread.count);
      setDrawn(shuffled.map(r => ({ rune: r, reversed: !r.noReversed && Math.random() > 0.7 })));
      setIsCasting(false);
      scrollTimer.current = window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: animations ? 'smooth' : 'instant', block: 'start' });
      }, 100);
    }, animations ? 700 : 0);
  }, [spread.count, animations]);

  // An accidental shake must never replace an existing reading.
  const gesture = useRitualMotion(!isCasting && drawn.length === 0, castRunes);

  function revealRune(i: number) {
    feel('reveal');
    setRevealed(prev => new Set([...prev, i]));
  }

  function revealAll() {
    feel('reveal');
    setRevealed(new Set(drawn.map((_, i) => i)));
  }

  const allRevealed = drawn.length > 0 && revealed.size === drawn.length;

  // Library filter
  const filterRunes = (runes: RuneData[]) => {
    if (!librarySearch.trim()) return runes;
    const q = librarySearch.toLowerCase();
    return runes.filter(r =>
      r.name.toLowerCase().includes(q) ||
      r.altSpellings.toLowerCase().includes(q) ||
      r.keywords.some(k => k.toLowerCase().includes(q)) ||
      r.historicalMeaning.toLowerCase().includes(q)
    );
  };

  const filteredFirst = filterRunes(FIRST_AETT);
  const filteredSecond = filterRunes(SECOND_AETT);
  const filteredThird = filterRunes(THIRD_AETT);
  const isSearching = librarySearch.trim().length > 0;

  return (
    <>
      <Helmet>
        <title>Rune Reading & Elder Futhark Guide | Spellful</title>
        <meta name="description" content="Cast Elder Futhark runes for reflection, explore their history and symbolism, and learn how to read runes with Spellful's free interactive guide." />
        <meta property="og:title" content="Rune Reading & Elder Futhark Guide | Spellful" />
        <meta property="og:description" content="Cast Elder Futhark runes for reflection, explore their history and symbolism, and learn how to read runes with Spellful's free interactive guide." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://spellful.com/runes" />

        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Rune Reading & Elder Futhark Guide | Spellful" />
        <meta name="twitter:description" content="Cast Elder Futhark runes for reflection, explore their history and symbolism, and learn how to read runes with Spellful's free interactive guide." />
        <meta name="twitter:image" content="https://spellful.com/airo-assets/uploads/pages-og-image-7ff4c824.png" />
        <meta name="robots" content="index, follow" />
      </Helmet>

      <main id="main-content">

        {/* ── Hero ── */}
        <section className="py-16 px-4 text-center" aria-labelledby="runes-heading">
          <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }}
            className="max-w-2xl mx-auto space-y-4">
            <p className="text-sm font-medium" style={{ color: 'hsl(var(--primary))' }}>{runes.hero.eyebrow}</p>
            <p className="text-4xl tracking-widest" style={{ color: 'hsl(var(--primary) / 0.6)' }}
              aria-hidden="true">ᚠ ᚢ ᚦ ᚨ ᚱ ᚲ</p>
            <h1 id="runes-heading" className="text-4xl md:text-5xl font-serif font-bold"
              style={{ color: 'hsl(var(--foreground))' }}>
              {runes.hero.headline}
            </h1>
            <p className="text-base leading-relaxed max-w-lg mx-auto"
              style={{ color: 'hsl(var(--muted-foreground))' }}>
              {runes.hero.description}
            </p>
            <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground) / 0.7)' }}>
              {runes.hero.supportingText}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <a href="#cast"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium transition-opacity hover:opacity-90"
                style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}>
                <Sparkles className="w-4 h-4" /> {runes.hero.ctaCast}
              </a>
              <a href="#history"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border transition-opacity hover:opacity-80"
                style={{ borderColor: 'hsl(var(--border))', color: 'hsl(var(--foreground))' }}>
                <BookOpen className="w-4 h-4" /> {runes.hero.ctaHistory}
              </a>
            </div>
          </motion.div>
        </section>

        {/* ── Page nav ── */}
        <nav aria-label="Runes page sections"
          className="sticky top-0 z-10 border-b px-4 overflow-x-auto"
          style={{ background: 'hsl(var(--background))', borderColor: 'hsl(var(--border))' }}>
          <div className="max-w-3xl mx-auto flex items-center gap-1 py-2 min-w-max">
            {[
              { href: '#cast', label: 'Cast Runes' },
              { href: '#history', label: 'History' },
              { href: '#library', label: 'Rune Library' },
              { href: '#how-to-read', label: 'How to Read' },
              { href: '#rune-magic', label: 'Rune Magic' },
            ].map(({ href, label }) => (
              <a key={href} href={href}
                className="px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors hover:opacity-80"
                style={{ color: 'hsl(var(--muted-foreground))' }}>
                {label}
              </a>
            ))}
          </div>
        </nav>

        {/* ══════════════════════════════════════════════════════════════════
            CAST RUNES
        ══════════════════════════════════════════════════════════════════ */}
        <section id="cast" className="py-12 px-4" aria-labelledby="cast-heading">
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5" style={{ color: 'hsl(var(--primary))' }} />
              <h2 id="cast-heading" className="text-2xl font-serif font-bold"
                style={{ color: 'hsl(var(--foreground))' }}>Cast Runes</h2>
            </div>

            <div className="rounded-2xl border p-6 space-y-6"
              style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}>

              {/* Spread selector */}
              <fieldset disabled={isCasting}>
                <legend className="text-sm font-medium mb-3" style={{ color: 'hsl(var(--foreground))' }}>
                  Choose your spread
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {SPREADS.map(s => (
                    <button key={s.id}
                      onClick={() => { feel('select'); setSelectedSpread(s.id); setDrawn([]); setRevealed(new Set()); }}
                      className="rounded-xl border p-4 text-left transition-all"
                      style={{
                        background: selectedSpread === s.id ? 'hsl(var(--primary) / 0.12)' : 'hsl(var(--muted))',
                        borderColor: selectedSpread === s.id ? 'hsl(var(--primary))' : 'hsl(var(--border))',
                      }}
                      aria-pressed={selectedSpread === s.id}>
                      <p className="font-semibold text-sm" style={{ color: selectedSpread === s.id ? 'hsl(var(--primary))' : 'hsl(var(--foreground))' }}>
                        {s.name}
                      </p>
                      <p className="text-xs mt-0.5" style={{ color: 'hsl(var(--muted-foreground))' }}>{s.tagline}</p>
                      <p className="text-xs mt-1.5 leading-relaxed" style={{ color: 'hsl(var(--muted-foreground) / 0.8)' }}>{s.description}</p>
                    </button>
                  ))}
                </div>
              </fieldset>

              {/* Intention field */}
              <div className="space-y-1.5">
                <label htmlFor="intention-input" className="text-sm font-medium"
                  style={{ color: 'hsl(var(--foreground))' }}>
                  {runes.cast.intentionLabel}
                  <span className="ml-1.5 font-normal text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>(optional)</span>
                </label>
                <Input id="intention-input"
                  placeholder="e.g. What do I need to reflect on today?"
                  value={intention}
                  onChange={e => setIntention(e.target.value)}
                  className="bg-background" />
                <div className="flex flex-wrap gap-2 pt-1">
                  {runes.cast.suggestionQuestions.map((q: string) => (
                    <button key={q} onClick={() => setIntention(q)}
                      className="text-xs px-2.5 py-1 rounded-full border transition-opacity hover:opacity-80"
                      style={{ borderColor: 'hsl(var(--border))', color: 'hsl(var(--muted-foreground))' }}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="text-center space-y-1">
                <p className="text-xs italic" style={{ color: 'hsl(var(--muted-foreground))' }}>
                  {runes.cast.centeringText}
                </p>
              </div>

              <Button onClick={castRunes} disabled={isCasting} className="w-full" size="lg"
                style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}>
                {isCasting && animations ? (
                  <span aria-hidden="true" className="mr-3 inline-flex gap-1">
                    {['ᚱ', 'ᛟ', 'ᛏ'].map((stone, i) => (
                      <motion.span key={stone} animate={{ y: [0, -7, 1, 0], rotate: [0, -18, 12, 0] }}
                        transition={{ duration: 0.43, delay: i * 0.08 }}>{stone}</motion.span>
                    ))}
                  </span>
                ) : <Sparkles className="w-4 h-4 mr-2" />}
                {isCasting ? 'Casting…' : drawn.length > 0 ? 'Cast Again' : `Cast My Runes`}
              </Button>
              {drawn.length === 0 && !isCasting && gesture.available && (
                <div ref={gesture.control} className="mt-3 text-center text-xs text-muted-foreground">
                  <button type="button" className="min-h-11 px-3 text-primary underline underline-offset-4"
                    onClick={gesture.toggle} aria-pressed={gesture.active} disabled={gesture.pending}>
                    {gesture.active ? 'Turn off motion controls' : 'Enable shake to cast'}
                  </button>
                  <p role="status">{gesture.notice || (gesture.active
                    ? 'Shake to cast your first spread.'
                    : 'Motion stays on this device.')}</p>
                </div>
              )}
            </div>

            {/* Results */}
            <p className="sr-only" role="status">
              {isCasting ? 'Casting runes' : drawn.length ? `${drawn.length} cast. ${revealed.size} revealed.` : ''}
            </p>
            <div ref={resultsRef}>
              <AnimatePresence mode="wait">
                {drawn.length > 0 && (
                  <motion.div key={drawn.map(d => d.rune.name).join(',')}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    className="space-y-4">

                    {intention && (
                      <div className="rounded-xl px-4 py-3 text-sm italic"
                        style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}>
                        Your intention: <span className="not-italic font-medium" style={{ color: 'hsl(var(--foreground))' }}>{intention}</span>
                      </div>
                    )}

                    {!allRevealed && (
                      <div className="flex items-center justify-between">
                        <p className="text-sm" style={{ color: 'hsl(var(--muted-foreground))' }}>
                          {revealed.size} of {drawn.length} revealed
                        </p>
                        <button onClick={revealAll}
                          className="text-xs font-medium transition-opacity hover:opacity-70"
                          style={{ color: 'hsl(var(--primary))' }}>
                          Reveal all
                        </button>
                      </div>
                    )}

                    <div className={`grid gap-4 ${drawn.length === 1 ? 'grid-cols-1 max-w-sm mx-auto' : drawn.length === 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}>
                      {drawn.map((d, i) => {
                        const isRevealed = revealed.has(i);
                        return (
                          <motion.div key={i} initial={animations ? { opacity: 0, y: -12, rotate: i % 2 ? -3 : 3 } : false}
                            animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: animations ? i * 0.09 : 0 }}>
                            <div className="rounded-2xl border overflow-hidden h-full"
                              style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}>
                              <div className="px-4 py-2 border-b"
                                style={{ background: 'hsl(var(--muted) / 0.5)', borderColor: 'hsl(var(--border))' }}>
                                {/* eslint-disable-next-line security/detect-object-injection */}
                                <p className="text-xs text-center" style={{ color: 'hsl(var(--muted-foreground))' }}>
                                  {spread.positions[i]}
                                </p>
                              </div>
                              {!isRevealed ? (
                                <button onClick={() => revealRune(i)}
                                  className="w-full p-8 flex flex-col items-center gap-3 transition-colors hover:opacity-80"
                                  aria-label={`Reveal rune ${i + 1}`}>
                                  <RuneStone symbol="?" faceDown size="lg" />
                                  <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>Tap to reveal</p>
                                </button>
                              ) : (
                                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                                  className="p-5 space-y-3">
                                  <div className="flex flex-col items-center gap-2">
                                    <motion.div initial={animations ? { rotateY: 85, scale: 0.88 } : false}
                                      animate={{ rotateY: 0, scale: 1 }} transition={{ duration: 0.36 }}>
                                      <RuneStone symbol={d.rune.symbol} size="lg" reversed={d.reversed} />
                                    </motion.div>
                                    <p className="text-lg font-serif font-bold" style={{ color: 'hsl(var(--foreground))' }}>
                                      {d.rune.name}
                                    </p>
                                    <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                                      {d.rune.phonetic} · {d.rune.altSpellings}
                                    </p>
                                    {d.reversed && (
                                      <span className="text-xs px-2 py-0.5 rounded-full"
                                        style={{ background: 'hsl(var(--destructive) / 0.12)', color: 'hsl(var(--destructive))' }}>
                                        Reversed
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap gap-1 justify-center">
                                    {d.rune.keywords.map(k => (
                                      <span key={k} className="text-xs px-2 py-0.5 rounded-full"
                                        style={{ background: 'hsl(var(--primary) / 0.12)', color: 'hsl(var(--primary))' }}>
                                        {k}
                                      </span>
                                    ))}
                                  </div>
                                  <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>
                                    {d.reversed ? d.rune.shadow : d.rune.modernMeaning}
                                  </p>
                                  {d.reversed && (
                                    <p className="text-xs italic" style={{ color: 'hsl(var(--muted-foreground) / 0.7)' }}>
                                      Note: Reversals are a modern convention, not a universal ancient practice. Conventions vary between practitioners.
                                    </p>
                                  )}
                                  <div className="rounded-xl p-3"
                                    style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}>
                                    <p className="text-xs font-medium mb-1" style={{ color: 'hsl(var(--foreground))' }}>
                                      💭 {d.rune.reflectionQ}
                                    </p>
                                  </div>
                                  {/* Expandable deeper detail */}
                                  <button
                                    onClick={() => setExpandedCards(prev => {
                                      const next = new Set(prev);
                                      if (next.has(i)) next.delete(i); else next.add(i);
                                      return next;
                                    })}
                                    className="w-full flex items-center justify-center gap-1 text-xs transition-opacity hover:opacity-70 pt-1"
                                    style={{ color: 'hsl(var(--primary))' }}>
                                    {expandedCards.has(i) ? <><ChevronUp className="w-3 h-3" /> Less detail</> : <><ChevronDown className="w-3 h-3" /> More detail</>}
                                  </button>
                                  <AnimatePresence>
                                    {expandedCards.has(i) && (
                                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                                        exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                                        <div className="space-y-3 pt-1">
                                          <div>
                                            <p className="text-xs font-medium mb-1" style={{ color: 'hsl(var(--primary))' }}>Historical meaning</p>
                                            <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>{d.rune.historicalMeaning}</p>
                                          </div>
                                          <div>
                                            <p className="text-xs font-medium mb-1" style={{ color: 'hsl(var(--accent))' }}>Modern spiritual meaning</p>
                                            <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>{d.rune.modernMeaning}</p>
                                          </div>
                                          <div>
                                            <p className="text-xs font-medium mb-1" style={{ color: 'hsl(var(--muted-foreground))' }}>Journal prompt</p>
                                            <p className="text-xs leading-relaxed italic" style={{ color: 'hsl(var(--muted-foreground))' }}>{d.rune.journalPrompt}</p>
                                          </div>
                                        </div>
                                      </motion.div>
                                    )}
                                  </AnimatePresence>
                                </motion.div>
                              )}
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>

                    {/* Reading summary */}
                    <AnimatePresence>
                      {allRevealed && (
                        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                          className="rounded-2xl border p-5 space-y-3"
                          style={{ background: 'hsl(var(--primary) / 0.06)', borderColor: 'hsl(var(--primary) / 0.3)' }}>
                          <p className="text-sm font-semibold" style={{ color: 'hsl(var(--primary))' }}>
                            Your reading — {spread.name}
                          </p>
                          {/* Per-position summary */}
                          <div className="space-y-2">
                            {drawn.map((d, i) => (
                              <div key={i} className="flex gap-3 items-start">
                                <span className="text-base flex-shrink-0 mt-0.5" style={{ color: 'hsl(var(--primary))' }}>{d.rune.symbol}</span>
                                <div>
                                  {/* eslint-disable-next-line security/detect-object-injection */}
                                  <p className="text-xs font-medium" style={{ color: 'hsl(var(--foreground))' }}>
                                    {spread.positions[i]}: <span style={{ color: 'hsl(var(--primary))' }}>{d.rune.name}</span>
                                    {d.reversed && <span className="ml-1.5 text-xs" style={{ color: 'hsl(var(--destructive))' }}>(reversed)</span>}
                                  </p>
                                  <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>
                                    {d.rune.keywords.join(' · ')}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                          {intention && (
                            <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>
                              {drawn.length === 1 && `In the context of "${intention}" — ${drawn[0].rune.name} invites you to sit with its themes of ${drawn[0].rune.keywords.slice(0, 2).join(' and ')}.`}
                              {drawn.length === 3 && `For "${intention}" — ${drawn[0].rune.name} speaks to what has shaped this, ${drawn[1].rune.name} reflects where you are now, and ${drawn[2].rune.name} points toward what is emerging.`}
                              {drawn.length === 5 && `For "${intention}" — your five runes trace the situation through challenge, guidance, action, and possible direction. Notice which themes feel most alive.`}
                            </p>
                          )}
                          {!intention && (
                            <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>
                              {drawn.length === 1 && `${drawn[0].rune.name} has appeared as your message. Sit with its themes — ${drawn[0].rune.keywords.join(', ')} — and notice what resonates.`}
                              {drawn.length === 3 && `${drawn[0].rune.name}, ${drawn[1].rune.name}, and ${drawn[2].rune.name} trace a thread from what has shaped this moment, through where you stand now, toward what is emerging.`}
                              {drawn.length === 5 && `Your five runes offer a layered picture. The runes speak in symbols; trust your intuition to find the connections that feel most alive for you.`}
                            </p>
                          )}
                          <p className="text-xs italic" style={{ color: 'hsl(var(--muted-foreground) / 0.8)' }}>
                            {runes.cast.readingDisclaimer}
                          </p>
                          {/* End-of-reading actions */}
                          <div className="flex flex-wrap gap-2 pt-1">
                            <ReadingFeedShare reading={{type:'runes',spread:selectedSpread,stones:drawn.map(({rune,reversed})=>({symbol:rune.symbol,reversed}))}}/>
                            <Button onClick={castRunes} variant="outline" size="sm"
                              style={{ borderColor: 'hsl(var(--primary) / 0.4)', color: 'hsl(var(--primary))' }}>
                              <Sparkles className="w-3.5 h-3.5 mr-1.5" /> Cast Again
                            </Button>
                            {session?.user ? (
                              <Button
                                onClick={() => void saveToGrimoire()}
                                disabled={grimSaving || grimSaved}
                                variant="outline" size="sm"
                                style={{
                                  borderColor: grimSaved ? 'hsl(var(--success))' : 'hsl(var(--accent) / 0.5)',
                                  color: grimSaved ? 'hsl(var(--success))' : 'hsl(var(--accent))',
                                }}>
                                <BookOpen className="w-3.5 h-3.5 mr-1.5" />
                                {grimSaved ? 'Saved to Grimoire' : grimSaving ? 'Saving...' : 'Save to Grimoire'}
                              </Button>
                            ) : (
                              <a href="/login"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-opacity hover:opacity-80"
                                style={{ borderColor: 'hsl(var(--accent) / 0.5)', color: 'hsl(var(--accent))' }}>
                                <BookOpen className="w-3.5 h-3.5" /> Sign in to Save
                              </a>
                            )}
                            <a href="#library"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-opacity hover:opacity-80"
                              style={{ borderColor: 'hsl(var(--border))', color: 'hsl(var(--muted-foreground))' }}>
                              <Search className="w-3.5 h-3.5" /> Explore These Runes
                            </a>
                            <a href="#how-to-read"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-opacity hover:opacity-80"
                              style={{ borderColor: 'hsl(var(--border))', color: 'hsl(var(--muted-foreground))' }}>
                              <BookOpen className="w-3.5 h-3.5" /> How to Read Runes
                            </a>
                          </div>
                          {grimError && (
                            <p className="text-xs" style={{ color: 'hsl(var(--destructive))' }}>{grimError}</p>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════════════════════════════
            HISTORY & MYTHOLOGY
        ══════════════════════════════════════════════════════════════════ */}
        <section id="history" className="py-12 px-4" aria-labelledby="history-heading">
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5" style={{ color: 'hsl(var(--primary))' }} />
              <h2 id="history-heading" className="text-2xl font-serif font-bold"
                style={{ color: 'hsl(var(--foreground))' }}>History &amp; Mythology</h2>
            </div>

            <div className="rounded-2xl border p-5 text-sm leading-relaxed space-y-4"
              style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', color: 'hsl(var(--muted-foreground))' }}>
              <p>
                {runes.historyIntro}
              </p>

              {[
                {
                  title: 'Origins of the Runes',
                  body: 'The earliest widely accepted runic inscriptions date to around the second century CE, though some discoveries may be earlier. Runes were used by Germanic-speaking peoples across a wide geographic area — from Scandinavia to the British Isles and continental Europe. Their origins are debated among scholars; possible influences include earlier Mediterranean alphabets such as the Old Italic scripts, though the precise transmission remains uncertain. Runes were carved into wood, bone, stone, and metal. They were primarily a writing system used for practical communication, names, and memorials — not exclusively a magical system, though some inscriptions do appear to have ritual or protective purposes.',
                },
                {
                  title: 'The Elder Futhark',
                  body: 'The Elder Futhark is the oldest broadly attested runic alphabet, consisting of 24 characters. It takes its name from the sounds of its first six runes: F, U, Þ (th), A, R, K. Modern scholars conventionally divide it into three groups of eight called aettir (singular: aett), though this division is not consistently attested in early sources. The names of the Elder Futhark runes are largely reconstructed from later runic poems and related languages — they are not directly attested in the earliest inscriptions. The Elder Futhark was in use from roughly the second to eighth centuries CE. It predates the Viking Age; the Norse Vikings primarily used the Younger Futhark, a reduced 16-character alphabet.',
                },
                {
                  title: 'Odin and the Discovery of the Runes',
                  body: 'In Norse mythology, Odin\'s pursuit of knowledge leads him to hang upon a tree — commonly identified as Yggdrasil, the world tree — for nine nights, wounded and without food or drink. In the poem Hávamál, he gains knowledge of the runes through this ordeal. The story expresses themes of sacrifice, wisdom, and transformation that resonate deeply in modern spiritual practice. It is a mythological account rather than a historical explanation of the invention of writing, and it belongs to the Norse tradition specifically — not to the broader Germanic cultures that used earlier runic alphabets.',
                },
                {
                  title: 'Runes in Everyday Life and Ritual',
                  body: 'Historical runic inscriptions served many purposes: recording names and ownership, commemorating the dead, marking crafted objects, and communicating across distances. Some inscriptions appear to have had ritual, protective, or magical intent — carved amulets, curse tablets, and objects with repeated or unusual rune sequences suggest a range of uses. However, historical evidence does not establish a standardized ancient divination system identical to the modern one-, three-, or five-rune spreads used in contemporary practice. Those reading methods are modern developments.',
                },
                {
                  title: 'Runes in Modern Witchcraft and Spiritual Practice',
                  body: 'The modern revival of rune symbolism in divination, meditation, intention-setting, journaling, and spellwork developed primarily in the nineteenth and twentieth centuries, drawing on scholarly runology, Romantic-era interest in Norse mythology, and later esoteric traditions. Contemporary rune practice is diverse and creative. It is worth noting that the esoteric revival of runes in the early twentieth century included ideological appropriations that have no place in modern spiritual practice — most contemporary practitioners draw a clear distinction between their spiritual work and those historical misuses. Today, runes are widely used as tools for reflection, personal growth, and connection with northern European ancestral traditions.',
                },
              ].map(({ title, body }) => (
                <div key={title} className="pl-4" style={{ borderLeft: '2px solid hsl(var(--primary) / 0.4)' }}>
                  <p className="font-semibold text-sm mb-1" style={{ color: 'hsl(var(--foreground))' }}>{title}</p>
                  <p className="text-sm leading-relaxed">{body}</p>
                </div>
              ))}
            </div>

            {/* Timeline */}
            <div className="rounded-2xl border p-5 space-y-4"
              style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}>
              <h3 className="text-lg font-serif font-semibold" style={{ color: 'hsl(var(--foreground))' }}>
                Historical Timeline
              </h3>
              <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                Dates are approximate and reflect scholarly consensus; regional variation was significant.
              </p>
              <div className="space-y-4">
                {[
                  { period: 'Around 2nd–8th centuries CE', label: 'Elder Futhark', body: 'The earliest broadly attested runic alphabet, with 24 characters, used across Germanic-speaking northern Europe.' },
                  { period: 'Around 5th century CE onward', label: 'Anglo-Saxon Futhorc', body: 'Develops and expands in England and Frisia, eventually growing to 28–33 characters to represent sounds in Old English.' },
                  { period: 'Around 8th–11th centuries CE', label: 'Younger Futhark', body: 'A reduced 16-character alphabet becomes widespread in Viking Age Scandinavia — the alphabet most associated with the Norse Vikings.' },
                  { period: 'Around 12th–15th centuries and beyond', label: 'Medieval runes', body: 'Continue in use alongside Latin writing; some regional traditions, including the Dalecarlian runes of Sweden, persist into the modern era.' },
                  { period: '19th–20th centuries', label: 'Scholarly and esoteric revival', body: 'Renewed academic interest in runology alongside cultural and esoteric revivals. This period also includes ideological misappropriations that modern practitioners reject.' },
                  { period: 'Present day', label: 'Contemporary practice', body: 'Runes continue to be studied as historical writing and used in diverse modern spiritual practices including divination, meditation, and personal reflection.' },
                ].map(({ period, label, body }) => (
                  <div key={period} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1"
                        style={{ background: 'hsl(var(--primary))' }} />
                      <div className="w-px flex-1 mt-1" style={{ background: 'hsl(var(--border))' }} />
                    </div>
                    <div className="pb-4 min-w-0">
                      <p className="text-xs font-medium" style={{ color: 'hsl(var(--primary))' }}>{period}</p>
                      <p className="text-sm font-semibold mt-0.5" style={{ color: 'hsl(var(--foreground))' }}>{label}</p>
                      <p className="text-xs leading-relaxed mt-1" style={{ color: 'hsl(var(--muted-foreground))' }}>{body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl p-4 flex gap-2"
              style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}>
              <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <p className="text-xs leading-relaxed">
                {runes.sourceNote}
              </p>
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════════════════════════════
            RUNE LIBRARY
        ══════════════════════════════════════════════════════════════════ */}
        <section id="library" className="py-12 px-4" aria-labelledby="library-heading">
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5" style={{ color: 'hsl(var(--primary))' }} />
              <h2 id="library-heading" className="text-2xl font-serif font-bold"
                style={{ color: 'hsl(var(--foreground))' }}>Rune Library</h2>
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>
              {runes.libraryIntro}
            </p>

            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4"
                style={{ color: 'hsl(var(--muted-foreground))' }} />
              <Input
                placeholder="Search by name, keyword, or meaning…"
                value={librarySearch}
                onChange={e => setLibrarySearch(e.target.value)}
                className="pl-9 bg-background"
                aria-label="Search runes" />
            </div>

            {isSearching ? (
              <div className="space-y-2">
                {[...filteredFirst, ...filteredSecond, ...filteredThird].length === 0 ? (
                  <p className="text-sm text-center py-8" style={{ color: 'hsl(var(--muted-foreground))' }}>
                    No runes match "{librarySearch}"
                  </p>
                ) : (
                  [...filteredFirst, ...filteredSecond, ...filteredThird].map(r => (
                    <RuneLibraryCard key={r.name} rune={r} />
                  ))
                )}
              </div>
            ) : (
              <>
                {([
                  { id: 'first' as const, label: 'First Aett', subtitle: 'Fehu through Wunjo — themes of the material world, communication, and joy', aettRunes: FIRST_AETT },
                  { id: 'second' as const, label: 'Second Aett', subtitle: 'Hagalaz through Sowilo — themes of disruption, necessity, and inner forces', aettRunes: SECOND_AETT },
                  { id: 'third' as const, label: 'Third Aett', subtitle: 'Tiwaz through Othala — themes of justice, growth, and heritage', aettRunes: THIRD_AETT },
                ]).map(({ id, label, subtitle, aettRunes }) => (
                  <div key={id} className="space-y-2">
                    <button
                      onClick={() => setOpenAett(openAett === id ? null : id)}
                      className="w-full flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-opacity hover:opacity-80"
                      style={{ background: 'hsl(var(--muted))', borderColor: 'hsl(var(--border))' }}
                      aria-expanded={openAett === id}>
                      <div>
                        <p className="font-semibold text-sm" style={{ color: 'hsl(var(--foreground))' }}>{label}</p>
                        <p className="text-xs mt-0.5" style={{ color: 'hsl(var(--muted-foreground))' }}>{subtitle}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                          {aettRunes.map((r: RuneData) => r.symbol).join(' ')}
                        </span>
                        {openAett === id
                          ? <ChevronUp className="w-4 h-4 flex-shrink-0" style={{ color: 'hsl(var(--muted-foreground))' }} />
                          : <ChevronDown className="w-4 h-4 flex-shrink-0" style={{ color: 'hsl(var(--muted-foreground))' }} />}
                      </div>
                    </button>
                    <AnimatePresence>
                      {openAett === id && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                          <div className="space-y-2 pt-1">
                            {aettRunes.map((r: RuneData) => <RuneLibraryCard key={r.name} rune={r} />)}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ))}
              </>
            )}
          </div>
        </section>

        {/* ══════════════════════════════════════════════════════════════════
            HOW TO READ RUNES
        ══════════════════════════════════════════════════════════════════ */}
        <section id="how-to-read" className="py-12 px-4" aria-labelledby="howto-heading">
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5" style={{ color: 'hsl(var(--primary))' }} />
              <h2 id="howto-heading" className="text-2xl font-serif font-bold"
                style={{ color: 'hsl(var(--foreground))' }}>How to Read Runes</h2>
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>
              {runes.howToIntro}
            </p>

            <div className="space-y-3">
              {[
                {
                  step: '1', title: 'Set your intention',
                  body: 'Before drawing runes, take a moment to become still. You might close your eyes, take a few slow breaths, or simply pause. Hold a question or area of your life in mind — something open-ended works better than a yes/no question. Examples: "What do I need to pay attention to right now?" or "What is the underlying dynamic in this situation?" You do not need to speak your intention aloud, but some people find it helpful.',
                },
                {
                  step: '2', title: 'Choose a spread',
                  body: 'A spread is the number of runes you draw and the positions you assign them. Common modern spreads include a single rune for daily reflection, three runes for a past-present-future or situation-challenge-guidance reading, and five runes for a more layered exploration. These are contemporary conventions — there is no historically documented standard spread. Choose what feels right for your question.',
                },
                {
                  step: '3', title: 'Cast or draw',
                  body: 'Traditionally, runes were cast (thrown) onto a cloth and the ones that landed face-up were read. In modern practice, many people draw runes from a bag without looking. Both methods work. The key is to engage with the process intentionally rather than mechanically. Use this app\'s Cast Runes tool, or work with a physical set if you have one.',
                },
                {
                  step: '4', title: 'Interpret each rune in its position',
                  body: 'Read each rune in relation to its position in the spread. A rune in the "challenge" position is read differently than the same rune in the "guidance" position. Consider both the rune\'s general themes and how those themes apply to the specific position. There is no single correct interpretation — your intuitive response to a rune is part of the reading.',
                },
                {
                  step: '5', title: 'Connect the themes',
                  body: 'After reading each rune individually, step back and look at the spread as a whole. What threads run through the runes? Do they reinforce each other, or create tension? A reading is a conversation between symbols, not a list of separate messages. Notice what resonates and what surprises you.',
                },
                {
                  step: '6', title: 'Journal and reflect',
                  body: 'Writing about a reading deepens its value. Note which runes appeared, what positions they occupied, what your immediate reactions were, and what questions the reading raised. Revisiting your notes over time can reveal patterns and growth. The reflection question included with each rune profile is a starting point.',
                },
              ].map(({ step, title, body }) => (
                <div key={step} className="rounded-2xl border p-4 flex gap-4"
                  style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}>
                  <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-bold"
                    style={{ background: 'hsl(var(--primary) / 0.15)', color: 'hsl(var(--primary))' }}>
                    {step}
                  </div>
                  <div>
                    <p className="font-semibold text-sm mb-1" style={{ color: 'hsl(var(--foreground))' }}>{title}</p>
                    <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>{body}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border p-5 space-y-3"
              style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}>
              <h3 className="text-base font-semibold" style={{ color: 'hsl(var(--foreground))' }}>
                A note on reversals and the blank rune
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>
                <strong style={{ color: 'hsl(var(--foreground))' }}>Reversals</strong> — reading a rune upside-down as having a different or shadow meaning — are a modern convention, not a universal or historically documented requirement. Some practitioners use them; others do not. Neither approach is more authentic. This app offers reversed interpretations as an option, not a rule.
              </p>
              <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>
                <strong style={{ color: 'hsl(var(--foreground))' }}>The blank rune</strong> is not part of the historical Elder Futhark alphabet. It was introduced in modern rune sets and is sometimes called the "Odin rune" or "Wyrd." Its use is entirely optional and contemporary. This app does not include it.
              </p>
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════════════════════════════
            RUNE MAGIC
        ══════════════════════════════════════════════════════════════════ */}
        <section id="rune-magic" className="py-12 px-4" aria-labelledby="magic-heading">
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5" style={{ color: 'hsl(var(--primary))' }} />
              <h2 id="magic-heading" className="text-2xl font-serif font-bold"
                style={{ color: 'hsl(var(--foreground))' }}>Rune Magic</h2>
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>
              {runes.magicIntro}
            </p>

            <div className="space-y-3">
              {[
                {
                  title: 'Rune Meditation',
                  tag: 'Contemporary practice',
                  body: 'Choose a rune that speaks to a quality you want to cultivate or a question you are sitting with. Spend a few minutes gazing at the symbol, drawing it, or simply holding it in mind. Notice what images, feelings, or thoughts arise. This is a form of focused contemplation — the rune serves as a focal point for your own inner wisdom rather than as a magical object with independent power.',
                  exercise: 'Choose one rune from the library above. Sit quietly for five minutes with its symbol in mind. Afterward, write three words that arose for you.',
                },
                {
                  title: 'Intention-Setting with Runes',
                  tag: 'Contemporary practice',
                  body: 'Select a rune whose themes align with an intention you are working with — Fehu for abundance, Berkano for new beginnings, Sowilo for clarity. Write the rune symbol alongside your intention, place it somewhere visible, or carry it as a reminder. This is a symbolic practice: the rune acts as a visual anchor for your intention, not as a mechanism that produces outcomes independently of your actions.',
                  exercise: 'Identify one intention you are working with this month. Find the rune in the library whose themes resonate most. Write both the rune symbol and your intention in your journal.',
                },
                {
                  title: 'Rune Talismans',
                  tag: 'Historical roots, modern practice',
                  body: 'Historical inscriptions do include objects that appear to have been created with protective or ritual intent — amulets, weapons, and personal items bearing rune sequences. Modern rune talismans draw inspiration from this tradition while being a contemporary practice. A talisman might be a stone, piece of wood, or paper inscribed with a rune or combination of runes held to represent a desired quality or protection. The meaning is symbolic and personal.',
                  exercise: 'Find a small stone or piece of paper. Draw a rune that represents something you want to carry with you. Hold it while reflecting on your intention.',
                },
                {
                  title: 'Bindrunes',
                  tag: 'Historical roots, modern practice',
                  body: 'A bindrune combines two or more rune characters into a single symbol by overlapping or joining their staves. Historical bindrunes appear in inscriptions and appear to have served various purposes. Many modern magical bindrunes are contemporary symbolic designs rather than direct continuations of historical practice. Creating a bindrune today is a creative and meditative act — combining the themes of two or more runes into a personal symbol for an intention or quality you want to embody.',
                  exercise: 'Choose two runes whose themes complement each other for something you are working on. Sketch ways to combine their shapes into a single symbol. Reflect on what the combination means to you.',
                },
                {
                  title: 'Rune Journaling',
                  tag: 'Contemporary practice',
                  body: 'Draw a rune each morning as a focal point for the day. Write about how its themes appear in your life — in your relationships, your work, your inner experience. Over time, a rune journal becomes a record of your reflective practice and a way to deepen your relationship with the symbols. This is perhaps the most accessible and grounded way to work with runes.',
                  exercise: 'For one week, draw a single rune each morning using the Daily Guidance spread. Write three sentences about how its themes might apply to your day. Review your entries at the end of the week.',
                },
              ].map(({ title, tag, body, exercise }) => (
                <div key={title} className="rounded-2xl border p-5 space-y-3"
                  style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-sm" style={{ color: 'hsl(var(--foreground))' }}>{title}</p>
                    <span className="text-xs px-2 py-0.5 rounded-full flex-shrink-0"
                      style={{ background: 'hsl(var(--accent) / 0.15)', color: 'hsl(var(--accent))' }}>
                      {tag}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>{body}</p>
                  <div className="rounded-xl p-3"
                    style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}>
                    <p className="text-xs font-medium not-italic mb-1" style={{ color: 'hsl(var(--foreground))' }}>
                      ✦ Try it
                    </p>
                    <p className="text-xs leading-relaxed italic">{exercise}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl p-4 flex gap-2"
              style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}>
              <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <p className="text-xs leading-relaxed">
                {runes.magicDisclaimer}
              </p>
            </div>
          </div>
        </section>

        <div className="h-16" />
      </main>
    </>
  );
}
