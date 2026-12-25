/** Hands the horoscope reel to Instagram or TikTok through the phone's share sheet, or saves it on a computer. */
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { DailyHoroscope } from '../horoscope-engine';
import { horoscopeLink } from '../horoscope-share';

export type ReelPlatform = 'instagram' | 'tiktok';
export type ReelOutcome = 'shared' | 'cancelled' | 'saved' | 'tap-again';
export interface ReelShareResult { outcome: ReelOutcome; linkCopied: boolean }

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

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const parts: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 8192) parts.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
  return btoa(parts.join(''));
}

function save(file: File) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

async function open(file: File): Promise<ReelOutcome> {
  if (Capacitor.getPlatform() === 'ios') {
    const { uri } = await Filesystem.writeFile({
      path: `${Date.now()}-${file.name}`, data: toBase64(await file.arrayBuffer()), directory: Directory.Cache,
    });
    try {
      await Share.share({ files: [uri] });
      return 'shared';
    } catch (error) {
      if (error instanceof Error && /cancel/i.test(error.message)) return 'cancelled';
      throw error;
    }
  }
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      // The file alone: adding text or a link can hide Instagram and TikTok from the sheet.
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'AbortError') return 'cancelled';
      if (name === 'NotAllowedError') return 'tap-again';
    }
  }
  save(file);
  return 'saved';
}

export async function shareReel(file: File, horoscope: DailyHoroscope, platform: ReelPlatform): Promise<ReelShareResult> {
  // Started inside the tap and not awaited yet: waiting here could cost us the right to open the share sheet.
  const copied = copyLink(horoscope, platform);
  const outcome = await open(file);
  return { outcome, linkCopied: await copied };
}
