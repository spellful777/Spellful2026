import AstroEventDetail from '@/components/AstroEventDetail';
import React, { useState, useEffect, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '@/lib/auth/auth-client';
import { markCommunityNotificationsRead, notificationReplySummaryKey } from '@/lib/notification-state';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { Bell, Mail, Stars, Moon, BookOpen, Orbit, PenLine, CircleDot, ChevronRight, Sparkles } from 'lucide-react';
import { useSocialSummary } from '@/hooks/useSocialSummary';
import type { DailyHoroscope } from '@/lib/horoscope-engine';
import { formatHoroscopeDate } from '@/lib/horoscope-date';
import { useLocalHoroscopeRequest } from '@/lib/use-local-horoscope-request';
import { getUpcomingEvents, formatEventDate, formatEventDay } from '@/lib/astro-feed';
import type { AstroEvent } from '@/lib/astro-feed';
import HoroscopeShareMenu from '@/components/HoroscopeShareMenu';
import ZodiacIcon from '@/components/ZodiacIcon';
import { HomeMoonSummary, MoonCycleStrip, useHomeMoon } from './HomeMoonCycle';
import { CovenConversation } from './CovenConversation';
import { CommunityPostBody } from './CommunityPostBody';
import { sparkReplyPath } from '@/lib/spark-comments';
import TwinkleStars from '@/components/TwinkleStars';
import cosmicCalendarWordmark from '@/assets/cosmic-calendar-wordmark.png';

// ─── Inner Universe grid items ────────────────────────────────────────────────
const UNIVERSE_ITEMS = [
  { href: '/tarot', icon: Stars, label: 'Tarot' },
  { href: '/moon-ritual', icon: Moon, label: 'Rituals' },
  { href: '/grimoire', icon: BookOpen, label: 'Grimoire' },
  { href: '/astrology', icon: Orbit, label: 'Astrology' },
  { href: '/dream-journal', icon: PenLine, label: 'Journal' },
  { href: '/birth-chart', icon: CircleDot, label: 'Birth Chart' },
];

// ─── Compact card wrapper ─────────────────────────────────────────────────────
function CompactCard({
  children, href, delay = 0,
}: {
  children: React.ReactNode;
  href: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.4, delay, ease: 'easeOut' as const }}
    >
      <Link
        to={href}
        className="flex items-center justify-between w-full rounded-2xl px-4 py-4 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        style={{
          background: 'hsl(var(--card))',
          border: '1px solid hsl(var(--border))',
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLAnchorElement).style.borderColor = 'hsl(var(--primary) / 0.4)';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLAnchorElement).style.borderColor = 'hsl(var(--border))';
        }}
        onTouchStart={(e) => {
          const el = e.currentTarget as HTMLAnchorElement;
          el.classList.remove('tile-magical-glow');
          void el.offsetWidth;
          el.classList.add('tile-magical-glow');
          el.style.borderColor = 'hsl(var(--primary) / 0.6)';
        }}
        onTouchEnd={(e) => {
          (e.currentTarget as HTMLAnchorElement).style.borderColor = 'hsl(var(--border))';
        }}
      >
        {children}
      </Link>
    </motion.div>
  );
}

// ─── Tonight's Moon card ──────────────────────────────────────────────────────
// ─── Your Daily Guidance card — full inline layout, no extra click ────────────
function useDailyGuidance() {
  const request = useLocalHoroscopeRequest();
  const [horoscope, setHoroscope] = useState<DailyHoroscope | null>(null);
  const [noBirthDate, setNoBirthDate] = useState(false);

  const fetchHoroscope = useCallback(async (signal: AbortSignal) => {
    try {
      const res = await fetch(request.url, { signal, cache: 'no-store' });
      if (signal.aborted) return;
      if (res.status === 400) {
        const data = await res.json() as { error: string };
        if (signal.aborted) return;
        if (data.error === 'no_birth_date') { setNoBirthDate(true); setHoroscope(null); return; }
      }
      if (!res.ok) return;
      const data = await res.json() as DailyHoroscope;
      if (!signal.aborted) { setNoBirthDate(false); setHoroscope(data); }
    } catch { /* silent */ }
  }, [request]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchHoroscope(controller.signal);
    return () => controller.abort();
  }, [fetchHoroscope]);

  return { horoscope, noBirthDate };
}

