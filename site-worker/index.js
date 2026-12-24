// Serves tenner.stream from site/. Pages answer both with and without .html (/about and /about.html), with no redirect.
// Every page goes out with a list of what it may load and run, so anything slipped into one does nothing.
const GOOGLE = 'https://accounts.google.com/gsi/', API = 'https://tenner-api.danseacroft.workers.dev';   // Google's button is on the account page only
const VERSION = '3.35.0';   // the same as the pages' own (?v=)
const EVERY = { 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000' };
const PAGE = {
  'x-frame-options': 'DENY',   // no other site can put Tenner in a frame and have you press its buttons unseen
  'referrer-policy': 'strict-origin-when-cross-origin',
  'cross-origin-opener-policy': 'same-origin-allow-popups',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), midi=()',
};
// the scripts written into a page, each by its fingerprint: no others can run
async function prints(html) {
  const all = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[1])));
  return (await Promise.all(all)).map((d) => `'sha256-${btoa(String.fromCharCode(...new Uint8Array(d)))}'`).join(' ');
}
async function rules(html, google) {
  const g = google ? ` ${GOOGLE}` : '';
  return [`default-src 'self'`, `script-src 'self' ${await prints(html)}${g}`, `style-src 'self' 'unsafe-inline'${g}`, `connect-src 'self' ${API}${g}`,
    `img-src 'self' data: blob: https://image.tmdb.org https://*.googleusercontent.com ${API}`, `frame-src https://www.youtube-nocookie.com${g}`,
    `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`].join('; ');
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Tenner TV is being redeveloped: every page at tv.tenner.stream is the notice in site/tv.html, and its service worker is one
    // that clears the old app off people's devices. The app itself is kept in tv/
    if (url.hostname === 'tv.tenner.stream' && !/\.(svg|png|ico)$/.test(url.pathname)) {
      if (url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404, headers: EVERY });
      url.pathname = url.pathname === '/sw.js' ? '/tv-sw.js' : '/tv'; request = new Request(url, request);
    }
    if (/^\/updates(\.html)?$/.test(url.pathname)) return Response.redirect(`${url.origin}/`, 301);   // What's New, now gone
    // a trailer's picture, passed on from YouTube, so that nobody's browser asks YouTube for anything until they press play
    const still = url.pathname.match(/^\/still\/([\w-]{11})\.jpg$/);
    if (still) {
      const pic = await fetch(`https://i.ytimg.com/vi/${still[1]}/mqdefault.jpg`, { cf: { cacheEverything: true, cacheTtl: 604800 } }).catch(() => null);
      if (!pic?.ok || !pic.headers.get('content-type')?.startsWith('image/')) return new Response('Not found', { status: 404, headers: EVERY });
      return new Response(pic.body, { headers: { ...EVERY, 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=604800' } });
    }
    if (url.pathname.endsWith('.html')) {
      url.pathname = url.pathname.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');
      request = new Request(url, request);
    }
    const got = await env.ASSETS.fetch(request), gone = got.status === 404 && url.pathname.match(/^\/t\/([mt]\d{1,9})\/?$/);
    if (gone) return Response.redirect(`${url.origin}/?t=${gone[1]}`, 302);   // a shared link whose page has been cleared away
    const html = got.headers.get('content-type')?.startsWith('text/html'),
      text = html && got.body && request.method === 'GET' ? await got.text() : null, page = new Response(text ?? got.body, got), h = page.headers;
    for (const [k, v] of Object.entries(EVERY)) h.set(k, v);
    if (html) for (const [k, v] of Object.entries(PAGE)) h.set(k, v);
    if (text !== null) h.set('content-security-policy', await rules(text, url.pathname === '/account'));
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
