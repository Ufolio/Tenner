// Tenner TV's service worker, served as /sw.js on tv.tenner.stream. Reminders need one to show a notification on a phone.
// It keeps nothing on the device, and clears away what the old Tenner TV kept.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const to = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil((async () => { for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) { await c.navigate(to).catch(() => {}); return c.focus(); } return self.clients.openWindow(to); })());
});
