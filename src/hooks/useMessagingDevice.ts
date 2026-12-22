import { useCallback, useEffect, useRef, useState } from 'react';
import { ensureMessagingKeys, needsDeviceLink } from '@/lib/dm-crypto';

type State = { ready: boolean; checking: boolean; error: unknown };

// MemberInbox is keyed by account. A late check cannot hydrate a new session.
export function useMessagingDevice(userId: string, refetch: () => Promise<unknown>) {
  const [state, setState] = useState<State>({ ready: false, checking: true, error: null });
  const [notice, setNotice] = useState('');
  const generation = useRef(0);
  const sessionRefresh = useRef(refetch);
  sessionRefresh.current = refetch;

  const check = useCallback(async (manual = false) => {
    if (!userId) return;
    const request = ++generation.current;
    setState(old => ({ ...old, checking: true }));
    if (manual) setNotice('');
    try {
      if (manual) await sessionRefresh.current();
      if (request !== generation.current) return;
      await ensureMessagingKeys(userId);
      if (request !== generation.current) return;
      setState({ ready: true, checking: false, error: null });
      if (manual) setNotice('Private messaging is ready on this device.');
    } catch (error) {
      if (request !== generation.current) return;
      setState({ ready: false, checking: false, error });
      if (manual) setNotice(needsDeviceLink(error)
        ? 'This device still needs a messaging key. Link it or reset your key.'
        : 'Messaging setup is still unavailable. Check your connection, sign-in and browser storage.');
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const refresh = () => void check();
    const storage = (event: StorageEvent) => {
      if (!event.key || event.key === 'spellful_dm_v2:' + encodeURIComponent(userId)) refresh();
    };
    const visibility = () => { if (document.visibilityState === 'visible') refresh(); };
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      ++generation.current;
      window.removeEventListener('online', refresh);
      window.removeEventListener('storage', storage);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [check, userId]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  return { ...state, check, notice, setNotice };
}
