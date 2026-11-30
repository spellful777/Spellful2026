import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { connectAvatarQueryCache, notifyAvatarChanged, subscribeAvatarChanged } from './profile-avatar-sync';

it('refreshes visible cached member photos and marks inactive avatar caches stale after a save', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  const key = ['people', 'member-1', 'directory'];
  client.setQueryData(key, { people: [{ id: 'member-1', image: '/uploads/old.png' }] });
  client.setQueryData(['coven-conversation', 'topic', 'member-1'], { authorImage: '/uploads/old.png' });
  client.setQueryData(['coven-giphy-gallery', 'moon'], { gifs: ['unrelated'] });
  const load = vi.fn(async () => ({ people: [{ id: 'member-1', image: '/uploads/new.png' }] }));
  const observer = new QueryObserver(client, { queryKey: key, queryFn: load });
  const unsubscribe = observer.subscribe(() => undefined);
  const disconnect = connectAvatarQueryCache(client);
  try {
    expect(load).not.toHaveBeenCalled();
    notifyAvatarChanged({ userId: 'member-1', image: '/uploads/new.png' });
    await waitFor(() => expect(client.getQueryData(key)).toEqual({ people: [{ id: 'member-1', image: '/uploads/new.png' }] }));
    expect(load).toHaveBeenCalledTimes(1);
    expect(client.getQueryState(['coven-conversation', 'topic', 'member-1'])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['coven-giphy-gallery', 'moon'])?.isInvalidated).toBe(false);
  } finally {
    disconnect();
    unsubscribe();
    client.clear();
  }
});

it('delivers the confirmed saved photo once and releases listeners when disconnected', () => {
  const listener = vi.fn();
  const disconnect = subscribeAvatarChanged(listener);
  const change = { userId: 'member-2', image: '/airo-assets/uploads/avatars/saved.png' };
  notifyAvatarChanged(change);
  expect(listener).toHaveBeenCalledExactlyOnceWith(change);
  disconnect();
  notifyAvatarChanged({ ...change, image: '/assets/media/default.png' });
  expect(listener).toHaveBeenCalledTimes(1);
});
