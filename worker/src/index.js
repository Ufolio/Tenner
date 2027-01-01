// Tenner's go-between for searching every film and show on TMDB, without putting the TMDB key in the website.
//   GET /search?q=…&page=…   films and shows, best match first, 20 a page (up to ten pages)
//   GET /title/m123   one title's details and UK where-to-watch, in the same shape as data/titles.json
//   GET /people?q=…   people (cast and crew) matching a name, for the menu's search
//   GET /person/123   one person: biography, and everything they've been in or made
//   GET /credits/m123 a title's main cast and key crew
//   GET /find/tt123   the film or show with that IMDb number (for imports and links shared from IMDb)
//   GET /more/m123    the rest of TMDB's page for a title, for the sheet: its logo, More Like This, trailers and extras,
//                     seasons, the film series it's part of, reviews, the Information section and its IMDb number
//   GET /season/t123/2  one season's episodes (name, date, running time)
//   /push/…           Watchlist alerts (push.js)
//   /auth/…, /me…, /share/…  accounts: passkeys, Google, sync, shared lists (auth.js)
//   /digest/off       the Sunday email's unsubscribe link (digest.js)
//   GET /photo/…      a profile photo (auth.js)
//   /staff/…          the staff page, for one account only (staff.js)
// Only Tenner's own pages may call it (CORS), and answers are cached at Cloudflare's edge, so popular searches and
// titles barely touch TMDB: searches for a day, titles for six hours.
import { ukNext, usual } from '../../scripts/uk-day.mjs';
import { ageOf, openOn, wideOf } from '../../scripts/title.mjs';
import { mailPage } from '../../scripts/mail.mjs';
import { pushRoute, pushRun, pushMorning, DATA } from './push.js';
import { feedback, noteSent, authRoute, photoGet, caller, sweep, post, sendMail, roomy, BETA } from './auth.js';
import { digestRun, digestOff } from './digest.js';
import { smarter } from './fuzzy.js';
import { staffRoute } from './staff.js';
import { ratedRun } from './rated.js';

const TMDB = 'https://api.themoviedb.org/3', IMG = 'https://image.tmdb.org/t/p', REGION = 'GB';

