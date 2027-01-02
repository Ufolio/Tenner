// Tenner's service worker: lets the installed app open instantly and still work with no connection.
// Pages, scripts, styles and the hourly data: the network first (so a new deploy or a new hour always wins), with the
// last copy kept for when there's no connection, or when the network is slow to answer. This version's own scripts and styles: from the cache. Fonts
// and icons: from the cache. TMDB's artwork: from the cache, the most recent 400 or so (enough for a long scroll up and
// down a page), with a second try when a connection drops. A title's details and cast from the search API: the network
// first, the last 150 kept for offline. Everything on your Watchlist (its details and poster) is kept too, so its sheets open on a plane.
const SHELL = 'tenner-shell-4.2.8', IMGS = 'tenner-img-v2', FONTS = 'tenner-font-v1', API = 'tenner-api-v1', KEEP = 'tenner-keep-v2', FAMILY = 'tenner-family-v1';   // the shell cache follows the version; fonts never change
const VERSION = SHELL.slice('tenner-shell-'.length);
const APIS = 'https://api.tenner.stream';
// the hourly data every page reads, fetched when the app is installed (and refreshed in the background where the device
// allows), so each page opens offline even if it's never been visited
const DATA = ['trending', 'words', 'featured', 'titles', 'new', 'prices', 'cinema', 'honours', 'trakt', 'picks', 'collections', 'browse', 'browse-more'].map((n) => `data/${n}.json`);
const CORE = ['./', 'index.html', 'tenner.css', 'links.js', 'store.js', 'frame.js', 'bell.js', 'search.js', 'tenner.js', 'transfer.js', 'orders.js', 'reel.js', 'qrcode.js', 'account.html', 'join.css', 'settle.js', 'account.js', 'about.html', 'about.js', 'legal.html', 'legal.js', 'contact.html', 'contact.js', 'list.html', 'list.js', 'one.svg',
  'manifest.webmanifest', 'icon-96.png', 'icon-192.png', 'favicon.svg?v=2', 'favicon.ico?v=2', ...['netflix', 'disney', 'prime', 'hbomax', 'paramount', 'appletv', 'now', 'discovery'].map((s) => `svc/${s}.webp`), 'svc/free.svg'];

// worth keeping: it arrived, and it isn't another version's script or styles (site/_headers says which version each is from)
const keeps = (r) => r.ok && r.type === 'basic' && !/no-store/.test(r.headers.get('cache-control') || '') && (r.headers.get('x-version') || VERSION) === VERSION;

// (about.html answers from /about: a copy that came by way of another address can't be shown as a page, so it's kept as a plain one)
const plain = (r) => r.redirected ? new Response(r.body, { status: r.status, headers: r.headers }) : r;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => Promise.allSettled([caches.open(FONTS).then(async (f) => { const u = 'fonts/playfair-latin.woff2'; if (!await f.match(u)) await f.add(u); }), ...CORE.map(async (u) => { const r = await (/\.(js|css)$/.test(u) ? fetch(`${u}?v=${VERSION}`) : fetch(u, { cache: 'reload' })); if (keeps(r)) await c.put(u, plain(r)); else await r.body?.cancel(); })]))   // (Playfair too: the page's first visit fetches it before this worker's here to keep it)
    .catch(() => {}).then(async () => {   // a connection that dropped half way, or a server still on the version before: that version stays, and the browser tries again later
      const c = await caches.open(SHELL);
      for (const u of CORE) if (/\.(js|css|html)$/.test(u) && !await c.match(u)) { const r = await fetch(/\.(js|css)$/.test(u) ? `${u}?v=${VERSION}` : u, { cache: 'reload' }).catch(() => null); if (r && keeps(r)) await c.put(u, plain(r)); }   // a second go for anything dropped
      for (const u of ['./', 'tenner.css', 'links.js', 'store.js', 'frame.js', 'bell.js', 'search.js', 'tenner.js']) if (!await c.match(u)) throw new Error('not all here');
      if (!(await (await c.match('./')).text()).includes(`?v=${VERSION}"`)) throw new Error('not here yet');
      for (const u of CORE) if (u.endsWith('.html')) { const r = await c.match(u); if (r && !(await r.text()).includes(`?v=${VERSION}"`)) await c.delete(u); }   // a page from a server still on the version before would ask for scripts that aren't here
    }).then(() => Promise.race([freshData(), new Promise((r) => setTimeout(r, 8000))])).then(carry).then(() => self.skipWaiting()));   // 'reload': past the browser's cache, so this version's own files. (Scripts and styles carry their version, so the page's own copies will do: fetched once, not twice)
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![SHELL, IMGS, FONTS, API, KEEP, FAMILY].includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// the hourly data, each file on its own (one that's missing never stops the rest), kept under its plain address
const whole = (t) => /[}\]]\s*$/.test(t);   // not cut short on its way
async function freshData() {
  const c = await caches.open(SHELL);
  await Promise.allSettled(DATA.map((u) => fetch(u, { cache: 'no-cache' }).then(async (r) => { if (r.ok && whole(await r.clone().text())) return c.put(new URL(u, self.location.href).href, r); })));
}

