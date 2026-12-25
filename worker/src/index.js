// Tenner's go-between for searching every film and show on TMDB, without putting the TMDB key in the website.
//   GET /search?q=…&page=…   films and shows, best match first, 20 a page (up to ten pages)
//   GET /title/m123   one title's details and UK where-to-watch, in the same shape as data/titles.json
//   GET /people?q=…   people (cast and crew) matching a name, for the menu's search
//   GET /person/123   one person: biography, and everything they've been in or made
//   GET /credits/m123 a title's main cast and key crew
//   GET /find/tt123   the film or show with that IMDb number (for imports and links shared from IMDb)
//   GET /more/m123    the rest of TMDB's page for a title, for the sheet: its logo, More Like This, trailers and extras,
//                     seasons, the film series it's part of, reviews, the Information section and its IMDb number
//   GET /season/t123/2  one season's episodes (name, date, running time, still, description)
//   GET /collection/123 a film series, in order
//   GET /discover?page=…&no18=1  a page of TMDB's whole film catalogue, most popular first (Discover's deck draws on it
//                     beyond the six services); 20 a page, up to page 500; no18 leaves out films rated 18 in the UK
//   /push/…           Watchlist alerts (push.js)
//   /auth/…, /me…, /share/…  accounts: passkeys, Google, sync, shared lists (auth.js)
//   /digest/off       the Sunday email's unsubscribe link (digest.js)
//   GET /seen/m123?p=…&w=…  which of its cast (p) are in things you've watched (w)
//   GET /photo/…      a profile photo (auth.js)
//   /staff/…          the staff page, for one account only (staff.js)
// Only Tenner's own pages may call it (CORS), and answers are cached at Cloudflare's edge, so popular searches and
// titles barely touch TMDB: searches for a day, titles for six hours.
import { pushRoute, pushRun, pushSend, pushMorning } from './push.js';
import { feedback, authRoute, photoGet, caller } from './auth.js';
import { digestRun, digestOff } from './digest.js';
import { smarter } from './fuzzy.js';
import { staffRoute } from './staff.js';

const TMDB = 'https://api.themoviedb.org/3', IMG = 'https://image.tmdb.org/t/p', REGION = 'GB';

