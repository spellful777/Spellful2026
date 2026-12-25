import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { DailyHoroscope } from '@/lib/horoscope-engine';
import { horoscopeLink } from '@/lib/horoscope-share';
import { horoscopeReel } from '@/lib/horoscope-reel/share';
import { useReel } from '@/lib/use-reel';
import { InstagramIcon, TikTokIcon } from './ShareCardIcons';

/** The horoscope pages' Share button: an animated reel for Instagram and TikTok, links for the rest. */
export function HoroscopeSharePanel({ horoscope }: { horoscope: DailyHoroscope }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const reel = useReel(horoscopeReel(horoscope), open);
  const button = useRef<HTMLButtonElement>(null);
  const [alignRight, setAlignRight] = useState(false);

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

  const shareVideo = async (platform: 'instagram' | 'tiktok') => {
    if (!await reel.share(platform)) return;
    // Counted for members only; the server ignores visitors.
    void fetch('/api/horoscope/share', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sign: horoscope.sign, platform }),
    }).catch(() => undefined);
  };
  const toggle = () => {
    // Open toward the side with room, so the menu never runs off the page.
    const box = button.current?.getBoundingClientRect();
    if (box) setAlignRight(box.left + 256 > document.documentElement.clientWidth && box.right >= 256);
    setOpen(!open);
  };

  return (
    <div className="relative">
      <button
        ref={button}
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
            className={`absolute bottom-full mb-2 w-60 rounded-2xl overflow-hidden z-20 ${alignRight ? 'right-0' : 'left-0'}`}
            style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', boxShadow: '0 8px 32px hsl(var(--background) / 0.8)' }}
          >
            {[
              { label: 'Instagram', icon: <InstagramIcon />, action: () => shareVideo('instagram'), isVideo: true },
              { label: 'TikTok', icon: <TikTokIcon />, action: () => shareVideo('tiktok'), isVideo: true },
              { label: 'Post on X', icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
              ), action: shareX, isVideo: false },
              { label: 'Share on Facebook', icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
              ), action: shareFacebook, isVideo: false },
              { label: 'Post on Bluesky', icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.204-.659-.299-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8z"/></svg>
              ), action: shareBluesky, isVideo: false },
              { label: copied ? 'Copied!' : 'Copy link', icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              ), action: copyLink, isVideo: false },
            ].map(({ label, icon, action, isVideo }) => (
              <button
                key={label}
                onClick={() => { void action(); if (!isVideo && label !== 'Copy link' && label !== 'Copied!') setOpen(false); }}
                disabled={isVideo && !reel.ready}
                className="w-full flex items-center gap-3 px-4 py-3 text-sm transition-colors text-left disabled:opacity-50"
                style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
              >
                <span style={{ color: 'hsl(var(--muted-foreground))' }}>{icon}</span>
                {label}
              </button>
            ))}
            <p role="status" className="px-4 pb-3 pt-1 text-xs text-muted-foreground">{reel.status}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
