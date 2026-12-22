import { Capacitor } from '@capacitor/core';

/**
 * PWA helpers — service worker registration + push subscription.
 * Called once after the user is confirmed signed-in.
 */

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (Capacitor.getPlatform() === 'android' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return reg;
  } catch (err) {
    console.warn('[PWA] SW registration failed:', err);
    return null;
  }
}

export interface PushSetup {
  reg: ServiceWorkerRegistration;
  publicKey: string;
}

/** Prepare before rendering the opt-in button. No permission prompt here. */
export async function preparePush(signal: AbortSignal): Promise<PushSetup | null> {
  if (signal.aborted || !('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) return null;
  try {
    const response = await fetch('/api/push/vapid-key', { credentials: 'include', cache: 'no-store', signal });
    if (!response.ok) return null;
    const { publicKey } = await response.json() as { publicKey?: string };
    if (signal.aborted || typeof publicKey !== 'string' || !publicKey.trim()) return null;
    const reg = await registerServiceWorker();
    return reg?.pushManager && !signal.aborted ? { reg, publicKey } : null;
  } catch { return null; }
}

/** Only called by the opt-in button. Keep the permission call in the tap itself. */
export async function requestPushPermission(setup: PushSetup, viewer: string, signal: AbortSignal): Promise<boolean> {
  if (!viewer || signal.aborted || !setup.publicKey || Notification.permission === 'denied') return false;
  try {
    if (Notification.permission === 'default' && await Notification.requestPermission() !== 'granted') return false;
    return subscribeToPush(setup, viewer, signal);
  } catch { return false; }
}

/** Re-bind previously granted subscriptions without ever prompting on login. */
export async function subscribeToPush({ reg, publicKey }: PushSetup, viewer: string, signal: AbortSignal): Promise<boolean> {
  if (!viewer || signal.aborted || Notification.permission !== 'granted') return false;
  try {
    const existing = await reg.pushManager.getSubscription();
    if (signal?.aborted) return false;
    if (existing) {
      // Already subscribed — make sure server has it
      return await sendSubscriptionToServer(existing, viewer, signal);
    }

    const subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey).buffer as ArrayBuffer,
    });

    return await sendSubscriptionToServer(subscription, viewer, signal);
  } catch (err) {
    console.warn('[PWA] Push subscription failed:', err);
    return false;
  }
}

async function sendSubscriptionToServer(sub: PushSubscription, viewer: string, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return false;
  const response = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ ...sub.toJSON(), viewer }), signal,
  });
  return response.ok;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map(c => c.charCodeAt(0)));
}

/** Remove displayed alerts and invalidate both sides of a browser registration.
 * A logout must finish even when browser permissions or the network have changed. */
export async function retireBrowserPush(revoke = true) {
  if (!('serviceWorker' in navigator)) return;
  const tasks: Promise<unknown>[] = [navigator.serviceWorker.getRegistration('/').then(async reg => {
    if (!reg) return;
    const subscription = await reg.pushManager?.getSubscription();
    await Promise.allSettled([
      subscription?.unsubscribe(),
      reg.getNotifications?.().then(notes => notes.forEach(note => note.close())),
    ]);
  })];
  if (revoke) tasks.push(fetch('/api/push/subscribe', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
    body: JSON.stringify({ enabled: false }), keepalive: true,
  }));
  await Promise.allSettled(tasks);
}
