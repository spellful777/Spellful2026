import { describe, expect, it } from 'vitest';
import { writeMp4, type EncodedFrame } from './mp4';

const frames: EncodedFrame[] = [
  { data: Uint8Array.of(1, 2, 3), key: true, timestamp: 0 },
  { data: Uint8Array.of(4, 5), key: false, timestamp: 33_333 },
];
const track = { width: 1080, height: 1920, fps: 30, description: Uint8Array.of(1, 100, 0, 40), fullRange: true, frames };
const find = (file: Uint8Array, type: string) => new TextDecoder('latin1').decode(file).indexOf(type);

describe('horoscope reel file', () => {
  it('puts the index before the frames and points at the first one', () => {
    const file = writeMp4(track);
    const view = new DataView(file.buffer);
    expect(find(file, 'moov')).toBeLessThan(find(file, 'mdat'));
    const firstByte = view.getUint32(find(file, 'stco') + 12);
    expect([...file.slice(firstByte)]).toEqual([1, 2, 3, 4, 5]);
    let at = 0;
    while (at < file.length) at += view.getUint32(at);
    expect(at).toBe(file.length);
  });

  it('records display order only when the encoder changed it', () => {
    expect(find(writeMp4(track), 'ctts')).toBe(-1);
    expect(find(writeMp4({ ...track, frames: [frames[0], { ...frames[1], timestamp: 66_667 }] }), 'ctts')).toBeGreaterThan(0);
  });

  it('refuses to start without a key frame', () => {
    expect(() => writeMp4({ ...track, frames: [frames[1]] })).toThrow();
  });
});