function DailyGuidanceCard({ horoscope, noBirthDate }: ReturnType<typeof useDailyGuidance>) {
  const [expanded, setExpanded] = useState(false);
  // ── No birth date ──
  if (noBirthDate) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.15 }}
        className="rounded-2xl px-5 py-5"
        style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
      >
        <p className="text-xs uppercase tracking-widest mb-3" style={{ color: 'hsl(var(--primary))', fontFamily: 'var(--font-sans)', letterSpacing: '0.18em', fontSize: '0.65rem' }}>
          Your Day at a Glance
        </p>
        <p style={{ fontFamily: 'var(--font-heading)', fontSize: '1.4rem', fontStyle: 'italic', color: 'hsl(var(--foreground))' }}>
          Add your birth date to unlock your daily reading.
        </p>
        <Link
          to="/account"
          className="inline-block mt-4 text-xs uppercase tracking-widest transition-opacity hover:opacity-70"
          style={{ color: 'hsl(var(--primary))', fontFamily: 'var(--font-sans)', letterSpacing: '0.18em' }}
        >
          Update Account →
        </Link>
      </motion.div>
    );
  }

  // ── Loading skeleton ──
  if (!horoscope) {
    return (
      <div
        className="rounded-2xl px-5 py-5 animate-pulse"
        style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
      >
        <div className="h-2.5 w-32 rounded mb-5" style={{ background: 'hsl(var(--muted))' }} />
        <div className="h-10 w-4/5 rounded mb-4" style={{ background: 'hsl(var(--muted))' }} />
        <div className="h-4 w-full rounded mb-2" style={{ background: 'hsl(var(--muted))' }} />
        <div className="h-4 w-5/6 rounded mb-2" style={{ background: 'hsl(var(--muted))' }} />
        <div className="h-4 w-3/4 rounded mb-5" style={{ background: 'hsl(var(--muted))' }} />
        <div className="h-14 w-full rounded mb-5" style={{ background: 'hsl(var(--muted))' }} />
        <div className="grid grid-cols-2 gap-4">
          <div className="h-24 rounded" style={{ background: 'hsl(var(--muted))' }} />
          <div className="h-24 rounded" style={{ background: 'hsl(var(--muted))' }} />
        </div>
      </div>
    );
  }

  const dateLabel = formatHoroscopeDate(horoscope.date);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.15 }}
      className="min-w-0 rounded-2xl px-4 pt-4 pb-3 sm:px-5 sm:pt-5"
      style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
    >
      <header className="mb-4 border-b border-primary/20 pb-4">
        <h2 className="mb-2 font-sans text-sm font-medium uppercase tracking-widest text-primary">
          Your Day at a Glance
        </h2>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
          <ZodiacIcon sign={horoscope.sign} size={52} />
          <div className="min-w-0">
            <p className="font-heading text-2xl leading-tight text-foreground">{horoscope.sign}</p>
            <time dateTime={horoscope.date} className="block font-sans text-sm leading-snug text-muted-foreground">
              {dateLabel}
            </time>
          </div>
        </div>
      </header>

      {/* Large italic headline */}
      <h3
        className="mb-3 leading-tight"
        style={{
          fontFamily: 'var(--font-heading)',
          fontSize: 'clamp(1.8rem, 7vw, 2.6rem)',
          fontWeight: 300,
          fontStyle: 'italic',
          color: 'hsl(var(--foreground))',
        }}
      >
        {horoscope.headline}
      </h3>

      {/* Body paragraph */}
      <p
        className={`mb-2 md:mb-5 leading-relaxed ${expanded ? "" : "line-clamp-3 md:line-clamp-none"}`}
        style={{
          fontFamily: 'var(--font-heading)',
          fontSize: '1rem',
          fontWeight: 400,
          color: 'hsl(var(--foreground) / 0.85)',
          lineHeight: 1.75,
        }}
      >
        {horoscope.body}
      </p>

      <button type="button" className="md:hidden min-h-11 text-sm text-primary" aria-expanded={expanded}
        aria-controls="full-home-forecast" onClick={() => setExpanded(value => !value)}>
        {expanded ? 'Show less' : 'Read full forecast'}
      </button>
      <div id="full-home-forecast" className={expanded ? "" : "hidden md:block"}>
      {/* Planet note blockquote */}
      {horoscope.planetNote && (
        <blockquote
          className="mb-5 pl-4"
          style={{ borderLeft: '2px solid hsl(var(--primary) / 0.4)' }}
        >
          <p
            style={{
              fontFamily: 'var(--font-heading)',
              fontSize: '0.95rem',
              fontStyle: 'italic',
              color: 'hsl(var(--muted-foreground))',
              lineHeight: 1.65,
            }}
          >
            {horoscope.planetNote}
          </p>
        </blockquote>
      )}

      {/* How we calculate link */}
      <div className="flex justify-end mb-5">
        <Link
          to="/horoscope"
          className="text-xs transition-opacity hover:opacity-70"
          style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)', textDecoration: 'underline', textUnderlineOffset: '3px' }}
        >
          How we calculate this →
        </Link>
      </div>

      {/* Divider */}
      <div className="mb-5" style={{ borderTop: '1px solid hsl(var(--border))' }} />

      {/* DO / DON'T full columns */}
      <div className="grid grid-cols-2 gap-6 mb-5">
        <div>
          <p
            className="text-xs uppercase mb-4"
            style={{ color: 'hsl(var(--primary))', fontFamily: 'var(--font-sans)', letterSpacing: '0.28em', fontSize: '0.65rem' }}
          >
            Do
          </p>
          <div className="flex flex-col gap-3">
            {horoscope.do.map((item, i) => (
              <p
                key={i}
                style={{
                  fontFamily: 'var(--font-heading)',
                  fontSize: '1.05rem',
                  fontWeight: 400,
                  color: 'hsl(var(--foreground))',
                  lineHeight: 1.3,
                }}
              >
                {item}
              </p>
            ))}
          </div>
        </div>
        <div>
          <p
            className="text-xs uppercase mb-4"
            style={{ color: 'hsl(var(--primary))', fontFamily: 'var(--font-sans)', letterSpacing: '0.28em', fontSize: '0.65rem' }}
          >
            Don&apos;t
          </p>
          <div className="flex flex-col gap-3">
            {horoscope.dont.map((item, i) => (
              <p
                key={i}
                style={{
                  fontFamily: 'var(--font-heading)',
                  fontSize: '1.05rem',
                  fontStyle: 'italic',
                  color: 'hsl(var(--accent))',
                  lineHeight: 1.3,
                }}
              >
                {item}
              </p>
            ))}
          </div>
        </div>
      </div>

      {/* Divider */}
      <div className="mb-4" style={{ borderTop: '1px solid hsl(var(--border))' }} />

      {/* Footer */}
      <p
        className="text-xs text-center"
        style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}
      >
        Updates at local midnight · Returns tomorrow
      </p>
      </div>
      <div role="group" aria-label="Share your forecast" className="mt-2 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        <HoroscopeShareMenu horoscope={horoscope} />
      </div>
    </motion.div>
  );
}

