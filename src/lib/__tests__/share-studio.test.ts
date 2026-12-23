import { expect, it } from 'vitest';
import { publicShareUrl } from '../share-studio';

it('shares an app route as a public HTTPS link without losing its query or fragment', () => {
  expect(publicShareUrl('capacitor://localhost/community/post/12?ref=share#reply'))
    .toBe('https://spellful.com/community/post/12?ref=share#reply');
  expect(publicShareUrl('https://localhost/community?feed=friends')).toBe('https://spellful.com/community?feed=friends');
  expect(publicShareUrl('https://spellful.com/tarot')).toBe('https://spellful.com/tarot');
});

it('respects a cancelled web share without touching the clipboard', async () => {
  const { vi } = await import('vitest');
  const { shareContent } = await import('../share-studio');
  const writeText = vi.fn();
  vi.stubGlobal('navigator', {share: () => Promise.reject(new DOMException('Cancelled','AbortError')), clipboard: {writeText}});
  try {
    expect(await shareContent({url:'https://spellful.com/community'})).toEqual({method:'cancelled'});
    expect(writeText).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

it('offers a manual copy when sharing is unavailable and keeps the destination private', async () => {
  const { vi } = await import('vitest');
  const { shareContent } = await import('../share-studio');
  vi.stubGlobal('navigator', {});
  const prompt = vi.spyOn(window, 'prompt').mockReturnValue(null);
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  try {
    const url = 'https://spellful.com/community/post/12';
    expect(await shareContent({ url })).toEqual({ method: 'manual' });
    expect(prompt).toHaveBeenCalledWith('Copy this link to share it', url);
    expect(open).not.toHaveBeenCalled();
  } finally {
    prompt.mockRestore();
    open.mockRestore();
    vi.unstubAllGlobals();
  }
});
