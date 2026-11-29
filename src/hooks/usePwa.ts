import { useEffect } from 'react';
import { registerServiceWorker, subscribeToPush } from '@/lib/pwa';

export function usePwa(isSignedIn: boolean) {
  useEffect(() => {
    if (!isSignedIn) return;
    void registerServiceWorker().then(reg => {
      if (reg && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        return subscribeToPush(reg);
      }
    }).catch(() => undefined);
  }, [isSignedIn]);
}