// ─── Inner Universe grid ──────────────────────────────────────────────────────
function HomeActivity() {
  const userId = useSession().session?.user?.id;
  const queryClient = useQueryClient();
  const summary = useSocialSummary();
  const [unreadMessages, setUnreadMessages] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function refreshUnread() {
      if (document.hidden || pending || controller.signal.aborted) return;
      pending = true;
      try {
        const response = await fetch('/api/conversations', { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) return;
        type ConversationCount = { unreadCount?: number };
        const raw = await response.json() as ConversationCount[] | { conversations?: ConversationCount[] };
        const conversations = Array.isArray(raw) ? raw : raw.conversations;
        if (!Array.isArray(conversations) || controller.signal.aborted) return;
        setUnreadMessages(conversations.reduce((total, conversation) =>
          total + (Number.isFinite(conversation.unreadCount) ? Math.max(0, Math.floor(conversation.unreadCount!)) : 0), 0));
      } catch { /* Keep the last confirmed unread count. */ }
      finally { pending = false; }
    }
    void refreshUnread();
    const timer = window.setInterval(refreshUnread, 15000);
    window.addEventListener('focus', refreshUnread);
    document.addEventListener('visibilitychange', refreshUnread);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshUnread);
      document.removeEventListener('visibilitychange', refreshUnread);
    };
  }, []);
  type RecentReply = { id: number; postId: number; replyId: number; title: string; author: string; body: string };
  const { data: activity } = useQuery({
    queryKey: notificationReplySummaryKey(userId),
    queryFn: async ({ signal }): Promise<{ unreadReplies: number; latestReply?: RecentReply | null }> => {
      const result = await fetch('/api/community/notifications?summary=1', { signal, cache: 'no-store', credentials: 'include' });
      if (!result.ok) throw new Error('Activity could not be loaded.');
      return result.json();
    },
    enabled: !!userId,
    staleTime: 15_000,
    refetchInterval: 15_000,
    refetchOnWindowFocus: 'always',
  });
  const requests = summary?.pendingRequests ?? 0;
  const replies = activity?.unreadReplies ?? 0;
  const latest = activity?.latestReply;
  function read(id: number) {
    if (userId) void markCommunityNotificationsRead(queryClient, userId, { ids: [id] }).catch(() => undefined);
  }
  return <><section aria-label="Updates and messages" className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2">
    <Link to="/community/notifications" className="coven-press flex min-h-12 min-w-0 items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground transition-shadow hover:border-primary/50 active:shadow-[0_0_12px_hsl(var(--primary)/0.18)] focus-visible:ring-2 focus-visible:ring-primary" style={{ fontFamily: 'var(--font-sans)' }}>
      <Bell className="size-5 shrink-0 text-primary" strokeWidth={1.6} aria-hidden="true" />
      <span className="min-w-0 flex-1"><span className="block leading-tight">Activity</span>
        {(replies > 0 || requests > 0) && <span className="block text-xs text-muted-foreground">
          {[replies && `${replies} new ${replies === 1 ? 'reply' : 'replies'}`,
            requests && `${requests} Coven ${requests === 1 ? 'request' : 'requests'}`].filter(Boolean).join(' · ')}
        </span>}
      </span>
      <ChevronRight className="size-4 shrink-0 text-primary/60" aria-hidden="true" />
    </Link>
    <Link to="/messages" className="coven-press flex min-h-12 min-w-0 items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground transition-shadow hover:border-primary/50 active:shadow-[0_0_12px_hsl(var(--primary)/0.18)] focus-visible:ring-2 focus-visible:ring-primary" style={{ fontFamily: 'var(--font-sans)' }}>
      <Mail className="size-5 shrink-0 text-primary" strokeWidth={1.6} aria-hidden="true" /> <span className="whitespace-nowrap leading-tight">Inbox</span>
      {unreadMessages > 0 && <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground tabular-nums" aria-label={`${unreadMessages} unread ${unreadMessages === 1 ? 'message' : 'messages'}`}>{unreadMessages > 99 ? '99+' : unreadMessages}</span>}
    </Link>
  </section>
    {latest ? <article className="coven-invitation">
      <div className="coven-invitation-byline"><span>{latest.author || 'A member'} replied to you</span></div>
      <h2>{latest.title}</h2>
      <div className="coven-reply-preview line-clamp-2"><CommunityPostBody html={latest.body || 'Shared a reply'} /></div>
      <div className="coven-invitation-actions"><Link to={sparkReplyPath(latest.postId, latest.replyId)}
        onClick={() => read(latest.id)}>Continue conversation</Link></div>
    </article> : activity && <CovenConversation source="guidance" label="Daily guidance in Coven" />}
  </>;
}

