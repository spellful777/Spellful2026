import { useEffect, useRef, useState } from 'react';
import { Share2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { MoonPhaseName } from '@/lib/moon-phase-engine';
import type { MoonShareFile } from '@/lib/moon-video';
import { InstagramIcon, TikTokIcon } from './ShareCardIcons';

const LINK = 'https://spellful.com/moon-calendar';

/** Turns the moon, as it is when the button is tapped, into a video for Instagram and TikTok. */
export function MoonShare({ whispers }: { whispers: Record<MoonPhaseName, string> }) {
  const [open, setOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<(MoonShareFile & { url: string }) | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const task = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);

  const clear = () => {
    task.current?.abort();
    task.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
  };
  useEffect(() => clear, []);

  const start = async () => {
    const now = new Date();
    clear();
    const control = new AbortController();
    task.current = control;
    setOpen(true);
    setResult(null);
    setProgress(0);
    setMessage('');
    try {
      const { makeMoonVideo } = await import('@/lib/moon-video');
      const made = await makeMoonVideo(now, whispers, done => { if (!control.signal.aborted) setProgress(done); }, control.signal);
      if (control.signal.aborted) return;
      url.current = URL.createObjectURL(made.file);
      setResult({ ...made, url: url.current });
    } catch {
      if (!control.signal.aborted) setMessage('Could not make the video. Please close this and try again.');
    }
  };

  const share = async (platform: 'instagram' | 'tiktok') => {
    if (!result || busy) return;
    setBusy(true);
    // Started inside the tap and not awaited yet: waiting could cost us the right to open the share sheet.
    const copied = navigator.clipboard?.writeText(`${LINK}?utm_source=${platform}`).then(() => true, () => false) ?? Promise.resolve(false);
    try {
      const { openShareSheet } = await import('@/lib/horoscope-card');
      const outcome = await openShareSheet(result.file);
      const saved = outcome === 'downloaded' ? 'Saved to your device. ' : '';
      if (outcome === 'tap-again') setMessage('Tap once more to share it.');
      else if (outcome === 'cancelled') setMessage('');
      else if (!await copied) setMessage(saved + 'The link is spellful.com/moon-calendar.');
      else setMessage(saved + (platform === 'instagram' ? 'Link copied. Add it to your Story with a link sticker.' : 'Link copied, ready to paste.'));
    } catch {
      setMessage('Could not share it. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const change = (next: boolean) => { setOpen(next); if (!next) clear(); };

  return (
    <>
      <button
        type="button"
        onClick={() => { void start(); }}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--foreground))', border: '1px solid hsl(var(--border))', fontFamily: 'var(--font-sans)' }}
      >
        <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
        Share This Moon
      </button>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-3xl">
          <DialogTitle style={{ fontFamily: 'var(--font-heading)' }} className="text-2xl font-normal">Your moon, right now</DialogTitle>
          <DialogDescription>
            {result && !result.exact
              ? 'Matched to your time zone. Allow location to include when the moon rises where you are.'
              : 'Your location is used only on this device, to show the moon as you see it.'}
          </DialogDescription>
          <div className="mx-auto aspect-[9/16] w-full max-w-[230px] overflow-hidden rounded-2xl border border-border bg-muted">
            {result?.isVideo && <video src={result.url} className="h-full w-full" autoPlay loop muted playsInline aria-label="Your moon video" />}
            {result && !result.isVideo && <img src={result.url} className="h-full w-full" alt="Your moon" />}
            {!result && !message && (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-sm text-muted-foreground">
                <span>Drawing your moon…</span>
                <progress value={progress} max={1} className="w-full" style={{ accentColor: 'hsl(var(--primary))' }} aria-label="Video progress" />
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {([['instagram', 'Instagram Story', InstagramIcon], ['tiktok', 'TikTok', TikTokIcon]] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                disabled={!result || busy}
                onClick={() => { void share(id); }}
                className="flex min-h-11 items-center justify-center gap-2 rounded-full text-sm font-medium disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
              >
                <Icon />{label}
              </button>
            ))}
          </div>
          <p role="status" className="min-h-4 text-center text-xs text-muted-foreground">
            {message || (result && !result.isVideo ? 'This browser cannot make a video, so here is a picture.' : '')}
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
