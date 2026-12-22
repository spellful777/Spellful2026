import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useFriendActivity } from './useFriendActivity';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('marks only a loaded Friends timeline seen, per viewer, and never polls as a guest', async () => {
  const fetch = vi.fn(async () => Response.json({ hasNewPosts: true }));
  vi.stubGlobal('fetch', fetch);
  type Props = { viewer?: string; friends: boolean; newest: number | null };
  const { result, rerender } = renderHook(({ viewer, friends, newest }: Props) =>
    useFriendActivity(viewer, friends, newest), { initialProps: { friends: false, newest: 400 } as Props });
  expect(fetch).not.toHaveBeenCalled();
  rerender({ viewer: 'one', friends: false, newest: 400 });
  await waitFor(() => expect(result.current).toBe(true));
  expect(fetch).toHaveBeenLastCalledWith('/api/community/posts?filter=friends&kind=social&afterId=0', expect.anything());
  rerender({ viewer: 'one', friends: true, newest: null });
  expect(result.current).toBe(false);
  expect(localStorage.getItem('spellful:friends:seen:one')).toBeNull();
  rerender({ viewer: 'one', friends: true, newest: 72 });
  rerender({ viewer: 'one', friends: false, newest: 500 });
  expect(fetch).toHaveBeenLastCalledWith('/api/community/posts?filter=friends&kind=social&afterId=72', expect.anything());
  rerender({ viewer: 'two', friends: false, newest: 500 });
  expect(fetch).toHaveBeenLastCalledWith('/api/community/posts?filter=friends&kind=social&afterId=0', expect.anything());
});
