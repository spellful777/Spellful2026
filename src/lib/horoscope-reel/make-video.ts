/** Turns the scene into an MP4 on the visitor's own device, faster than it plays. */
import type { BigThree } from '../big-three-share';
import type { DailyHoroscope } from '../horoscope-engine';
import { writeMp4, type Mp4Frame } from '../mp4';
import { createBigThreeScene } from './big-three-scene';
import { createReelScene } from './scene';
import { REEL_FPS, REEL_HEIGHT, REEL_SECONDS, REEL_WIDTH, type ReelScene } from './stage';

// High, main, then baseline H.264, which Instagram and TikTok both accept
const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'];
/** Past this, a waiting visitor is better served by the picture. */
const PATIENCE_SECONDS = 75;

async function encoderConfig(): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  for (const codec of CODECS) {
    const config: VideoEncoderConfig = {
      codec, width: REEL_WIDTH, height: REEL_HEIGHT, framerate: REEL_FPS, bitrate: 6_000_000, avc: { format: 'avc' },
    };
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported) return config;
    } catch { /* Try the next one. */ }
  }
  return null;
}

const pause = (milliseconds = 0) => new Promise<void>(resolve => { setTimeout(resolve, milliseconds); });

async function encode(scene: ReelScene, config: VideoEncoderConfig, onProgress: (share: number) => void): Promise<Blob> {
  const frames: Mp4Frame[] = [];
  let description: Uint8Array | null = null;
  let fullRange = false;
  let bt709 = true;
  let failure: unknown = null;
  const encoder = new VideoEncoder({
    output(chunk, metadata) {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      frames.push({ data, key: chunk.type === 'key', order: Math.round(chunk.timestamp * REEL_FPS / 1e6) });
      const record = metadata?.decoderConfig?.description;
      if (record && !description) {
        bt709 = (metadata?.decoderConfig?.colorSpace?.matrix ?? 'bt709') === 'bt709';
        fullRange = metadata?.decoderConfig?.colorSpace?.fullRange ?? false;
        description = ArrayBuffer.isView(record) ? new Uint8Array(record.buffer, record.byteOffset, record.byteLength).slice() : new Uint8Array(record as ArrayBuffer).slice();
      }
    },
    error(error) { failure = error; },
  });
  try {
    encoder.configure(config);
    const total = REEL_FPS * REEL_SECONDS;
    const started = performance.now();
    for (let index = 0; index < total; index++) {
      while (encoder.encodeQueueSize > 3 && !failure) await pause(4);
      if (failure) throw failure;
      scene.draw(index / REEL_FPS);
      const frame = new VideoFrame(scene.canvas, { timestamp: Math.round(index * 1e6 / REEL_FPS), duration: Math.round(1e6 / REEL_FPS) });
      encoder.encode(frame, { keyFrame: index % (REEL_FPS * 2) === 0 });
      frame.close();
      if (index % 3 === 2) { onProgress(index / total); await pause(); }
      if (index === 45 && (performance.now() - started) / 1000 * total / index > PATIENCE_SECONDS) throw new Error('This device is too slow to make the video');
    }
    await encoder.flush();
    if (failure) throw failure;
    if (!description || frames.length !== total) throw new Error('The video is incomplete');
    return writeMp4({ width: REEL_WIDTH, height: REEL_HEIGHT, fps: REEL_FPS, config: description, bt709, fullRange, frames });
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}

/** The reel as an MP4, or its last moment as a picture where the browser cannot make video. */
async function toFile(scene: ReelScene, name: string, onProgress: (share: number) => void): Promise<File> {
  const config = await encoderConfig();
  if (config) {
    try {
      return new File([await encode(scene, config, onProgress)], name + '.mp4', { type: 'video/mp4' });
    } catch (error) {
      console.warn('Video unavailable, sharing the picture instead', error);
    }
  }
  scene.draw(REEL_SECONDS - 0.9);
  const blob = await new Promise<Blob>((resolve, reject) => scene.canvas.toBlob(
    result => result ? resolve(result) : reject(new Error('Could not make the picture')), 'image/jpeg', 0.93));
  return new File([blob], name + '.jpg', { type: 'image/jpeg' });
}

export const makeHoroscopeFile = async (horoscope: DailyHoroscope, onProgress: (share: number) => void) =>
  toFile(await createReelScene(horoscope), `spellful-${horoscope.sign.toLowerCase()}-${horoscope.date}`, onProgress);

export const makeBigThreeFile = async (signs: BigThree, onProgress: (share: number) => void) =>
  toFile(await createBigThreeScene(signs), signs.rising ? 'spellful-big-three' : 'spellful-sun-and-moon', onProgress);
