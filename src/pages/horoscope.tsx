import { ReadingFeedShare } from '@/components/ReadingFeedShare';
import { horoscopeSnapshot } from '@/lib/spark-reading';
import ZodiacIcon from '@/components/ZodiacIcon';
import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';
import BirthDateForm from '@/components/BirthDateForm';
import { GuestJoinPrompt } from '@/components/GuestJoinPrompt';
import { HoroscopeSigns } from '@/components/HoroscopeSigns';
import { horoscopeImage, horoscopeLink, parseSign } from '@/lib/horoscope-share';
import { Helmet } from '@dr.pogodin/react-helmet';
import { motion, AnimatePresence } from 'motion/react';
import MoonNightSky from '@/components/MoonNightSky';
import TwinkleStars from '@/components/TwinkleStars';
import { useSession } from '@/lib/auth/auth-client';
import type { DailyHoroscope } from '@/lib/horoscope-engine';
import { formatHoroscopeDate } from '@/lib/horoscope-date';
import { useLocalHoroscopeRequest } from '@/lib/use-local-horoscope-request';
import { horoscope as hc } from 'virtual:content';
import { prepareHoroscopeCard } from '@/lib/horoscope-card';
import { useHoroscopeCardShare } from '@/lib/use-horoscope-card-share';
import { InstagramIcon, TikTokIcon } from '@/components/ShareCardIcons';

