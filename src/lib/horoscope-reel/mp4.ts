/** A small MP4 writer for one H.264 track: index first, then the frames, so apps can play it at once. */
export interface EncodedFrame { data: Uint8Array; key: boolean; /** Display time in microseconds. */ timestamp: number }
export interface VideoTrack {
  width: number;
  height: number;
  fps: number;
  /** The avcC record from the encoder's decoder configuration. */
  description: Uint8Array;
  /** Whether colors use the full 0–255 range. It must match the encoder or apps show them washed out. */
  fullRange: boolean;
  frames: EncodedFrame[];
}

const TICKS_PER_FRAME = 1000;
const text = (value: string) => Uint8Array.from(value, letter => letter.charCodeAt(0));
const u8 = (...values: number[]) => Uint8Array.from(values);
const u16 = (...values: number[]) => Uint8Array.from(values.flatMap(v => [(v >> 8) & 255, v & 255]));
const u32 = (...values: number[]) => Uint8Array.from(values.flatMap(v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]));

function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}
const box = (type: string, ...parts: Uint8Array[]) => {
  const body = join(parts);
  return join([u32(body.length + 8), text(type), body]);
};
const full = (type: string, version: number, flags: number, ...parts: Uint8Array[]) => box(type, u32(((version << 24) | flags) >>> 0), ...parts);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

export function writeMp4({ width, height, fps, description, fullRange, frames }: VideoTrack): Uint8Array<ArrayBuffer> {
  if (!frames.length || !frames[0].key) throw new Error('A video must start with a key frame');
  const timescale = fps * TICKS_PER_FRAME;
  const duration = frames.length * TICKS_PER_FRAME;
  // Encoders may send frames out of display order. Offsets restore it.
  const offsets = frames.map((frame, index) => Math.round(frame.timestamp * timescale / 1e6) - index * TICKS_PER_FRAME);
  const reordered = offsets.some(offset => offset !== 0);

  const ftyp = box('ftyp', text('isom'), u32(0x200), text('isomiso2avc1mp41'));
  const sampleEntry = box('avc1', new Uint8Array(6), u16(1), new Uint8Array(16), u16(width, height), u32(0x480000, 0x480000), u32(0), u16(1),
    new Uint8Array(32), u16(24), u16(0xffff), box('avcC', description), box('colr', text('nclx'), u16(1, 1, 1), u8(fullRange ? 0x80 : 0)));
  const moov = (firstByte: number) => box('moov',
    full('mvhd', 0, 0, u32(0, 0, timescale, duration, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, new Uint8Array(24), u32(2)),
    box('trak',
      full('tkhd', 0, 3, u32(0, 0, 1, 0, duration, 0, 0), u16(0, 0, 0, 0), MATRIX, u32(width * 0x10000, height * 0x10000)),
      box('mdia',
        full('mdhd', 0, 0, u32(0, 0, timescale, duration), u16(0x55c4, 0)),
        full('hdlr', 0, 0, u32(0), text('vide'), new Uint8Array(12), text('Spellful\0')),
        box('minf',
          full('vmhd', 0, 1, new Uint8Array(8)),
          box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
          box('stbl',
            full('stsd', 0, 0, u32(1), sampleEntry),
            full('stts', 0, 0, u32(1, frames.length, TICKS_PER_FRAME)),
            ...(reordered ? [full('ctts', 1, 0, u32(frames.length), ...offsets.map(offset => u32(1, offset >>> 0)))] : []),
            full('stss', 0, 0, u32(frames.filter(frame => frame.key).length), ...frames.flatMap((frame, index) => frame.key ? [u32(index + 1)] : [])),
            full('stsc', 0, 0, u32(1, 1, frames.length, 1)),
            full('stsz', 0, 0, u32(0, frames.length), u32(...frames.map(frame => frame.data.length))),
            full('stco', 0, 0, u32(1, firstByte)))))));
  const header = ftyp.length + moov(0).length + 8;
  return join([ftyp, moov(header), box('mdat', ...frames.map(frame => frame.data))]);
}