function InnerUniverseGrid() {
  return <section aria-labelledby="home-universe">
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <h2 id="home-universe" className="min-w-0 flex-1"><img src="data:image/png;base64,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" alt="Your Inner Universe" width={360} height={64} className="block h-auto w-full max-w-[230px] sm:max-w-[280px]" /></h2>
      <Link to="/dashboard" className="inline-flex min-h-10 shrink-0 items-center text-xs text-primary">Explore All →</Link>
    </div>
    <div className="grid grid-cols-3 gap-1.5">
      {UNIVERSE_ITEMS.map(({ href, icon: Icon, label }) => <Link key={href} to={href}
        className="coven-press flex min-h-12 min-w-0 items-center gap-1.5 rounded-xl border border-border bg-card px-2 text-xs text-foreground transition-shadow hover:border-primary/50 active:shadow-[0_0_12px_hsl(var(--primary)/0.18)] focus-visible:ring-2 focus-visible:ring-primary sm:gap-2 sm:px-3 sm:text-sm"
        style={{ fontFamily: 'var(--font-sans)' }}>
        <Icon className="size-4 shrink-0 text-primary sm:size-5" strokeWidth={1.6} aria-hidden="true" />
        <span className="min-w-0 leading-tight">{label}</span>
      </Link>)}
    </div>
  </section>;
}

