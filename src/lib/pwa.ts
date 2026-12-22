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

export async function requestPushPermission(reg: ServiceWorkerRegistration): Promise<boolean> {
  if (!('Notification' in window) || !('PushManager' in window)) return false;

  // Do not prompt for permission when the server cannot accept subscriptions.
  let publicKey: string;
  try {
    const keyRes = await fetch('/api/push/vapid-key', { credentials: 'include', cache: 'no-store' });
    if (!keyRes.ok) return false;
    const data = await keyRes.json() as { publicKey?: string };
    if (!data.publicKey) return false;
    publicKey = data.publicKey;
  } catch { return false; }

  // Already granted — subscribe straight away
  if (Notification.permission === 'granted') {
    return subscribeToPush(reg, publicKey);
  }

  if (Notification.permission === 'denied') return false;

  try {
    if (await Notification.requestPermission() === 'granted') return subscribeToPush(reg, publicKey);
  } catch { /* Some browsers require a user gesture for permission requests. */ }
  return false;
}

async function subscribeToPush(reg: ServiceWorkerRegistration, publicKey: string): Promise<boolean> {
  try {
    const existing = await reg.pushManager.getSubscription();
    if (existing) {
      // Already subscribed — make sure server has it
      return await sendSubscriptionToServer(existing);
    }

    const subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey).buffer as ArrayBuffer,
    });

    return await sendSubscriptionToServer(subscription);
  } catch (err) {
    console.warn('[PWA] Push subscription failed:', err);
    return false;
  }
}

async function sendSubscriptionToServer(sub: PushSubscription): Promise<boolean> {
  const response = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(sub.toJSON()),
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
