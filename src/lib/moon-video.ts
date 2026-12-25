/** Makes the vertical moon video on the person's own device. Their location never leaves it. */
import { getMoonPhase, type MoonPhaseName } from './moon-phase-engine';
import { compass, moonSign, moonView, type Place } from './moon-sky';
import { createMoonFrames, HEIGHT, SECONDS, WIDTH, type MoonScene } from './moon-video-frame';
import { loadCardFonts } from './horoscope-card';
import { writeMp4, type Mp4Frame } from './mp4';
import skyUrl from '../assets/moon-video/sky.webp?url';

const FPS = 30;
const FRAMES = FPS * SECONDS;
/** Every part of the picture is on screen by now. Used where a video cannot be made. */
const STILL_AT = 11.5;

function locate(): Promise<Place | null> {
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise(resolve => {
    // Covers a permission prompt that is ignored, which the browser's own timeout does not.
    const giveUp = setTimeout(() => resolve(null), 15_000);
    const finish = (place: Place | null) => { clearTimeout(giveUp); resolve(place); };
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => finish({ lat: coords.latitude, lon: coords.longitude }),
      () => finish(null), { timeout: 8000, maximumAge: 600_000 });
  });
}

/** The largest city that shares the device's time zone. Close enough to turn the moon the right way up. */
async function placeFromTimeZone(): Promise<Place> {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    const { default: url } = await import('../assets/birth-cities.tsv?url');
    const response = await fetch(url);
    if (response.ok) {
      // Cities are listed from largest to smallest.
      const city = (await response.text()).split('\n').map(line => line.split('\t')).find(fields => fields[6]?.trim() === zone);
      if (city) return { lat: Number(city[4]), lon: Number(city[5]) };
    }
  } catch { /* use the clock alone */ }
  return { lat: 40, lon: -new Date().getTimezoneOffset() / 4 };
}

export function describeScene(now: Date, place: Place, exact: boolean, whispers: Record<MoonPhaseName, string>, timeZone?: string): MoonScene {
  const moon = getMoonPhase(now);
  const view = moonView(now, place);
  const clock = (date: Date) => date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
  let local: string | null = null;
  if (exact && view.up) local = `In my sky now, to the ${compass(view.azimuth)}`;
  else if (exact && view.rises) local = `Rises at ${clock(view.rises)}`;
  return {
    moon, local, sign: moonSign(now), tilt: view.tilt, whisper: whispers[moon.phase],
    date: `${now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone })}  ·  ${clock(now)}`,
  };
}

async function findCodec(): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.420028']) {
    const config: VideoEncoderConfig = { codec, width: WIDTH, height: HEIGHT, bitrate: 8_000_000, framerate: FPS, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(config)).supported) return config; } catch { /* try the next one */ }
  }
  return null;
}

export async function encodeVideo(canvas: HTMLCanvasElement, draw: (time: number) => void, onProgress: (done: number) => void, signal?: AbortSignal): Promise<Blob | null> {
  const config = await findCodec();
  if (!config) return null;
  const frames: Mp4Frame[] = [];
  let description: Uint8Array | null = null;
  let bt709 = true;
  let fullRange = false;
  let failure: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      frames.push({ data, key: chunk.type === 'key', order: Math.round(chunk.timestamp * FPS / 1e6) });
      const decoder = meta?.decoderConfig;
      if (decoder?.description) {
        const source = decoder.description;
        description = ArrayBuffer.isView(source) ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength).slice() : new Uint8Array(source as ArrayBuffer).slice();
        bt709 = !decoder.colorSpace?.matrix || decoder.colorSpace.matrix === 'bt709';
        fullRange = decoder.colorSpace?.fullRange === true;
      }
    },
    error: error => { failure = error; },
  });
  try {
    encoder.configure(config);
    for (let index = 0; index < FRAMES; index++) {
      signal?.throwIfAborted();
      if (failure) throw failure;
      draw(index / FPS);
      const frame = new VideoFrame(canvas, { timestamp: Math.round(index * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      encoder.encode(frame, { keyFrame: index % (FPS * 2) === 0 });
      frame.close();
      onProgress((index + 1) / FRAMES);
      do { await new Promise(resolve => setTimeout(resolve, 0)); } while (encoder.encodeQueueSize > 4 && !failure);
    }
    await encoder.flush();
    if (failure) throw failure;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  if (!description || frames.length !== FRAMES) throw new Error('The video is incomplete');
  return writeMp4({ width: WIDTH, height: HEIGHT, fps: FPS, config: description, frames, bt709, fullRange });
}

export interface MoonShareFile { file: File; isVideo: boolean; /** True when the person's exact location was used. */ exact: boolean }

export async function makeMoonVideo(now: Date, whispers: Record<MoonPhaseName, string>, onProgress: (done: number) => void, signal?: AbortSignal): Promise<MoonShareFile> {
  const sky = new Image();
  sky.src = skyUrl;
  const [exactPlace] = await Promise.all([locate(), sky.decode(), loadCardFonts()]);
  const place = exactPlace ?? await placeFromTimeZone();
  signal?.throwIfAborted();

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable');
  const draw = createMoonFrames(ctx, sky, describeScene(now, place, exactPlace !== null, whispers));

  let video: Blob | null = null;
  try {
    video = await encodeVideo(canvas, draw, onProgress, signal);
  } catch (error) {
    if (signal?.aborted) throw error;
  }
  const exact = exactPlace !== null;
  if (video) return { file: new File([video], 'spellful-moon.mp4', { type: 'video/mp4' }), isVideo: true, exact };
  draw(STILL_AT);
  const picture = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
    result => result ? resolve(result) : reject(new Error('Could not encode the picture')), 'image/jpeg', 0.93));
  return { file: new File([picture], 'spellful-moon.jpg', { type: 'image/jpeg' }), isVideo: false, exact };
}
