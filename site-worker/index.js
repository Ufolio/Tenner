// Serves tenner.stream from site/. Pages answer both with and without .html (/about and /about.html), with no redirect.
// Every page goes out with a list of what it may load and run, so anything slipped into one does nothing.
const GOOGLE = 'https://accounts.google.com/gsi/', API = 'https://tenner-api.danseacroft.workers.dev';   // Google's button is on the account page only
const VERSION = '3.95.1';   // the same as the pages' own (?v=)
const EVERY = { 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000' };
const PAGE = {
  'x-frame-options': 'DENY',   // no other site can put Tenner in a frame and have you press its buttons unseen
  'referrer-policy': 'strict-origin-when-cross-origin',
  'cross-origin-opener-policy': 'same-origin-allow-popups',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), midi=()',
};
// the scripts written into a page, each by its fingerprint: no others can run. (A title's own page is made from other companies' text, so it's only allowed the one that sends you on)
async function prints(html) {
  const all = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[1])));
  return (await Promise.all(all)).map((d) => `'sha256-${btoa(String.fromCharCode(...new Uint8Array(d)))}'`).join(' ');
}
// a title's own page is white from the start for people using Day, then sends you on (made by scripts/fetch-data.mjs: change both together). The second is how it was until 3.95.1, for pages the hourly job hasn't made again yet
const LIGHT = `try{const t=localStorage.getItem('tenner-theme');if(t==='light'||(t==='auto'&&matchMedia('(prefers-color-scheme: light)').matches))document.documentElement.style.cssText='background:#fff;color-scheme:light'}catch{}`;
const sendsOn = (k) => [LIGHT, ''].map((day) => `<script>${day}location.replace('../../?t=${k}')</script>`).join('');
async function rules(html, google) {
  const g = google ? ` ${GOOGLE}` : '';
  return [`default-src 'self'`, `script-src 'self' ${await prints(html)}${g}`, `style-src 'self' 'unsafe-inline'${g}`, `connect-src 'self' ${API}${g}`,
    `img-src 'self' data: blob: https://image.tmdb.org https://*.googleusercontent.com ${API}`, `frame-src https://www.youtube-nocookie.com${g}`,
    `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`].join('; ');
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // always over https: signing in and the offline copy need it. (Not on your own computer)
    if (url.protocol === 'http:' && /(^|\.)tenner\.stream$/.test(url.hostname)) { url.protocol = 'https:'; return Response.redirect(url.href, 301); }
    // Tenner TV is closed for now: every address on tv.tenner.stream is a notice (site/tv.html), and its old service worker takes itself away
    const tv = url.hostname === 'tv.tenner.stream';
    if (tv) {
      if (url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404, headers: EVERY });
      if (url.pathname === '/sw.js') return new Response("self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', (e) => e.waitUntil(self.registration.unregister()));", { headers: { ...EVERY, 'content-type': 'text/javascript', 'cache-control': 'no-store' } });
      if (!/\.(?!html$)[a-z0-9]+$/i.test(url.pathname)) url.pathname = '/tv';
      request = new Request(url, request);
    } else if (/^\/tv(\.html)?$/.test(url.pathname)) return Response.redirect('https://tv.tenner.stream/', 302);
    if (/^\/updates(\.html)?$/.test(url.pathname)) return Response.redirect(`${url.origin}/`, 301);   // What's New, now gone
    // a trailer's picture, passed on from YouTube, so that nobody's browser asks YouTube for anything until they press play
    const still = url.pathname.match(/^\/still\/([\w-]{11})\.jpg$/);
    if (still) {
      const pic = await fetch(`https://i.ytimg.com/vi/${still[1]}/mqdefault.jpg`, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 604800, '300-599': 0 } } }).catch(() => null);
      if (!pic?.ok || !pic.headers.get('content-type')?.startsWith('image/')) return new Response('Not found', { status: 404, headers: EVERY });
      return new Response(pic.body, { headers: { ...EVERY, 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=604800' } });
    }
    if (url.pathname.endsWith('.html')) {
      url.pathname = url.pathname.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');
      request = new Request(url, request);
    }
    const got = await env.ASSETS.fetch(request), share = url.pathname.match(/^\/t\/([mt]\d{1,9})\/?$/);
    if (share && got.status === 404) return Response.redirect(`${url.origin}/?t=${share[1]}`, 302);   // a shared link whose page has been cleared away
    const html = got.headers.get('content-type')?.startsWith('text/html'),
      text = html && got.body && request.method === 'GET' ? await got.text() : null, page = new Response(text ?? got.body, got), h = page.headers;
    for (const [k, v] of Object.entries(EVERY)) h.set(k, v);
    if (html) for (const [k, v] of Object.entries(PAGE)) h.set(k, v);
    if (html && tv) h.set('clear-site-data', '"storage"');   // what the guide kept on people's devices, its sign-in too
    if (url.pathname === '/staff') h.set('x-robots-tag', 'noindex, nofollow');
    if (text !== null) h.set('content-security-policy', await rules(url.pathname.startsWith('/t/') && got.ok ? sendsOn(share?.[1]) : text, url.pathname === '/account'));
    // Tenner promises no tracking and no cookies. no-transform stops Cloudflare adding its visitor analytics, and the bot
    // check that sets a cookie, to the pages on their way out. A 304 has no type, and must carry it too
    if (html || got.status === 304) {
      const kept = h.get('cache-control') || (html ? 'public, max-age=0, must-revalidate' : '');
      if (html || /max-age=0/.test(kept)) h.set('cache-control', `${kept}, no-transform`);
    }
    // while a new version goes out, its page can reach this one for its styles and scripts: these are the old ones, so nobody may keep them under the new name
    const v = url.searchParams.get('v'); if (v && v !== VERSION && /\.(js|css)$/.test(url.pathname)) h.set('cache-control', 'no-store');
    if (got.status >= 400) h.set('cache-control', `no-store${html ? ', no-transform' : ''}`);   // something missing now may be there in a minute
    return page;
  },
};
