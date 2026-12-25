/** Wraps H.264 frames from the browser's VideoEncoder in an MP4 file that Instagram and TikTok accept. */

export interface Mp4Frame { data: Uint8Array; key: boolean; /** Display position, counted in frames. */ order: number }
export interface Mp4Track { width: number; height: number; fps: number; /** The encoder's avcC description. */ config: Uint8Array; frames: Mp4Frame[]; bt709?: boolean; fullRange?: boolean }

const u16 = (...values: number[]) => values.flatMap(v => [(v >>> 8) & 255, v & 255]);
const u32 = (...values: number[]) => values.flatMap(v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
const ascii = (text: string) => [...text].map(letter => letter.charCodeAt(0));
type Bytes = ArrayLike<number>;

function box(name: string, ...parts: Bytes[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 8);
  const out = new Uint8Array(size);
  out.set([...u32(size), ...ascii(name)]);
  let at = 8;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

export function writeMp4({ width, height, fps, config, frames, bt709 = true, fullRange = false }: Mp4Track): Blob {
  const scale = fps * 1000;
  const tick = 1000;
  const length = frames.length * tick;
  // Some encoders send frames out of display order. Delay display just enough that no frame is late.
  const delay = Math.max(0, ...frames.map((frame, index) => index - frame.order));
  const reordered = frames.some((frame, index) => frame.order !== index);

  const color = bt709 ? u16(1, 1, 1) : u16(6, 6, 6);
  const avc1 = box('avc1', [0, 0, 0, 0, 0, 0], u16(1), new Uint8Array(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1),
    new Uint8Array(32), u16(24, 0xffff), box('avcC', config), box('colr', ascii('nclx'), color, [fullRange ? 128 : 0]));
  const table = (offset: number) => box('stbl',
    box('stsd', u32(0, 1), avc1),
    box('stts', u32(0, 1, frames.length, tick)),
    ...(reordered ? [box('ctts', u32(0, frames.length), frames.flatMap((f, i) => u32(1, (f.order - i + delay) * tick)))] : []),
    box('stss', u32(0, frames.filter(f => f.key).length), frames.flatMap((f, i) => f.key ? u32(i + 1) : [])),
    box('stsc', u32(0, 1, 1, frames.length, 1)),
    box('stsz', u32(0, 0, frames.length), frames.flatMap(f => u32(f.data.length))),
    box('stco', u32(0, 1, offset)));
  const movie = (offset: number) => box('moov',
    box('mvhd', u32(0, 0, 0, scale, length, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, new Uint8Array(24), u32(2)),
    box('trak',
      box('tkhd', u32(3, 0, 0, 1, 0, length, 0, 0), u16(0, 0, 0, 0), MATRIX, u32(width * 65536, height * 65536)),
      ...(reordered ? [box('edts', box('elst', u32(0, 1, length, delay * tick, 0x10000)))] : []),
      box('mdia',
        box('mdhd', u32(0, 0, 0, scale, length), u16(0x55c4, 0)),
        box('hdlr', u32(0, 0), ascii('vide'), u32(0, 0, 0), ascii('Video\0')),
        box('minf', box('vmhd', u32(1, 0, 0)), box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))), table(offset)))));

  const type = box('ftyp', ascii('isom'), u32(0x200), ascii('isomiso2avc1mp41'));
  const header = movie(type.length + movie(0).length + 8);
  const size = frames.reduce((sum, frame) => sum + frame.data.length, 8);
  const parts = [type, header, new Uint8Array([...u32(size), ...ascii('mdat')]), ...frames.map(frame => frame.data)];
  return new Blob(parts as BlobPart[], { type: 'video/mp4' });
}
