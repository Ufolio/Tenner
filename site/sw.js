// the beta is closed: its offline copy lets go of everything and takes itself away
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.map((k) => caches.delete(k)))).then(() => self.registration.unregister())));
