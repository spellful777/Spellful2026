// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { writeMp4 } from './mp4';

const frame = (order: number, key = false) => ({ data: new Uint8Array([order, 9, 9]), key, order });
const read = async (orders: number[]) => {
  const blob = writeMp4({ width: 1080, height: 1920, fps: 30, config: new Uint8Array([1, 100, 0, 40]), frames: orders.map((o, i) => frame(o, i === 0)) });
  return new DataView(await new Response(blob).arrayBuffer());
};
const find = (view: DataView, name: string) => {
  for (let at = 0; at + 4 <= view.byteLength; at++) if ([0, 1, 2, 3].every(i => view.getUint8(at + i) === name.charCodeAt(i))) return at;
  return -1;
};

describe('writeMp4', () => {
  it('points at the first frame', async () => {
    const view = await read([0, 1, 2]);
    const offset = view.getUint32(find(view, 'stco') + 12);
    expect(offset).toBe(find(view, 'mdat') + 4);
    expect([view.getUint8(offset), view.getUint8(offset + 1)]).toEqual([0, 9]);
    expect(find(view, 'ctts')).toBe(-1);
  });

  it('keeps display order when the encoder sends frames out of order', async () => {
    const view = await read([0, 2, 1]);
    const at = find(view, 'ctts') + 12;
    expect([0, 1, 2].map(i => view.getUint32(at + i * 8 + 4))).toEqual([1000, 2000, 0]);
    expect(view.getUint32(find(view, 'elst') + 16)).toBe(1000);
  });
});
