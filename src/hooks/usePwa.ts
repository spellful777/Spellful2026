import { useEffect, useRef, useState } from 'react';
import { preparePush, requestPushPermission, retireBrowserPush, subscribeToPush, type PushSetup } from '@/lib/pwa';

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
      const setup = await preparePush(abort.signal);
      if (setup) await subscribeToPush(setup, userId, abort.signal);
    })().catch(() => {});
    return () => { stop(); window.removeEventListener('spellful:sign-out', stop); };
  }, [userId, pending]);
}

type BrowserPush = {
  userId: string;
  signal: AbortSignal;
  setup?: PushSetup;
  status: 'ready' | 'saving' | 'retry' | 'granted';
};

export function usePwa(userId: string) {
  const [push, setPush] = useState<BrowserPush | null>(null);
  useEffect(() => {
    setPush(null);
    if (!userId || typeof Notification === 'undefined' || Notification.permission === 'denied'
      || !('PushManager' in window) || !('serviceWorker' in navigator)) return;
    const abort = new AbortController();
    const { signal } = abort;
    const stop = () => { abort.abort(); setPush(null); };
    window.addEventListener('spellful:sign-out', stop);
    if (Notification.permission === 'granted') {
      // usePushSession handles the automatic refresh, without a permission prompt.
      setPush({ userId, signal, status: 'granted' });
    } else {
      void preparePush(signal).then(setup => {
        if (setup && !signal.aborted) setPush({ userId, signal, setup, status: 'ready' });
      });
    }
    return () => {
      abort.abort();
      window.removeEventListener('spellful:sign-out', stop);
    };
  }, [userId]);

  async function enable() {
    if (!push || userId !== push.userId || push.signal.aborted || push.status === 'saving') return;
    const { signal } = push;
    setPush({ ...push, status: 'saving' });
    // A first prompt always uses the preloaded setup synchronously. A retry of
    // an existing grant can reload the configuration without prompting again.
    const saved = push.setup
      ? await requestPushPermission(push.setup, userId, signal)
      : await preparePush(signal).then(setup => setup && subscribeToPush(setup, userId, signal));
    if (signal.aborted) return;
    if (Notification.permission === 'denied') setPush(null);
    else setPush({ ...push, status: saved ? 'granted' : 'retry' });
  }

  return { status: push?.userId === userId ? push.status : null, enable };
}