// what didn't arrive in time comes over from the version before, so an update on a weak connection doesn't cost the offline copy
async function carry() {
  const c = await caches.open(SHELL);
  for (const n of await caches.keys()) if (n.startsWith('tenner-shell-') && n !== SHELL) { const was = await caches.open(n); for (const k of await was.keys()) if (k.url.includes('/data/') && !await c.match(k)) { const r = await was.match(k); if (whole(await r.clone().text())) await c.put(k, r); } }
}

self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url), answer = (p) => e.respondWith(p.catch(() => fetch(req)));   // (a browser whose store of copies won't open: the network, as if this worker weren't here)
  if (url.origin === location.origin) {
    if (url.pathname.startsWith('/cal/')) return;   // Add to Calendar: the phone's own business
    if (url.pathname.endsWith('.woff2')) { answer(cacheFirst(e, FONTS)); return; }   // only off Apple devices
    if (/\.(png|svg|jpg|webp)$/.test(url.pathname)) { answer(cacheFirst(e, SHELL)); return; }
    answer(networkFirst(e)); return;
  }
  if (url.hostname === 'image.tmdb.org') { answer(artwork(e)); return; }
  if ((url.origin === APIS && /^\/(title|credits|more)\/[mt]\d+$|^\/season\/t\d+\/\d+$/.test(url.pathname))) answer(apiFirst(e));
});
// the search API: the network first; with no connection, the copy kept from last time (or the Watchlist's own copy)
async function apiFirst(e) {
  const req = e.request, key = req.url.split('?')[0], c = await caches.open(API);
  try {
    const res = await fetch(req);
    if (res.ok) { const copy = res.clone(); e.waitUntil(c.put(key, copy).then(() => trim(c, 150))); }
    if (res.status >= 500 || res.status === 429) return (await c.match(key)) || (await caches.match(key, { cacheName: KEEP })) || res;   // (the service is in trouble: the last good copy)
    return res;
  } catch (err) {
    return (await c.match(key)) || (await caches.match(key, { cacheName: KEEP })) || Response.error();
  }
}
const trim = (c, max) => c.keys().then((keys) => Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => c.delete(k))));

