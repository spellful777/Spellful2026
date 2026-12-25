/** Makes a reel and hands it to Instagram or TikTok through the phone's share sheet, or saves it on a computer. */
import { bigThreeLink, type BigThree } from '../big-three-share';
import { openShareSheet, type ShareOutcome } from '../horoscope-card';
import type { DailyHoroscope } from '../horoscope-engine';
import { horoscopeLink } from '../horoscope-share';

export type ReelPlatform = 'instagram' | 'tiktok';
export interface ReelShareResult { outcome: ShareOutcome; linkCopied: boolean }
type Progress = (share: number) => void;
/** One thing that can be shared as a reel. Two with the same key are the same video. */
export interface Reel { key: string; link: string; /** Where to find it when the link cannot be copied. */ home: string; make: (onProgress: Progress) => Promise<File> }

export const horoscopeReel = (horoscope: DailyHoroscope): Reel => ({
  key: JSON.stringify([horoscope.sign, horoscope.date, horoscope.headline, horoscope.body, horoscope.do, horoscope.dont]),
  link: horoscopeLink(horoscope.sign),
  home: 'spellful.com/horoscope',
  make: async onProgress => (await import('./make-video')).makeHoroscopeFile(horoscope, onProgress),
});

export const bigThreeReel = (signs: BigThree): Reel => ({
  key: 'big-three ' + [signs.sun, signs.moon, signs.rising].join(' '),
  link: bigThreeLink(signs),
  home: 'spellful.com/birth-chart',
  make: async onProgress => (await import('./make-video')).makeBigThreeFile(signs, onProgress),
});

interface Job { key: string; progress: number; listeners: Set<Progress>; promise: Promise<File> }
let job: Job | null = null;

/** Makes each reel once. Phones only allow sharing straight after a tap, so it must be ready before one. */
export function prepareReel(reel: Reel, onProgress: Progress): { file: Promise<File>; stop: () => void } {
  if (job?.key !== reel.key) {
    const listeners = new Set<Progress>();
    const next: Job = {
      key: reel.key, progress: 0, listeners,
      promise: reel.make(share => { next.progress = share; listeners.forEach(listener => listener(share)); }),
    };
    next.promise.catch(() => { if (job === next) job = null; });
    job = next;
  }
  const current = job;
  current.listeners.add(onProgress);
  onProgress(current.progress);
  return { file: current.promise, stop: () => { current.listeners.delete(onProgress); } };
}

/** The apps take only the video, so its link goes on the clipboard for a link sticker or bio. */
async function copyLink(link: string, platform: ReelPlatform): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(`${link}&utm_source=${platform}`);
    return true;
  } catch {
    return false;
  }
}

export async function shareReel(file: File, reel: Reel, platform: ReelPlatform): Promise<ReelShareResult> {
  // Started inside the tap and not awaited yet: waiting here could cost us the right to open the share sheet.
  const copied = copyLink(reel.link, platform);
  const outcome = await openShareSheet(file);
  return { outcome, linkCopied: await copied };
}