function CosmicWeatherStrip({ forecast }: { forecast: DailyHoroscope | null }) {
  const distinct = (forecast as (DailyHoroscope & { cosmicInsight?: string }) | null)?.cosmicInsight?.trim();
  const today = new Date();
  const date = today.toISOString().slice(0, 10);
  const event = getUpcomingEvents(today, 2).find(item => item.category !== 'moon' &&
    item.date.toISOString().slice(0, 10) === date);
  const insight = distinct || event?.detail;
  const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  if (!insight || !forecast || [forecast.planetNote, forecast.body].some(part => part && normalize(part).includes(normalize(insight)))) return null;
  return <details className="rounded-xl border border-border bg-card p-3">
    <summary className="cursor-pointer text-sm font-semibold text-primary">Cosmic Weather
      <span className="cosmic-weather-preview mt-1 line-clamp-1 text-sm font-normal text-muted-foreground">{insight}</span>
    </summary>
    <p className="mt-1 text-sm text-muted-foreground">{insight}</p>
  </details>;
}

// ─── Cosmic Calendar card ─────────────────────────────────────────────────────
// Category colour map for compact calendar rows
const CAL_COLOR: Record<AstroEvent['category'], string> = {
  moon:    'hsl(var(--accent))',
  planet:  'hsl(var(--primary))',
  sun:     'hsl(var(--astro-sun-color))',
  eclipse: 'hsl(var(--destructive))',
  sabbat:  'hsl(var(--secondary))',
};