export default {
  // every quarter of an hour: the charts are seen to. Once an hour, at twenty-three minutes past, the rest: what's run out is cleared (auth.js); Watchlist alerts for
  // anything new; once each morning, new episodes and titles leaving (push.js); on Sunday morning, the Sunday email (digest.js). On Cloudflare's paid plan the alerts go every quarter too
  async scheduled(event, env, ctx) {   // (one after another: two at once would write over each other's notes of who's been told)
    const m = new Date(event.scheduledTime || Date.now()).getUTCMinutes(), hourly = m >= 15 && m < 30, steps = { charts: startCharts, ...(hourly ? { 'clean-up': (e) => sweep(e, ctx), 'charts watch': chartsMoving, 'health email': healthMail } : {}), ...(hourly || roomy(env) ? { 'arrival alerts': pushRun, 'morning alerts': pushMorning } : {}), ...(hourly ? { 'Sunday email': digestRun, 'ratings': ratedRun } : {}) };
    ctx.waitUntil((async () => { const went = {}; for (const [name, f] of Object.entries(steps)) went[name] = await f(env).then(() => '', (e) => { console.log(name, e.message); return String(e.message || 'failed').slice(0, 200); }); await keepNote(env, went).catch((e) => console.log('notes', e.message)); })());
  },
  // whatever goes wrong, the page gets an answer it can read
  async fetch(req, env, ctx) {
    try { return await answer(req, env, ctx); } catch (e) {
      console.log(new URL(req.url).pathname, e.message); const o = req.headers.get('origin') || '';
      return json({ error: 'Something went wrong. Try again' }, 502, sites(env).includes(o) ? { 'access-control-allow-origin': o, vary: 'origin' } : {});
    }
  },
};
// An email to the owner when something needs a person: once a day at most for each thing. It doesn't go near the database, which may be what's wrong
async function alarm(env, what, head, text) {
  const day = new Date().toISOString().slice(0, 10), key = `meta:said:${what}`; if (!env.RESEND_API_KEY || !env.PUSH || await env.PUSH.get(key) === day) return;
  if (await sendMail(env, 'support@tenner.stream', head, { text, html: mailPage(head, text, ''), idem: `alarm/${what}/${day}` })) await env.PUSH.put(key, day, { expirationTtl: 172800 });
}
// Which steps failed this run, and how many runs in a row (meta:trouble, for /status). The third time, the owner's told
async function keepNote(env, went) {
  if (!env.PUSH) return; const was = (await env.PUSH.get('meta:trouble', 'json')) || {}, is = { ...was };
  for (const [name, why] of Object.entries(went)) if (why) is[name] = { n: (was[name]?.n || 0) + 1, at: new Date().toISOString(), why }; else delete is[name];
  if (JSON.stringify(is) !== JSON.stringify(was)) await env.PUSH.put('meta:trouble', JSON.stringify(is));
  const bad = Object.entries(is).filter(([name, x]) => went[name] && x.n >= 3);
  if (bad.length) await alarm(env, 'trouble', 'Tenner’s accounts service needs a look', `Something it does by itself has failed at least three times running: ${bad.map(([name, x]) => `${name} (${x.why})`).join('; ')}. It keeps trying. Cloudflare’s dashboard shows more, under tenner-api, Logs.`);
}
// GitHub runs its timetable when it can, and has left hours out: once the charts are over 45 minutes old, it's asked for them now. CHARTS_TOKEN is a GitHub key that
// can only start this repository's jobs. It runs out one day, so how long it has left is kept, and the owner's told in good time
async function startCharts(env) {
  if (!env.CHARTS_TOKEN || !env.PUSH) return;
  const made = await chartsMade(), was = (await env.PUSH.get('meta:kick', 'json')) || {}; if (made && Date.now() - made < 27e5) return;   // (they can't be read: asked for anyway, as it may be what puts them back)
  if (was.ok && Date.now() - Date.parse(was.at || 0) < 15e5) return;   // it's only just been asked
  const r = await fetch('https://api.github.com/repos/Ufolio/Tenner/actions/workflows/charts.yml/dispatches', { method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { authorization: `Bearer ${env.CHARTS_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'tenner-api', 'content-type': 'application/json' }, body: '{"ref":"main"}' });
  const ends = Date.parse(String(r.headers.get('github-authentication-token-expiration') || '').replace(' UTC', 'Z').replace(' ', 'T')) || was.ends || 0, left = ends ? Math.floor((ends - Date.now()) / 864e5) : null;
  await env.PUSH.put('meta:kick', JSON.stringify({ at: new Date().toISOString(), ok: r.ok, status: r.status, ends }));
  const how = 'Make a new one on GitHub (Settings, Developer settings, Fine-grained tokens: this repository only, Actions set to Read and write), then put it in Cloudflare under tenner-api, Settings, Variables and Secrets, as CHARTS_TOKEN.';
  if (r.status === 401 || r.status === 403 || r.status === 404) return await alarm(env, 'key', 'The key that starts Tenner’s charts has stopped working', `GitHub turned it away (${r.status}), so the charts are relying on GitHub’s own timetable, which often runs late. ${how}`);
  else if (left !== null && [14, 7, 3, 1, 0].includes(left)) await alarm(env, 'key', `The key that starts Tenner’s charts runs out ${left < 1 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`}`, how);
  if (!r.ok) throw new Error(`the charts weren’t started (${r.status})`);
}
// The charts are made by GitHub, which can't say so if it stops altogether. This runs somewhere else, so it can: an email a day while they're over three hours old
const chartsMade = () => fetch(`${DATA}/data/trending.json?v=${Date.now()}`, { cf: { cacheTtl: 0 }, signal: AbortSignal.timeout(10000) }).then((r) => r.json()).then((d) => Date.parse(d.generatedAt) || 0).catch(() => 0);
async function chartsMoving(env) {
  if (!env.PUSH) return;
  await env.PUSH.put('meta:ran', new Date().toISOString()).catch(() => {});   // (notes that can't be kept don't stop the look)
  const made = await chartsMade(), old = Math.floor((Date.now() - made) / 36e5), missed = made ? 0 : (+await env.PUSH.get('meta:missed') || 0) + 1;
  if (missed || await env.PUSH.get('meta:missed')) await (missed ? env.PUSH.put('meta:missed', String(missed)) : env.PUSH.delete('meta:missed')).catch(() => {});
  if (old < 3 || missed === 1) return;   // one missed look can be a passing fault: two in a row can't
  const [head, text] = made ? ['Tenner’s charts have stopped', `Tenner’s charts are ${old} hours old. They should be made every hour by “Hourly charts”: https://github.com/Ufolio/Tenner/actions. If those runs look fine, Cloudflare hasn’t put them on the site: look at tenner-site, Deployments.`]
    : ['Tenner’s charts can’t be read', `The accounts service has tried ${missed} times, an hour apart, and can’t read the charts from tenner.stream. Open Tenner to see whether it’s working.`];
  await alarm(env, 'charts', head, text);
}
// The weekly health email: the hourly job writes it (scripts/health.mjs) and this, which holds the email key, sends each week's once
async function healthMail(env) {
  if (!env.PUSH || !env.RESEND_API_KEY) return;
  const d = await fetch(`${DATA}/data/health.json?v=${Date.now()}`, { cf: { cacheTtl: 0 }, signal: AbortSignal.timeout(10000) }).then((r) => r.json()).catch(() => null);
  if (!/^\d{4}-\d\d-\d\d$/.test(d?.week) || !d.subject || !d.text || !d.html || !(Date.now() - Date.parse(d.generatedAt) < 6 * 864e5) || await env.PUSH.get('meta:health') >= d.week) return;
  if (await post(env, 'support@tenner.stream', d.subject, { text: d.text, html: d.html, idem: `health-${d.week}`, reset: true })) await env.PUSH.put('meta:health', d.week);
}
// for check-live.mjs: when the hourly run last went, how new the charts are as this service sees them, when the alerts and the Sunday email were last finished,
// which steps are failing, and whether the key that starts the charts works. It asks the accounts database something too: if that's down, so is signing in, and this says so
let looked = [0, null];
async function status(env) {
  const ok = !env.DB || await env.DB.prepare('SELECT 1 FROM users LIMIT 1').all().then(() => true, () => false); if (!ok) return null;
  const k = await env.PUSH?.get('meta:kick', 'json').catch(() => null);
  if (Date.now() - looked[0] > 6e4) looked = [Date.now(), { ...Object.fromEntries(await Promise.all(['morning', 'digest'].map(async (x) => [x, await env.PUSH?.get(`meta:${x}`) || null]))), trouble: Object.entries(await env.PUSH?.get('meta:trouble', 'json') || {}).filter(([, x]) => x.n > 2).map(([x]) => x), key: k ? { ok: k.ok, days: k.ends ? Math.floor((k.ends - Date.now()) / 864e5) : null } : null, ran: await env.PUSH?.get('meta:ran') || null, health: await env.PUSH?.get('meta:health') || null, charts: new Date(await chartsMade()).toISOString() }];
  return looked[1];
}
const sites = (env) => `${env.ALLOWED_ORIGINS || ''},${BETA}`.split(',').map((s) => s.trim()).filter(Boolean);
// 900 requests a minute for one connection, more than bringing in a long list needs. Counted in memory, so it costs nothing
// (Searches ask others up to seven things each, so those have a limit of their own: about four a second)
const calls = new Map(); let since = 0;
function busy(req) {
  const t = Date.now(), ip = caller(req); if (t - since > 6e4 || calls.size > 5e4) { calls.clear(); since = t; }
  const up = (k, most) => { const n = (calls.get(k) || 0) + 1; calls.set(k, n); return n > most; };
  return !!ip && (up(ip, 900) || (/^\/(search|people)$/.test(new URL(req.url).pathname) && up(`s:${ip}`, 240)));
}
async function answer(req, env, ctx) {
  const url = new URL(req.url), origin = req.headers.get('origin') || '';
  if (url.pathname === '/digest/off') return digestOff(req, env, url);   // the Sunday email's unsubscribe link (signed)
  const ok = sites(env).includes(origin);
  const cors = ok ? { 'access-control-allow-origin': origin, vary: 'origin' } : {};
  if (busy(req)) return json({ error: 'That’s a lot at once. Wait a minute, then try again' }, 429, { ...cors, 'retry-after': '60' });
  if (url.pathname.startsWith('/photo/')) return photoGet(req, env, ctx, url);   // profile photos (auth.js)
  if (req.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers: { ...cors, 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE', 'access-control-allow-headers': 'content-type, authorization', 'access-control-max-age': '86400' } });
  if (!ok) return json({ error: 'Not allowed from this site' }, 403, cors);
  if (url.pathname.startsWith('/push/')) return pushRoute(req, env, ctx, url, json, cors);
  if (/^\/(auth|me|share)(\/|$)/.test(url.pathname)) return authRoute(req, env, ctx, url, json, { ...cors, 'cache-control': 'no-store' }, origin);
  if (url.pathname.startsWith('/staff/')) return staffRoute(req, env, ctx, url, json, { ...cors, 'cache-control': 'no-store' }, origin);   // the staff page (staff.js)
  if (url.pathname === '/contact/confirm' && req.method === 'POST') return noteSent(req, env, json, cors);   // the link in the Contact form's email (auth.js)
  if (url.pathname === '/feedback' && req.method === 'POST') return feedback(req, env, json, cors);   // the Contact page's form (auth.js)
  if (req.method !== 'GET') return json({ error: 'GET only' }, 405, cors);
  if (url.pathname === '/status') { const s = await status(env); return s ? json(s, 200, cors) : json({ error: 'The accounts database isn’t answering' }, 503, cors); }
  if (!env.TMDB_TOKEN) return json({ error: 'Not set up yet' }, 503, cors);
  let path, params, shape, ttl, links = false, fix = null;
  if (url.pathname === '/search') {
    const q = (url.searchParams.get('q') || '').trim().slice(0, 80);
    if (q.length < 2) return json({ results: [] }, 200, cors);
    const page = Math.min(10, Math.max(1, parseInt(url.searchParams.get('page'), 10) || 1));   // more as you scroll, up to ten pages
    path = '/search/multi'; params = { query: q, language: 'en-GB', region: REGION, include_adult: 'false', ...(page > 1 ? { page: String(page) } : {}) }; shape = searchShape; ttl = 86400;
    if (page === 1) fix = (body) => smarter(body, q, (t) => tmdb(env, path, { ...params, query: t }).then((d) => (d ? searchShape(d) : null)));
  } else if (url.pathname === '/people') {
    const q = (url.searchParams.get('q') || '').trim().slice(0, 80);
    if (q.length < 2) return json({ results: [] }, 200, cors);
    path = '/search/person'; params = { query: q, language: 'en-GB', include_adult: 'false' }; shape = peopleShape; ttl = 86400;
    fix = (body) => smarter(body, q, (t) => tmdb(env, path, { ...params, query: t }).then((d) => (d ? peopleShape(d) : null)));
  } else if (/^\/person\/\d{1,9}$/.test(url.pathname)) {
    path = url.pathname; params = { language: 'en-GB', append_to_response: 'combined_credits' }; shape = personShape; ttl = 86400;
  } else if (/^\/credits\/[mt]\d{1,9}$/.test(url.pathname)) {
    const k = url.pathname.split('/')[2], type = k[0] === 'm' ? 'movie' : 'tv';
    path = `/${type}/${k.slice(1)}/${type === 'tv' ? 'aggregate_credits' : 'credits'}`; params = { language: 'en-GB' }; shape = (d) => creditsShape(d, type); ttl = 86400;
  } else if (/^\/find\/tt\d{1,10}$/.test(url.pathname)) {
    path = url.pathname; params = { external_source: 'imdb_id', language: 'en-GB' }; shape = findShape; ttl = 604800;
  } else if (/^\/more\/[mt]\d{1,9}$/.test(url.pathname)) {
    const k = url.pathname.split('/')[2], type = k[0] === 'm' ? 'movie' : 'tv';
    path = `/${type}/${k.slice(1)}`; ttl = 86400; shape = (d) => moreShape(d, type);
    params = { language: 'en-GB', append_to_response: 'recommendations,similar,external_ids,videos,images,reviews', include_image_language: 'en,null', include_video_language: 'en,null' };
  } else if (/^\/season\/t\d{1,9}\/\d{1,3}$/.test(url.pathname)) {
    const [, , k, n] = url.pathname.split('/');
    path = `/tv/${k.slice(1)}/season/${n}`; params = { language: 'en-GB' }; shape = seasonShape; ttl = 21600;
  } else {
    const m = url.pathname.match(/^\/title\/([mt])(\d{1,9})$/);
    if (!m) return json({ error: 'Not found' }, 404, cors);
    const type = m[1] === 'm' ? 'movie' : 'tv';
    path = `/${type}/${m[2]}`; params = { language: 'en-GB', append_to_response: `watch/providers,videos,images,${type === 'movie' ? 'release_dates' : 'content_ratings,external_ids,season/1'}`, include_image_language: 'en,null' };
    shape = (d) => titleShape(d, type, m[1] + m[2]); ttl = 21600; links = true;
  }

  // the edge cache, keyed on the request without its origin
  const cache = caches.default, key = new Request(`https://tenner-cache/${fix ? 'v10' : 'v11'}${url.pathname}?${new URLSearchParams(params)}`);   // bump v when a shape changes
  const last = new Request(key.url.replace('/tenner-cache/', '/tenner-last/'));
  let hit = await cache.match(key);
  if (!hit) {
    const was = await cache.match(last), r = await fromTmdb(env, path, params, was && 4000).catch(() => null), raw = r?.ok ? await r.json().catch(() => null) : null;
    if (r?.status === 404) return json({ error: 'TMDB 404' }, 404, cors);
    if (!raw) {   // TMDB is down: the last good answer, up to a week old, is better than none
      if (!was) return json({ error: `TMDB ${r?.status || 'didn’t answer'}` }, 502, cors);
      return new Response(was.body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60', ...cors } });
    }
    let body = shape(raw);
    if (fix) body = await fix(body).catch(() => ({ ...body, poor: true }));
    if (links && body.items) await addLinks(body, raw.imdb_id || raw.external_ids?.imdb_id);   // the title's own page on each service, from Wikidata
    const { poor, ...good } = body, text = JSON.stringify(good);   // poor: part of it didn't come (a spelling, its links), so it's asked for again in five minutes
    hit = new Response(text, { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${poor ? 300 : ttl}` } });
    ctx.waitUntil(Promise.all([cache.put(key, hit.clone()), cache.put(last, new Response(text, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=604800' } }))]));
  }
  const out = new Response(hit.body, hit);
  for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
  return out;
}

// TMDB turns some away when it's busy (429) or has a hiccup, and takes the same question a moment later: it's asked up to twice more (once, if it didn't answer at all)
async function fromTmdb(env, path, params, most) {   // most: there's an answer to fall back on, so one try, this long
  for (let i = 0; ; i++) {
    const r = await fetch(`${TMDB}${path}?${new URLSearchParams(params)}`, { headers: { authorization: `Bearer ${env.TMDB_TOKEN}`, accept: 'application/json' }, signal: AbortSignal.timeout(most || (i ? 5000 : 8000)) }).catch((e) => { if (i || most) throw e; });
    if (r && ((r.status !== 429 && r.status < 500) || i === 2)) return r;
    await r?.body?.cancel(); await new Promise((done) => setTimeout(done, 400 + 600 * i));
  }
}
const tmdb = (env, path, params) => fromTmdb(env, path, params).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const json = (o, status, headers) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...headers } });

function searchShape(d) {
  return {
    img: `${IMG}/w342`, bd: `${IMG}/w780`, page: d.page || 1, pages: Math.min(10, d.total_pages || 1),
    results: (d.results || []).filter((x) => x.media_type === 'movie' || x.media_type === 'tv').slice(0, 20).map((x) => ({
      k: `${x.media_type === 'movie' ? 'm' : 't'}${x.id}`, type: x.media_type, title: x.title || x.name,
      year: (x.release_date || x.first_air_date || '').slice(0, 4) || null, rating: x.vote_count >= 20 ? Math.round(x.vote_average * 10) / 10 : null,
      poster: x.poster_path || null, backdrop: x.backdrop_path || null, overview: (x.overview || '').slice(0, 400),
    })),
  };
}

function findShape(d) {
  const x = d.movie_results?.[0] || d.tv_results?.[0]; if (!x) return { poor: true };
  const type = d.movie_results?.[0] ? 'movie' : 'tv';
  return { k: `${type === 'movie' ? 'm' : 't'}${x.id}`, type, title: x.title || x.name, year: (x.release_date || x.first_air_date || '').slice(0, 4) || null,
    poster: x.poster_path ? `${IMG}/w342${x.poster_path}` : null };
}

// the same fields as data/titles.json (see buildTitles in scripts/fetch-data.mjs), plus the basics for the sheet
function titleShape(d, type, k) {
  const providers = {}, gb = d['watch/providers']?.results?.[REGION] || {};
  const ids = (list) => (list || []).sort((a, b) => a.display_priority - b.display_priority).map((p) => { providers[p.provider_id] = [p.provider_name, p.logo_path || '']; return p.provider_id; });
  const vids = (d.videos?.results || []).filter((v) => v.site === 'YouTube' && /Trailer|Teaser/.test(v.type));
  const trailer = (vids.find((v) => v.type === 'Trailer' && v.official) || vids.find((v) => v.type === 'Trailer') || vids[0])?.key;
  const runtime = type === 'movie' ? d.runtime : usual(d);
  const nx = type === 'tv' ? ukNext(d, new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' })) : {};   // the UK's day, not America's
  const item = Object.fromEntries(Object.entries({
    nx: nx.nx, us: nx.us, ap: nx.ap, dl: type === 'tv' ? nx.dl || 0 : undefined,
    sz: type === 'tv' ? (d.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0).map((s) => s.episode_count) : undefined,
    sn: type === 'tv' ? ((l) => l.some((n, i) => n !== i + 1) ? l : undefined)((d.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0).map((s) => s.season_number)) : undefined,
    en: type === 'tv' && /Ended|Canceled/.test(d.status || '') ? 1 : undefined,
    at: Date.now(), rt: runtime || undefined, se: type === 'tv' ? d.number_of_seasons || undefined : undefined, c: ageOf(d, type) || undefined,
    g: (d.genres || []).map((g) => g.name).slice(0, 3), tl: d.tagline || undefined,
    f: ids(gb.flatrate), fr: ids(openOn(gb)[1]), re: ids(gb.rent), bu: ids(gb.buy), tr: trailer, lg: logoOf(d),
  }).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));
  return {
    logo: `${IMG}/w154`, providers, items: { [k]: item },
    info: { k, type, title: d.title || d.name, year: (d.release_date || d.first_air_date || '').slice(0, 4) || null,
      rating: d.vote_count >= 20 ? Math.round(d.vote_average * 10) / 10 : null, overview: d.overview || '',
      poster: d.poster_path ? `${IMG}/w342${d.poster_path}` : null, backdrop: wideOf(d) ? `${IMG}/w1280${wideOf(d)}` : null },
  };
}

// the title's own logo (the Apple TV app shows one over the artwork in place of the name): English or wordless, the
// best liked; just its file name, as data/titles.json keeps it (shown from TMDB's w500 size)
function logoOf(d) {
  const l = (d.images?.logos || []).filter((x) => x.file_path && (x.iso_639_1 === 'en' || !x.iso_639_1) && x.aspect_ratio >= 1)
    .sort((a, b) => (b.iso_639_1 === 'en') - (a.iso_639_1 === 'en') || b.vote_average - a.vote_average)[0];
  return l ? l.file_path.replace(/\.svg$/, '.png') : undefined;
}
// ---------- the rest of a title's page (the sheet's lower half) ----------
const cardOf = (x, type) => ({ k: `${type === 'movie' ? 'm' : 't'}${x.id}`, type, title: x.title || x.name, year: yearOf(x),
  poster: x.poster_path ? `${IMG}/w342${x.poster_path}` : null, rating: x.vote_count >= 20 ? Math.round(x.vote_average * 10) / 10 : null });
const VIDEO_ORDER = ['Trailer', 'Teaser', 'Clip', 'Featurette', 'Behind the Scenes', 'Bloopers'];
function moreShape(d, type) {
  // More Like This: TMDB's recommendations, topped up from its similar titles; nothing adult, and only ones with a poster
  const seen = new Set([d.id]);
  const like = [...(d.recommendations?.results || []).map((x) => [x, x.media_type || type]), ...(d.similar?.results || []).map((x) => [x, type])]
    .filter(([x, t]) => !x.adult && x.poster_path && (t === 'movie' || t === 'tv') && (x.vote_count || 0) >= 10 && !seen.has(`${t}${x.id}`) && seen.add(`${t}${x.id}`))
    .slice(0, 16).map(([x, t]) => cardOf(x, t));
  // Trailers & Extras: YouTube only (the player the sheet already uses), official ones first, trailers before clips
  const vids = (d.videos?.results || []).filter((v) => v.site === 'YouTube' && /^[\w-]{6,20}$/.test(v.key) && VIDEO_ORDER.includes(v.type))
    .sort((a, b) => (b.official - a.official) || VIDEO_ORDER.indexOf(a.type) - VIDEO_ORDER.indexOf(b.type) || String(b.published_at).localeCompare(String(a.published_at)))
    .slice(0, 12).map((v) => ({ key: v.key, name: v.name, type: v.type }));
  // reviews: the first few lines of up to four, newest first, each linking to the whole thing on TMDB
  const reviews = (d.reviews?.results || []).filter((r) => (r.content || '').trim().length > 60)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 4).map((r) => ({
      by: r.author_details?.name || r.author || r.author_details?.username || 'TMDB member', stars: r.author_details?.rating ?? null,
      text: r.content.slice(0, 4000).replace(/\r/g, '').replace(/<\/?[a-z][^<>]*>/gi, '').replace(/^#+\s*/gm, '').replace(/[*_>`]+/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim().slice(0, 600),
      at: (r.created_at || '').slice(0, 10), url: /^https:\/\/www\.themoviedb\.org\//.test(r.url || '') ? r.url : null }));
  const names = (l, n = 3) => (l || []).map((x) => x.name || x.english_name).filter(Boolean).slice(0, n);
  const lang = (d.spoken_languages || []).find((l) => l.iso_639_1 === d.original_language)?.english_name || null;
  const x = d.external_ids || {};
  const out = {
    logo: logoOf(d) ? `${IMG}/w500${logoOf(d)}` : null, like, vids, reviews,
    imdb: /^tt\d+$/.test(x.imdb_id || d.imdb_id || '') ? x.imdb_id || d.imdb_id : null,
    home: /^https?:\/\//.test(d.homepage || '') ? d.homepage : null,
    info: Object.fromEntries(Object.entries({
      lang, countries: names(d.production_countries, 3).length ? names(d.production_countries, 3) : (d.origin_country || []).slice(0, 3),
      status: d.status || null, studios: names(d.production_companies, 3),
      ...(type === 'movie' ? {
        released: d.release_date || null, budget: d.budget > 0 ? d.budget : null, revenue: d.revenue > 0 ? d.revenue : null,
      } : {
        first: d.first_air_date || null, last: d.status !== 'Returning Series' ? d.last_air_date || null : null,
        networks: names(d.networks, 3), creators: names(d.created_by, 3), eps: d.number_of_episodes || null, kind: d.type || null,
      }),
    }).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length))),
  };
  if (type === 'movie' && d.belongs_to_collection?.id) out.col = { id: d.belongs_to_collection.id, name: d.belongs_to_collection.name };
  if (type === 'tv') out.seasons = (d.seasons || []).filter((s) => s.episode_count > 0)
    .sort((a, b) => (a.season_number === 0) - (b.season_number === 0) || a.season_number - b.season_number)
    .map((s) => ({ n: s.season_number, name: s.name || (s.season_number ? `Season ${s.season_number}` : 'Specials'), eps: s.episode_count, year: (s.air_date || '').slice(0, 4) || null, date: s.air_date || null }));
  return out;
}
function seasonShape(d) {
  return { eps: (d.episodes || []).map((e) => ({ n: e.episode_number, name: e.name || `Episode ${e.episode_number}`, date: e.air_date || null, rt: e.runtime || null })) };
}
// Each title's own page on Netflix, Disney+, Prime Video, HBO Max and Apple TV, from Wikidata (as the hourly job does):
// found by its TMDB ID or its IMDb ID, keeping the first ID of each kind in the shape that service's addresses take
const WD_P = { nf: 'P1874', dpm: 'P7595', dps: 'P7596', pv: 'P8055', pv2: 'P14440', hb: 'P8298', atm: 'P9586', ats: 'P9751' };
const LN_OK = { nf: /^\d{5,10}$/, dp: /^(movies\/wd|series\/wp)\/[A-Za-z0-9]{6,20}$/, pv: /^(amzn1\.dv\.gti\.[0-9a-f-]{36}|[0-9A-Z]{10,30})$/,
  hb: /^(show|movie|feature|series)\/[A-Za-z0-9:-]{8,60}$/, ap: /^(movie|show)\/umc\.cmc\.[a-z0-9]{10,40}$/ };
async function addLinks(body, imdb) {
  const k = Object.keys(body.items)[0], type = k[0] === 'm' ? 'movie' : 'tv', id = k.slice(1);
  const by = `{ ?i wdt:${type === 'movie' ? 'P4947' : 'P4983'} "${id}" . }` + (/^tt\d{6,10}$/.test(imdb || '') ? ` UNION { ?i wdt:P345 "${imdb}" . }` : '');
  const q = `SELECT ${Object.keys(WD_P).map((v) => `?${v}`).join(' ')} WHERE { ${by} ${Object.entries(WD_P).map(([v, p]) => `OPTIONAL { ?i wdt:${p} ?${v} }`).join(' ')} } LIMIT 30`;
  try {
    const r = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`,
      { headers: { accept: 'application/sparql-results+json', 'user-agent': 'Tenner/1.0 (https://tenner.stream)' }, signal: AbortSignal.timeout(4000) });
    const ln = {};
    for (const b of (r.ok ? (await r.json()).results?.bindings : null) || []) {
      const v = (n) => b[n]?.value;
      const got = { nf: v('nf'), dp: v('dpm') ? `movies/wd/${v('dpm')}` : v('dps') ? `series/wp/${v('dps')}` : undefined,
        pv: v('pv2') || v('pv'), hb: v('hb'), ap: v('atm') ? `movie/${v('atm')}` : v('ats') ? `show/${v('ats')}` : undefined };
      for (const [n, x] of Object.entries(got)) if (x && !ln[n] && LN_OK[n].test(x)) ln[n] = x;
    }
    if (Object.keys(ln).length) body.items[k].ln = ln; else if (!r.ok) body.poor = true;
  } catch { body.poor = true; }   // no links: the page uses each service's search
}

// ---------- people ----------
const yearOf = (x) => (x.release_date || x.first_air_date || '').slice(0, 4) || null;
const pic = (p) => (p ? `${IMG}/w185${p}` : null);
function peopleShape(d) {
  return {
    results: (d.results || []).filter((p) => !p.adult && !(p.known_for || []).some((x) => x.adult)).slice(0, 24).map((p) => ({
      id: p.id, name: p.name, dept: p.known_for_department || null, photo: pic(p.profile_path), pop: Math.round(p.popularity || 0),
      known: (p.known_for || []).filter((x) => x.media_type === 'movie' || x.media_type === 'tv').slice(0, 3).map((x) => x.title || x.name),
    })),
  };
}
function personShape(p) {
  // how big a part each credit was, so Known For leads with what they're actually known for (a star turn), not a
  // one-episode guest voice on a giant show: billing order for films, episodes for shows, the job behind the camera
  const KEYJOB = /^(Director|Creator|Writer|Screenplay|Novel|Story)$/;
  const weight = (x, role) => {
    if (role === 'crew') return KEYJOB.test(x.job) ? 1 : /Producer/.test(x.job || '') ? 0.3 : 0.15;
    if (x.media_type === 'movie') { const o = x.order ?? 99; return o <= 2 ? 1 : o <= 5 ? 0.7 : o <= 12 ? 0.35 : 0.12; }
    const e = x.episode_count || 1; return e >= 20 ? 1 : e >= 8 ? 0.75 : e >= 3 ? 0.35 : 0.05;
  };
  const NOT_KNOWN = new Set([10767, 10763, 10764]);   // talk shows, news, reality: appearances, not work
  const all = (list, role) => (list || []).filter((x) => !x.adult && (x.media_type === 'movie' || x.media_type === 'tv')).map((x) => ({
    k: `${x.media_type === 'movie' ? 'm' : 't'}${x.id}`, type: x.media_type, title: x.title || x.name, year: yearOf(x),
    poster: x.poster_path ? `${IMG}/w342${x.poster_path}` : null, bd: x.backdrop_path ? `${IMG}/w1280${x.backdrop_path}` : null, pop: Math.round(x.popularity || 0), votes: x.vote_count || 0,
    role: role === 'cast' ? x.character || '' : x.job || '', eps: x.episode_count || null,
    w: weight(x, role), avg: x.vote_average || 0, talk: (x.genre_ids || []).some((g) => NOT_KNOWN.has(g)),
  }));
  const merge = (list) => {   // one row per title (several jobs on one title become "Writer, Director")
    const m = new Map();
    for (const x of list) {
      const y = m.get(x.k);
      if (y) { if (x.role && !y.role.includes(x.role)) y.role = [y.role, x.role].filter(Boolean).join(', '); y.w = Math.max(y.w, x.w); } else m.set(x.k, { ...x });
    }
    return [...m.values()];
  };
  const self = (x) => /^(himself|herself|self|themselves)\b/i.test(x.role);
  const cast = merge(all(p.combined_credits?.cast, 'cast')).filter((x) => !self(x) || x.votes > 50);
  const crew = merge(all(p.combined_credits?.crew, 'crew'));
  // the score: how widely seen (votes) × how big their part was × how well liked
  const score = (x) => x.votes * x.w * Math.min(1.25, Math.max(0.6, x.avg / 7));
  const known = [...cast, ...crew].filter((x) => x.poster && x.votes > 20 && !x.talk && !self(x)).sort((a, b) => score(b) - score(a))
    .filter((x, i, l) => l.findIndex((y) => y.k === x.k) === i).slice(0, 12).map(({ w, avg, talk, votes, eps, pop, type, ...x }) => x);
  const slim = ({ bd, w, avg, talk, votes, eps, pop, type, ...x }) => x;
  const byYear = (l) => l.sort((a, b) => (b.year || '9999').localeCompare(a.year || '9999'));
  return {
    id: p.id, name: p.name, dept: p.known_for_department || null, photo: p.profile_path ? `${IMG}/h632${p.profile_path}` : null,
    born: p.birthday || null, died: p.deathday || null, place: p.place_of_birth || null, bio: (p.biography || '').trim(),
    known, acting: byYear(cast).map(slim), crew: byYear(crew).map(slim),   // only Known For needs the wide artwork (the splash)
  };
}
function creditsShape(d, type) {
  const cast = (d.cast || []).slice(0, 16).map((c) => ({ id: c.id, name: c.name, photo: pic(c.profile_path),
    role: type === 'tv' ? (c.roles || []).map((r) => r.character).filter(Boolean)[0] || '' : c.character || '' }));
  const order = ['Creator', 'Director', 'Screenplay', 'Writer', 'Novel', 'Original Music Composer', 'Executive Producer', 'Producer'], WROTE = /Screenplay|Writer|Novel/;
  const crew = new Map();   // a film lists someone once for each job: all of them count, or whoever wrote and directed it is only its writer
  for (const c of d.crew || []) {
    const job = (type === 'tv' ? (c.jobs || []).map((j) => j.job) : [c.job]).find((j) => order.includes(j)), had = crew.get(c.id);
    if (job && !had) crew.set(c.id, { id: c.id, name: c.name, photo: pic(c.profile_path), jobs: [job] }); else if (job && type !== 'tv') had.jobs.push(job);
  }
  const at = (p) => order.indexOf(p.jobs[0]);
  for (const p of crew.values()) p.jobs = p.jobs.sort((a, b) => order.indexOf(a) - order.indexOf(b)).filter((j, i, l) => !i || (!/Producer/.test(j) && l.findIndex((v) => v === j || (WROTE.test(v) && WROTE.test(j))) === i));   // producing goes without saying beside anything else, and one word for writing is enough
  return { cast, crew: [...crew.values()].sort((a, b) => at(a) - at(b)).slice(0, 6).map(({ jobs, ...p }) => ({ ...p, role: jobs.join(', ') })) };
}