async function networkFirst(e) {
  const req = e.request, c = await caches.open(SHELL);
  // scripts and styles carry the version and the commit (?v=1.2.3&b=abc1234) and the hourly data a time stamp: one copy of each, whatever the stamp
  const key = new URL(req.url); key.searchParams.delete('v'); key.searchParams.delete('b'); const nav = req.mode === 'navigate'; if (nav || key.pathname.includes('/data/')) key.search = '';   // a page is the same file whatever's after the ?
  const v = new URL(req.url).searchParams.get('v'), other = !!v && v !== VERSION && /\.(js|css)$/.test(key.pathname);   // another version's script or styles: never kept here, nor ours handed over in their place, so the two never mix
  const kept = async () => other ? null : (await c.match(key.toString())) || (nav ? c.match(`${key.origin}${key.pathname}.html`) : null);   // /about is about.html
  if (v === VERSION && /\.(js|css)$/.test(key.pathname)) { const hit = await c.match(key.toString()); if (hit) return hit; }   // this version's own script or styles never change, so there's nothing to ask
  // no connection and no copy of this page: a shared title's link opens that title at home, anything else opens home
  const shared = nav && key.pathname.match(/^\/t\/([mt]\d{1,9})\/?$/);
  const fromCache = async () => (await kept()) || (shared ? Response.redirect(`./?t=${shared[1]}`) : nav ? key.pathname.split('/').length > 2 ? Response.redirect('/') : c.match('./') : null);
  // pages always ask the server whether there's a newer copy (a quick "not changed" if not), so a new version's page
  // arrives at once, and with it that version's own scripts and styles
  // (a data file has to be all there: one that's cut off, or stops half-way, isn't an answer)
  const data = key.pathname.includes('/data/'), net = fetch(req, req.mode === 'navigate' ? { cache: 'no-cache' } : undefined).then(async (res) => {
    if (data && res.ok && !whole(await res.clone().text())) throw new Error('cut off');
    if (keeps(res) && !other) { const copy = res.clone(); e.waitUntil((nav ? copy.clone().text() : Promise.resolve('')).then((t) => /\.js\?v=/.test(t) && !t.includes(`.js?v=${VERSION}"`) ? null : c.put(key.toString(), copy))); }   // (nor a newer page: the worker that comes with it keeps that)
    return res.status >= 500 || res.status === 429 ? (await fromCache()) || res : (v || data) && !keeps(res) ? (await kept()) || res : res;   // the server's in trouble, or on another version now: the last good copy of this one
  });
  // a slow connection (a train, a lift): a page after 0.7 seconds, the data after two, show the last copy, if there is one, rather than a blank page
  const slow = new Promise((r) => setTimeout(r, nav ? 700 : 2000)).then(kept);
  try {
    return await Promise.race([net, slow.then((hit) => hit || net)]);
  } catch (err) {
    return (await fromCache()) || Response.error();
  }
}
// TMDB's artwork: the Watchlist's own copy, then the last 400 or so pictures seen (a page full of rows is well over a
// hundred, so scrolling back up never waits on the network again), then the network. A patchy signal gets a second try
// a moment later; with no connection at all, the same picture at another size if one's kept. The oldest are let go now
// and then (about one new picture in 25), not after every one, so a fast scroll isn't held up tidying the cache.
const IMG_MAX = 400;
// asked for in the way that says whether it worked: otherwise an error can't be told from a picture, and gets kept as one
// (a copy the browser kept from before can lack that answer, so a refusal is asked for afresh)
const pic = (u) => fetch(u, { mode: 'cors', credentials: 'omit' }).catch(() => fetch(u, { mode: 'cors', credentials: 'omit', cache: 'reload' }));
async function artwork(e) {
  const req = e.request, c = await caches.open(IMGS);
  const hit = (await caches.match(req, { cacheName: KEEP, ignoreVary: true })) || (await c.match(req, { ignoreVary: true }));
  if (hit) return hit;
  let res;
  try { res = await pic(req.url); } catch {
    try { await new Promise((r) => setTimeout(r, 1200)); res = await pic(req.url); } catch { return (await otherSize(req.url)) || Response.error(); }
  }
  if (res.ok) {
    const copy = res.clone();
    e.waitUntil(c.put(req, copy).then(() => (Math.random() < .04 ? trim(c, IMG_MAX) : null)).catch(() => {}));
  }
  return res;
}
async function otherSize(u) {
  const file = u.slice(u.lastIndexOf('/'));
  for (const n of [KEEP, IMGS]) {
    const c = await caches.open(n), k = (await c.keys()).find((r) => r.url.endsWith(file));
    if (k) return c.match(k);
  }
  return null;
}
async function cacheFirst(e, name) {
  const req = e.request, c = await caches.open(name), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {   // straight to the page; the copy is saved alongside
    const copy = res.clone();
    e.waitUntil(c.put(req, copy));
  }
  return res;
}