// ── Share button ──────────────────────────────────────────────────────────────
function SharePanel({ horoscope }: { horoscope: DailyHoroscope }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const card = useHoroscopeCardShare(horoscope);

  const url = horoscopeLink(horoscope.sign);
  const text = `${horoscope.sign} · ${horoscope.headline}\n\n${horoscope.body.slice(0, 120)}…\n\nRead yours at spellful.com`;

  const shareX = () => window.open(`https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank');
  const shareFacebook = () => window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(text)}`, '_blank');
  const shareBluesky = () => window.open(`https://bsky.app/intent/compose?text=${encodeURIComponent(text + '\n' + url)}`, '_blank');
  const copyLink = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareCard = async (platform: 'instagram' | 'tiktok') => {
    if (!await card.share()) return;
    // Counted for members only; the server ignores visitors.
    void fetch('/api/horoscope/share', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sign: horoscope.sign, platform }),
    }).catch(() => undefined);
    setOpen(false);
  };
  const toggle = () => {
    if (!open) void prepareHoroscopeCard(horoscope).catch(() => undefined);
    setOpen(!open);
  };

  return (
    <div className="relative">
      <button
        onClick={toggle}
        aria-expanded={open}
        className="flex items-center gap-2 text-sm px-5 py-2.5 rounded-full transition-all duration-200"
        style={{
          background: open ? 'hsl(var(--primary) / 0.15)' : 'hsl(var(--muted))',
          color: 'hsl(var(--primary))',
          border: '1px solid hsl(var(--primary) / 0.3)',
          fontFamily: 'var(--font-sans)',
          letterSpacing: '0.06em',
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
        </svg>
        Share
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 bottom-full mb-2 w-max min-w-[200px] rounded-2xl overflow-hidden z-20 sm:left-auto sm:right-0"
            style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', boxShadow: '0 8px 32px hsl(var(--background) / 0.8)' }}
          >
            {[
              { label: 'Instagram', icon: <InstagramIcon />, action: () => shareCard('instagram'), isCard: true },
              { label: 'TikTok', icon: <TikTokIcon />, action: () => shareCard('tiktok'), isCard: true },
              { label: 'Post on X', icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
              ), action: shareX, isCard: false },
              { label: 'Share on Facebook', icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
              ), action: shareFacebook, isCard: false },
              { label: 'Post on Bluesky', icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.204-.659-.299-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8z"/></svg>
              ), action: shareBluesky, isCard: false },
              { label: copied ? 'Copied!' : 'Copy link', icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              ), action: copyLink, isCard: false },
            ].map(({ label, icon, action, isCard }) => (
              <button
                key={label}
                onClick={() => { void action(); if (!isCard && label !== 'Copy link' && label !== 'Copied!') setOpen(false); }}
                disabled={isCard && card.busy}
                className="w-full flex items-center gap-3 px-4 py-3 text-sm transition-colors text-left disabled:opacity-50"
                style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
              >
                <span style={{ color: 'hsl(var(--muted-foreground))' }}>{icon}</span>
                {label}
              </button>
            ))}
            {card.message && <p role="status" className="max-w-[220px] px-4 py-2 text-xs text-muted-foreground">{card.message}</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function HoroscopePage() {
  const { session, isPending } = useSession();
  const request = useLocalHoroscopeRequest();
  const memberId = session?.user?.id;
  const [params] = useSearchParams();
  const sharedSign = parseSign(params.get('sign'));
  const waiting = isPending && !sharedSign;
  // Members always get their own reading. A visitor gets the sign in the link.
  const guestSign = isPending || session ? null : sharedSign;
  const preview = sharedSign
    ? { title: `${sharedSign} Daily Horoscope — Spellful`, image: horoscopeImage(sharedSign) }
    : { title: 'Your Daily Horoscope — Spellful', image: 'https://spellful.com/airo-assets/images/pages/horoscope/og-image' };
  const [horoscope, setHoroscope] = useState<DailyHoroscope | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [horoscopeSaved, setHoroscopeSaved] = useState(false);
  const [horoscopeSaving, setHoroscopeSaving] = useState(false);

  const handleSaveHoroscope = useCallback(async () => {
    if (!horoscope || !session) return;
    setHoroscopeSaving(true);
    try {
      const res = await fetch('/api/grimoire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          type: 'journal',
          title: `${horoscope.sign} Horoscope — ${formatHoroscopeDate(horoscope.date, { month: 'long', day: 'numeric', year: 'numeric' })}`,
          content: `${horoscope.headline}\n\n${horoscope.body}\n\n${horoscope.planetNote}`,
          notes: [
            horoscope.moonContext ? `Moon: ${horoscope.moonContext}` : '',
            horoscope.risingContext ? `Rising: ${horoscope.risingContext}` : '',
            horoscope.do.length ? `Do: ${horoscope.do.join(', ')}` : '',
            horoscope.dont.length ? `Don't: ${horoscope.dont.join(', ')}` : '',
          ].filter(Boolean).join('\n'),
          tags: `horoscope,${horoscope.sign.toLowerCase()}`,
          entryDate: horoscope.date,
          metadata: { sign: horoscope.sign, source: 'horoscope' },
        }),
      });
      if (!res.ok) throw new Error('Failed');
      setHoroscopeSaved(true);
    } catch {
      // silently fail — button stays enabled so user can retry
    } finally {
      setHoroscopeSaving(false);
    }
  }, [horoscope, session]);

  const fetchHoroscope = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(request.url + (sharedSign ? '&sign=' + sharedSign : ''), { signal, cache: 'no-store' });
      if (signal?.aborted) return;
      if (res.status === 400) {
        const data = await res.json() as { error: string };
        if (signal?.aborted) return;
        if (data.error === 'no_birth_date') {
          setError('birth_date');
          return;
        }
      }
      if (!res.ok) throw new Error('Failed to load horoscope');
      const data = await res.json() as DailyHoroscope;
      if (!signal?.aborted) setHoroscope(data);
    } catch {
      if (!signal?.aborted) setError('failed');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [request, sharedSign]);

  useEffect(() => {
    // A link that names a sign need not wait for the sign-in check: the server gives members their own reading.
    if (!memberId && !sharedSign) { if (!waiting) setHoroscope(null); return; }
    const controller = new AbortController();
    void fetchHoroscope(controller.signal);
    return () => controller.abort();
  }, [memberId, waiting, sharedSign, fetchHoroscope]);

  useEffect(() => { setHoroscopeSaved(false); }, [horoscope?.date]);
  const dateLabel = formatHoroscopeDate(horoscope?.date ?? request.date);

  return (
    <>
      <Helmet>
        <title>Free Daily Horoscope for Every Zodiac Sign | Spellful</title>
        <meta name="description" content="Read today’s free horoscope for all 12 zodiac signs, from Aries to Pisces. Short daily readings with something to do and something to leave alone." />
        <meta property="og:title" content={preview.title} />
        <meta property="og:description" content="Get your personalized daily horoscope on Spellful — free astrology readings based on your birth chart." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={sharedSign ? horoscopeLink(sharedSign) : 'https://spellful.com/horoscope'} />
        <meta property="og:image" content={preview.image} />
        <meta property="og:image:secure_url" content={preview.image} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:alt" content={preview.title} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={preview.title} />
        <meta name="twitter:description" content="Get your personalized daily horoscope on Spellful — free astrology readings based on your birth chart." />
        <meta name="twitter:image" content={preview.image} />
        <meta name="twitter:image:alt" content={preview.title} />
      </Helmet>

      <main className="relative min-h-screen pt-8 pb-32 px-6 overflow-hidden">
        <MoonNightSky moonPosition="top-right" moonSize={72} opacity={0.55} shootingStars={true} />
        <TwinkleStars count={34} opacity={0.45} />
        <div className="relative z-10 max-w-xl mx-auto">

          {/* ── Loading ── */}
          {(loading || (isPending && sharedSign && !horoscope)) && (
            <div className="flex flex-col items-center justify-center py-32 gap-4">
              <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              <p className="text-sm text-muted-foreground" style={{ fontFamily: 'var(--font-sans)' }}>{hc.loadingText}</p>
            </div>
          )}

          {/* ── Not signed in ── */}
          {!session && !sharedSign && (
            <div className="text-center py-12">
              <p className="text-4xl mb-6">✦</p>
              <h1 className="text-3xl mb-4" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>Daily Horoscope</h1>
              <p className="text-muted-foreground mb-8" style={{ fontFamily: 'var(--font-sans)' }}>Choose your Sun sign for today’s reading.</p>
              <HoroscopeSigns current={null} />
              <p className="mt-8 text-left leading-relaxed text-muted-foreground">Each sign has its own short reading, and a new one appears every day. Start with your Sun sign, the one that matches your birthday. If you know your Rising sign, read that one too. Not sure? <Link to="/birth-chart" className="text-primary underline underline-offset-4">Cast a free birth chart</Link> to find it.</p>
              <p className="mb-4 mt-10 text-muted-foreground">{hc.signInPrompt}</p>
              <Link
                to="/login?redirect=%2Fhoroscope"
                className="inline-block px-8 py-3 rounded-full text-sm font-medium transition-all"
                style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))', fontFamily: 'var(--font-sans)' }}
              >
                {hc.signInButton}
              </Link>
            </div>
          )}

          {/* ── No birth date ── */}
          {!loading && error === 'birth_date' && (
            <div className="text-center py-32">
              <p className="text-4xl mb-6">☽</p>
              <h1 className="text-3xl mb-4" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>{hc.noBirthDateHeading}</h1>
              <p className="text-muted-foreground mb-8 max-w-sm mx-auto" style={{ fontFamily: 'var(--font-sans)' }}>
                {hc.noBirthDateBody}
              </p>
              <BirthDateForm onSaved={() => void fetchHoroscope()} />
            </div>
          )}

          {/* ── Error ── */}
          {!loading && error === 'failed' && (
            <div className="text-center py-32">
              <p className="text-muted-foreground mb-4" style={{ fontFamily: 'var(--font-sans)' }}>Could not load your horoscope.</p>
              <button
                onClick={() => void fetchHoroscope()}
                className="text-sm px-6 py-2 rounded-full"
                style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)' }}
              >
                Try again
              </button>
            </div>
          )}

          {/* ── Reading ── */}
          {!loading && horoscope && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: 'easeOut' as const }}
            >
              {/* Eyebrow */}
              <div className="flex items-center justify-between mb-14">
                <div className="flex flex-col gap-1">
                  <p
                    style={{
                      fontFamily: 'var(--font-sans)',
                      fontSize: '0.65rem',
                      letterSpacing: '0.22em',
                      textTransform: 'uppercase',
                      color: 'hsl(var(--muted-foreground))',
                    }}
                  >
                    {hc.eyebrow}
                  </p>
                  <p
                    style={{
                      fontFamily: 'var(--font-heading)',
                      fontSize: '0.95rem',
                      fontStyle: 'italic',
                      color: 'hsl(var(--muted-foreground))',
                    }}
                  >
                    {dateLabel}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <ZodiacIcon sign={horoscope.sign} size={36} className="block" />
                  <span
                    style={{
                      fontFamily: 'var(--font-heading)',
                      fontSize: '1rem',
                      fontStyle: 'italic',
                      letterSpacing: '0.04em',
                      color: 'hsl(var(--primary))',
                    }}
                  >
                    {horoscope.sign}
                  </span>
                </div>
              </div>

              {/* Headline — Spellful large serif */}
              <h1
                style={{
                  fontFamily: 'var(--font-heading)',
                  fontSize: 'clamp(2.6rem, 7vw, 4.5rem)',
                  lineHeight: 1.08,
                  fontWeight: 300,
                  color: 'hsl(var(--foreground))',
                  marginBottom: '2.5rem',
                  letterSpacing: '0.01em',
                  fontStyle: 'italic',
                }}
              >
                {horoscope.headline}
              </h1>

              {/* Body */}
              <p
                style={{
                  fontFamily: 'var(--font-heading)',
                  fontSize: 'clamp(1.1rem, 2.5vw, 1.3rem)',
                  lineHeight: 1.75,
                  fontWeight: 400,
                  color: 'hsl(var(--foreground))',
                  marginBottom: '2rem',
                }}
              >
                {horoscope.body}
              </p>

              {/* Planet note */}
              <p
                style={{
                  fontFamily: 'var(--font-heading)',
                  fontSize: '1rem',
                  lineHeight: 1.7,
                  fontStyle: 'italic',
                  fontWeight: 400,
                  color: 'hsl(var(--accent))',
                  marginBottom: '3.5rem',
                  paddingLeft: '1.25rem',
                  borderLeft: '1px solid hsl(var(--primary) / 0.5)',
                }}
              >
                {horoscope.planetNote}
              </p>

              {/* Moon & Rising context — only shown when the user has these stored */}
              {(horoscope.moonContext || horoscope.risingContext) && (
                <div
                  style={{
                    borderTop: '1px solid hsl(var(--border))',
                    paddingTop: '2rem',
                    marginBottom: '3rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1.25rem',
                  }}
                >
                  {horoscope.moonContext && (
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                      <span style={{ color: 'hsl(var(--accent))', fontSize: '1rem', lineHeight: 1.7, flexShrink: 0 }}>☽</span>
                      <p style={{ fontFamily: 'var(--font-heading)', fontSize: '0.95rem', lineHeight: 1.7, fontStyle: 'italic', color: 'hsl(var(--muted-foreground))' }}>
                        {horoscope.moonContext}
                      </p>
                    </div>
                  )}
                  {horoscope.risingContext && (
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                      <span style={{ color: 'hsl(var(--accent))', fontSize: '1rem', lineHeight: 1.7, flexShrink: 0 }}>↑</span>
                      <p style={{ fontFamily: 'var(--font-heading)', fontSize: '0.95rem', lineHeight: 1.7, fontStyle: 'italic', color: 'hsl(var(--muted-foreground))' }}>
                        {horoscope.risingContext}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* How We Calculate This */}
              <div style={{ marginBottom: '2rem', textAlign: 'right' }}>
                <a
                  href="/astronomical-accuracy#zodiac-placement"
                  className="text-xs underline opacity-50 hover:opacity-90 transition-opacity"
                  style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}
                >
                  How we calculate this →
                </a>
              </div>

              {/* Do / Don't — Spellful two-column */}
              <div
                style={{
                  borderTop: '1px solid hsl(var(--border))',
                  paddingTop: '2.5rem',
                  marginBottom: '3rem',
                }}
              >
                <div className="grid grid-cols-2 gap-10">
                  <div>
                    <p
                      style={{
                        fontFamily: 'var(--font-sans)',
                        fontSize: '0.6rem',
                        letterSpacing: '0.28em',
                        textTransform: 'uppercase',
                        color: 'hsl(var(--primary) / 0.7)',
                        marginBottom: '1.5rem',
                      }}
                    >
                      {hc.doLabel}
                    </p>
                    <div className="flex flex-col gap-4">
                      {horoscope.do.map((item, i) => (
                        <p
                          key={i}
                          style={{
                            fontFamily: 'var(--font-heading)',
                            fontSize: 'clamp(1.2rem, 3vw, 1.5rem)',
                            lineHeight: 1.2,
                            fontWeight: 400,
                            color: 'hsl(var(--foreground))',
                          }}
                        >
                          {item}
                        </p>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p
                      style={{
                        fontFamily: 'var(--font-sans)',
                        fontSize: '0.6rem',
                        letterSpacing: '0.28em',
                        textTransform: 'uppercase',
                        color: 'hsl(var(--primary) / 0.7)',
                        marginBottom: '1.5rem',
                      }}
                    >
                      {hc.dontLabel}
                    </p>
                    <div className="flex flex-col gap-4">
                      {horoscope.dont.map((item, i) => (
                        <p
                          key={i}
                          style={{
                            fontFamily: 'var(--font-heading)',
                            fontSize: 'clamp(1.2rem, 3vw, 1.5rem)',
                            lineHeight: 1.2,
                            fontWeight: 400,
                            fontStyle: 'italic',
                            color: 'hsl(var(--accent))',
                          }}
                        >
                          {item}
                        </p>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Share + Save to Grimoire */}
              <div
                style={{
                  borderTop: '1px solid hsl(var(--border))',
                  paddingTop: '2rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '1rem',
                }}
              >
                <p
                  className="text-xs"
                  style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}
                >
                  {hc.dateUpdatesNote}
                </p>
                <div className="flex items-center gap-3 flex-wrap">
                  {session && (
                    <button
                      onClick={() => void handleSaveHoroscope()}
                      disabled={horoscopeSaving || horoscopeSaved}
                      className="flex items-center gap-2 text-sm px-5 py-2.5 rounded-full transition-all duration-200 disabled:opacity-60"
                      style={{
                        background: horoscopeSaved ? 'hsl(var(--success) / 0.15)' : 'hsl(var(--muted))',
                        color: horoscopeSaved ? 'hsl(var(--success))' : 'hsl(var(--primary))',
                        border: horoscopeSaved ? '1px solid hsl(var(--success) / 0.4)' : '1px solid hsl(var(--primary) / 0.3)',
                        fontFamily: 'var(--font-sans)',
                        letterSpacing: '0.06em',
                      }}
                    >
                      {horoscopeSaved ? '✓ Saved to Grimoire' : horoscopeSaving ? 'Saving…' : '📖 Save to Grimoire'}
                    </button>
                  )}
                  {session && <ReadingFeedShare reading={horoscopeSnapshot(horoscope)} />}
                  <SharePanel horoscope={horoscope} />
                </div>
              </div>
              {guestSign && (
                <div className="mt-12 flex flex-col gap-10">
                  <GuestJoinPrompt heading="Make it yours" returnTo="/horoscope"
                    body="Create a free account for a reading that also draws on your Moon and Rising signs." />
                  <section>
                    <h2 className="mb-4 text-center font-heading text-2xl text-foreground">Not {/^[AEIOU]/.test(guestSign) ? 'an' : 'a'} {guestSign}?</h2>
                    <HoroscopeSigns current={guestSign} />
                  </section>
                </div>
              )}
            </motion.div>
          )}

        </div>
      </main>
    </>
  );
}
