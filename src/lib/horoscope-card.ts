/**
 * Draws the horoscope share card for Instagram and TikTok and hands it to the phone's share sheet.
 * Neither app has a web address that opens a post with text in it, so the card is shared as a picture.
 */
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { DailyHoroscope } from './horoscope-engine';
import { formatHoroscopeDate } from './horoscope-date';
import { horoscopeLink } from './horoscope-share';
import { CARD_SCALE, layoutHoroscopeCard, type CardFace } from './horoscope-card-layout';
import { getMoonPhase } from './moon-phase-engine';
import textFont from '../assets/horoscope-card-fonts/CormorantGaramond-SemiBold.woff?url';
import italicFont from '../assets/horoscope-card-fonts/CormorantGaramond-SemiBoldItalic.woff?url';
import hookFont from '../assets/horoscope-card-fonts/CormorantGaramond-BoldItalic.woff?url';
import labelFont from '../assets/horoscope-card-fonts/Raleway-SemiBold.woff?url';

/** Finished artwork per sign: sky, frame, drawing, star positions, name and logo. Loaded only when shared. */
const artwork = import.meta.glob<string>('../assets/horoscope-cards/*.webp', { import: 'default', query: '?url' });

const GOLD = '#c9a54a';
const PALE_GOLD = '#f3dc98';
const WHITE = '#f6f3ff';
const LAVENDER = '#b9a5dc';
const FAMILY: Record<CardFace, string> = {
  hook: '"Spellful Card Hook"', text: '"Spellful Card Text"', item: '"Spellful Card Text"', itemItalic: '"Spellful Card Italic"',
};
const LABEL_FAMILY = '"Spellful Card Label"';

let fonts: Promise<unknown> | null = null;
/** Also used by the moon video. */
export function loadCardFonts() {
  fonts ??= Promise.all(([
    ['Spellful Card Text', textFont], ['Spellful Card Italic', italicFont],
    ['Spellful Card Hook', hookFont], ['Spellful Card Label', labelFont],
  ] as const).map(async ([family, url]) => {
    document.fonts.add(await new FontFace(family, `url(${url})`).load());
  })).catch(error => { fonts = null; throw error; });
  return fonts;
}

async function loadArtwork(sign: string): Promise<HTMLImageElement> {
  const load = artwork[`../assets/horoscope-cards/${sign}.webp`];
  if (!load) throw new Error('No card artwork for this sign');
  const image = new Image();
  image.src = await load();
  await image.decode();
  return image;
}

function drawMoon(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, illumination: number, waxing: boolean) {
  ctx.fillStyle = '#4a3564';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  // Northern view: a waxing moon is lit on the right. The shadow's edge is half an ellipse.
  const edge = Math.abs(1 - illumination / 50) * radius;
  ctx.save();
  ctx.translate(x, y);
  if (!waxing) ctx.scale(-1, 1);
  ctx.fillStyle = PALE_GOLD;
  ctx.beginPath();
  ctx.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2);
  ctx.ellipse(0, 0, edge, radius, 0, Math.PI / 2, -Math.PI / 2, illumination < 50);
  ctx.fill();
  ctx.restore();
}