// ---------- Watchlist alerts (the Worker's push.js sends them): show it, and open the title when it's tapped ----------
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data?.json() || {}; } catch { d = { title: 'Tenner', body: e.data?.text() || '' }; }
  // the morning's alert carries how many Watchlist shows have a new episode today: the Home Screen icon shows it too
  if (Number.isInteger(d.badge) && self.navigator.setAppBadge) self.navigator.setAppBadge(d.badge).catch(() => {});
  // with Family Mode on (store.js says so) no title's named: an alert still has to be shown, or the browser takes the permission away
  e.waitUntil(caches.open(FAMILY).then((c) => c.match('family')).catch(() => null).then((on) => {
    if (on) d = { tag: d.tag, title: 'Something From Your Watchlist', body: 'Open Tenner to see what it is.', url: '/#watchlist' };
    return self.registration.showNotification(d.title || 'Tenner', { body: d.body || '', icon: 'icon-192.png', badge: 'badge-96.png', tag: d.tag || 'tenner', renotify: true, data: { url: d.url || '/' } });
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const to = new URL(e.notification.data?.url || '/', self.location.origin), url = to.origin === self.location.origin ? to.href : './';   // only ever a page of Tenner's
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => new URL(c.url).origin === self.location.origin);
    // a window Tenner's worker doesn't control yet can't be sent anywhere: a new one opens instead
    return open ? open.focus().then((c) => c.navigate(url)).then((c) => c || self.clients.openWindow(url)).catch(() => self.clients.openWindow(url)) : self.clients.openWindow(url);
  }));
});

// ---------- the Watchlist, kept for offline: each page tells this worker what's on it (store.js) ----------
// Each title's details from the search API and its poster, fetched once and kept while it's on the Watchlist; anything
// taken off is let go. A few at a time, so it never gets in the way.
self.addEventListener('message', (e) => {
  if (e.data?.type === 'keep' && Array.isArray(e.data.items)) e.waitUntil(keep(e.data.items.slice(0, 500)));
});
const renewed = new Set();   // the details fetched afresh so far this week
let run = 0;   // a newer list stops the one before, so nothing is put back after it's been let go
async function keep(items) {
  const me = ++run, c = await caches.open(KEEP), want = new Map();
  for (const x of items) {
    if (!/^[mt]\d{1,9}$/.test(x?.k || '')) continue;
    want.set(`${APIS}/title/${x.k}`, 1);
    if (/^https:\/\/image\.tmdb\.org\//.test(x.poster || '')) want.set(x.poster, 0);
  }
  // details are fetched afresh once a week, so where it's streaming doesn't grow old
  const at = new URL('kept-at', self.location.href).href, last = +await (await c.match(at))?.text() || 0, old = Date.now() - last > 6048e5;
  const have = new Set((await c.keys()).map((r) => r.url)); have.delete(at);
  await Promise.all([...have].filter((u) => !want.has(u)).map((u) => c.delete(u)));
  const todo = [...want].filter(([u, api]) => !have.has(u) || (old && api && !renewed.has(u)));
  const one = async () => { for (let x; me === run && (x = todo.shift());) { try { const [u, api] = x, r = await (api ? fetch(u) : pic(u)); if (r.ok && me === run) { await c.put(u, r); if (api) renewed.add(u); } else if (api && r.status !== 404) todo.length = 0; } catch { if (x?.[1]) todo.length = 0; } } };   // (refused, or no connection: the next page carries on from there)
  await Promise.all([one(), one(), one()]);
  if (old && me === run && renewed.size) { renewed.clear(); await c.put(at, new Response(String(Date.now()))); }
}

// ---------- the installed app, in the background (Chrome and Edge): this hour's charts are waiting when it opens ----------
self.addEventListener('periodicsync', (e) => { if (e.tag === 'tenner-charts') e.waitUntil(freshData()); });