function CosmicCalendarCard() {
  const [events, setEvents] = useState<AstroEvent[]>([]);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  useEffect(() => {
    const id = setTimeout(() => {
      setEvents(getUpcomingEvents(new Date(), 30));
    }, 0);
    return () => clearTimeout(id);
  }, []);

  const visible = events.slice(0, 5);
  const todayStr = new Date().toDateString();

  function toggleExpand(i: number) {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i); else next.add(i);
      return next;
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.27 }}
      className="rounded-2xl overflow-hidden"
      style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
    >
      {/* Header */}
      <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3">
        <h2 className="min-w-0">
          <img src={cosmicCalendarWordmark} alt="Cosmic Calendar" width={880} height={141} className="block h-auto w-44 max-w-full" />
        </h2>
        <Link
          to="/calendar"
          className="shrink-0 whitespace-nowrap text-xs transition-opacity hover:opacity-70"
          style={{ color: 'hsl(var(--primary))', fontFamily: 'var(--font-sans)' }}
        >
          View All →
        </Link>
      </div>

      {/* Event rows */}
      <div className="px-5 pb-5 flex flex-col">
        {visible.length === 0 && (
          <p className="text-xs py-4 text-center" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
            Loading events…
          </p>
        )}
        {visible.map((ev, i) => {
          const isToday = ev.date.toDateString() === todayStr;
          const color = CAL_COLOR[ev.category];
          const isOpen = expanded.has(i);
          const hasPractices = ev.practices && ev.practices.length > 0;

          return (
            <div
              key={`${ev.label}-${i}`}
              style={{ borderTop: i > 0 ? '1px solid hsl(var(--border))' : undefined }}
            >
              {/* Main row */}
              <button
                type="button"
                onClick={() => { if (hasPractices) toggleExpand(i); }}
                className="w-full flex items-start gap-3 text-left"
                style={{
                  cursor: hasPractices ? 'pointer' : 'default',
                  background: 'none',
                  border: 'none',
                  padding: '12px 0',
                  width: '100%',
                }}
                aria-expanded={hasPractices ? isOpen : undefined}
              >
                {/* Date column */}
                <div className="shrink-0 w-10 text-right">
                  <p className="text-xs font-semibold leading-tight" style={{ color, fontFamily: 'var(--font-sans)' }}>
                    {formatEventDay(ev.date)}
                  </p>
                  <p className="text-xs leading-tight" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
                    {formatEventDate(ev.date)}
                  </p>
                </div>
                {/* Dot */}
                <div className="shrink-0 mt-1.5 w-2 h-2 rounded-full" style={{ background: color }} />
                {/* Label + glyph */}
                <div className="min-w-0 flex-1">
                  <p
                    className="text-sm leading-snug"
                    style={{
                      fontFamily: 'var(--font-heading)',
                      fontStyle: 'italic',
                      color: isToday ? color : 'hsl(var(--foreground))',
                    }}
                  >
                    <span className="mr-1.5 not-italic">{ev.glyph}</span>
                    {ev.label}
                    {isToday && (
                      <span className="ml-2 text-xs not-italic" style={{ color, fontFamily: 'var(--font-sans)' }}>
                        Today
                      </span>
                    )}
                  </p>
                  {ev.detail && (
                    <p className="text-xs mt-0.5 leading-snug" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
                      <AstroEventDetail event={ev} />
                    </p>
                  )}
                </div>
                {/* Chevron */}
                {hasPractices && (
                  <div
                    className="shrink-0 mt-1 transition-transform duration-200"
                    style={{
                      transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      color: 'hsl(var(--muted-foreground))',
                    }}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                      <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                )}
              </button>

              {/* Expandable practices drawer */}
              {hasPractices && isOpen && (
                <div
                  className="pb-3 pl-14 pr-1"
                  style={{ borderTop: '1px dashed hsl(var(--border))' }}
                >
                  <p
                    className="pt-2 pb-1.5 font-semibold uppercase"
                    style={{ color, fontFamily: 'var(--font-sans)', fontSize: '0.65rem', letterSpacing: '0.06em' }}
                  >
                    ✦ Practices &amp; Rituals
                  </p>
                  <ul className="flex flex-col gap-1.5">
                    {ev.practices.map((p, pi) => (
                      <li
                        key={pi}
                        className="flex items-start gap-2 text-xs leading-snug"
                        style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)' }}
                      >
                        <span style={{ color, flexShrink: 0, marginTop: '0.1em' }}>◆</span>
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}


// ─── Main component ───────────────────────────────────────────────────────────
export default function CommandCenter({ name }: { name?: string | null }) {
  const firstName = name?.trim().split(/\s+/)[0];
  const guidance = useDailyGuidance();

  const moon = useHomeMoon();

  return (
    <section
      aria-labelledby="home-sanctuary-title"
      className="mx-auto max-w-6xl"
      style={{ background: 'hsl(var(--background))' }}
    >
      <motion.header
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative overflow-hidden px-4 pb-5 pt-8 text-center sm:text-left"
      >
        <TwinkleStars count={32} opacity={0.55} />
        <div className="relative mb-3 flex items-center justify-center gap-4 sm:justify-between">
          <div className="min-w-0">
            <h1
              id="home-sanctuary-title"
              className="mb-1 break-words font-normal leading-tight text-foreground"
              style={{ fontFamily: 'var(--font-heading)', fontSize: 'clamp(1.8rem, 4vw, 2.6rem)' }}
            >
              {firstName ? `${firstName}'s Sanctuary` : 'Your Sanctuary'}
            </h1>
            <p className="text-[0.95rem] font-light italic text-muted-foreground" style={{ fontFamily: 'var(--font-heading)' }}>
              The stars are brighter with you here.
            </p>
          </div>
          <Link
            to="/dashboard"
            className="hidden shrink-0 items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs text-primary-foreground sm:inline-flex"
            style={{ fontFamily: 'var(--font-sans)', letterSpacing: '0.06em' }}
          >
            <Sparkles size={13} aria-hidden="true" />
            My Sanctuary
          </Link>
        </div>
        <MoonCycleStrip moon={moon} />
      </motion.header>

      {/* ── Cards stack ── */}
      <div className="px-4 pb-8 flex flex-col gap-3">
        <CompactCard href="/moon-ritual" delay={0.1}>
          <HomeMoonSummary moon={moon} />
          <ChevronRight className="ml-3 size-4 shrink-0 text-primary/50" aria-hidden="true" />
        </CompactCard>
        <DailyGuidanceCard {...guidance} />
        <HomeActivity />
        <InnerUniverseGrid />
        <Link to="/community" className="coven-press relative isolate flex min-h-12 items-center gap-2 overflow-hidden rounded-xl border border-border bg-card px-3 text-sm text-primary transition-shadow hover:border-primary/50 active:shadow-[0_0_12px_hsl(var(--primary)/0.18)] focus-visible:ring-2 focus-visible:ring-primary" style={{ fontFamily: 'var(--font-sans)' }}>
          <span className="relative shrink-0" aria-hidden="true"><Moon className="size-5" strokeWidth={1.6} /><Sparkles className="absolute -right-1 -top-1 size-3" strokeWidth={1.5} /></span>
          <span className="relative z-10 whitespace-nowrap">For You</span>
          <svg className="pointer-events-none ml-auto h-9 w-[48%] text-primary" viewBox="0 0 180 36" fill="none" aria-hidden="true" focusable="false">
            <path d="M1 27 C35 43 55 2 90 15 S135 36 179 5" stroke="currentColor" strokeOpacity=".22" strokeDasharray="1 5" strokeLinecap="round" />
            <g fill="currentColor" style={{ filter: 'drop-shadow(0 0 2px hsl(var(--primary) / 0.3))' }}>
              {[ [24,27,6], [57,14,7], [93,16,9], [132,23,6], [164,12,7] ].map(([x,y,r]) => (
                <path
                  key={x}
                  d="M0 -10 2.94 -4.05 9.51 -3.09 4.76 1.55 5.88 8.09 0 5 -5.88 8.09 -4.76 1.55 -9.51 -3.09 -2.94 -4.05Z"
                  transform={`translate(${x} ${y}) scale(${r / 10})`}
                  fillOpacity={r === 9 ? 1 : 0.85}
                />
              ))}
            </g>
          </svg>
          <ChevronRight className="relative size-4 shrink-0" aria-hidden="true" />
        </Link>
        <CosmicWeatherStrip forecast={guidance.horoscope} />
        <CosmicCalendarCard />
      </div>
    </section>
  );
}
