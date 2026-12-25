import { useEffect, useState } from 'react';
import type { DailyHoroscope } from './horoscope-engine';
import { prepareReel, shareReel, type ReelPlatform, type ReelShareResult } from './horoscope-reel/share';

function describe({ outcome, linkCopied }: ReelShareResult, platform: ReelPlatform, kind: string): string {
  if (outcome === 'cancelled') return '';
  if (outcome === 'tap-again') return `Your ${kind} is ready. Tap once more to share it.`;
  const saved = outcome === 'downloaded' ? `Your ${kind} is saved. ` : '';
  if (!linkCopied) return saved + 'The link could not be copied. It is spellful.com/horoscope.';
  return saved + (platform === 'instagram' ? 'Link copied. Add it to your Story with a link sticker.' : 'Link copied, ready to paste.');
}

/** Makes the animated reel while a share menu is open. `share` resolves to true when it left the site. */
export function useHoroscopeReel(horoscope: DailyHoroscope, open: boolean) {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!open) return;
    let current = true;
    setFile(null);
    setFailed(false);
    setMessage('');
    const work = prepareReel(horoscope, share => { if (current) setProgress(share); });
    work.file.then(made => { if (current) setFile(made); }, () => { if (current) setFailed(true); });
    return () => { current = false; work.stop(); };
  }, [open, horoscope]);

  const share = async (platform: ReelPlatform): Promise<boolean> => {
    if (!file) return false;
    try {
      const result = await shareReel(file, horoscope, platform);
      setMessage(describe(result, platform, file.type === 'video/mp4' ? 'video' : 'picture'));
      return result.outcome === 'shared' || result.outcome === 'downloaded';
    } catch {
      setMessage('Sharing did not work. Please try again.');
      return false;
    }
  };

  const status = failed ? 'Could not make the video. Close this menu and try again.'
    : !file ? `Making your video… ${Math.round(progress * 100)}%`
      : message || (file.type === 'video/mp4' ? 'Your video is ready for Instagram and TikTok.' : 'Your picture is ready for Instagram and TikTok.');
  return { ready: file !== null, status, share };
}
