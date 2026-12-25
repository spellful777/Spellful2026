import { ReadingFeedShare } from './ReadingFeedShare';
import { horoscopeSnapshot } from '@/lib/spark-reading';
/**
 * HoroscopeShareMenu — compact share button for the daily horoscope widget.
 * Platforms: Threads, Bluesky, Facebook, X (pre-typed posts)
 * Instagram and TikTok: shares the card drawn in lib/horoscope-card.ts.
 *
 * Dropdown renders via ReactDOM.createPortal into document.body so it escapes
 * all overflow:hidden / stacking-context ancestors in the card hierarchy.
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { horoscopeLink } from '@/lib/horoscope-share';
import type { DailyHoroscope } from '@/lib/horoscope-engine';
import { prepareHoroscopeCard } from '@/lib/horoscope-card';
import { useHoroscopeCardShare } from '@/lib/use-horoscope-card-share';
import { InstagramIcon, TikTokIcon } from './ShareCardIcons';

// ── Sign data ─────────────────────────────────────────────────────────────────

const SIGN_SYMBOLS: Record<string, string> = {
  Aries: '♈', Taurus: '♉', Gemini: '♊', Cancer: '♋',
  Leo: '♌', Virgo: '♍', Libra: '♎', Scorpio: '♏',
  Sagittarius: '♐', Capricorn: '♑', Aquarius: '♒', Pisces: '♓',
};

// ── Component ─────────────────────────────────────────────────────────────────

interface Props {
  horoscope: DailyHoroscope;
}

export default function HoroscopeShareMenu({ horoscope }: Props) {
  const [open, setOpen] = useState(false);
  const card = useHoroscopeCardShare(horoscope);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [menuPos, setMenuPos] = useState<React.CSSProperties | null>(null);

  const openMenu = useCallback(() => {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      const gap = 8;
      const spaceBelow = window.innerHeight - r.bottom;
      const openAbove = spaceBelow < 320 && r.top > spaceBelow;
      setMenuPos({
        ...(openAbove ? { bottom: window.innerHeight - r.top + gap } : { top: r.bottom + gap }),
        maxHeight: Math.max(0, (openAbove ? r.top : spaceBelow) - 2 * gap),
        right: Math.max(gap, Math.min(window.innerWidth - r.right, window.innerWidth - 200 - gap)),
      });
    }
    setOpen(true);
    void prepareHoroscopeCard(horoscope).catch(() => undefined);
  }, [horoscope]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener('scroll', close, { passive: true });
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const location = useLocation();
  useEffect(() => { setOpen(false); }, [location.pathname]);

  const url      = horoscopeLink(horoscope.sign);
  const symbol   = SIGN_SYMBOLS[horoscope.sign] ?? '✦';
  const postText = `${symbol} ${horoscope.sign} · ${horoscope.headline}\n\n${horoscope.body.slice(0, 140)}…\n\n✨ Read your full reading at spellful.com`;

  const trackShare = (platform: string) => {
    void fetch('/api/horoscope/share', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sign: horoscope.sign, platform }),
    });
  };

  const shareX        = () => { trackShare('x');        window.open(`https://x.com/intent/tweet?text=${encodeURIComponent(postText)}&url=${encodeURIComponent(url)}`, '_blank'); setOpen(false); };
  const shareFacebook = () => { trackShare('facebook');  window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(postText)}`, '_blank'); setOpen(false); };
  const shareBluesky  = () => { trackShare('bluesky');   window.open(`https://bsky.app/intent/compose?text=${encodeURIComponent(postText + '\n' + url)}`, '_blank'); setOpen(false); };
  const shareThreads  = () => { trackShare('threads');   window.open(`https://www.threads.net/intent/post?text=${encodeURIComponent(postText + '\n' + url)}`, '_blank'); setOpen(false); };

  const shareCard = async (platform: 'instagram' | 'tiktok') => {
    if (await card.share()) {
      trackShare(platform);
      setOpen(false);
    }
  };

  const items = [
    {
      label: 'Threads', action: shareThreads,
      icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.03-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.569c-1.104-3.96-3.898-5.984-8.304-6.015-2.91.022-5.11.936-6.54 2.717C4.307 6.504 3.616 8.914 3.589 12c.027 3.086.718 5.496 2.057 7.164 1.43 1.783 3.631 2.698 6.54 2.717 2.623-.02 4.358-.631 5.8-2.045 1.647-1.613 1.618-3.593 1.09-4.798-.31-.71-.873-1.3-1.634-1.75-.192 1.352-.622 2.446-1.284 3.272-.886 1.102-2.14 1.704-3.73 1.79-1.202.065-2.361-.218-3.259-.801-1.063-.689-1.685-1.74-1.752-2.964-.065-1.19.408-2.285 1.33-3.082.88-.76 2.119-1.207 3.583-1.291a13.853 13.853 0 0 1 3.02.142c-.126-.742-.375-1.332-.75-1.757-.513-.586-1.308-.883-2.359-.89h-.029c-.844 0-1.992.232-2.721 1.32L7.734 7.847c.98-1.454 2.568-2.256 4.478-2.256h.044c3.194.02 5.097 1.975 5.287 5.388.108.046.216.094.321.142 1.49.7 2.58 1.761 3.154 3.07.797 1.82.871 4.79-1.548 7.158-1.85 1.81-4.094 2.628-7.284 2.651Z"/></svg>,
    },
    {
      label: 'Bluesky', action: shareBluesky,
      icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.204-.659-.299-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8z"/></svg>,
    },
    {
      label: 'Facebook', action: shareFacebook,
      icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>,
    },
    {
      label: 'Post on X', action: shareX,
      icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>,
    },
    { label: 'Instagram', action: () => shareCard('instagram'), isCard: true, icon: <InstagramIcon /> },
    { label: 'TikTok', action: () => shareCard('tiktok'), isCard: true, icon: <TikTokIcon /> },
  ];

  const dropdown = (
    <AnimatePresence>
      {open && menuPos && (
        <>
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 9998 }}
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: 0.14 }}
            className="shadow-xl"
            style={{
              position: 'fixed',
              ...menuPos,
              zIndex: 9999,
              minWidth: 200,
              borderRadius: 14,
              background: 'hsl(var(--card))',
              border: '1px solid hsl(var(--border))',
              padding: '6px 0',
              overflowY: 'auto',
            }}
            role="menu"
            aria-label="Share horoscope"
          >
            {items.map((item) => (
              <button
                key={item.label}
                onClick={() => { void item.action(); }}
                disabled={card.busy && item.isCard}
                role="menuitem"
                className="flex items-center gap-3 w-full px-4 py-2.5 text-sm transition-colors duration-150 disabled:opacity-50"
                style={{
                  color: 'hsl(var(--foreground))',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.background = 'hsl(var(--muted))';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
                }}
              >
                <span style={{ color: 'hsl(var(--primary))' }}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
            {card.message && <p role="status" className="max-w-[220px] px-4 py-2 text-xs text-muted-foreground">{card.message}</p>}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <ReadingFeedShare reading={horoscopeSnapshot(horoscope)} />
      <button
        ref={btnRef}
        onClick={() => open ? setOpen(false) : openMenu()}
        aria-label="Share horoscope"
        aria-expanded={open}
        className="flex items-center justify-center w-11 h-11 rounded-full transition-all duration-200"
        style={{
          background: open ? 'hsl(var(--primary) / 0.18)' : 'hsl(var(--muted))',
          border: '1px solid hsl(var(--border))',
          color: 'hsl(var(--primary))',
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/>
          <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
        </svg>
      </button>
      {typeof document !== 'undefined' && createPortal(dropdown, document.body)}
    </>
  );
}
