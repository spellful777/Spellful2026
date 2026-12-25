/** Hands the horoscope reel to Instagram or TikTok through the phone's share sheet, or saves it on a computer. */
import { openShareSheet, type ShareOutcome } from '../horoscope-card';
import type { DailyHoroscope } from '../horoscope-engine';
import { horoscopeLink } from '../horoscope-share';

export type ReelPlatform = 'instagram' | 'tiktok';
export interface ReelShareResult { outcome: ShareOutcome; linkCopied: boolean }

interface Job { key: string; progress: number; listeners: Set<(share: number) => void>; promise: Promise<File> }
let job: Job | null = null;

/** Makes the reel once per reading. Phones only allow sharing straight after a tap, so it must be ready before one. */
export function prepareReel(horoscope: DailyHoroscope, onProgress: (share: number) => void): { file: Promise<File>; stop: () => void } {
  const key = JSON.stringify([horoscope.sign, horoscope.date, horoscope.headline, horoscope.body, horoscope.do, horoscope.dont]);
  if (job?.key !== key) {
    const next: Job = { key, progress: 0, listeners: new Set(), promise: Promise.resolve(null as never) };
    next.promise = import('./make-video').then(module => module.makeReelFile(horoscope, share => {
      next.progress = share;
      next.listeners.forEach(listener => listener(share));
    }));
    next.promise.catch(() => { if (job === next) job = null; });
    job = next;
  }
  const current = job;
  current.listeners.add(onProgress);
  onProgress(current.progress);
  return { file: current.promise, stop: () => { current.listeners.delete(onProgress); } };
}

/** The apps take only the video, so the sign's page address goes on the clipboard for a link sticker or bio. */
async function copyLink(horoscope: DailyHoroscope, platform: ReelPlatform): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(`${horoscopeLink(horoscope.sign)}&utm_source=${platform}`);
    return true;
  } catch {
    return false;
  }
}

export async function shareReel(file: File, horoscope: DailyHoroscope, platform: ReelPlatform): Promise<ReelShareResult> {
  // Started inside the tap and not awaited yet: waiting here could cost us the right to open the share sheet.
  const copied = copyLink(horoscope, platform);
  const outcome = await openShareSheet(file);
  return { outcome, linkCopied: await copied };
}
