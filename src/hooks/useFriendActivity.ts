import { useEffect, useState } from 'react';

// Remember only the cursor of the last Friends feed this member actually opened.
// The server checks current friendships, blocks and visibility on every poll.
export function useFriendActivity(viewer: string | undefined, friends: boolean, newest: number | null) {
  const [hasNew, setHasNew] = useState(false);
  const key = viewer ? 'spellful:friends:seen:' + viewer : null;
  useEffect(() => {
    if (!key || !friends || newest === null) return;
    try { localStorage.setItem(key, String(newest)); } catch { /* Storage is optional. */ }
  }, [key, friends, newest]);

  useEffect(() => {
    setHasNew(false);
    if (!key || friends) return;
    const controller = new AbortController();
    let pending = false;
    async function check() {
      if (!key || document.hidden || pending) return;
      pending = true;
      try {
        const seen = Number(localStorage.getItem(key));
        if (!Number.isSafeInteger(seen) || seen < 0) return;
        const response = await fetch('/api/community/posts?filter=friends&kind=social&afterId=' + seen,
          { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) return;
        const result = await response.json();
        if (!controller.signal.aborted) setHasNew(result.hasNewPosts === true);
      } catch { /* Keep the feed usable offline or with browser storage disabled. */ }
      finally { pending = false; }
    }
    void check();
    const timer = setInterval(check, 60000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('spellful:coven-changed', check);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('spellful:coven-changed', check);
    };
  }, [key, friends]);
  return !friends && hasNew;
}
