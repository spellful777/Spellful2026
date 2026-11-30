import type { QueryClient } from '@tanstack/react-query';

export interface AvatarChange {
  userId: string;
  image?: string | null;
  avatarPreset?: string | null;
  avatarFrame?: string | null;
}

type AvatarChangeListener = (change: AvatarChange) => void;
const listeners = new Set<AvatarChangeListener>();

/** Publish only after the server has saved the new photo, preset, or frame. */
export function notifyAvatarChanged(change: AvatarChange): void {
  for (const listener of listeners) listener(change);
}

export function subscribeAvatarChanged(listener: AvatarChangeListener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Session avatars refresh through BetterAuth; these query caches contain
 * copies of member appearances and otherwise remain fresh for five minutes. */
export function connectAvatarQueryCache(client: QueryClient): () => void {
  const memberQueries = new Set(['people', 'coven-conversation', 'explore-friends', 'explore-search']);
  return subscribeAvatarChanged(() => {
    void client.invalidateQueries({
      predicate: query => memberQueries.has(String(query.queryKey[0])),
    }).catch(() => undefined);
  });
}
