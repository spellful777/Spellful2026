import { useEffect, useRef } from 'react';
import { registerServiceWorker, requestPushPermission, retireBrowserPush } from '@/lib/pwa';

/** Bind a granted browser subscription to the signed-in account. On account
 * switch, retire the old endpoint before registering the next one. */
export function usePushSession(userId: string | undefined, pending: boolean) {
  const previous = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (pending || !('serviceWorker' in navigator)) return;
    const switched = previous.current && previous.current !== userId;
    previous.current = userId;
    const abort = new AbortController();
    const stop = () => abort.abort();
    window.addEventListener('spellful:sign-out', stop);
    void (async () => {
      if (switched || !userId) await retireBrowserPush(false);
      if (!userId || abort.signal.aborted || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const reg = await registerServiceWorker();
      if (reg && !abort.signal.aborted) await requestPushPermission(reg, userId, abort.signal);
    })().catch(() => {});
    return () => { stop(); window.removeEventListener('spellful:sign-out', stop); };
  }, [userId, pending]);
}

export function usePwa(userId: string) {
  useEffect(() => {
    if (!userId || typeof Notification === 'undefined' || Notification.permission !== 'default') return;
    const abort = new AbortController();
    const stop = () => abort.abort();
    window.addEventListener('spellful:sign-out', stop);
    const timer = window.setTimeout(async () => {
      const reg = await registerServiceWorker();
      if (reg && !abort.signal.aborted) await requestPushPermission(reg, userId, abort.signal);
    }, 3000);
    return () => {
      stop();
      window.clearTimeout(timer);
      window.removeEventListener('spellful:sign-out', stop);
    };
  }, [userId]);
}
