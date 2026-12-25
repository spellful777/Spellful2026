/** What the horoscope and moon videos share: their lettering, and the way out to Instagram and TikTok. */
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import textFont from '../assets/horoscope-card-fonts/CormorantGaramond-SemiBold.woff?url';
import italicFont from '../assets/horoscope-card-fonts/CormorantGaramond-SemiBoldItalic.woff?url';
import hookFont from '../assets/horoscope-card-fonts/CormorantGaramond-BoldItalic.woff?url';
import labelFont from '../assets/horoscope-card-fonts/Raleway-SemiBold.woff?url';

let fonts: Promise<unknown> | null = null;
/** The lettering of the horoscope and moon videos. */
export function loadCardFonts() {
  fonts ??= Promise.all(([
    ['Spellful Card Text', textFont], ['Spellful Card Italic', italicFont],
    ['Spellful Card Hook', hookFont], ['Spellful Card Label', labelFont],
  ] as const).map(async ([family, url]) => {
    document.fonts.add(await new FontFace(family, `url(${url})`).load());
  })).catch(error => { fonts = null; throw error; });
  return fonts;
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const parts: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 8192) parts.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
  return btoa(parts.join(''));
}

function download(file: File) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export type ShareOutcome = 'shared' | 'cancelled' | 'downloaded' | 'tap-again';

/** Hands a finished file to the phone's share sheet, or downloads it where there is none. */
export async function openShareSheet(file: File): Promise<ShareOutcome> {
  if (Capacitor.getPlatform() === 'ios') {
    const { uri } = await Filesystem.writeFile({
      path: `${Date.now()}-${file.name}`, data: toBase64(await file.arrayBuffer()), directory: Directory.Cache,
    });
    try {
      await Share.share({ files: [uri] });
    } catch (error) {
      if (error instanceof Error && /cancel/i.test(error.message)) return 'cancelled';
      throw error;
    }
    return 'shared';
  }

  const onTouch = window.matchMedia('(pointer: coarse)').matches;
  if (onTouch && navigator.canShare?.({ files: [file] })) {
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
  download(file);
  return 'downloaded';
}
