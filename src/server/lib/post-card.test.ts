// @vitest-environment node
import { expect, it } from 'vitest';
import { cardText, renderPostCard, wrapText } from './post-card';

const by = { name: 'Ivy', handle: '@ivy123' };

it('leaves out emoji and joins lines', () => {
  expect(cardText('Full moon 🌕✨\n\ntonight 👩🏽‍🎤 #1')).toBe('Full moon tonight #1');
});
it('wraps at words and splits only an overlong word', () => {
  const fits = (line: string) => line.length <= 5;
  expect(wrapText('to be or abcdefgh', fits)).toEqual(['to be', 'or', 'abcde', 'fgh']);
});
it('draws a 1200 by 630 PNG, including markup and accents as plain text', async () => {
  const png = await renderPostCard({ ...by, text: '<b>Merry & meet</b> "é"' });
  expect(png?.subarray(1, 4).toString()).toBe('PNG');
  expect([png?.readUInt32BE(16), png?.readUInt32BE(20)]).toEqual([1200, 630]);
});
it('declines scripts it cannot draw instead of showing empty boxes', async () => {
  expect(await renderPostCard({ ...by, text: '満月の夜' })).toBeNull();
});