export default {
  // every hour: Watchlist alerts for anything new; once each morning, new episodes and titles leaving (push.js); on
  // Sunday morning, the Sunday email (digest.js)
  async scheduled(event, env, ctx) {   // (one after another: two at once would write over each other's notes of who's been told)
    ctx.waitUntil((async () => { for (const f of [pushRun, pushMorning, digestRun]) await f(env).catch((e) => console.log(f.name, e.message)); })());
  },
  // whatever goes wrong, the page gets an answer it can read
  async fetch(req, env, ctx) {
    try { return await answer(req, env, ctx); } catch (e) {
      console.log(new URL(req.url).pathname, e.message); const o = req.headers.get('origin') || '';
      return json({ error: 'Something went wrong. Try again' }, 502, sites(env).includes(o) ? { 'access-control-allow-origin': o, vary: 'origin' } : {});
    }
  },
};
const sites = (env) => (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
// Searches and details: 900 a minute for one connection, more than bringing in a long list needs. Counted in memory, so it costs nothing
const calls = new Map(); let since = 0;
function busy(req) {
  const t = Date.now(), ip = caller(req); if (t - since > 6e4 || calls.size > 5e4) { calls.clear(); since = t; }
  const n = (calls.get(ip) || 0) + 1; calls.set(ip, n); return !!ip && n > 900;
}
async function answer(req, env, ctx) {
  const url = new URL(req.url), origin = req.headers.get('origin') || '';
  if (url.pathname === '/push/send' && req.method === 'POST') return pushSend(req, env);   // the hourly run's batches (signed)
  if (url.pathname.startsWith('/photo/')) return photoGet(req, env, ctx, url);   // profile photos (auth.js)
  if (url.pathname === '/digest/off') return digestOff(req, env, url);   // the Sunday email's unsubscribe link (signed)
  const ok = sites(env).includes(origin);
  const cors = ok ? { 'access-control-allow-origin': origin, vary: 'origin' } : {};
  if (req.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers: { ...cors, 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE', 'access-control-allow-headers': 'content-type, authorization', 'access-control-max-age': '86400' } });
  if (!ok) return json({ error: 'Not allowed from this site' }, 403, cors);
  if (url.pathname.startsWith('/push/')) return pushRoute(req, env, ctx, url, json, cors);
  if (/^\/(auth|me|share)(\/|$)/.test(url.pathname)) return authRoute(req, env, ctx, url, json, { ...cors, 'cache-control': 'no-store' }, origin);
  if (url.pathname.startsWith('/staff/')) return staffRoute(req, env, ctx, url, json, { ...cors, 'cache-control': 'no-store' }, origin);   // the staff page (staff.js)
  if (url.pathname === '/feedback' && req.method === 'POST') return feedback(req, env, json, cors);   // Tenner TV's Send Feedback (auth.js)
  if (req.method !== 'GET') return json({ error: 'GET only' }, 405, cors);
  if (!env.TMDB_TOKEN) return json({ error: 'Not set up yet' }, 503, cors);
  if (busy(req)) return json({ error: 'That’s a lot at once. Wait a minute, then try again' }, 429, { ...cors, 'retry-after': '60' });

  if (/^\/seen\/[mt]\d{1,9}$/.test(url.pathname)) return seenIn(env, ctx, url, cors);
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
  } else if (/^\/collection\/\d{1,9}$/.test(url.pathname)) {
    path = url.pathname; params = { language: 'en-GB' }; shape = collectionShape; ttl = 604800;
  } else if (url.pathname === '/discover') {
    const page = Math.min(500, Math.max(1, parseInt(url.searchParams.get('page'), 10) || 1));
    // films out now that enough people have rated to be worth a card; the date is today's, so the cache turns over daily
    params = { language: 'en-GB', region: REGION, include_adult: 'false', include_video: 'false', sort_by: 'popularity.desc', 'vote_count.gte': '150',
      'primary_release_date.lte': new Date().toISOString().slice(0, 10), page: String(page),
      ...(url.searchParams.get('no18') ? { certification_country: REGION, 'certification.lte': '15' } : {}) };
    path = '/discover/movie'; shape = discoverShape; ttl = 86400;
  } else {
    const m = url.pathname.match(/^\/title\/([mt])(\d{1,9})$/);
    if (!m) return json({ error: 'Not found' }, 404, cors);
    const type = m[1] === 'm' ? 'movie' : 'tv';
    path = `/${type}/${m[2]}`; params = { language: 'en-GB', append_to_response: `watch/providers,videos,images,${type === 'movie' ? 'release_dates' : 'content_ratings,external_ids'}`, include_image_language: 'en,null' };
    shape = (d) => titleShape(d, type, m[1] + m[2]); ttl = 21600; links = true;
  }

  // the edge cache, keyed on the request without its origin
  const cache = caches.default, key = new Request(`https://tenner-cache/${fix ? 'v7' : 'v6'}${url.pathname}?${new URLSearchParams(params)}`);   // bump v when a shape changes
  let hit = await cache.match(key);
  if (!hit) {
    const r = await fetch(`${TMDB}${path}?${new URLSearchParams(params)}`, { headers: { authorization: `Bearer ${env.TMDB_TOKEN}`, accept: 'application/json' } });
    if (!r.ok) return json({ error: `TMDB ${r.status}` }, r.status === 404 ? 404 : 502, cors);
    const raw = await r.json(); let body = shape(raw);
    if (fix) body = await fix(body).catch(() => body);
    if (links && body.items) await addLinks(body, raw.imdb_id || raw.external_ids?.imdb_id);   // the title's own page on each service, from Wikidata
    hit = new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${ttl}` } });
    ctx.waitUntil(cache.put(key, hit.clone()));
  }
  const out = new Response(hit.body, hit);
  for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
  return out;
}

// ---------- "You've seen them in": which of a title's cast are in things you've watched ----------
// everything one person has been in or made, biggest parts first
async function personKeys(env, ctx, id) {
  const key = new Request(`https://tenner-cache/seen-p/${id}`), hit = await caches.default.match(key);
  if (hit) return hit.json();
  const r = await fetch(`${TMDB}/person/${id}/combined_credits?language=en-GB`, { headers: { authorization: `Bearer ${env.TMDB_TOKEN}`, accept: 'application/json' } });
  if (!r.ok) return [];
  const d = await r.json(), out = [], seen = new Set();
  const self = (c) => /^(himself|herself|self|themselves)\b/i.test(c.character || '');
  const size = (c) => c.media_type === 'movie' ? 100 - Math.min(99, c.order ?? 50) : Math.min(100, (c.episode_count || 1) * 5);
  for (const c of [...(d.cast || []).filter((c2) => !self(c2)).sort((a, b) => size(b) - size(a)), ...d.crew || []]) {
    if (c.media_type !== 'movie' && c.media_type !== 'tv') continue;
    const k = `${c.media_type === 'movie' ? 'm' : 't'}${c.id}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push([k, String(c.title || c.name || '').slice(0, 120), String(c.character || c.job || '').slice(0, 80)]);
    if (out.length >= 600) break;
  }
  ctx.waitUntil(caches.default.put(key, new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=86400' } })));
  return out;
}
// GET /seen/m123?p=6384,…&w=t1399,…  p: the cast, w: what you’ve watched. Never cached: it holds what you’ve watched
async function seenIn(env, ctx, url, cors) {
  const here = url.pathname.split('/')[2];
  const ids = [...new Set((url.searchParams.get('p') || '').split(',').filter((x) => /^\d{1,9}$/.test(x)))].slice(0, 12);
  const w = new Set((url.searchParams.get('w') || '').split(',').filter((x) => /^[mt]\d{1,9}$/.test(x) && x !== here).slice(0, 300));
  if (!ids.length || !w.size) return json({ people: {} }, 200, { ...cors, 'cache-control': 'no-store' });
  const people = {};
  await Promise.all(ids.map(async (id) => {
    const hits = (await personKeys(env, ctx, id).catch(() => [])).filter((x) => w.has(x[0])).slice(0, 2);
    if (hits.length) people[id] = hits.map(([k, title, role]) => ({ k, title, role }));
  }));
  return json({ people }, 200, { ...cors, 'cache-control': 'no-store' });
}
const tmdb = (env, path, params) => fetch(`${TMDB}${path}?${new URLSearchParams(params)}`, { headers: { authorization: `Bearer ${env.TMDB_TOKEN}`, accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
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

// in the same shape as data/browse.json's items, so Discover deals them like its own; poster and backdrop paths are
// TMDB's, for its image sizes
function discoverShape(d) {
  return {
    page: d.page || 1, pages: Math.min(500, d.total_pages || 1),
    items: (d.results || []).filter((x) => x.poster_path && !x.adult).map((x) => ({
      i: x.id, t: 'movie', n: x.title, d: x.release_date || undefined, r: x.vote_count >= 20 ? Math.round(x.vote_average * 10) / 10 : undefined,
      p: Math.round(x.popularity || 0), img: x.poster_path, bd: x.backdrop_path || undefined, g: (x.genre_ids || []).slice(0, 3), ov: (x.overview || '').slice(0, 400) || undefined,
    })),
  };
}

function findShape(d) {
  const x = d.movie_results?.[0] || d.tv_results?.[0]; if (!x) return {};
  const type = d.movie_results?.[0] ? 'movie' : 'tv';
  return { k: `${type === 'movie' ? 'm' : 't'}${x.id}`, type, title: x.title || x.name, year: (x.release_date || x.first_air_date || '').slice(0, 4) || null,
    poster: x.poster_path ? `${IMG}/w342${x.poster_path}` : null };
}

// the same fields as data/titles.json (see buildTitles in scripts/fetch-data.mjs), plus the basics for the sheet
function titleShape(d, type, k) {
  const providers = {}, gb = d['watch/providers']?.results?.[REGION] || {};
  const ids = (list) => (list || []).sort((a, b) => a.display_priority - b.display_priority).map((p) => { providers[p.provider_id] = [p.provider_name, p.logo_path || '']; return p.provider_id; });
  const cert = type === 'movie'
    ? (d.release_dates?.results || []).find((r) => r.iso_3166_1 === REGION)?.release_dates?.map((x) => x.certification).find(Boolean)
    : (d.content_ratings?.results || []).find((r) => r.iso_3166_1 === REGION)?.rating;
  const vids = (d.videos?.results || []).filter((v) => v.site === 'YouTube' && /Trailer|Teaser/.test(v.type));
  const trailer = (vids.find((v) => v.type === 'Trailer' && v.official) || vids.find((v) => v.type === 'Trailer') || vids[0])?.key;
  const runtime = type === 'movie' ? d.runtime : (d.episode_run_time?.[0] || d.last_episode_to_air?.runtime || null);
  const nx = d.next_episode_to_air;
  const item = Object.fromEntries(Object.entries({
    nx: type === 'tv' && nx?.air_date ? [nx.air_date, nx.season_number, nx.episode_number] : undefined,
    sz: type === 'tv' ? (d.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0).map((s) => s.episode_count) : undefined,
    en: type === 'tv' && /Ended|Canceled/.test(d.status || '') ? 1 : undefined,
    at: Date.now(), rt: runtime || undefined, se: type === 'tv' ? d.number_of_seasons || undefined : undefined, c: cert || undefined,
    g: (d.genres || []).map((g) => g.name).slice(0, 3), tl: d.tagline || undefined,
    f: ids(gb.flatrate), fr: ids([...(gb.free || []), ...(gb.ads || [])]), re: ids(gb.rent), bu: ids(gb.buy), tr: trailer, lg: logoOf(d),
  }).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));
  return {
    logo: `${IMG}/w154`, providers, items: { [k]: item },
    info: { k, type, title: d.title || d.name, year: (d.release_date || d.first_air_date || '').slice(0, 4) || null,
      rating: d.vote_count >= 20 ? Math.round(d.vote_average * 10) / 10 : null, overview: d.overview || '',
      poster: d.poster_path ? `${IMG}/w342${d.poster_path}` : null, backdrop: d.backdrop_path ? `${IMG}/w1280${d.backdrop_path}` : null, bds: stillsOf(d) },
  };
}

// its best wordless wide pictures, up to eight
function stillsOf(d) {
  return (d.images?.backdrops || []).filter((x) => x.file_path && !x.iso_639_1 && x.width >= 1280 && x.aspect_ratio > 1.6).sort((a, b) => b.vote_average - a.vote_average || b.vote_count - a.vote_count).slice(0, 8).map((x) => x.file_path);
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
      text: r.content.replace(/\r/g, '').replace(/[*_#>`]+/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim().slice(0, 600),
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
    .map((s) => ({ n: s.season_number, name: s.name || (s.season_number ? `Season ${s.season_number}` : 'Specials'), eps: s.episode_count, year: (s.air_date || '').slice(0, 4) || null }));
  return out;
}
function seasonShape(d) {
  return {
    n: d.season_number, name: d.name || null, overview: (d.overview || '').trim(),
    eps: (d.episodes || []).map((e) => ({ n: e.episode_number, name: e.name || `Episode ${e.episode_number}`, date: e.air_date || null, rt: e.runtime || null,
      still: e.still_path ? `${IMG}/w300${e.still_path}` : null, ov: (e.overview || '').trim().slice(0, 500), rating: e.vote_count >= 5 ? Math.round(e.vote_average * 10) / 10 : null })),
  };
}
function collectionShape(d) {
  return { id: d.id, name: d.name, overview: (d.overview || '').trim(),
    parts: (d.parts || []).filter((x) => !x.adult).sort((a, b) => (a.release_date || '9999').localeCompare(b.release_date || '9999')).map((x) => cardOf(x, 'movie')) };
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
    if (Object.keys(ln).length) body.items[k].ln = ln;
  } catch { /* no links: the sheet uses each service's search */ }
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
  const all = (list, role) => (list || []).filter((x) => x.media_type === 'movie' || x.media_type === 'tv').map((x) => ({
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
    .filter((x, i, l) => l.findIndex((y) => y.k === x.k) === i).slice(0, 12).map(({ w, avg, talk, ...x }) => x);
  const slim = ({ bd, w, avg, talk, ...x }) => x;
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
  const KEY = /^(Director|Creator|Screenplay|Writer|Novel|Executive Producer|Producer|Original Music Composer)$/;
  const seen = new Set(), crew = [];
  for (const c of d.crew || []) {
    const jobs = type === 'tv' ? (c.jobs || []).map((j) => j.job) : [c.job];
    const job = jobs.find((j) => KEY.test(j)); if (!job || seen.has(c.id)) continue;
    seen.add(c.id); crew.push({ id: c.id, name: c.name, photo: pic(c.profile_path), role: job });
  }
  const order = ['Creator', 'Director', 'Screenplay', 'Writer', 'Novel', 'Original Music Composer', 'Executive Producer', 'Producer'];
  return { cast, crew: crew.sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role)).slice(0, 6) };
}
