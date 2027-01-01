// Serves tenner.stream from site/. Pages answer both with and without .html (/about and /about.html), with no redirect.
// Every page goes out with a list of what it may load and run, so anything slipped into one does nothing.
// the accounts service, and its old address, which older profile photos and pages still open use
const API = 'https://api.tenner.stream https://tenner-api.danseacroft.workers.dev';
const GOOGLE = 'https://accounts.google.com/gsi/';   // Google's button is on the account page only
const VERSION = '4.1.0-b9.1';   // the same as the pages' own (?v=)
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
// a title's own page only sends you on (made by scripts/fetch-data.mjs: change both together)
const sendsOn = (k) => `<script>location.replace('../../?t=${k}')</script>`;
async function rules(html, google) {
  const g = google ? ` ${GOOGLE}` : '';
  return [`default-src 'self'`, `script-src 'self' ${await prints(html)}${g}`, `style-src 'self' 'unsafe-inline'${g}`, `connect-src 'self' ${API}${g}`,
    `img-src 'self' data: blob: https://image.tmdb.org https://*.googleusercontent.com ${API}`, `frame-src https://www.youtube-nocookie.com${g}`,
    `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`].join('; ');
}
// each chart has an address of its own, so that it can be found: tenner.stream/netflix is Home's page with that chart's name and today's ten
// written into it, from the same file the page itself reads. With scripts, the page opens on that chart in the usual way (urlOf in tenner.js)
const CHARTS = { top10: '', netflix: 'Netflix', disney: 'Disney+', prime: 'Prime Video', hbomax: 'HBO Max', paramount: 'Paramount+', appletv: 'Apple TV', now: 'NOW', discovery: 'Discovery+', free: 'Free TV' };
const FLIX = { netflix: 'netflix', disney: 'disney', prime: 'amazon-prime', hbomax: 'hbo-max', paramount: 'paramount-plus' };   // (as in tenner.js: their charts are shown with a credit and a link)
const calm = (x) => x.length < 12 || !/ /.test(x) || x !== x.toUpperCase() || x === x.toLowerCase() ? x : x.toLowerCase().replace(/(^|[^\p{L}’'])(\p{L}+)/gu, (m, a, w, i) => /^(bts|lego|tv|uk|usa?|ufc|wwe|bbc|nba|nfl|dc|fbi|cia|ii|iii|iv|vi|vii|viii)$/.test(w) ? a + w.toUpperCase() : i && a === ' ' && /^(a|an|and|at|for|in|of|on|or|the|to)$/.test(w) ? m : a + w[0].toUpperCase() + w.slice(1));   // (as in tenner.js)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function chartPage(html, k, d) {
  const n = CHARTS[k || 'top10'], on = k === 'free' ? 'free to watch in the UK' : n ? `on ${n} in the UK` : 'in the UK', from = n ? d?.services?.find((s) => s.key === k) : d?.overall, day = new Date(d?.generatedAt || NaN);
  const ten = (l, t) => { const had = new Set(); return (Array.isArray(l) ? l : []).filter((x) => x?.id && x.title && !had.has(x.id) && had.add(x.id)).slice(0, 10).map((x) => `<li><a href="/?t=${t}${+x.id}">${esc(calm(String(x.title)))}</a>${+x.year ? ` (${+x.year})` : ''}${k && x.overview ? `<br>${esc(x.overview)}` : ''}</li>`).join(''); };
  const tv = ten(from?.tv, 't'), films = ten(from?.movie, 'm'), url = `https://tenner.stream/${k}`, title = `${k === 'free' ? 'Free TV and Films: the UK Top 10' : `${n ? `${n} ` : ''}UK Top 10`} Today${k === 'free' ? '' : tv && films ? ': Shows and Films' : films ? ': Films' : ': Shows'} · Tenner`;
  const about = `What’s most popular ${on} today: ${[tv && 'the Top 10 shows', films && 'the Top 10 films'].filter(Boolean).join(' and ')}${from?.tv?.[0]?.title ? `, with ${calm(String(from.tv[0].title))} at No. 1` : ''}. Updated through the day.`;
  const body = `<div class="plain"><h1>${k ? '' : 'Tenner: '}The Top 10 ${[tv && 'Shows', films && 'Films'].filter(Boolean).join(' and ') || 'Shows and Films'} ${esc(on)}</h1>${isNaN(day) ? '' : `<p>${day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' })}</p>`}${tv && `<h2>Shows</h2><ol>${tv}</ol>`}${films && `<h2>Films</h2><ol>${films}</ol>`}${d?.services?.some((s) => s.flix) ? `<p>${from?.flix ? 'Chart from' : 'Worked out by Tenner, with'} <a href="https://flixpatrol.com/top10/${from?.flix && FLIX[k] || 'streaming'}/united-kingdom/">FlixPatrol</a></p>` : ''}<nav aria-label="Charts">${Object.entries(CHARTS).filter(([c]) => c !== k).map(([c, name]) => `<a href="/${c}">${esc(name || 'The UK')}</a>`).join('')}</nav></div>`;
  const put = (h) => h.replace(/(<div class="body" id="main"[^>]*>)/, (m) => m + body);
  if (!k) return put(html);   // Home keeps its own name and words, and has the UK's chart for anything that doesn't run scripts
  if (!tv && !films) return put(html).replace('<head>', '<head><meta name="robots" content="noindex">');   // the charts couldn't be read
  return headed(put(html), title, url, about);
}

// what's new on one service (tenner.stream/new-on-netflix), for Google and anyone without scripts. tenner.js draws the real page
const ukDay = (t = Date.now()) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/London' }), DAY = 864e5, nice = (d, o) => new Date(`${d}T12:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', ...o });
const listed = (d, k) => (Array.isArray(d?.items) ? d.items : []).filter((x) => x?.title && !x.un && !(x.gu && x.date <= ukDay()) && /^\d{4}-\d\d-\d\d$/.test(x.date) && Date.parse(`${x.date}T12:00Z`) && (!k || x.service === k));
const part = (x) => x.type === 'movie' ? 'Film' : x.season > 1 ? `Season ${x.season}` : x.season === 1 ? 'New series' : 'Show';
function newPage(html, k, d) {
  const n = k === 'free' ? 'New and Free to Watch' : `New on ${CHARTS[k]} UK`, today = ukDay(), noon = Date.parse(`${today}T12:00Z`), mon = ukDay(noon - (new Date(noon).getUTCDay() + 6) % 7 * DAY), at = Date.parse(`${mon}T12:00Z`), l = listed(d, k).sort((a, b) => a.date < b.date ? -1 : 1), url = `https://tenner.stream/new-on-${k}`;
  const weeks = [['This Week', 0, 7], ['Last Week', -7, 0], ['Next Week', 7, 14], ['Coming Soon', 14, 400]].map(([h, a, b]) => [h, l.filter((x) => { const z = Date.parse(`${x.date}T12:00Z`); return z >= at + a * DAY && z < at + b * DAY; })]).filter((x) => x[1].length);
  const title = `${n}: This Week and Next · Tenner`, about = `${k === 'free' ? 'What’s new and free to watch in the UK' : `What’s new on ${CHARTS[k]} in the UK`} this week, next week and after${l.length ? `, day by day: ${weeks.flatMap((x) => x[1]).slice(0, 3).map((x) => calm(String(x.title))).join(', ')} and more` : ''}.`;
  const body = `<div class="plain"><h1>${esc(n)}</h1>${weeks.map(([h, v]) => `<h2>${h}</h2><ul>${v.map((x) => `<li><a href="/?t=${x.type === 'movie' ? 'm' : 't'}${+x.id}">${esc(calm(String(x.title)))}</a>: ${esc(part(x))}, ${nice(x.date, { weekday: 'long' })}</li>`).join('')}</ul>`).join('') || '<p>Nothing has a date yet.</p>'}<nav aria-label="Charts and what’s new"><a href="/${k}">${k === 'free' ? 'Free' : esc(CHARTS[k])} Top 10</a>${Object.entries(CHARTS).filter(([c, name]) => name && c !== k).map(([c, name]) => `<a href="/new-on-${c}">New on ${esc(name)}</a>`).join('')}</nav></div>`;
  const page = headed(html.replace(/(<div class="body" id="main"[^>]*>)/, (m) => m + body), title, url, about);
  return weeks.length ? page : page.replace('<head>', '<head><meta name="robots" content="noindex">');   // (nothing to list: not a page to be found by)
}
const headed = (html, title, url, about) => html.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`).replace(/(<meta (?:name|property)="(?:og:)?(title|description|url)" content=")[^"]*/g, (m, a, w) => a + esc(w === 'title' ? title : w === 'url' ? url : about)).replace(/(<link rel="canonical" href=")[^"]*/, (m, a) => a + url);

// Add to Calendar (tenner.stream/cal/t123-2.ics): one arrival as a calendar entry, all day, with a nudge at 6 that evening
function calFile(d, k, season, origin) {
  const x = listed(d).find((v) => `${v.type === 'movie' ? 'm' : 't'}${v.id}` === k && (v.season || '') === season); if (!x) return null;
  const on = x.service === 'free' ? 'free to watch' : CHARTS[x.service] ? `on ${CHARTS[x.service]}` : 'on streaming', day = x.date.replaceAll('-', ''), next = new Date(Date.parse(`${x.date}T12:00Z`) + DAY).toISOString().slice(0, 10).replaceAll('-', ''), url = `${origin}/?t=${k}`;
  const say = (t) => String(t).replace(/[\\;,]/g, '\\$&').replace(/\s+/g, ' '), fold = (t) => { const out = []; let line = '', n = 0; for (const c of t) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { out.push(line); line = ' '; n = 1; } line += c; n += b; } return [...out, line].join('\r\n'); };   // (a line may be 75 bytes at most)
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tenner//Release Calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${k}-${season || 0}@tenner.stream`, `DTSTAMP:${day}T000000Z`, `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`,
    `SUMMARY:${say(`${calm(String(x.title))}${x.season > 1 ? `, Season ${x.season}` : ''} ${on}`)}`, `DESCRIPTION:${say(`${part(x)} ${on}. ${url}`)}`, `URL:${url}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${say(`${calm(String(x.title))} is out ${on}`)}`, 'TRIGGER:PT18H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

// a data file, read once a minute at most however many ask
const files = {};
async function data(env, origin, name) {
  const f = files[name] ||= { at: 0, d: null };
  if (!f.d || Date.now() - f.at > 6e4) { const d = await env.ASSETS.fetch(new Request(`${origin}/data/${name}.json`)).then((r) => r.ok ? r.json() : null).catch(() => null); if (d) { f.d = d; f.at = Date.now(); } }
  return f.d;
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
    const cal = !tv && url.pathname.match(/^\/cal\/([mt]\d{1,9})(?:-(\d{1,3}))?\.ics$/);
    if (cal) {
      const ics = calFile(await data(env, url.origin, 'new'), cal[1], cal[2] ? +cal[2] : '', url.origin); if (!ics) return Response.redirect(`${url.origin}/?t=${cal[1]}`, 302);   // (its date's been moved or taken away)
      return new Response(ics, { headers: { ...EVERY, 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `inline; filename="tenner-${cal[1]}.ics"`, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
    }
    if (url.pathname.endsWith('.html')) {
      url.pathname = url.pathname.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');
      request = new Request(url, request);
    }
    const chart = Object.hasOwn(CHARTS, url.pathname.slice(1).replace(/\/$/, '')) && url.pathname.slice(1).replace(/\/$/, '');
    if (chart && url.pathname.endsWith('/')) return Response.redirect(`${url.origin}/${chart}${url.search}`, 301);
    const fresh = !tv && url.pathname.match(/^\/new-on-([a-z]+)\/?$/)?.[1], onNew = fresh && fresh !== 'top10' && Object.hasOwn(CHARTS, fresh) ? fresh : '';
    if (onNew && url.pathname.endsWith('/')) return Response.redirect(`${url.origin}/new-on-${onNew}${url.search}`, 301);
    const home = url.pathname === '/' && !tv && !/[?&][tp]=/.test(url.search), written = chart || home || onNew;
    // (asked for afresh, never "not changed": the page's file stays the same while the chart in it moves)
    const got = await env.ASSETS.fetch(written ? new Request(`${url.origin}/`, { method: request.method }) : request), share = url.pathname.match(/^\/t\/([mt]\d{1,9})\/?$/);
    if (share && got.status === 404) return Response.redirect(`${url.origin}/?t=${share[1]}`, 302);   // a shared link whose page has been cleared away
    const html = got.headers.get('content-type')?.startsWith('text/html'),
      own = html && got.body && request.method === 'GET' ? await got.text() : null,
      text = own === null || !written ? own : onNew ? newPage(own, onNew, await data(env, url.origin, 'new')) : chartPage(own, chart || '', await data(env, url.origin, 'trending')), page = new Response(text ?? got.body, got), h = page.headers;
    if (written) for (const k of ['etag', 'last-modified', 'content-length']) h.delete(k);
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
