// Served as /sw.js while the notice is up: clears the old app off people's devices, then removes itself, so they see the
// notice rather than a saved copy. Pins and reminders (localStorage) are left alone.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) await c.navigate(c.url).catch(() => {});
})()));
