/**
 * PWA helpers — service worker registration + push subscription.
 * Called once after the user is confirmed signed-in.
 */

const VAPID_PUBLIC_KEY = ''; // populated server-side via /api/push/vapid-key

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return reg;
  } catch (err) {
    console.warn('[PWA] SW registration failed:', err);
    return null;
  }
}

export async function requestPushPermission(reg: ServiceWorkerRegistration, viewer?: string, signal?: AbortSignal): Promise<boolean> {
  if (!('Notification' in window) || !('PushManager' in window)) return false;

  // Do not prompt for permission when the server cannot accept subscriptions.
  let publicKey: string;
  try {
    const keyRes = await fetch('/api/push/vapid-key', { credentials: 'include', cache: 'no-store', signal });
    if (!keyRes.ok) return false;
    const data = await keyRes.json() as { publicKey?: string };
    if (!data.publicKey) return false;
    publicKey = data.publicKey;
  } catch { return false; }

  // Already granted — subscribe straight away
  if (Notification.permission === 'granted') {
    return subscribeToPush(reg, publicKey, viewer, signal);
  }

  if (Notification.permission === 'denied') return false;

  try {
    if (await Notification.requestPermission() === 'granted') return subscribeToPush(reg, publicKey, viewer, signal);
  } catch { /* Some browsers require a user gesture for permission requests. */ }
  return false;
}

async function subscribeToPush(reg: ServiceWorkerRegistration, publicKey: string, viewer?: string, signal?: AbortSignal): Promise<boolean> {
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

async function sendSubscriptionToServer(sub: PushSubscription, viewer?: string, signal?: AbortSignal): Promise<boolean> {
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

export { VAPID_PUBLIC_KEY };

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