export async function drawHoroscopeCard(horoscope: DailyHoroscope): Promise<HTMLCanvasElement> {
  const [image] = await Promise.all([loadArtwork(horoscope.sign), loadCardFonts()]);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable');

  const layout = layoutHoroscopeCard(
    { headline: horoscope.headline, body: horoscope.body, dos: horoscope.do, donts: horoscope.dont },
    (text, face) => {
      ctx.font = `100px ${FAMILY[face]}`;
      return ctx.measureText(text).width / 100;
    },
  );
  if (!layout) throw new Error('This reading does not fit the card');

  ctx.drawImage(image, 0, 0, 1080, 1920);
  ctx.scale(CARD_SCALE, CARD_SCALE);
  const write = (text: string, x: number, y: number, size: number, family: string, color: string, align: CanvasTextAlign) => {
    ctx.font = `${size}px ${family}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
  };

  // Date and moon, centred together as one line
  const date = formatHoroscopeDate(horoscope.date, { month: 'long', day: 'numeric', year: 'numeric' });
  // The moon as it is now, so the card agrees with the phase shown in the site's footer.
  const moon = getMoonPhase();
  const phase = moon.phase.charAt(0) + moon.phase.slice(1).toLowerCase();
  ctx.font = `11.5px ${LABEL_FAMILY}`;
  const dateWidth = ctx.measureText(date).width;
  const left = 180 - (dateWidth + 20 + ctx.measureText(phase).width) / 2;
  write(date, left, 64, 11.5, LABEL_FAMILY, LAVENDER, 'left');
  drawMoon(ctx, left + dateWidth + 10, 60, 4.6, moon.illumination, moon.elongation < 180);
  write(phase, left + dateWidth + 20, 64, 11.5, LABEL_FAMILY, LAVENDER, 'left');

  const { hook, reading, items, air } = layout;
  let y = 285;
  for (const line of hook.lines) { write(line, 180, y, hook.size, FAMILY.hook, PALE_GOLD, 'center'); y += hook.leading; }
  y += 27 - hook.leading + air;
  for (const line of reading.lines) { write(line, 180, y, reading.size, FAMILY.text, WHITE, 'center'); y += reading.leading; }
  y += 15 - reading.leading + air;
  ctx.fillStyle = 'rgba(201,165,74,0.45)';
  ctx.fillRect(46, y, 268, 0.7);
  y += 21 + air;
  const label = (text: string, x: number) => {
    let at = x;
    for (const letter of text) {
      write(letter, at, y, 10, LABEL_FAMILY, GOLD, 'left');
      at += ctx.measureText(letter).width + 2.8;
    }
  };
  label('DO', 46);
  label("DON'T", 192);
  y += 21 + air / 2;
  for (const [list, x, family, color] of [
    [items.do, 46, FAMILY.item, WHITE], [items.dont, 192, FAMILY.itemItalic, LAVENDER],
  ] as const) {
    let row = y;
    for (const item of list) {
      for (const line of item) { write(line, x, row, items.size, family, color, 'left'); row += items.leading; }
      row += items.gap;
    }
  }
  write('spellful.com', 180, 600, 9.5, LABEL_FAMILY, WHITE, 'center');
  return canvas;
}

async function createFile(horoscope: DailyHoroscope): Promise<File> {
  const canvas = await drawHoroscopeCard(horoscope);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
    result => result ? resolve(result) : reject(new Error('Could not encode the card')), 'image/jpeg', 0.93));
  return new File([blob], `spellful-${horoscope.sign.toLowerCase()}-${horoscope.date}.jpg`, { type: 'image/jpeg' });
}

let prepared: { key: string; file: File | null; promise: Promise<File> } | null = null;

/** Call when a share menu opens. Safari refuses to share if drawing is still going on after the tap. */
export function prepareHoroscopeCard(horoscope: DailyHoroscope): Promise<File> {
  const key = JSON.stringify([horoscope.sign, horoscope.date, horoscope.headline, horoscope.body, horoscope.do, horoscope.dont]);
  if (prepared?.key === key) return prepared.promise;
  const entry: NonNullable<typeof prepared> = { key, file: null, promise: createFile(horoscope) };
  prepared = entry;
  entry.promise.then(file => { entry.file = file; }, () => { if (prepared === entry) prepared = null; });
  return entry.promise;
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

export type CardPlatform = 'instagram' | 'tiktok';
export interface CardShareResult { outcome: 'shared' | 'cancelled' | 'downloaded' | 'tap-again'; linkCopied: boolean }

/** The apps take only the picture, so the sign's page address goes on the clipboard for a link sticker or bio. */
async function copyLink(horoscope: DailyHoroscope, platform: CardPlatform): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(`${horoscopeLink(horoscope.sign)}&utm_source=${platform}`);
    return true;
  } catch {
    return false;
  }
}

export async function shareHoroscopeCard(horoscope: DailyHoroscope, platform: CardPlatform): Promise<CardShareResult> {
  // Started inside the tap and not awaited yet: waiting here could cost us the right to open the share sheet.
  const copied = copyLink(horoscope, platform);
  const outcome = await openCard(horoscope);
  return { outcome, linkCopied: await copied };
}

async function openCard(horoscope: DailyHoroscope): Promise<CardShareResult['outcome']> {
  const pending = prepareHoroscopeCard(horoscope);
  return openShareSheet(prepared?.file ?? await pending);
}

/** Hands a finished file to the phone's share sheet, or downloads it where there is none. */
export async function openShareSheet(file: File): Promise<CardShareResult['outcome']> {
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
      // The picture alone: adding text or a link can hide Instagram and TikTok from the sheet.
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
