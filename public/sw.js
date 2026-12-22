/* Spellful Web Push. No signed-in navigation, private message or API response is cached. */
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([caches.delete('spellful-v1'), self.clients.claim()]));
});

function inboxUrl(value) {
  if (typeof value !== 'string' ||
      !/^\/messages(?:\?(?:conversation=[1-9]\d*(?:&message=[1-9]\d*)?|group=[1-9]\d*|folder=requests))?$/.test(value)) {
    return '/messages';
  }
  return value;
}

self.addEventListener('push', (event) => {
  let payload;
  try { payload = event.data?.json(); } catch { /* Use the neutral fallback. */ }
  const allowed = [
    'You have a new message.', 'You have a new message request.',
    'You have a new group message.', 'Your test notification arrived.',
  ];
  const url = inboxUrl(payload?.url);
  event.waitUntil(self.registration.showNotification('Spellful', {
    body: allowed.includes(payload?.body) ? payload.body : 'You have a new notification',
    icon: '/assets/media/spellful-icon-192.png',
    badge: '/assets/media/spellful-icon-192.png',
    tag: 'spellful-message',
    renotify: true,
    data: { url },
    actions: [{ action: 'open', title: 'Open Messages' }, { action: 'dismiss', title: 'Dismiss' }],
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;
  const target = new URL(inboxUrl(event.notification.data?.url), self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const match = windows.find(client => client.url === target);
    if (match) return match.focus();
    // Avoid replacing a different open thread and destroying an unsent draft.
    return self.clients.openWindow(target);
  })());
});
