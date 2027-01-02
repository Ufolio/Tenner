#!/usr/bin/env node
// Builds site/data/trending.json (TMDB, every run) and site/data/new.json (Watchmode, at most once a day).
// Also site/data/cinema.json: films in UK cinemas now and coming soon (TMDB, twice a day).
//
// Env:
//   TMDB_TOKEN          TMDB "API Read Access Token" (v4). Or TMDB_API_KEY (v3 key) instead.
//   TRAKT_CLIENT_ID     optional. Most Anticipated (site/data/trakt.json). Without it that file says it's off, and the site leaves it out.
//   WATCHMODE_API_KEY   optional. Used for "New this week" (about 1 credit per day).
//   SITE_URL            optional. Your live Pages URL. Used to reuse the day's new.json (saving credits) and, if a
//                       partner API has a bad hour, to keep serving the last good data instead of failing.
//
// Built to run unattended: every request times out and retries, the data is sanity-checked before it's published,
// and any step that fails falls back to the copy already live on the site, so a bad hour never takes the site down.
//
// Usage:
//   node scripts/fetch-data.mjs           fetch real data
//   node scripts/fetch-data.mjs --sample  write fictional sample data (no keys needed)

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plus, ukLate, ukNext, usual } from './uk-day.mjs';
import { ageOf, wideOf, openOn, calm } from './title.mjs';
import { buildFlix, flixNow } from './flixpatrol.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'site', 'data');
const REGION = 'GB';
const PER_LIST = 10;

// Each service matches TMDB / Watchmode provider names (normalised: lowercase, "+" -> "plus").
// Edit the regexes if a provider gets renamed; the run's log shows what matched.
export const SERVICES = [
  { key: 'netflix',   label: 'Netflix',     match: /^netflix/ },
  { key: 'disney',    label: 'Disney+',     match: /^disney plus/ },
  { key: 'prime',     label: 'Prime Video', match: /^(amazon prime( video)?|prime video)/ },
  { key: 'hbomax',    label: 'HBO Max',     match: /^(hbo max|max)( with ads)?$/ },
  { key: 'paramount', label: 'Paramount+',  match: /^paramount plus/ },
  // TMDB's 350 is the subscription (Apple TV+ until Apple renamed it "Apple TV"); its 2, also "Apple TV", is the store
  { key: 'appletv',   label: 'Apple TV',    match: /^apple ?tv plus/, ids: [350] },
  // the free UK services together, found by TMDB's numbers, or by their exact names should those change
  { key: 'free',      label: 'Free to Watch', match: /^(bbc iplayer|itvx|channel 4|channel 5|my5|5)$/, ids: [103, 38, 41, 333], logo: 'free.svg' },
  // new ones go at the end. Eleven is the most there can be until the accounts service keeps more than ten choices (worker/src/auth.js)
  { key: 'now',       label: 'NOW',         match: /^now( tv.*)?$/ },
  { key: 'discovery', label: 'Discovery+',  match: /^discovery ?plus/ },
];
// the same service sold through Amazon: some titles are only listed there (Euphoria and Sinners weren't on HBO Max)
const SAME = { 1825: 'hbomax', 582: 'paramount' };
const RESELLER = /\b(amazon|apple tv|roku premium|roku) channel\b/;

const norm = (s) => s.toLowerCase().replace(/\+/g, ' plus').replace(/[^a-z0-9]+/g, ' ').trim();
export const serviceFor = (name, id) => {
  const n = norm(name);
  if (SAME[id]) return SERVICES.find((s) => s.key === SAME[id]);
  if (RESELLER.test(n)) return null;
  return SERVICES.find((s) => s.match.test(n) || s.ids?.includes(id)) || null;
};
// Each service's numbers in TMDB's lists, with any it had last time that are still there under a name nobody knows: TMDB has renamed them
export function providersOf(list, last) {
  const ids = Object.fromEntries(SERVICES.map((s) => [s.key, new Set()])), was = new Map((last || []).flatMap((s) => (s.providerIds || []).map((id) => [id, s.key])));
  for (const p of list) { const k = serviceFor(p.provider_name, p.provider_id)?.key || (!RESELLER.test(norm(p.provider_name)) && was.get(p.provider_id)); ids[k]?.add(p.provider_id); }
  for (const s of last || []) if (ids[s.key] && !ids[s.key].size) for (const id of s.providerIds || []) ids[s.key].add(id);   // none at all: last time's, whatever the list says
  return ids;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Eight minutes for all the asking in one run. After that every request gives up at once and the last good copies carry on,
// so a source that hangs can't keep a finished chart from being published (GitHub stops the job at forty minutes).
const END = Date.now() + 8 * 60e3, late = () => { if (Date.now() > END) throw Object.assign(new Error('out of time for this run'), { fatal: true }); };
// Every source is asked through here. A dropped line, a busy answer or half an answer is asked for again; "no such thing" isn't.
// A source that says it's busy is left alone by everybody for as long as it asks (up to half a minute: any longer and it's left for the next run),
// and one that has failed ten times running gets one try each after that, so it can't use up the time the others need.
// What each one did is kept for data/sources.json: n asked, again tried again, lost never answered, ms a usual answer took.
const hosts = {}, SLOW = { 'query.wikidata.org': 40e3 };
async function call(url, { read, tries = 4, timeout, ...init }) {
  const host = new URL(url).hostname, h = hosts[host] ||= { n: 0, again: 0, lost: 0, ms: 0, bad: 0, rest: 0 }; h.n++;
  for (let i = 1; ; i++) {
    try {
      late(); if (h.off > Date.now()) throw Object.assign(new Error(`${host} is busy until the next run`), { fatal: true }); if (h.rest > Date.now()) { await sleep(h.rest - Date.now() + Math.random() * 500); late(); }
      // a request that hangs gives up after 20 seconds and is retried, so a slow partner can't stall the run
      const began = Date.now(), res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout || SLOW[host] || 20000) });
      if (res.ok) { const got = read(await res.text()); h.bad = 0; h.ms += Date.now() - began; return got; }   // read here, so an answer cut off half-way is retried too
      if (res.status < 500 && ![408, 425, 429].includes(res.status)) { h.bad = 0; if (res.status === 401 || res.status === 403) h.lost++; throw Object.assign(new Error(`${res.status} ${res.statusText} for ${redact(url)}`), { fatal: true, said: true }); }
      const after = res.headers?.get('retry-after'), wait = after ? (+after >= 0 ? after * 1000 : Date.parse(after) - Date.now()) : res.status === 429 ? 5000 * i : 0;
      if (wait > 0) h.rest = Math.max(h.rest, Date.now() + Math.min(wait, 30e3));
      if (wait > 30e3) h.off = Date.now() + wait;
      throw Object.assign(new Error(`${res.status} for ${redact(url)}`), { fatal: wait > 30e3 });
    } catch (err) {
      if (err.said) throw err;
      if (err.fatal || i >= (h.bad >= 10 ? 1 : tries)) { h.bad++; h.lost++; throw err; }
      h.again++; await sleep(1000 * 2 ** i * (.75 + Math.random() / 2));   // about 2s, 4s, 8s, and not everybody at once
    }
  }
}
export const answers = () => Object.fromEntries(Object.entries(hosts).map(([k, h]) => [k, { n: h.n, again: h.again, lost: h.lost, ms: Math.round(h.ms / Math.max(1, h.n - h.lost)) }]));
export const sayAnswers = () => console.log(`Sources: ${Object.entries(answers()).map(([k, h]) => `${k} ${h.n} asked, ${h.again} tried again, ${h.lost} lost, ${h.ms}ms`).join('; ')}`);
// (some titles have invisible marks in them, which spoil A to Z and search)
export const getJSON = (url, headers = {}, tries = 4, init = {}) => call(url, { headers: { accept: 'application/json', ...headers }, tries, ...init, read: (t) => JSON.parse(t, (k, v) => typeof v === 'string' ? v.replace(/&amp;/g, '&').replace(/[\u200b\u200e\u200f\ufeff]/g, '') : v) });
const redact = (u) => String(u).replace(/(api_key|apiKey)=[^&]+/g, '$1=***');
export const warn = (title, msg) => console.warn(process.env.GITHUB_ACTIONS ? `::warning title=${title}::${msg}` : `${title}: ${msg}`);

// The last good copy of a data file: the one live on the site, or the one saved in the repo if that's newer or the site
// can't be read (null if there's neither, or it's sample data). Nothing starts again, and no Watchmode credits are spent
// twice, just because the live site is behind.
// Each is asked for once a run, and every caller gets a copy of its own to change. (Asked for afresh each time, a site that
// didn't answer used up the run's eight minutes.)
const lives = new Map();
async function liveCopy(name) {
  const made = (j) => Date.parse(j?.generatedAt) || Date.parse(j?.fetchedAt) || Date.parse(`${Object.keys(j?.hours || {}).sort().at(-1)}:00:00Z`) || 0;
  if (process.env.SITE_URL && !lives.has(name)) lives.set(name, getJSON(new URL(`data/${name}`, process.env.SITE_URL.replace(/\/?$/, '/')), {}, 2).then((j) => (j?.sample ? null : j)).catch(() => null));   // (null: the saved copy will do)
  const live = structuredClone(await lives.get(name) ?? null);
  const saved = await savedCopy(name);
  return made(saved) > made(live) ? saved : live || saved;
}
export async function savedCopy(name) {
  try { const json = JSON.parse(await readFile(join(OUT, name), 'utf8')); return json.sample ? null : json; } catch { return null; }
}
const hoursOld = (json) => (Date.now() - Date.parse(json?.generatedAt)) / 3600e3;

// A chart is only published if it looks right: most services have a full top 10 of shows and of films.
function checkTrending(d) {
  const full = d.services.filter((s) => s.tv.length >= 5 && s.movie.length >= 5).length;
  if (full < 3 || d.overall.tv.length < 5 || d.overall.movie.length < 5) throw new Error(`only ${full} of ${SERVICES.length} services came back with a chart`);
}

// ---------- TMDB ----------
// TMDB gives two keys, and either will do: the long "API Read Access Token", or the short "API Key" (32 characters)
const tmdbSecret = (process.env.TMDB_TOKEN || process.env.TMDB_API_KEY || '').replace(/^Bearer\s+/i, '').replace(/[\s"']/g, '');
const tmdbShort = /^[0-9a-f]{32}$/i.test(tmdbSecret);
const TMDB = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';

export function tmdb(path, params = {}) {
  const url = new URL(TMDB + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const headers = {};
  if (!tmdbShort) headers.authorization = `Bearer ${tmdbSecret}`;
  else url.searchParams.set('api_key', tmdbSecret);
  return getJSON(url, headers);
}

const watchPage = (type, id) => `https://www.themoviedb.org/${type}/${id}/watch?locale=${REGION}`;
// a title without what only Netflix's own chart says of it (its season, its weeks, its page there), for another service's
const plain = ({ season, weeks, ...it }) => ({ ...it, url: watchPage(it.type, it.id) });
// wide pictures chosen by the last run in place of TMDB's own, which have the title written on them (wideOf): only a title's full details say so, and lists don't
let bare = {};
const wide = (r, type) => bare[`${type[0]}${r.id}`]?.bd || r.backdrop_path || '';
function toItem(r, type) {
  const title = type === 'movie' ? r.title : r.name;
  const date = type === 'movie' ? r.release_date : r.first_air_date;
  return {
    id: r.id,
    type,
    title,
    year: date ? Number(date.slice(0, 4)) : null,
    overview: r.overview || '',
    rating: r.vote_count >= 20 ? Math.round(r.vote_average * 10) / 10 : null,
    popularity: Math.round(r.popularity * 10) / 10,
    poster: r.poster_path ? `${IMG}/w342${r.poster_path}` : null,
    backdrop: wide(r, type) ? `${IMG}/w1280${wide(r, type)}` : null,
    url: watchPage(type, r.id),
  };
}

async function buildTrending() {
  // 1. Find this region's provider IDs for each service (movie and TV lists differ slightly).
  const [pm, pt] = await Promise.all([
    tmdb('/watch/providers/movie', { watch_region: REGION }),
    tmdb('/watch/providers/tv', { watch_region: REGION }),
  ]);
  // The site has its own choice of logo for each service: keep it, and use TMDB's only for a service without one.
  const last = (await liveCopy('trending.json'))?.services || [], kept = Object.fromEntries(last.map((s) => [s.key, s.logo]));
  const list = [...pm.results, ...pt.results], ids = providersOf(list, last);
  const logos = {}; // the service's main plan has the best (lowest) display priority
  const seen = {};
  for (const p of list) {
    const s = SERVICES.find((x) => ids[x.key].has(p.provider_id));
    if (!s) continue;
    seen[p.provider_id] = p.provider_name;
    const prio = p.display_priorities?.[REGION] ?? p.display_priority ?? 999;
    if (p.logo_path && (!logos[s.key] || prio < logos[s.key].prio)) logos[s.key] = { prio, url: `${IMG}/w154${p.logo_path}` };
  }
  const logoOf = (s) => s.logo || kept[s.key] || logos[s.key]?.url || null;

  // 2. Most popular titles currently streaming on each service in the UK.
  const cands = {};   // the top twenty of each, for the UK ranking
  const services = await Promise.all(SERVICES.map(async (s) => {
    const providerIds = [...ids[s.key]];
    if (!providerIds.length) console.warn(`! No TMDB provider matched ${s.label}. Check the regex in SERVICES.`);
    const q = {
      watch_region: REGION,
      with_watch_providers: providerIds.join('|'),
      with_watch_monetization_types: 'flatrate|free|ads',
      sort_by: 'popularity.desc',
      include_adult: 'false',
      language: 'en-GB',
      'vote_count.gte': '5',
    };
    const [m, t] = providerIds.length ? await Promise.all([tmdb('/discover/movie', q), tmdb('/discover/tv', q)]) : [{}, {}];
    cands[s.key] = { movie: (m.results || []).map((r) => toItem(r, 'movie')), tv: (t.results || []).map((r) => toItem(r, 'tv')) };
    const now = { movie: cands[s.key].movie.slice(0, PER_LIST), tv: cands[s.key].tv.slice(0, PER_LIST) }, was = last.find((x) => x.key === s.key);
    // a service that suddenly comes back empty keeps its last chart, for a fortnight at most. kept: since when (check-live.mjs says so after two days)
    const kept = {}, over = {};
    for (const k of ['tv', 'movie']) if (now[k].length < 5 && was?.[k]?.length >= 5) {
      const since = was.kept?.[k] || was.unlisted?.[k] || new Date().toISOString(); if (hoursOld({ generatedAt: since }) > 336) { over[k] = since; continue; }
      warn('Chart', `${s.label}: only ${now[k].length} ${k}, so keeping its last chart`); now[k] = was[k]; kept[k] = since;
    }
    for (const k of ['tv', 'movie']) if (now[k].length < 3) now[k] = [];   // one or two titles aren't a chart (Discovery+ has hardly any films)
    const gone = (s.ids || []).filter((id) => !seen[id]);   // a number written down here that TMDB no longer has: the other free channels would hide it
    return { key: s.key, label: s.label, logo: logoOf(s), providerIds, ...now, ...(gone.length ? { gone } : {}), ...(Object.keys(kept).length ? { kept } : {}), ...(Object.keys(over).length ? { unlisted: over } : {}) };
  }));

  // 3. Films to buy or rent: the most popular with a UK digital release in the last six months. Tenner sticks to streaming,
  //    so these aren't a chart; they're the titles priced for the title sheet and the cheaper-to-rent alerts.
  const ago = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
  const sm = await tmdb('/discover/movie', { watch_region: REGION, with_watch_monetization_types: 'rent|buy', sort_by: 'popularity.desc', include_adult: 'false',
    language: 'en-GB', region: REGION, with_release_type: '4', 'release_date.gte': ago(180), 'release_date.lte': ago(-1) }).catch((err) => { warn('Prices', `no list of films to rent or buy (${err.message})`); return null; });   // never a reason to hold the charts up

  return {
    data: { generatedAt: new Date().toISOString(), region: REGION, sample: false, services, overall: overall(services) }, cands,
    buyRent: sm?.results?.length ? sm.results.slice(0, PER_LIST).map((r) => toItem(r, 'movie')) : null,
    providers: Object.fromEntries(SERVICES.map((s) => [s.label, [...ids[s.key]].map((id) => `${id} ${seen[id]}`)])),
    ids,
  };
}

// TMDB can be days late saying where something brand new streams in the UK, and until it does, a title is in no chart at all,
// however popular (Harry Potter, Christmas 2026). So every hour the most popular new shows and films are looked at, wherever they
// stream, and one TMDB lists nowhere in the UK counts as on a service, for 45 days at most, if there's proof of it:
//  - the new releases list says that service, and it has a page of its own there (Wikidata)
//  - a show was made for that service, or for a UK free channel; a film's digital release names it
//  - it's listed here on that service's channel inside Amazon or Apple TV
// One as popular as the top five with no proof is noted (`unplaced`), and check-live.mjs says so.
const GAP_LN = { netflix: 'nf', disney: 'dp', prime: 'pv', hbomax: 'hb', appletv: 'ap' };
const madeFor = (n, uk) => /^(hbo|hbo max|max)$/i.test(n) ? 'hbomax' : /^apple tv\+?$/i.test(n) ? 'appletv' : uk && /^(bbc (one|two|three|four|iplayer)|itv[1-4x]?|channel [45]|e4|5)$/i.test(n) ? 'free' : serviceFor(n)?.key;
// the free channel's own name, as TMDB has it among the places to watch
const channelOf = (d) => (d.networks || []).map((n) => /^bbc/i.test(n.name) ? 'BBC iPlayer' : /^itv/i.test(n.name) ? 'ITVX' : /^(channel 4|e4)$/i.test(n.name) ? 'Channel 4' : /^(channel )?5$/i.test(n.name) ? '5' : '').find(Boolean);
const inHouse = (n) => serviceFor(String(n || '').replace(/ (amazon|apple tv) channel$/i, ''))?.key || null;
export function placeOf(d, type, listed) {   // a title's service here, or '' when TMDB has it placed already, or null when nobody can say
  const gb = d['watch/providers']?.results?.[REGION] || {}, on = openOn(gb).flat();
  if (on.some((p) => serviceFor(p.provider_name, p.provider_id))) return '';
  const inside = on.map((p) => inHouse(p.provider_name)).find(Boolean); if (inside) return inside;
  if (on.length || gb.rent?.length || gb.buy?.length) return '';
  if (listed) return listed;
  if (type === 'tv') {
    const s = (d.networks || []).map((n) => madeFor(n.name, (d.origin_country || []).includes('GB'))).find(Boolean);
    return s && (d.original_language === 'en' || s === 'netflix' || s === 'appletv') ? s : null;   // (services' own shows in other languages aren't always shown here)
  }
  const today = new Date().toISOString(), notes = (c) => (d.release_dates?.results?.find((r) => r.iso_3166_1 === c)?.release_dates || []).filter((r) => (r.type === 4 || r.type === 6) && r.release_date <= today).map((r) => r.note || '');
  // just the service's name and nothing else: "Prime Video, Apple TV, Fandango" is a list of shops, and "Netflix (Germany)" isn't here
  return notes(REGION).concat(notes('US')).filter((n) => /^[\w+ ]+$/.test(n) && !/\b(vod|store|rent|buy|purchase)\b/i.test(n)).map((n) => madeFor(n.trim(), false)).find(Boolean) || null;
}
export async function findGaps(data, uk = {}, flix = {}) {
  const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), today = day(0), from = day(45);
  const [fresh, titles, was, browse] = await Promise.all(['new.json', 'titles.json', 'trending.json', 'browse.json'].map(liveCopy)), gone = new Map((was?.gaps || []).map((g) => [g.k, g]));
  const want = new Map([...gone].filter(([, g]) => g.since >= from)), listed = new Map();
  for (const x of fresh?.items || []) {
    const k = `${x.type === 'movie' ? 'm' : 't'}${x.id}`, ln = GAP_LN[x.service]; if (!x.id || x.date > today || !ln || !titles?.items?.[k]?.ln?.[ln]) continue;
    listed.set(k, x.service); if (!want.has(k)) want.set(k, { k, since: x.date });
  }
  // the most popular new ones of all, less those the services' own lists already have
  const base = { language: 'en-GB', include_adult: 'false', sort_by: 'popularity.desc', 'vote_count.gte': '5' }, known = new Set((browse?.items || []).map((x) => `${x.t[0]}${x.i}`));
  for (const g of gone.keys()) known.delete(g);
  // a place in a service's own UK Top 10 is proof too
  for (const [s, c] of Object.entries(flix)) for (const type of ['tv', 'movie']) for (const [id] of c[type]) if (id) { const k = `${type[0]}${id}`; listed.set(k, s); if (!known.has(k) && !want.has(k)) want.set(k, { k, p: 1e9 }); }
  const asks = [1, 2, 3].flatMap((page) => [['tv', { ...base, page, 'first_air_date.gte': from, 'first_air_date.lte': today }],
    ['movie', { ...base, page, region: REGION, with_release_type: '4|6', 'release_date.gte': from, 'release_date.lte': today }], ['movie', { ...base, page, region: 'US', with_release_type: '4|6', 'release_date.gte': from, 'release_date.lte': today }]]);
  for (const { type, list } of await pool(asks.map(([type, q]) => async () => ({ type, list: (await tmdb(`/discover/${type}`, q).catch(() => ({}))).results || [] }))))
    for (const r of list) { const k = `${type[0]}${r.id}`; if (r.poster_path && !known.has(k) && !want.has(k)) want.set(k, { k, since: (type === 'tv' ? r.first_air_date : today) || today, p: r.popularity }); }
  for (const k of Object.keys(uk)) if (!known.has(k) && !want.has(k)) want.set(k, { k, p: 1e8 + uk[k] });   // whatever the UK is looking up
  const floor = { tv: data.overall.tv[4]?.popularity || 1e9 }, wasLost = new Map((was?.unplaced || []).map((x) => [x.k, x])), unplaced = [], carried = [], placed = new Set(), now = new Date().toISOString();
  const found = await pool([...want.values()].sort((a, b) => (b.p ?? 1e9) - (a.p ?? 1e9)).slice(0, 250).map(({ k, since }) => async () => {
    const type = k[0] === 'm' ? 'movie' : 'tv', d = await tmdb(`/${type}/${k.slice(1)}`, { language: 'en-GB', append_to_response: `watch/providers${type === 'movie' ? ',release_dates' : ''}` }).catch((e) => { if (!/^404\b/.test(e.message) && gone.get(k)?.since >= from) carried.push(gone.get(k)); return null; }), had = gone.get(k);   // (no answer this hour: what was known of it is kept)
    if (!d?.poster_path || d.adult || d.vote_count < 5) return null;
    const out = type === 'tv' ? d.first_air_date : d.release_date, last = type === 'tv' ? d.last_air_date || out : out; if (!out || out > today || last < from) return null;   // new, or back with new episodes
    since ||= had?.since || last;
    const s = placeOf(d, type, listed.get(k) || (had?.since >= from ? had.s : null)); if (s !== null) placed.add(k);   // (a guess stands for the 45 days, and then needs proof again)
    if (s === null && d.original_language === 'en' && type === 'tv' && (d.popularity >= floor.tv || uk[k] > 2e4)) unplaced.push({ k, n: d.name || d.title, at: wasLost.get(k)?.at || now, seen: now });
    return s ? { g: { k, s, since, ...(s === 'free' && channelOf(d) ? { on: channelOf(d) } : {}) }, type, d: { ...d, genre_ids: (d.genres || []).map((x) => x.id) } } : null;
  }));
  // one that drops out of the top five for an hour or two keeps its clock
  for (const [k, x] of wasLost) if (!placed.has(k) && !unplaced.some((y) => y.k === k) && Date.now() - Date.parse(x.seen) < 2 * 864e5) unplaced.push(x);
  return { gaps: found.filter(Boolean), carried, unplaced };
}
// into its service's chart, by the same score as everything else
export function fillGaps(data, gaps, carried = []) {
  for (const { g, type, d } of gaps) {
    const list = data.services.find((s) => s.key === g.s)?.[type], it = toItem(d, type); if (!list?.length || list.some((x) => x.id === it.id)) continue;
    const at = list.findIndex((x) => x.popularity < it.popularity); if (at >= 0) list.splice(at, 0, it); else if (list.length < PER_LIST) list.push(it);
    list.length = Math.min(list.length, PER_LIST);
    console.log(`Not listed in the UK yet: ${it.title}, on ${g.s}, popularity ${it.popularity}, ${at >= 0 ? `No. ${at + 1}` : 'outside the ten'}`);
  }
  data.overall = overall(data.services);
  if (gaps.length || carried.length) data.gaps = gaps.map((x) => x.g).concat(carried);
}

// ---------- What the UK is interested in ----------
// TMDB's popularity is the whole world's. Wikipedia says each day which pages people in the UK opened most (the top thousand,
// rounded to protect readers; free to use), and Wikidata which of those are shows and films. data/uk.json keeps the last few
// days: { days: { '2026-12-26': { t224377: 116600 } } }. One day to ask for each day, gently: it answers 429 to anyone in a hurry.
const UK_V = 2, UK_AGENT = { 'user-agent': 'Tenner/1.0 (https://tenner.stream)' };
export async function buildUK() {
  const was = await liveCopy('uk.json'), days = { ...was?.days }, day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  for (const d of Object.keys(days)) if (d < day(5)) delete days[d];
  let asked = 0, v = UK_V; const again = was && was.v !== UK_V;   // read differently now: every day is asked for again, and stands as it was until it is
  for (const d of [1, 2, 3].map(day)) if (again || !days[d]) try {
    if (asked++) await sleep(10e3);
    const got = await getJSON(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top-per-country/${REGION}/all-access/${d.replace(/-/g, '/')}`, UK_AGENT, 3);
    const pages = (got.items?.[0]?.articles || []).filter((x) => x.project === 'en.wikipedia'); if (pages.length < 300) throw new Error('hardly any pages in it');
    days[d] = await titlesOf(pages); console.log(`UK interest, ${d}: ${Object.keys(days[d]).length} shows and films in the top ${pages.length} pages`);
  } catch (err) { if (/^404\b/.test(err.message)) continue; warn('UK interest', `${d} not read (${err.message}); trying again next hour`); if (again) v = was.v; break; }   // 404: not out yet
  return { v, generatedAt: new Date().toISOString(), days };
}
async function titlesOf(pages) {
  const out = {}, seen = new Set(), put = (k, n) => { if (/^[mt]\d+$/.test(k)) out[k] = Math.max(out[k] || 0, n); };
  for (let i = 0; i < pages.length; i += 250) {
    const url = new Map(pages.slice(i, i + 250).map((x) => [`https://en.wikipedia.org/wiki/${encodeURIComponent(x.article).replace(/%(2C|3A|40|24|3B|2F)/g, decodeURIComponent).replace(/'/g, '%27')}`, x]));
    const query = `SELECT ?a ?m ?t WHERE { VALUES ?a { ${[...url.keys()].map((u) => `<${u}>`).join(' ')} } ?a schema:about ?i. OPTIONAL { ?i wdt:P4947 ?m } OPTIONAL { ?i wdt:P4983 ?t } FILTER(BOUND(?m) || BOUND(?t)) }`;
    const res = await getJSON('https://query.wikidata.org/sparql', { ...UK_AGENT, accept: 'application/sparql-results+json', 'content-type': 'application/x-www-form-urlencoded' }, 3, { method: 'POST', body: new URLSearchParams({ query }) });
    const got = res.results.bindings; if (url.size >= 50 && !got.length) throw new Error('an empty answer from Wikidata');   // (a day is kept as it's read, so half a one would stand for days)
    for (const b of got) { const x = url.get(b.a.value); if (!x) continue; seen.add(x.article); if (b.m) put(`m${b.m.value}`, x.views_ceil); if (b.t) put(`t${b.t.value}`, x.views_ceil); }
  }
  // the newest often aren't joined up on Wikidata yet: "Verity (2026 film)" says what it is, so TMDB is asked for one of exactly that name
  const spare = pages.filter((x) => !seen.has(x.article)).map((x) => ({ x, m: x.article.replace(/_/g, ' ').match(/^(.+) \((?:(\d{4}) )?(?:(\w+) )?(film|TV series|miniseries)\)$/) })).filter((o) => o.m).slice(0, 40);
  let failed = 0; await pool(spare.map(({ x, m: [, name, year, from, what] }) => async () => {
    const type = what === 'film' ? 'movie' : 'tv', hit = await matchTmdb(name, type, year ? +year : undefined).catch(() => { failed++; return null; });
    if (type === 'tv' && hit && ((year && Math.abs(+String(hit.first_air_date).slice(0, 4) - year) > 1) || ({ British: 'GB', American: 'US' }[from] && !hit.origin_country?.includes({ British: 'GB', American: 'US' }[from])))) return;   // an older show, or another country's, of the same name
    if (hit && norm(hit.title || hit.name || '') === norm(name)) put(`${type[0]}${hit.id}`, x.views_ceil);
  }));
  // a real day has over a hundred. Fewer, or no answers from TMDB, and it's asked for again next hour rather than kept
  if (Object.keys(out).length < 30 || failed > 3) throw new Error(`only ${Object.keys(out).length} titles found, ${failed} not answered`);
  return out;
}
// each title's pull over the last few days, the newest counting most: { t224377: 99000 }. Nothing when it's all too old
export function pullOf(uk, now = Date.now()) {
  const days = Object.keys(uk?.days || {}).sort().reverse().slice(0, 3), out = {}; if (!days.length || now - Date.parse(days[0]) > 5 * 864e5) return out;
  const all = days.reduce((n, _, i) => n + 3 - i, 0);
  days.forEach((d, i) => { for (const [k, v] of Object.entries(uk.days[d])) out[k] = (out[k] || 0) + v * (3 - i) / all; });
  return out;
}
// FlixPatrol's charts in place of the ones worked out here, for each service it has a recent one for. A list with more than two titles
// TMDB can't name is left alone.
export async function useFlix(data, flix, cands) {
  const known = new Map(); for (const l of [...data.services, ...Object.values(cands)]) for (const type of ['tv', 'movie']) for (const it of l?.[type] || []) if (typeof it.id === 'number') known.set(`${type[0]}${it.id}`, plain(it));
  const was = new Map(); for (const l of (await liveCopy('trending.json'))?.services || []) for (const type of ['tv', 'movie']) for (const it of l[type] || []) if (typeof it.id === 'number') { const { mv, top, own, ...x } = it; for (const k of [`${type[0]}${it.id}`, `${type}|${norm(it.title)}`]) was.set(k, plain(x)); }
  const want = new Map(); for (const c of Object.values(flix)) for (const type of ['tv', 'movie']) for (const [id, title] of c[type]) want.set(`${type}${id}|${title}`, { type, id, title });
  await pool([...want.values()].map((w) => async () => {
    const { type, id, title } = w, k = `${type[0]}${id}`, like = (x) => alike(x, title);
    if (id && known.has(k) && like(known.get(k))) { w.it = known.get(k); return; }
    let d = id ? await tmdb(`/${type}/${id}`, { language: 'en-GB' }).catch(() => null) : null, odd = d && !like(d) ? d : null; if (odd) d = null;   // a number that's another title's: by name, then
    // now and then the number is IMDb's rather than TMDB's (Neagley, Off Campus), or belongs to nothing: look it up as that, then by name
    if (!d && id) { const f = await tmdb(`/find/tt${String(id).padStart(7, '0')}`, { external_source: 'imdb_id', language: 'en-GB' }).catch(() => null); d = (f?.[`${type}_results`] || []).find(like); }
    const old = [was.get(k), was.get(`${type}|${norm(title)}`)].find((x) => x && like(x)); if (!d && !odd && old) { w.it = old; return; }   // no answer this hour: as it was last time
    d ||= await matchTmdb(title, type).catch(() => null); d ||= odd; if (d && !d.adult) w.it = toItem(d, type);
  }));
  for (const s of data.services) {
    const c = flix[s.key], used = []; if (!c) continue;
    for (const type of ['tv', 'movie']) {
      const l = c[type].map(([id, title]) => want.get(`${type}${id}|${title}`).it || { id: `fp-${norm(title)}`, type, title, year: null, overview: '', rating: null, popularity: 0, poster: null, backdrop: null });
      const lost = l.filter((x) => typeof x.id !== 'number'), once = l.filter((x, i) => l.findIndex((y) => y.id === x.id) === i);   // (they can list a title twice: Endgame at 6 and 10)
      if (once.length < 5 || lost.length > 2) { if (l.length) warn('FlixPatrol', `${s.key} ${type}: TMDB doesn’t know ${lost.map((x) => x.title).join(', ')}`); continue; }
      if (l.length === 10) once.push(...(cands[s.key]?.[type] || []).filter((c) => !once.some((x) => x.id === c.id)).slice(0, 10 - once.length).map((x) => ({ ...plain(x), own: 1 })));   // always ten: Tenner's own next one makes up for a title listed twice, and is marked as such
      const own = s.official ? s[type] : [];
      s[type] = once.map((x) => { const o = own.find((y) => y.id === x.id); return { ...x, ...(o ? Object.fromEntries(['season', 'weeks', 'url'].filter((f) => o[f]).map((f) => [f, o[f]])) : {}) }; });
      if (s.kept) { if (s.kept[type]) (s.unlisted ||= {})[type] = s.kept[type]; delete s.kept[type]; if (!Object.keys(s.kept).length) delete s.kept; } used.push(type);
    }
    if (used.length) s.flix = { date: c.date, at: c.at, of: used };
  }
}
// The charts, put in the UK's order: six parts what the UK is looking up to four of TMDB's popularity, and a nudge for a place in
// a service's own UK Top 10 (FlixPatrol's, or Netflix's; only a nudge: not every service has one, so more than that fills the chart with those that do). With no UK figures it's TMDB's order, as it always was. Those charts are left as they are.
// the one opening Home's splash today, if there is one
export const leading = (src, day) => [...src.matchAll(/\{ k: '([mt]\d+)', svc: '\w+', from: '([\d-]+)', lead: '([\d-]+)'/g)].find(([, , from, to]) => from <= day && day <= to)?.[1];
const UK_LEAST = 700;   // views a day, about where the top thousand ends
// The titles Tenner is promoting today (PINS in site/tenner.js): in the All UK chart, one that's all but level with the title above goes
// ahead of it. One place at most, never past a clear lead, and never in a service's own chart. About and the Terms say so.
const LEVEL = 0.01;
export const promoted = (src, day) => [...src.matchAll(/\{ k: '([mt]\d+)', svc: '\w+', from: '([\d-]+)'[^}]*?until: '([\d-]+)'/g)].filter(([, , from, until]) => from <= day && day <= until).map((m) => m[1]);
export function rankUK(data, cands, pull, hits, picks = []) {
  const nf = data.services.find((s) => s.key === 'netflix'), told = (s, kind) => !!s.flix?.of.includes(kind) || (s === nf && !!nf.official), any = Object.keys(pull).length > 20; data.order = any ? 'uk' : 'world';
  for (const kind of ['tv', 'movie']) {
    const all = new Map(), add = (it, s) => { const x = all.get(it.id) || { it: plain(it), on: new Set() }; x.on.add(s); all.set(it.id, x); };
    for (const s of data.services) for (const it of [...(s[kind] || []), ...(s.kept?.[kind] ? [] : cands[s.key]?.[kind] || [])]) if (typeof it.id === 'number') add(it, s.key);
    for (const h of hits) if (h.type === kind) for (const s of h.on) add(h.it, s);
    const of = (id) => pull[`${kind[0]}${id}`] || 0, l = [...all.values()], most = Math.log1p(Math.max(1, ...l.map((x) => x.it.popularity))), top = Math.log(Math.max(UK_LEAST * 2, ...l.map((x) => of(x.it.id))) / UK_LEAST);
    for (const x of l) {
      const at = Math.min(10, ...data.services.filter((s) => told(s, kind)).map((s) => s[kind].findIndex((v) => v.id === x.it.id)).filter((n) => n >= 0)), p = Math.log1p(x.it.popularity) / most, u = of(x.it.id) > UK_LEAST ? Math.log(of(x.it.id) / UK_LEAST) / top : 0;
      x.score = (any ? 0.4 * p + 0.6 * u : p) + 0.012 * (10 - at);
    }
    // With most services' own Top 10s in from FlixPatrol, those count most: four parts a title's best place, to three and a half of what the UK
    // is looking up and two and a half of popularity. (Look-ups still tell a big No. 1 from a small one.) The free channels, NOW and Discovery+ have no Top 10 there, so
    // a title the UK is looking up gets six tenths of what its place in Tenner's own ranking for them would be worth, or the BBC and ITV would never be in it.
    if (any && data.services.filter((s) => s.flix?.of.includes(kind)).length >= 3) {
      const place = (l, x) => { const i = l.indexOf(x); return i < 0 ? 0 : (10 - i) / 10; }, best = new Map(), inOrder = [...l].sort((a, b) => b.score - a.score);
      for (const s of data.services) { const has = told(s, kind), top = has ? s[kind].slice(0, 10).map((v) => all.get(v.id)) : inOrder.filter((x) => x.on.has(s.key)).slice(0, 10); for (const x of top) if (x && (has || of(x.it.id) > UK_LEAST)) best.set(x, Math.max(best.get(x) || 0, place(top, x) * (has ? 1 : 0.6))); }
      for (const x of l) x.all = 0.25 * Math.log1p(x.it.popularity) / most + 0.35 * (of(x.it.id) > UK_LEAST ? Math.log(of(x.it.id) / UK_LEAST) / top : 0) + 0.4 * (best.get(x) || 0);
    }
    l.sort((a, b) => b.score - a.score);
    for (const s of data.services) if (!told(s, kind) && !s.kept?.[kind] && s[kind]?.length) s[kind] = l.filter((x) => x.on.has(s.key)).slice(0, PER_LIST).map((x) => ({ ...x.it }));
    const worth = (x) => x.all ?? x.score; l.sort((a, b) => worth(b) - worth(a));
    for (const k of picks) { const i = l.findIndex((x) => k === `${kind[0]}${x.it.id}`); if (i > 0 && worth(l[i - 1]) - worth(l[i]) < LEVEL) l.splice(i - 1, 2, l[i], l[i - 1]); }
    data.overall[kind] = l.slice(0, PER_LIST).map((x) => ({ ...x.it, on: [...x.on] }));
    const charted = new Set([...data.services.flatMap((s) => s[kind] || []), ...data.overall[kind]].map((x) => x.id)); (data.ranks ||= {})[kind] = l.map((x) => x.it.id).filter((id) => charted.has(id));   // everything in a service's chart or the UK's, in the UK's order: Home's one chart for several services
  }
}
// what the UK is looking up that streams here
export async function findHits(pull) {
  const l = await pool(Object.entries(pull).sort((a, b) => b[1] - a[1]).slice(0, 300).map(([k]) => async () => {
    const type = k[0] === 'm' ? 'movie' : 'tv', d = await tmdb(`/${type}/${k.slice(1)}`, { language: 'en-GB', append_to_response: 'watch/providers' }).catch(() => null), gb = d?.['watch/providers']?.results?.[REGION]; if (!gb || !d.poster_path || d.adult) return null;
    const on = [...new Set(openOn(gb).flat().map((p) => serviceFor(p.provider_name, p.provider_id)?.key).filter(Boolean))];
    return on.length ? { type, it: toItem(d, type), on } : null;
  }));
  return l.filter(Boolean);
}

// Combined chart: every title from every service, deduped, ranked by popularity (the worldwide chart).
function overall(services) {
  const out = {};
  for (const kind of ['tv', 'movie']) {
    const map = new Map();
    for (const s of services) for (const it of s[kind]) {
      const prev = map.get(it.id) || { ...it, on: [] };
      prev.on.push(s.key);
      map.set(it.id, prev);
    }
    out[kind] = [...map.values()].sort((a, b) => b.popularity - a.popularity).slice(0, PER_LIST);
  }
  return out;
}

// ---------- Netflix's own UK Top 10 (official, published weekly on Tuesdays) ----------
// Netflix publishes every country's weekly Top 10 as a data file. The Netflix tab uses it instead of TMDB's
// popularity ranking, so it matches the Top 10 people see in the app (weekly rather than daily). Each title is
// matched to TMDB for its poster, year and rating. Downloaded at most twice a day; otherwise the live copy is reused.
const NETFLIX_V = 5;   // bump when the reader changes, so the next run re-reads instead of reusing the live copy
const NETFLIX_TSV = 'https://www.netflix.com/tudum/top10/data/all-weeks-countries.tsv';
const getText = (url, tries = 3) => call(url, { tries, timeout: 90000, headers: { 'user-agent': 'Mozilla/5.0 (compatible; Tenner/1.0; +https://tenner.stream/)', accept: 'text/tab-separated-values,text/plain,*/*' }, read: (t) => t });
const same = (a, b) => norm(a || '') === norm(b || '');
// a word of the name in common at least: a search's first answer can be something else entirely
const wordsOf = (v) => norm(v || '').split(' ').filter((x) => x.length > 2 && !/^(the|and|for|with|from)$/.test(x));
const alike = (x, title) => same(x?.title || x?.name, title) || !wordsOf(title).length || wordsOf(title).some((v) => wordsOf(`${x?.title || x?.name} ${x?.original_title || x?.original_name || ''}`).includes(v));
const ownNetflix = (d) => (d.networks || []).some((n) => n.id === 213);   // TMDB's number for Netflix as the maker
async function matchTmdb(title, type, year) {
  const r = await tmdb(`/search/${type}`, { query: title, language: 'en-GB', include_adult: 'false' });
  const list = r.results || [], guess = list[0] && alike(list[0], title) ? list[0] : null;
  const yearOf = (x) => Number(String((type === 'movie' ? x.release_date : x.first_air_date) || '').slice(0, 4)) || null;
  // an exact title match (from the right year, when Netflix says which), the most popular if several; else TMDB's best guess
  const exact = list.filter((x) => same(type === 'movie' ? x.title : x.name, title) || same(type === 'movie' ? x.original_title : x.original_name, title));
  // the same name can belong to several titles: take the one closest to Netflix's year (it can't have started after it)
  const gap = (x) => !year || !yearOf(x) ? 50 : yearOf(x) > year + 1 ? 99 : Math.abs(year - yearOf(x));
  const best = exact.sort((a, b) => gap(a) - gap(b) || b.popularity - a.popularity)[0];
  // a show can have started years before the season Netflix is counting (WWE Raw: 1993). When several share the name
  // (One Piece: a 1999 cartoon and Netflix's own), it's the one made by Netflix with a season that year, else any with a
  // season that year, else the most popular;
  // a film must be from the right year, or it's probably a remake's namesake, so Netflix's own details are kept instead
  if (type === 'tv') {
    const c = exact.sort((a, b) => b.popularity - a.popularity).slice(0, 4);
    if (c.length > 1) {
      const d = await Promise.all(c.map((x) => tmdb(`/tv/${x.id}`).catch(() => ({})))), airs = (x) => !year || (x.seasons || []).some((s) => String(s.air_date || '').startsWith(String(year)));
      const i = [d.findIndex((x) => ownNetflix(x) && airs(x)), d.findIndex(airs)].find((n) => n >= 0);
      if (i !== undefined) return c[i];
    }
    return c[0] || guess;
  }
  if (best && gap(best) <= 1) return best;
  // Netflix can add to a film's name ("Dr. Seuss' The Grinch" is "The Grinch"): the same year, and one name inside the other
  const within = (x) => { const a = ` ${norm(title)} `, b = ` ${norm(x.title || '')} `; return b.length > 4 && (a.includes(b) || b.includes(a)); };
  return year ? list.find((x) => gap(x) <= 1 && within(x)) || null : best || guess;
}
// Netflix's Top 10 page is a week ahead of the data file, so it's read first. Its chart is embedded in the page as
// (escaped) JSON: one "PulseTop10ItemEntity" per entry, with weekEndDate, category (MOVIES or SERIES), weeklyRank,
// cumulativeWeeksInTop10, videoId, then the video's title and releaseYear (for a series: "Show: Season 2", then the
// parent show's title). If the page ever changes shape, the data file stands in.
const NETFLIX_PAGE = { movie: 'https://www.netflix.com/tudum/top10/united-kingdom', tv: 'https://www.netflix.com/tudum/top10/united-kingdom/tv' };
function readNetflixPage(html, type) {
  const want = type === 'tv' ? 'SERIES' : 'MOVIES';
  const str = (chunk, key) => [...chunk.matchAll(new RegExp(`"${key}":"((?:[^"\\\\]|\\\\.)*)"`, 'g'))].map((m) => { let t = m[1]; try { t = JSON.parse(`"${t}"`); } catch { /* as it is */ } return t.replace(/\\(?=['"])/g, ''); });
  const num = (chunk, key) => { const m = chunk.match(new RegExp(`"${key}":(-?\\d+)`)); return m ? Number(m[1]) : null; };
  const rows = [];
  for (const raw of html.split('PulseTop10ItemEntity:top10-').slice(1)) {
    const chunk = raw.slice(0, 20000).replace(/\\(["\\])/g, '$1');   // the page escapes its JSON inside a string
    if (str(chunk, 'category')[0] !== want) continue;
    const rank = num(chunk, 'weeklyRank'), week = str(chunk, 'weekEndDate')[0], titles = str(chunk, 'title');
    if (!rank || !week || !titles.length) continue;
    let title = titles[0], season = '';
    if (type === 'tv') {
      const show = titles[1] && titles[0].startsWith(`${titles[1]}: `) ? titles[1] : titles[0].split(': ')[0];
      season = titles[0].startsWith(`${show}: `) ? titles[0].slice(show.length + 2) : '';
      title = show;
    }
    rows.push({ week, rank, title, season, weeks: num(chunk, 'cumulativeWeeksInTop10'), year: num(chunk, 'releaseYear'), videoId: num(chunk, 'videoId') });
  }
  if (!rows.length) throw new Error(`no ${want} entries found on Netflix's page`);
  const week = rows.map((r) => r.week).sort().at(-1);
  const byRank = new Map();
  for (const r of rows) if (r.week === week && !byRank.has(r.rank)) byRank.set(r.rank, r);
  return { week, rows: [...byRank.values()].sort((a, b) => a.rank - b.rank).slice(0, PER_LIST) };
}
async function readNetflixFile() {
  const tsv = await getText(NETFLIX_TSV);
  const lines = tsv.split(/\r?\n/), head = lines[0].split('\t').map((h) => h.trim().toLowerCase());
  const col = (name) => { const i = head.indexOf(name); if (i < 0) throw new Error(`the Netflix file has no "${name}" column (has: ${head.join(', ')})`); return i; };
  const cIso = col('country_iso2'), cWeek = col('week'), cCat = col('category'), cRank = col('weekly_rank'), cShow = col('show_title');
  const cSeason = head.indexOf('season_title'), cWeeks = head.indexOf('cumulative_weeks_in_top_10');
  const rows = [];
  for (const line of lines.slice(1)) {
    if (!line.includes(`\t${REGION}\t`)) continue;
    const f = line.split('\t'); if (f[cIso] !== REGION) continue;
    const season = cSeason >= 0 && f[cSeason] && f[cSeason] !== 'N/A' ? f[cSeason].replace(/^.*?:\s*/, '') : '';
    rows.push({ week: f[cWeek], tv: /tv/i.test(f[cCat]), rank: Number(f[cRank]), title: f[cShow], season, weeks: cWeeks >= 0 ? Number(f[cWeeks]) || null : null, year: null, videoId: null });
  }
  if (!rows.length) throw new Error('no United Kingdom rows in the Netflix file');
  const week = rows.map((r) => r.week).sort().at(-1);
  const pick = (tv) => rows.filter((r) => r.week === week && r.tv === tv).sort((a, b) => a.rank - b.rank).slice(0, PER_LIST);
  return { week, tv: pick(true), movie: pick(false) };
}
export async function buildNetflixOfficial() {
  let src, from;
  try {
    const [m, t] = await Promise.all([getText(NETFLIX_PAGE.movie, 2), getText(NETFLIX_PAGE.tv, 2)]);
    const pm = readNetflixPage(m, 'movie'), pt = readNetflixPage(t, 'tv');
    if (pm.rows.length < 5 || pt.rows.length < 5) throw new Error(`the page had ${pt.rows.length} shows and ${pm.rows.length} films`);
    src = { week: [pm.week, pt.week].sort().at(-1), tv: pt.rows, movie: pm.rows }; from = 'page';
  } catch (err) {
    warn('Netflix Top 10', `couldn't read Netflix's Top 10 page (${err.message}), using its data file`);
    src = await readNetflixFile(); from = 'file';
  }
  // a week is out two days after it ends, so one much older than that isn't this week's chart, whatever the page says
  if (!(Date.now() - Date.parse(src.week) < 16 * 864e5)) throw new Error(`the newest week it has is ${src.week}`);
  const out = { week: src.week, from, tv: [], movie: [] };
  for (const type of ['tv', 'movie']) {
    out[type] = await Promise.all(src[type].map(async (r) => {
      let hit = null; try { hit = await matchTmdb(r.title, type, r.year); } catch { /* keep the bare title */ }
      const it = hit ? toItem(hit, type) : { id: `nf-${norm(r.title)}`, type, title: r.title, year: r.year, overview: '', rating: null, popularity: 0, poster: null, backdrop: null };
      it.title = r.title;   // Netflix's own name for it
      // seasons as Netflix names them, minus its date prefixes ("2026 - October 5, 2026" -> "October 5, 2026")
      const season = String(r.season || '').replace(/^\d{4}\s*-\s*/, '').trim();
      if (season && season !== r.title && !season.includes(r.title)) it.season = season;
      if (r.year && (!hit || type === 'movie')) it.year = r.year;   // a film's year as Netflix gives it
      if (r.weeks) it.weeks = r.weeks;
      // straight to it on Netflix when we know its Netflix ID
      it.url = r.videoId ? `https://www.netflix.com/title/${r.videoId}` : it.url || `https://www.netflix.com/search?q=${encodeURIComponent(r.title)}`;
      return it;
    }));
  }
  if (out.tv.length < 5 || out.movie.length < 5) throw new Error(`the latest week (${out.week}) has only ${out.tv.length} shows and ${out.movie.length} films`);
  return out;
}

// ---------- Chart movement: up, down or new since about a day ago, and days at No. 1 ----------
// Every run saves a small snapshot of each chart (data/history.json: the last 30 hours by the hour, and the last 30
// days), plus each title's life on the charts so far (h.life, see trackLife). Each title is compared with the snapshot nearest 24 hours ago (or, in a chart's first day, the oldest one at
// least 3 hours old), and a No. 1 counts the days it has held the top spot.
// how many days in a row a title has held a chart's top spot (one missed day is let through, a longer gap in the history isn't)
function daysAtTop(h, c, k) {
  let n = 0, last = null;
  for (const d of Object.keys(h.days).sort().reverse()) {
    if (h.days[d]?.[c]?.[0] !== k || (last && Date.parse(last) - Date.parse(d) > 2 * 864e5)) break;
    n++; last = d;
  }
  return n;
}
const ukDay = (t) => t.toLocaleDateString('en-CA', { timeZone: 'Europe/London' });   // the site counts days by the UK's clock too: by UTC, a summer's first hour went under the day before
export function addMovement(data, prev, now = new Date()) {
  const h = prev?.v === 1 ? prev : { v: 1, hours: {}, days: {} };
  const keyOf = (it) => (/^\d+$/.test(String(it.id)) ? `${it.type === 'movie' ? 'm' : 't'}${it.id}` : `x${it.title}`);
  const charts = {};
  for (const sv of data.services) for (const t of ['tv', 'movie']) if (sv[t]?.length) charts[`${sv.key}:${t}`] = sv[t];
  for (const t of ['tv', 'movie']) if (data.overall?.[t]?.length) charts[`all:${t}`] = data.overall[t];
  const snap = Object.fromEntries(Object.entries(charts).map(([c, list]) => [c, list.map(keyOf)]));
  const hour = now.toISOString().slice(0, 13), day = ukDay(now), age = (k) => (now - Date.parse(k.length === 13 ? `${k}:00:00Z` : `${k}T12:00:00Z`)) / 3600e3;
  // the day the charts last changed how they're ordered (raise the number when the weights change, and with no UK figures for days it's the
  // world's order): places before it were on another scale, so they're not compared
  const how = `3${data.order === 'world' ? ' world' : ''}`; if (String(h.ukv) !== how) { for (const e of Object.values(h.life || {})) delete e.w?.all; h.ukv = how; h.uk = day; h.hours = {}; }
  // a chart that now comes from somewhere else has nothing to be compared with yet. from: the day each one last changed
  const src = Object.fromEntries(Object.entries(h.src || {}).filter(([c]) => c.includes(':'))), first = !h.from; h.from ||= {};
  for (const c of Object.keys(charts)) {
    const [k, t] = c.split(':'), told = data.services.filter((s) => s.flix?.of.includes(t)), was = src[c] ?? h.src?.[k] ?? '';
    src[c] = k === 'all' ? (told.length >= 3 ? 'flix 1' : '') : told.some((s) => s.key === k) ? 'flix' : '';   // (raise the number when the weights change)
    if (was !== src[c]) for (const o of Object.values(h.hours)) delete o[c];
    if (was !== src[c] || (first && src[c])) h.from[c] = day;
  }
  h.src = src;
  h.hours[hour] = snap; h.days[day] = snap;
  for (const k of Object.keys(h.hours)) if (age(k) > 30) delete h.hours[k];
  for (const k of Object.keys(h.days)) if (age(k) > 24 * 30) delete h.days[k];
  // the name, year and poster of everything in those days, so an earlier chart can still be shown (ten.json)
  h.names ||= {}; for (const list of Object.values(charts)) for (const it of list) h.names[keyOf(it)] = [it.title, it.year || null, it.poster ? `/${it.poster.split('/').pop()}` : null];
  const kept = new Set(Object.values(h.days).flatMap((d) => Object.values(d).flat())); for (const k of Object.keys(h.names)) if (!kept.has(k)) delete h.names[k];
  trackLife(h, day); h.top ||= {};
  // the reference: nearest to 24 hours ago, or the oldest at least 3 hours old
  const past = Object.keys(h.hours).filter((k) => age(k) >= 3).sort();
  for (const [c, list] of Object.entries(charts)) {
    const mine = past.filter((k) => h.hours[k][c]), ref = mine.filter((k) => age(k) >= 20).sort((a, b) => Math.abs(age(a) - 24) - Math.abs(age(b) - 24))[0] || mine[0];
    // a chart FlixPatrol dates is compared with its list for the day before, as that was left: its first list of a day is a draft, so 24 hours ago could be one that was put right later,
    // and a list can turn up a day late. h.lists keeps each under its own date: { chart: { date: list } }. Two days old, and it's no longer today's news
    const [sk, t] = c.split(':'), fl = src[c] === 'flix' && data.services.find((s) => s.key === sk)?.flix, on = fl && (fl.at?.[t] || fl.date);
    const l = on ? (h.lists ||= {})[c] ||= Object.fromEntries(Object.entries(h.days).filter(([d, x]) => d < on && d >= (h.from[c] || '') && x[c]).map(([d, x]) => [d, x[c]])) : null;
    if (l) { l[on] = snap[c]; for (const d of Object.keys(l).sort().slice(0, -4)) delete l[d]; } else delete h.lists?.[c];
    const eve = l && age(on) < 48 && Object.keys(l).filter((d) => d < on).sort().at(-1),
      yes = !l && sk !== 'all' && Object.keys(h.days).filter((d) => d < day && age(d) < 48 && d >= (h.from[c] || '') && h.days[d][c]).sort().at(-1), before = eve ? l[eve] : yes ? h.days[yes][c] : ref && h.hours[ref][c];   // (any other service's: yesterday's chart, as the site shows it, so the arrows always agree with it)
    list.forEach((it, i) => {
      delete it.mv; delete it.top;
      // (Netflix can list two seasons of a show: its second place is compared with its second place before)
      if (before) { const k = keyOf(it), nth = list.slice(0, i).filter((x) => keyOf(x) === k).length, was = before.map((x, j) => (x === k ? j : -1)).filter((j) => j >= 0)[nth] ?? -1; it.mv = was < 0 ? 'new' : was - i; }   // positive: up
      if (i === 0) {   // (a run longer than the days kept is counted on from here: h.top[chart] = [title, days, the last of them])
        const k = keyOf(it), long = Object.keys(h.days).length >= 28 && daysAtTop(h, c, k) >= 28, was = h.top[c]; let n = daysAtTop(h, c, k);
        if (long) { if (was?.[0] === k) n = Math.max(n, was[1] + (was[2] === day ? 0 : 1)); h.top[c] = [k, n, day]; }
        else if (was && (was[0] === k || age(was[2]) > 60)) delete h.top[c];
        if (n > 1) it.top = n;
      }
    });
  }
  return h;
}

// ---------- Each title's life on the charts: kept for a year after it was last in one ----------
// life[k] = { l: its last day in a chart, w: { chart: [days at No. 1, last day at No. 1] } } where chart is 'all' (the UK) or a
// service. The first time, it's filled in from the days already kept.
function lifeDay(life, snap, day, svcs) {
  for (const [c, list] of Object.entries(snap)) {
    const [sv] = c.split(':'); if (sv !== 'all' && !svcs.has(sv)) continue;
    list.forEach((k, i) => {
      if (k[0] === 'x') return;
      const e = life[k] ||= {}; e.l = day; if (i) return;
      for (const [o, x] of Object.entries(life)) if (o !== k && o[0] === k[0] && x.w?.[sv]?.[1] === day) { if (--x.w[sv][0]) x.w[sv][1] = ''; else delete x.w[sv]; }   // the day's list came in after midnight with another at the top: the day is theirs
      const w = (e.w ||= {})[sv] ||= [0, '']; if (w[1] !== day) { w[0]++; w[1] = day; }
    });
  }
}
function trackLife(h, day) {
  const svcs = new Set(SERVICES.map((s) => s.key));
  if (!h.life) { h.life = {}; for (const d of Object.keys(h.days).sort()) if (d !== day) lifeDay(h.life, h.days[d], d, svcs); }
  for (const [k, { l, w }] of Object.entries(h.life)) h.life[k] = w ? { l, w } : { l };
  lifeDay(h.life, h.days[day], day, svcs);
  const cut = new Date(Date.parse(`${day}T12:00:00Z`) - 400 * 864e5).toISOString().slice(0, 10);
  for (const [k, e] of Object.entries(h.life)) if (e.l < cut) delete h.life[k];
}

// ---------- week.json: the week's biggest climbers, for the Sunday email ----------
// Against a week ago, or the oldest day kept while the history is still building up.
export function buildWeek(data, h, now = new Date()) {
  const charts = {}, info = {};
  for (const sv of data.services || []) for (const t of ['tv', 'movie']) if (sv[t]?.length) charts[`${sv.key}:${t}`] = sv[t];
  for (const t of ['tv', 'movie']) if (data.overall?.[t]?.length) charts[`all:${t}`] = data.overall[t];
  const keyOf = (it) => (/^\d+$/.test(String(it.id)) ? `${it.type === 'movie' ? 'm' : 't'}${it.id}` : null);
  const today = ukDay(now), days = Object.keys(h.days).sort().filter((d) => d < today && d >= (h.uk || '') && (now - Date.parse(`${d}T12:00:00Z`)) / 864e5 <= 7.5), hours = Object.keys(h.hours).sort(), best = new Map();
  const before = (c) => { const d = days.find((x) => x >= (h.from?.[c] || '') && h.days[x][c]); return d ? h.days[d][c] : h.hours[hours.find((x) => h.hours[x][c])]?.[c]; };   // (never from before the chart changed where it comes from)
  for (const [c, list] of Object.entries(charts)) { const was = before(c); list.forEach((it, i) => {
    const k = keyOf(it), j = k && was ? was.indexOf(k) : -1; if (j <= i) return;
    info[k] ||= { title: it.title, type: it.type, id: it.id, year: it.year || null, poster: it.poster || null };
    const x = { k, c, from: j + 1, to: i + 1, by: j - i }, b = best.get(k); if (!b || x.by > b.by || (x.by === b.by && x.to < b.to)) best.set(k, x);
  }); }
  const climbers = [...best.values()].sort((a, b) => b.by - a.by || a.to - b.to).slice(0, 8);
  return { generatedAt: data.generatedAt, labels: { all: 'the UK', ...Object.fromEntries((data.services || []).map((x) => [x.key, x.label])) }, climbers, items: Object.fromEntries(climbers.map((x) => [x.k, info[x.k]])) };
}

// ---------- Each title's own page on each service, from Wikidata (free, no key) ----------
// TMDB says where a title is on, but not the link to it there. Wikidata keeps each title's Netflix, Disney+, Prime
// Video, HBO Max and Apple TV IDs, so the title sheet can open the title itself (and on phones, the app). Looked up in
// a few batched queries by TMDB ID, and by IMDb ID too (from TMDB), which far more Wikidata entries carry; new titles
// straight away, the longest-unchecked first, then re-checked daily until found (every three days after). Titles
// without IDs fall back to the service's own search. Kept inside titles.json as each item's `ln`: { at, nf?, dp?, pv?, hb?, ap? }.
const WD_PROPS = { nf: 'P1874', dpm: 'P7595', dps: 'P7596', pv: 'P8055', pv2: 'P14440', hb: 'P8298', atm: 'P9586', ats: 'P9751' };
// the shape each service's addresses take (as links.js checks them): Wikidata is edited by volunteers, so an old or
// mistyped ID is skipped here and a good one listed after it is used instead
const LN_OK = { nf: /^\d{5,10}$/, dp: /^(movies\/wd|series\/wp)\/[A-Za-z0-9]{6,20}$/, pv: /^(amzn1\.dv\.gti\.[0-9a-f-]{36}|[0-9A-Z]{10,30})$/,
  hb: /^(show|movie|feature|series)\/[A-Za-z0-9:-]{8,60}$/, ap: /^(movie|show)\/umc\.cmc\.[a-z0-9]{10,40}$/ };
const hasLinks = (x) => Object.keys(LN_OK).some((f) => x?.[f]);
export async function buildLinks(items, old) {
  const keys = Object.keys(items);
  const due = keys.filter((k) => !old?.[k] || hoursAgo(old[k].at) > (hasLinks(old[k]) ? 72 : 24))
    .sort((a, b) => (old?.[a]?.at || 0) - (old?.[b]?.at || 0)).slice(0, 600);
  const ln = Object.fromEntries(keys.filter((k) => old?.[k]).map((k) => [k, old[k]]));
  let asked = 0, answered = 0;
  for (const type of ['movie', 'tv']) {
    const p = type === 'movie' ? 'm' : 't', mine = due.filter((k) => k[0] === p);
    for (let i = 0; i < mine.length && asked - answered < 2; i += 100) {   // two unanswered: Wikidata is down, so leave it for next time
      const batch = mine.slice(i, i + 100);
      const byIm = Object.fromEntries(batch.filter((k) => /^tt\d{6,10}$/.test(items[k].im || '')).map((k) => [items[k].im, k]));
      const q = `SELECT ?t ?im ${Object.keys(WD_PROPS).map((v) => `?${v}`).join(' ')} WHERE { `
        + `{ VALUES ?t { ${batch.map((k) => `"${k.slice(1)}"`).join(' ')} } ?i wdt:${type === 'movie' ? 'P4947' : 'P4983'} ?t . } UNION `
        + `{ VALUES ?im { ${Object.keys(byIm).map((x) => `"${x}"`).join(' ')} } ?i wdt:P345 ?im . } `
        + Object.entries(WD_PROPS).map(([v, prop]) => `OPTIONAL { ?i wdt:${prop} ?${v} }`).join(' ') + ' }';
      asked++;
      try {
        const res = await getJSON(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`,
          { 'user-agent': 'Tenner/1.0 (https://tenner.stream)', accept: 'application/sparql-results+json' }, 3);
        if ((batch.length >= 50 || batch.some((k) => hasLinks(old?.[k]))) && !res.results?.bindings?.length) throw new Error('an empty answer');
        const found = {};
        // matches by TMDB ID first: if the two IDs lead to different entries, TMDB's own wins
        for (const b of (res.results?.bindings || []).sort((x, y) => !!y.t - !!x.t)) {
          const k = b.t ? `${p}${b.t.value}` : byIm[b.im?.value]; if (!k) continue;
          const v = (n) => b[n]?.value, f = (found[k] ||= {});
          const got = { nf: v('nf'), dp: v('dpm') ? `movies/wd/${v('dpm')}` : v('dps') ? `series/wp/${v('dps')}` : undefined,
            pv: v('pv2') || v('pv'), hb: v('hb'), ap: v('atm') ? `movie/${v('atm')}` : v('ats') ? `show/${v('ats')}` : undefined };
          for (const [n, x] of Object.entries(got)) if (x && !f[n] && LN_OK[n].test(x)) f[n] = x;   // the first good ID of each kind
        }
        for (const k of batch) ln[k] = { at: Date.now(), ...(found[k] || {}) };
        answered++;
      } catch (err) { warn('Links', `Wikidata didn't answer (${err.message}); keeping the last links`); }
    }
  }
  return { ln, asked, answered };
}
// how many titles on Netflix, Disney+, Prime Video, HBO Max or Apple TV (to stream, in the UK) open the title itself there
const LN_SVC = [[/^Netflix/, 'nf'], [/^Disney/, 'dp'], [/^Amazon Prime Video/, 'pv'], [/^(HBO )?Max\b/, 'hb'], [/^Apple TV/, 'ap']];
function linkStats(titles) {
  let direct = 0, of = 0;
  for (const x of Object.values(titles.items)) {
    const fields = new Set([...(x.f || []), ...(x.fr || [])].map((id) => titles.providers[id]?.[0] || '').filter((n) => !/Channel$/.test(n))
      .map((n) => LN_SVC.find(([re]) => re.test(n))?.[1]).filter(Boolean));
    for (const f of fields) { of++; if (x.ln?.[f]) direct++; }
  }
  return { direct, of };
}

// ---------- What each title has achieved: awards, and weeks at No. 1 ----------
// honours.json: items[key] = { aw: [[award, category, year]…], n: weeks at No. 1 on Netflix in the UK, w: weeks in its Top 10,
// o: [days at No. 1, chart] since Tenner began counting }. Awards are the ones Wikidata records as won (P166; nominations
// are kept apart there), re-checked weekly. The Netflix weeks are from its own data file, which goes back to July 2021.
const AWARDS = [['an Oscar', /^Academy (Award|Juvenile)/], ['a BAFTA', /^(BAFTA|British Academy)/], ['an Emmy', /^(?!International).*Emmy Award/], ['a Golden Globe', /^Golden Globe/], ['the Palme d’Or', /^Palme d.Or/],
  ['the Golden Lion', /^Golden Lion/], ['the Golden Bear', /^Golden Bear/], ['a National Television Award', /^National Television Award/], ['a Critics’ Choice Award', /^Critics. Choice/], ['a Screen Actors Guild Award', /^(Screen Actors Guild|Actor) Award/], ['a Grammy', /^Grammy/], ['a Hugo Award', /^Hugo Award/], ['a Peabody Award', /^Peabody/]];
const TOP_PRIZE = [/Best Picture|Best Film$|Outstanding Drama Series|Best Drama Series|Outstanding Comedy Series|Best Television Series/i, /Series|Limited|Animated|Motion Picture|Ensemble|Cast/i, /Direct|Screenplay|Writing/i];
export function readAwards(rows) {   // rows: [label, date]; the best-known prize from each body
  const by = {};
  for (const [label, date] of rows) {
    const [name] = AWARDS.find(([, re]) => re.test(label)) || []; if (!name) continue;
    if (/Game\/Audience/.test(label)) continue;   // a wrong entry on Wikidata gives this game-show prize to two cartoons
    const said = (label.match(/ for (.+)$/)?.[1] || '').trim(), cat = /Actor|Actress|Performance by/.test(said) && !/Stunt/.test(said) ? 'Acting' : said, p = TOP_PRIZE.findIndex((re) => re.test(cat)), at = p < 0 ? 9 : p, year = +String(date || '').slice(0, 4) || 0;
    if (!by[name] || at < by[name].at || (at === by[name].at && year > by[name].year)) by[name] = { at, cat, year };
  }
  return AWARDS.filter(([n]) => by[n]).map(([n]) => [n, by[n].cat, by[n].year]);
}
async function wikidataAwards(keys, items, out, old) {   // out is filled in as it goes, so one bad answer doesn't lose the good ones before it
  for (const [p, prop] of [['m', 'P4947'], ['t', 'P4983']]) {
    const mine = keys.filter((k) => k[0] === p);
    for (let i = 0; i < mine.length; i += 100) {
      const batch = mine.slice(i, i + 100), byIm = Object.fromEntries(batch.filter((k) => /^tt\d{6,10}$/.test(items[k].im || '')).map((k) => [items[k].im, k]));
      const q = `SELECT ?t ?im ?a ?d WHERE { { VALUES ?t { ${batch.map((k) => `"${k.slice(1)}"`).join(' ')} } ?i wdt:${prop} ?t . } UNION { VALUES ?im { ${Object.keys(byIm).map((x) => `"${x}"`).join(' ')} } ?i wdt:P345 ?im . } `
        + '?i p:P166 ?s . ?s ps:P166 ?w ; wikibase:rank ?rank . FILTER(?rank != wikibase:DeprecatedRank) ?w rdfs:label ?a . FILTER(LANG(?a) = "en") OPTIONAL { ?s pq:P585 ?d } }';
      const res = await getJSON(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, { 'user-agent': 'Tenner/1.0 (https://tenner.stream)', accept: 'application/sparql-results+json' }, 3);
      if ((batch.length >= 50 || batch.some((k) => old?.[k]?.aw)) && !res.results?.bindings?.length) throw new Error('an empty answer');
      const rows = Object.fromEntries(batch.map((k) => [k, { t: [], im: [] }]));
      for (const b of res.results?.bindings || []) { const k = b.t ? `${p}${b.t.value}` : byIm[b.im?.value]; rows[k]?.[b.t ? 't' : 'im'].push([b.a.value, b.d?.value]); }
      for (const k of batch) out[k] = readAwards(rows[k].t.length ? rows[k].t : rows[k].im);   // if the two IDs lead to different entries, TMDB's own wins
    }
  }
}
export function readNetflixWeeks(tsv) {   // 'tv the crown' -> { n: weeks at No. 1, w: weeks in the Top 10, from: the first year }
  const lines = tsv.split(/\r?\n/), head = lines[0].split('\t').map((h) => h.trim().toLowerCase()), [cIso, cWeek, cCat, cRank, cShow] = ['country_iso2', 'week', 'category', 'weekly_rank', 'show_title'].map((n) => head.indexOf(n));
  if ([cIso, cWeek, cCat, cRank, cShow].includes(-1)) throw new Error('the Netflix file has changed shape');
  const by = {};
  for (const line of lines) {
    if (!line.includes(`\t${REGION}\t`)) continue; const f = line.split('\t'); if (f[cIso] !== REGION) continue;
    const e = by[`${/tv/i.test(f[cCat]) ? 'tv' : 'movie'} ${norm(f[cShow])}`] ||= { one: new Set(), all: new Set(), from: 9999 };   // two seasons in one week count once
    e.all.add(f[cWeek]); if (+f[cRank] === 1) e.one.add(f[cWeek]); e.from = Math.min(e.from, +f[cWeek].slice(0, 4));
  }
  return Object.fromEntries(Object.entries(by).map(([k, e]) => [k, { n: e.one.size, w: e.all.size, from: e.from }]));
}
// Netflix's file names a title and nothing more. When TMDB knows others of that name, as well known and out by then, the
// weeks belong to the one Netflix made (One Piece, Avatar: The Last Airbender); if that doesn't settle it, to nobody.
async function weeksAre(k, x, from) {
  const type = k[0] === 'm' ? 'movie' : 'tv', r = await tmdb(`/search/${type}`, { query: x.title, language: 'en-GB', include_adult: 'false' }), began = (y) => +String((type === 'movie' ? y.release_date : y.first_air_date) || '').slice(0, 4) || 9999;
  const all = (r.results || []).filter((y) => same(type === 'movie' ? y.title : y.name, x.title) || same(type === 'movie' ? y.original_title : y.original_name, x.title)), me = all.find((y) => `${k[0]}${y.id}` === k);
  const rivals = all.filter((y) => y !== me && began(y) <= from && y.vote_count >= (me?.vote_count || 0) / 5).slice(0, 3); if (!rivals.length) return true;
  if (type === 'movie') return !!me && began(me) >= from - 1 && rivals.every((y) => began(y) < from - 1);   // a new film, not its older namesake
  const [mine, ...theirs] = await Promise.all([k.slice(1), ...rivals.map((y) => y.id)].map((id) => tmdb(`/tv/${id}`)));
  return ownNetflix(mine) && !theirs.some(ownNetflix);
}
const NAMES_V = 3;   // bump when the matching changes, so the next run goes through Netflix's file again
export async function buildHonours(items, named, life, prev) {
  const old = prev?.v === 1 ? prev : null, out = {}, keys = Object.keys(items); let nfAt = old?.names === NAMES_V ? old.nfAt || 0 : 0, weeks = null, awardsAt = old?.awardsAt || old?.generatedAt || new Date().toISOString(), failed = 0; const wd = {};
  if (hoursAgo(nfAt) > 20) try { weeks = readNetflixWeeks(await getText(NETFLIX_TSV)); if (Object.keys(weeks).length < 200) throw new Error('hardly any UK titles in it'); nfAt = Date.now(); } catch (err) { weeks = null; failed++; warn('Honours', `Netflix's chart history not read (${err.message}); keeping the last`); }
  const due = keys.filter((k) => hoursAgo(old?.items?.[k]?.at || 0) > 168).sort((a, b) => (old?.items?.[a]?.at || 0) - (old?.items?.[b]?.at || 0)).slice(0, 700);
  try { if (due.length) await wikidataAwards(due, items, wd, old?.items); awardsAt = new Date().toISOString(); } catch (err) { failed++; warn('Honours', `Wikidata didn't answer (${err.message}); keeping the last awards`); }
  const theirs = {};   // k -> its line in Netflix's file: only for a title that's on Netflix and was already out by then
  if (weeks) await pool(keys.map((k) => async () => {
    const nm = named[k] && (named[k].nm || old?.items?.[k]?.nm), x = nm ? { ...named[k], title: nm } : named[k], hit = x && (items[k].f || []).some((p) => [8, 175, 1796].includes(p)) ? weeks[`${k[0] === 'm' ? 'movie' : 'tv'} ${norm(x.title)}`] : null; if (!hit || (x.year && x.year > hit.from)) return;
    try { if (await weeksAre(k, x, hit.from)) theirs[k] = hit; } catch { const was = old?.items?.[k]; if (was?.w) theirs[k] = was; }
  }));
  for (const k of keys) {
    const was = old?.items?.[k] || {}, e = { at: wd[k] ? Date.now() : was.at, aw: wd[k] || was.aw, n: was.n, w: was.w, nm: named[k]?.nm || was.nm };   // nm: what Netflix calls it, when that isn't its name here (Dr. Seuss' The Grinch)
    if (weeks) [e.n, e.w] = theirs[k] ? [theirs[k].n, theirs[k].w] : [];
    const top = Object.entries(life?.[k]?.w || {}).filter(([s]) => s === 'all' || SERVICES.some((v) => v.key === s)).sort((a, b) => (b[0] === 'all') - (a[0] === 'all') || b[1][0] - a[1][0])[0]; if (top && top[1][0] > 1) e.o = [top[1][0], top[0]];
    if (!e.aw?.length) delete e.aw; if (!e.n) delete e.n; if (!e.w) delete e.w; if (!e.nm) delete e.nm; if (!e.at) delete e.at;
    if (Object.keys(e).length) out[k] = e;
  }
  return { v: 1, names: NAMES_V, generatedAt: new Date().toISOString(), nfAt, awardsAt, failed, items: out };
}

// ---------- Title details: where to watch in the UK, runtime, age rating, trailer, logo ----------
// One TMDB request per title (details plus watch providers, videos, images and UK certification), so Tenner can show where to
// watch without sending people elsewhere. Charted titles refresh every hour; the rest of the Browse catalogue at most
// every few hours, a slice per run, reusing the live copy in between. Providers are stored once in a shared table.
const TITLE_V = 1, AHEAD = 62;   // AHEAD: how many days Coming Soon looks ahead (the owner's choice: two months)
// The day something on New really starts, or '' if it shouldn't be there. Watchmode sometimes gives a day to a season nobody
// has dated (Dune: Prophecy's second, "out" on Christmas Day), or lists an old one again, so TMDB's own episode dates have to agree
export function really(it, x, here) {   // here: the service has it already. it.us: the date as Watchmode gave it, which is America's
  if (!x || x.la === undefined) { it.un = 1; return it.date; }   // TMDB couldn't be asked: nothing shows it until it has been
  delete it.un; delete it.gu;
  const from = it.us ||= it.date, film = it.type === 'movie' && it.service === 'hbomax' && x.g?.includes('Documentary') ? 1 : 0,   // (an HBO documentary: an evening in New York, so the next day here, even when HBO only bought it)
    date = it.service === 'appletv' ? from : plus(from, x.dl || film);
  const gap = (a, b) => (Date.parse(a) - Date.parse(b)) / 864e5, soon = (d) => (gap(d, new Date().toISOString().slice(0, 10)) > AHEAD ? '' : d);
  if (x.us) return '';   // only America's date is known
  // something Netflix bought, out elsewhere for a while: it buys country by country, so America's day says nothing about ours until it's listed here
  const bought = it.service === 'netflix' && !it.original && !here;
  if (bought && it.type === 'movie' && x.la && gap(date, x.la) > 60) return '';
  // a film opening in UK cinemas instead (INK, Netflix's in America), and Paramount+'s American specials, unless it's here already
  if (it.type === 'movie' && !here && ((x.cn && gap(date, x.cn) < 7 && gap(date, x.cn) > -120) || (it.service === 'paramount' && !it.original))) return '';
  // nor is a film HBO only bought said to be out before it's listed here: a day after America's is a guess until then
  if (it.type === 'movie' && !here && it.service === 'hbomax' && !it.original && (it.gu = 1) && gap(new Date().toISOString().slice(0, 10), date) >= 0) return '';   // (gu: the site stops saying so too, the moment its day begins)
  if (it.type === 'movie') return !x.la ? '' : x.la > date ? soon(x.la) : here && it.original && gap(date, x.la) > 60 || (!here && gap(new Date().toISOString().slice(0, 10), date) > 3) ? '' : date;
  const next = x.nx && (!it.season || x.nx[1] === it.season) ? x.nx : null;
  if (next) return next[2] === 1 ? soon(next[0] > from ? next[0] : date) : x.la && x.la[1] === next[1] && gap(date, x.la[0]) > 6 ? '' : date;   // back after a break isn't a new season
  if (!x.la || x.la[1] < (it.season || 1)) return '';   // no episode of it is out, and none has a day
  return gap(date, x.la[0]) > (here ? 30 : bought ? 14 : 60) || (!here && gap(new Date().toISOString().slice(0, 10), date) > 3) ? '' : date;   // out for days, and nobody else says it's here
}
const hoursAgo = (t) => (Date.now() - t) / 3600e3;
export async function buildTitles(chartKeys, catalogueKeys, prev, newKeys = new Set()) {
  const old = prev?.v === TITLE_V ? prev : null;
  const providers = { ...(old?.providers || {}) }, items = {};
  const want = [...new Set([...chartKeys, ...catalogueKeys])];
  const due = want.filter((k) => chartKeys.has(k) || !old?.items?.[k] || hoursAgo(old.items[k].at) > 6);
  // charted titles first, then the catalogue's oldest, up to 700 requests a run, so nothing here is more than about six hours old
  // (at least 200 of them always for the catalogue, so a busy week of new titles can't keep it waiting)
  due.sort((a, b) => (old?.items?.[a]?.at || 0) - (old?.items?.[b]?.at || 0));
  const others = due.filter((k) => !chartKeys.has(k)), order = [...due.filter((k) => chartKeys.has(k)).slice(0, 700 - Math.min(200, others.length))]; order.push(...others.slice(0, 700 - order.length));
  const fetched = await pool(order.map((k) => async () => {
    const type = k[0] === 'm' ? 'movie' : 'tv', id = k.slice(1);
    try { return [k, await tmdb(`/${type}/${id}`, { language: 'en-GB', append_to_response: `watch/providers,videos,images,${type === 'movie' ? 'release_dates' : 'content_ratings,external_ids,season/1'}`, include_image_language: 'en,null' })]; }
    catch { return [k, null]; }
  }));
  for (const [k, d] of fetched) {
    if (!d?.id) { if (old?.items?.[k]) items[k] = old.items[k]; continue; }
    const type = k[0] === 'm' ? 'movie' : 'tv', gb = d['watch/providers']?.results?.[REGION] || {};
    const ids = (list) => (list || []).sort((a, b) => a.display_priority - b.display_priority).map((p) => {
      providers[p.provider_id] = [p.provider_name, p.logo_path || '']; return p.provider_id; });
    const vids = (d.videos?.results || []).filter((v) => v.site === 'YouTube' && /Trailer|Teaser/.test(v.type));
    const trailer = (vids.find((v) => v.type === 'Trailer' && v.official) || vids.find((v) => v.type === 'Trailer') || vids[0])?.key;
    const runtime = type === 'movie' ? d.runtime : usual(d);
    const uk = type === 'tv' ? ukNext(d, new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' })) : { dl: (d.production_companies || []).some((c) => /^HBO Documentary/.test(c.name)) ? 1 : undefined };   // shows: the next episode's day here, for the countdown
    // its logo, shown over the artwork in place of the name (English or wordless, the best liked; the file name only)
    const logo = (d.images?.logos || []).filter((x) => x.file_path && (x.iso_639_1 === 'en' || !x.iso_639_1) && x.aspect_ratio >= 1)
      .sort((a, b) => (b.iso_639_1 === 'en') - (a.iso_639_1 === 'en') || b.vote_average - a.vote_average)[0]?.file_path?.replace(/\.svg$/, '.png');
    items[k] = Object.fromEntries(Object.entries({
      la: newKeys.has(k) ? (type === 'movie' ? d.release_date || 0 : d.last_episode_to_air?.air_date ? [d.last_episode_to_air.air_date, d.last_episode_to_air.season_number] : 0) : undefined,   // the newest episode out, or a film's day (0: none): see really()
      cn: newKeys.has(k) && type === 'movie' ? (d.release_dates?.results || []).find((r) => r.iso_3166_1 === REGION)?.release_dates?.filter((r) => r.type === 2 || r.type === 3).map((r) => r.release_date.slice(0, 10)).sort().at(-1) : undefined,   // its day in UK cinemas
      nx: uk.nx, dl: uk.dl, us: uk.us, ap: uk.ap,   // dl: how many days after America's date it gets here (uk-day.mjs). us: only America's date is known
      sz: type === 'tv' ? (d.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0).map((s) => s.episode_count) : undefined,
      sn: type === 'tv' ? ((l) => l.some((n, i) => n !== i + 1) ? l : undefined)((d.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0).map((s) => s.season_number)) : undefined,   // which seasons those are, when some are empty
      lo: type === 'tv' && d.last_episode_to_air ? ((l, e) => { const i = l.findIndex((s) => s.season_number === e.season_number); return i < 0 ? undefined : [i + 1, e.episode_number]; })((d.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0), d.last_episode_to_air) : undefined,   // the last episode out, its season by its place in sz: a season only announced has a number of episodes too
      en: type === 'tv' && /Ended|Canceled/.test(d.status || '') ? 1 : undefined,
      at: Date.now(), rt: runtime || undefined, se: type === 'tv' ? d.number_of_seasons || undefined : undefined, c: ageOf(d, type) || undefined,
      g: (d.genres || []).map((g) => g.name).slice(0, 3), tl: d.tagline || undefined,
      im: d.imdb_id || d.external_ids?.imdb_id || undefined,   // its IMDb ID, for finding its links on Wikidata
      f: ids(gb.flatrate), fr: ids(openOn(gb)[1]), re: ids(gb.rent), bu: ids(gb.buy), tr: trailer, lg: logo,
      // wide artwork: for New's banners, and for any whose own on TMDB has the title written on it (the next run puts it everywhere: see wide)
      ov: newKeys.has(k) ? clip(d.overview) || undefined : undefined,   // its story, so New's hover cards have it at once
      bd: newKeys.has(k) || wideOf(d) !== (d.backdrop_path || '') ? wideOf(d) || undefined : undefined,
    }).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));
  }
  // an hour when TMDB answers but leaves out where things stream isn't them all leaving: what was known stays
  const asked = fetched.filter(([k, d]) => d?.id && old?.items?.[k]).map(([k]) => [items[k], old.items[k]]), on = (x) => !!(x.f || x.fr), had = asked.filter(([, o]) => on(o)).length;
  if (had >= 50 && asked.filter(([n]) => on(n)).length < had / 2) {
    warn('Where to watch', 'TMDB left out most services this hour, so what was known stays');
    for (const [n, o] of asked) for (const x of ['f', 'fr', 're', 'bu']) if (o[x]) n[x] = o[x]; else delete n[x];
  }
  // everything else we still want and already had carries over untouched
  for (const k of want) if (!items[k] && old?.items?.[k]) items[k] = old.items[k];
  // keep only the services something still uses
  const used = new Set(Object.values(items).flatMap((x) => [...(x.f || []), ...(x.fr || []), ...(x.re || []), ...(x.bu || [])]));
  for (const id of Object.keys(providers)) if (!used.has(+id)) delete providers[id];
  return { v: TITLE_V, generatedAt: new Date().toISOString(), logo: `${IMG}/w154`, providers, items, refreshed: fetched.filter(([, d]) => d).length };
}

// ---------- Watchmode (daily) ----------
const realNew = (j) => !!j && Array.isArray(j.items) && !j.disabled && !j.error && !j.sample;
export async function buildNew() {
  const key = process.env.WATCHMODE_API_KEY;
  if (!key) {
    const msg = 'No WATCHMODE_API_KEY secret, so "New this week" is switched off. Add it under Settings > Secrets and variables > Actions.';
    console.warn(process.env.GITHUB_ACTIONS ? `::notice title=New this week is off::${msg}` : msg);
    return null;
  }

  // Reuse the copy already live on the site if it's less than 20 hours old.
  const prev = await liveCopy('new.json');
  const gone = prev?.leaving?.length && prev.leaving.every((x) => x.date < new Date().toISOString().slice(0, 10));   // everything that was leaving has left
  if (realNew(prev) && prev.leaving && prev.ahead === AHEAD && !gone && hoursOld(prev) < 20) {   // (one that doesn't look as far ahead is fetched afresh)
    console.log('Reusing live new.json from', prev.generatedAt);
    return prev;
  }

  // Safety cap: ask Watchmode how much of this month's allowance is left (this check is free) and stop well short of it.
  // The free plan is 2,500 credits a month, needs no card and can't charge; Tenner normally spends about 30.
  const status = await getJSON('https://api.watchmode.com/v1/status/', { 'X-API-Key': key }, 2);
  const left = (status.quota ?? 0) - (status.quotaUsed ?? 0);
  console.log(`Watchmode credits this month: ${status.quotaUsed} used of ${status.quota}`);
  if (left < 200) throw new Error(`only ${left} Watchmode credits left this month, so skipping until it resets`);

  const day = (d) => Number(d.toISOString().slice(0, 10).replace(/-/g, ''));
  const now = new Date();
  // three asks of up to 250 each: the last week, and what's coming, a month at a time (the list's Coming Soon)
  const ask = (a, b) => getJSON(`https://api.watchmode.com/v1/releases/?start_date=${day(a)}&end_date=${day(b)}&limit=250`, { 'X-API-Key': key });
  const [past, ...next] = await Promise.all([ask(new Date(now - 7 * 864e5), now), ...[0, 31].map((n) => ask(new Date(+now + (n + 1) * 864e5), new Date(+now + (n + 31) * 864e5)).catch((err) => { warn('New', `what's coming didn't come (${err.message}); trying again next hour`); throw err; }))]);
  if (!past.releases?.length || next.some((x) => !Array.isArray(x.releases))) throw new Error('part of the list came back empty');
  const seenRel = new Set();
  const releases = [...(past.releases || []), ...next.flatMap((x) => x.releases || [])].filter((r) => { const k = `${r.id}:${r.source_id}:${r.season_number}`; if (seenRel.has(k)) return false; seenRel.add(k); return true; });

  const items = releases
    .map((r) => ({ r, s: serviceFor(r.source_name || '') }))
    .filter(({ r, s }) => s && r.title && /^\d{4}-\d\d-\d\d/.test(r.source_release_date || ''))
    .map(({ r, s }) => ({
      title: r.title,
      type: r.tmdb_type === 'movie' ? 'movie' : 'tv',
      season: r.tmdb_type === 'movie' ? null : r.season_number || null,
      date: r.source_release_date.slice(0, 10),
      service: s.key,
      original: r.is_original === 1,
      poster: r.poster_url || null,
      id: r.tmdb_id || null,
      url: r.tmdb_id ? watchPage(r.tmdb_type, r.tmdb_id) : null,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  if (!items.length) throw new Error('Watchmode listed nothing new');   // never a real answer, so the last list carries on
  if (realNew(prev) && hoursOld(prev) < 72 && (prev.all ? releases.length < prev.all * .6 : items.length < prev.items.length / 3)) throw new Error(`only ${releases.length} releases, where there were ${prev.all || prev.items.length}`);
  leavingAt = prev?.leavingAt || new Date().toISOString(); const leaving = await buildLeaving(key, prev?.leaving);
  return { generatedAt: new Date().toISOString(), note: 'Release dates are mostly US dates from Watchmode.', ahead: AHEAD, all: releases.length, items, leaving, leavingAt };
}

// Leaving soon: Watchmode's calendar of titles about to leave a service (the free plan shows the next ten). The dates
// are mostly American, so the page says so. A missing or changed answer just means no Leaving soon section.
let leavingAt;   // when Watchmode last gave a list: check-live.mjs says so if it stops
async function buildLeaving(key, last = []) {
  const still = () => last.filter((x) => x.gb && x.date >= new Date().toISOString().slice(0, 10));   // what it said before that hasn't gone yet
  try {
    const head = { 'X-API-Key': key };
    const json = await getJSON('https://api.watchmode.com/v1/title-leaving-dates/', head, 2), list = json.leaving_dates || [];
    if (!list.length) { console.log('Leaving soon: none listed; fields:', Object.keys(json).join(', ')); return still(); }
    leavingAt = new Date().toISOString();
    // each entry names its service by Watchmode's number only, so the names come from its list of services
    const names = Object.fromEntries((await getJSON('https://api.watchmode.com/v1/sources/', head, 2)).map((x) => [x.id, x.name]));
    const today = new Date().toISOString().slice(0, 10), seen = new Set();
    const rows = list.map((r) => ({ r, s: serviceFor(names[r.provider_id] || ''), date: String(r.leaving_date || '').slice(0, 10) }))
      .filter(({ r, s, date }) => s && r.title && date >= today && r.region === REGION)   // America's dates aren't ours
      .filter(({ r, s }) => { const k = `${r.id}:${s.key}:${r.season || 0}`; return !seen.has(k) && seen.add(k); });
    console.log(`Leaving soon: ${rows.length} of ${list.length} listed are on Tenner's services`);
    const out = await pool(rows.slice(0, 40).map(({ r, s, date }) => async () => {
      const type = /movie/.test(r.title_type || r.type || '') ? 'movie' : 'tv';
      // the name alone can belong to several (Scary Movie: 2000 and 2026), so Watchmode is asked which it is, once a title
      const was = last.find((x) => x.w === r.id && x.id); let hit = was ? { id: was.id } : null, poster = was?.poster || null;
      if (!hit) try { const d = await getJSON(`https://api.watchmode.com/v1/title/${r.id}/details/`, head, 2); if (same(d.title, r.title) && d.tmdb_id && d.tmdb_type === type) hit = await tmdb(`/${type}/${d.tmdb_id}`, { language: 'en-GB' }); } catch { /* by name, then */ }
      if (!hit) try { hit = await matchTmdb(r.title, type, type === 'movie' ? r.year : undefined); } catch { /* the name alone will do */ }
      poster ||= hit?.poster_path ? `${IMG}/w342${hit.poster_path}` : null;
      return { w: r.id, title: r.title, type, season: type === 'movie' ? null : r.season || null, date, gb: 1, service: s.key, poster, id: hit?.id || null,
        url: hit ? watchPage(type, hit.id) : null };
    }));
    return out.sort((x, y) => x.date.localeCompare(y.date));
  } catch (err) { warn('Leaving soon', `not rebuilt (${err.message}), keeping the last list`); return still(); }
}

// ---------- What it costs to rent or buy: new films to buy or rent, from Watchmode ----------
// Watchmode lists each title's rental and purchase offers with prices. Each title costs two credits (one to look it up by
// its TMDB number), so prices are kept for three days and only the new films to buy or rent are priced: about 15 credits a day,
// well inside the free 2,500 a month. prices.json: { k: { at, o: [[service, 'rent'|'buy', price]] } }.
export async function buildPrices(films, prev) {
  const key = process.env.WATCHMODE_API_KEY; if (!key) return null;
  const out = { generatedAt: new Date().toISOString(), items: {} }, now = Date.now();
  const want = new Map();
  for (const it of films || []) if (/^\d+$/.test(String(it.id))) want.set(`m${it.id}`, 'movie');
  let asked = 0;
  for (const [k, t] of want) {
    const old = prev?.items?.[k]?.at > now - 7 * 864e5 ? prev.items[k] : null;   // a price nobody has checked for a week isn't one
    if (old && now - old.at < 3 * 864e5) { out.items[k] = old; continue; }
    if (asked >= 12) { if (old) out.items[k] = old; continue; }   // a dozen new lookups a run at most
    asked++;
    try {
      const list = await getJSON(`https://api.watchmode.com/v1/title/${t === 'movie' ? 'movie' : 'tv'}-${k.slice(1)}/sources/?regions=${REGION}`, { 'X-API-Key': key }, 2);
      if (!Array.isArray(list)) throw new Error('not a list');
      const o = list.filter((x) => (x.type === 'rent' || x.type === 'buy') && x.price > 0 && (!x.region || x.region === REGION))
        .map((x) => [x.name, x.type, +x.price]).sort((a, b) => a[2] - b[2]);
      out.items[k] = { at: now, o };
    } catch (err) {
      if (/^404\b/.test(err.message)) out.items[k] = { at: now, o: [] };   // not on Watchmode: asked again in three days, not every hour
      else if (old) out.items[k] = old;
      if (/^40[13]\b/.test(err.message)) asked = 12;   // the key isn't accepted: no more asking, but the prices we have carry on
    }
  }
  console.log(`Prices: ${Object.values(out.items).filter((x) => x.o.length).length} of ${want.size} buy-or-rent titles priced (${asked} looked up)`);
  return out;
}

// ---------- Browse catalogue ----------
// The most popular ~100 shows and ~100 films on each service, merged into one
// compact list the Browse page filters and sorts in the browser. Short keys keep the file small:
// i id, t 'tv'|'movie', n title, d first date, r rating (when 20+ votes), v votes, p popularity, img poster path,
// g genre ids, s services it was found on.
const PAGES = 5;
// Seasonal titles (xm: 1), found by TMDB's keyword. From November, so it's ready when the site shows Christmas (frame.js: December to Boxing Day), into January, so the site can leave them out of its ordinary rows.
export function seasonNow(now = new Date()) {
  const md = now.toLocaleDateString('en-CA', { timeZone: 'Europe/London' }).slice(5);
  return md >= '11-02' || md <= '01-20' ? 'christmas' : null;
}
// the first pages of several searches. TMDB sometimes re-orders a list while it's being read, and titles slip between the pages: a search
// that came back with fewer than it should is read once more. lists: [{ type, key: the service, q }]
export async function readTop(lists, pages) {
  const read = (l) => pool(l.flatMap((of) => Array.from({ length: pages }, (_, i) => async () => ({ ...of, of, res: await tmdb(`/discover/${of.type}`, { ...of.q, page: i + 1 }) }))));
  const out = await read(lists), short = lists.filter((of) => {
    const got = out.filter((x) => x.of === of); return new Set(got.flatMap((x) => (x.res.results || []).map((r) => r.id))).size < Math.min(got[0].res.total_results || 0, pages * 20);
  });
  if (!short.length) return out;
  console.log(`${short.length} lists read again: titles had slipped between TMDB's pages`); return out.concat(await read(short).catch(() => []));
}
const listsOf = (ids, q) => SERVICES.filter((s) => ids[s.key]?.size).flatMap((s) => ['tv', 'movie'].map((type) => ({ type, key: s.key, q: { ...q, with_watch_providers: [...ids[s.key]].join('|'), with_watch_monetization_types: 'flatrate|free|ads' } })));
async function markSeason(season, ids, byId, more, base) {
  const kw = (await tmdb('/search/keyword', { query: season })).results?.find((k) => k.name.toLowerCase() === season)?.id;
  if (!kw) throw new Error('no keyword');
  for (const { type, key, res } of await readTop(listsOf(ids, { ...base, with_keywords: kw }), 2)) for (const r of res.results || []) {
    if (!r.poster_path) continue;
    const id = `${type[0]}${r.id}`; let it = byId.get(id);
    if (!it) { more[id] = [clip(r.overview), wide(r, type)]; it = catalogueItem(r, type); byId.set(id, it); }
    if (!it.s.includes(key)) it.s.push(key);
    it.xm = 1;
  }
}
const catalogueItem = (r, type) => ({ i: r.id, t: type, n: type === 'movie' ? r.title : r.name, d: (type === 'movie' ? r.release_date : r.first_air_date) || '',
  r: r.vote_count >= 20 ? Math.round(r.vote_average * 10) / 10 : 0, v: r.vote_count, p: Math.round(r.popularity), img: r.poster_path, g: r.genre_ids || [], s: [] });
export async function pool(tasks, limit = 8) {
  const out = []; let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => { while (next < tasks.length) { const i = next++; out[i] = await tasks[i](); } }));
  return out;
}
export async function buildCatalogue(ids, gaps = []) {
  const base = { watch_region: REGION, sort_by: 'popularity.desc', include_adult: 'false', language: 'en-GB', 'vote_count.gte': '5' };
  const [results, gm, gt] = await Promise.all([readTop(listsOf(ids, base), PAGES), tmdb('/genre/movie/list', { language: 'en-GB' }), tmdb('/genre/tv/list', { language: 'en-GB' })]);

  const byId = new Map(), more = {};
  for (const { type, key, res } of [...results, ...gaps.map(({ g, type, d }) => ({ type, key: g.s, res: { results: [d] } }))]) for (const r of res.results || []) {
    if (!r.poster_path) continue;
    const id = `${type[0]}${r.id}`;
    let it = byId.get(id);
    if (!it) {
      // the details Browse shows when you hover a poster (description and artwork), kept in their own file so the
      // catalogue stays small; Browse fetches them only when someone first hovers
      more[id] = [clip(r.overview), wide(r, type)];
      it = catalogueItem(r, type);
      byId.set(id, it);
    }
    if (!it.s.includes(key)) it.s.push(key);
  }
  const season = seasonNow();
  if (season) {
    try { await markSeason(season, ids, byId, more, base); } catch (err) { warn('Season', `couldn't look up ${season} titles (${err.message}), so last time's stand`);
      const [b, m] = await Promise.all(['browse.json', 'browse-more.json'].map(liveCopy)); for (const x of b?.items || []) if (x.xm) { const id = `${x.t[0]}${x.i}`; if (byId.has(id)) byId.get(id).xm = 1; else { byId.set(id, x); more[id] = m?.items?.[id] || ['', '']; } } }
  }
  const genres = {};
  for (const g of [...gm.genres, ...gt.genres]) genres[g.id] = g.name;
  const cat = { generatedAt: new Date().toISOString(), region: REGION, ...(season ? { season } : {}), img: `${IMG}/w342`, genres, items: [...byId.values()] };
  return { cat, more: { generatedAt: cat.generatedAt, img: `${IMG}/w780`, items: more } };
}
// a description cut to its first sentences, about 320 characters at most, ending cleanly
function clip(t) {
  t = String(t || '').replace(/\s+/g, ' ').trim();
  if (t.length <= 320) return t;
  const cut = t.slice(0, 320), end = [...cut.matchAll(/(?<!\b(?:[A-Z]|Mr|Mrs|Ms|Dr|St|Jr|Sr|vs))[.!?] /g)].at(-1)?.index || 0;   // (not at Monkey D. or the U.S.)
  return end > 120 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '…';
}

// ---------- Sample data ----------
function sample() {
  const names = [
    'The Lighthouse Keepers', 'Marrow Lane', 'Low Tide at Kessock', 'Signal Box', 'The Allotment',
    'Northern Line', 'Ferryman', 'Brass Monkeys', 'Quiet Carriage', 'The Long Weekend', 'Fenland',
    'Second Post', 'Dog and Duck', 'Ivy House', 'The Night Bus', 'Kiln', 'Cobble Street',
    'Saltmarsh', 'The Grammar School', 'Overcast', 'Weatherfield Close', 'Pier Pressure',
  ];
  const blurb = 'Fictional sample title. Add your TMDB key and run the workflow to see what is really popular.';
  let n = 1;
  const make = (type, i, s) => {
    const title = names[(i * 7 + s * 3 + (type === 'tv' ? 0 : 11)) % names.length];
    return {
      id: n++, type, title, year: 2026 - ((i + s) % 4), overview: blurb,
      rating: Math.round((6 + ((i * 13 + s * 5) % 30) / 10) * 10) / 10,
      popularity: Math.round((400 - i * 31 - s * 7) * 10) / 10,
      poster: null, backdrop: null, url: 'https://www.themoviedb.org/',
    };
  };
  const services = SERVICES.map((s, si) => ({
    key: s.key, label: s.label, providerIds: [],
    tv: Array.from({ length: PER_LIST }, (_, i) => make('tv', i, si)),
    movie: Array.from({ length: PER_LIST }, (_, i) => make('movie', i, si)),
  }));
  const today = new Date();
  const iso = (d) => new Date(+today + d * 864e5).toISOString().slice(0, 10);
  const fresh = {
    generatedAt: today.toISOString(), note: 'Sample data.',
    items: [-5, -3, -1, 0, 2, 4, 6, 9, 13, 18, 24].map((d, i) => ({
      title: names[(i * 5 + 2) % names.length], type: i % 3 ? 'tv' : 'movie', season: i % 3 ? (i % 4) + 1 : null,
      date: iso(d), service: SERVICES[(i * 3) % SERVICES.length].key, original: i % 2 === 0, poster: null, url: null,
    })),
    leaving: [3, 5, 11].map((d, i) => ({ title: names[(i * 7 + 4) % names.length], type: i % 2 ? 'tv' : 'movie', date: iso(d),
      service: SERVICES[(i * 2 + 1) % SERVICES.length].key, poster: null, id: null, url: null })),
  };
  return {
    trending: { generatedAt: today.toISOString(), region: REGION, sample: true, services, overall: overall(services) },
    fresh,
  };
}

function sampleCatalogue() {
  const words = ['Lighthouse', 'Marrow', 'Kessock', 'Signal', 'Allotment', 'Northern', 'Ferryman', 'Brass', 'Carriage', 'Weekend', 'Fenland', 'Post', 'Duck', 'Ivy', 'Night Bus', 'Kiln', 'Cobble', 'Saltmarsh', 'Grammar', 'Overcast', 'Weatherfield', 'Pier'];
  const genres = { 18: 'Drama', 35: 'Comedy', 80: 'Crime', 99: 'Documentary', 10751: 'Family', 16: 'Animation', 10765: 'Sci-Fi & Fantasy', 28: 'Action', 53: 'Thriller', 10749: 'Romance' };
  const gids = Object.keys(genres).map(Number);
  const items = Array.from({ length: 180 }, (_, k) => {
    const type = k % 2 ? 'movie' : 'tv', y = 2026 - (k % 9), m = String(1 + (k * 5) % 12).padStart(2, '0');
    return { i: 9000 + k, t: type, n: `The ${words[k % words.length]}${k > 21 ? ' ' + (Math.floor(k / 22) + 1) : ''}`, d: `${y}-${m}-1${k % 9}`,
      r: Math.round((5.5 + ((k * 37) % 40) / 10) * 10) / 10, v: 30 + (k * 97) % 4000, p: 900 - k * 4, img: null,
      g: [gids[k % gids.length], gids[(k * 3) % gids.length]], s: SERVICES.filter((_, j) => (k + j) % 4 === 0).map((s) => s.key) };
  });
  return { generatedAt: new Date().toISOString(), region: REGION, img: '', genres, items, sample: true };
}

// ---------- At the cinema (TMDB): what's showing in UK cinemas, and what's coming in the next three months ----------
// UK release dates and certificates come from each film's own release list (theatrical first, then limited).
const CINEMA_V = 2;
export async function buildCinema() {
  const prev = await liveCopy('cinema.json');
  if (prev?.v === CINEMA_V && hoursOld(prev) < 12) { console.log('Reusing live cinema.json from', prev.generatedAt); return prev; }
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), today = day(0);
  const list = async (gte, lte, sort) => {
    const pages = await Promise.all([1, 2].map((page) => tmdb('/discover/movie', { region: REGION, language: 'en-GB', with_release_type: '2|3',
      'release_date.gte': gte, 'release_date.lte': lte, sort_by: sort, include_adult: 'false', page: String(page) })));
    return pages.flatMap((p) => p.results || []).filter((r) => r.poster_path && !r.adult);
  };
  const [now, soon] = await Promise.all([list(day(-42), today, 'popularity.desc'), list(day(1), day(90), 'popularity.desc')]);
  const shape = async (r) => {
    let date = null, cert = null;
    try {
      const d = await tmdb(`/movie/${r.id}`, { language: 'en-GB', append_to_response: 'release_dates,images', include_image_language: 'en,null' }), gb = d.release_dates?.results?.find((x) => x.iso_3166_1 === REGION)?.release_dates || [];
      // this release's date: an old film back in cinemas has its first one listed too (It's a Wonderful Life: 1946)
      const by = gb.filter((x) => x.type === 3 || x.type === 2).sort((a, b) => b.type - a.type || a.release_date.localeCompare(b.release_date));
      const pick = (by[0]?.release_date.slice(0, 10) < day(-365) && by.find((x) => x.release_date.slice(0, 10) >= day(-42))) || by[0];
      date = pick?.release_date?.slice(0, 10) || null; cert = ageOf(d, 'movie') || null; r = { ...r, backdrop_path: wideOf(d) };
      if (Date.parse(date) - Date.parse(d.release_date) > 400 * 864e5) r.release_date = d.release_date;   // back in cinemas: its year is its first, not the UK's (Lust, Caution: 2007)
    } catch {}
    const it = toItem(r, 'movie');
    return { id: it.id, title: it.title, year: it.year, date: date || r.release_date || null, cert, overview: it.overview, rating: it.rating,
      popularity: it.popularity, poster: it.poster, backdrop: it.backdrop };
  };
  const seen = new Set(), uniq = (l) => l.filter((r) => !seen.has(r.id) && seen.add(r.id));
  const nowItems = (await pool(uniq(now).slice(0, 24).map((r) => () => shape(r)), 6)).filter((x) => x.date && x.date <= today).slice(0, 20);
  const soonItems = (await pool(uniq(soon).slice(0, 30).map((r) => () => shape(r)), 6)).filter((x) => x.date && x.date > today)
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 24);
  if (nowItems.length < 4 || soonItems.length < 4) throw new Error(`only ${nowItems.length} films in cinemas and ${soonItems.length} on the way came back`);
  return { v: CINEMA_V, generatedAt: new Date().toISOString(), now: nowItems, soon: soonItems };
}

// ---------- Trakt: what the world is waiting for ----------
// Trakt gives only the order; everything shown about a title is TMDB's. Its rules (developer.trakt.tv/docs/api-use-policy): keep
// just the list we show, say whose it is, and never hold a copy of its catalogue, so its own numbers aren't saved. Its people
// are all over the world, so it may never be called a UK chart.
const TRAKT_V = 2;
export async function buildTrakt(prev) {
  const key = (process.env.TRAKT_CLIENT_ID || '').trim(), stamp = new Date().toISOString();
  if (!key) { console.log(process.env.GITHUB_ACTIONS ? '::notice title=Trakt is off::No TRAKT_CLIENT_ID secret, so its list is left out' : 'Trakt: no key'); return { v: TRAKT_V, generatedAt: stamp, off: true, want: [] }; }
  const old = prev?.v === TRAKT_V && !prev.off ? prev : null, today = stamp.slice(0, 10);
  const list = async (what, by) => {   // shows and films together, in Trakt's order
    const both = await Promise.all(['tv', 'movie'].map(async (type) => (await getJSON(`https://api.trakt.tv/${type === 'tv' ? 'shows' : 'movies'}/${what}?limit=100`,
      { 'content-type': 'application/json', 'trakt-api-version': '2', 'trakt-api-key': key, 'user-agent': 'Tenner/1.0' }, 3))
      .map((x) => ({ type, id: (type === 'tv' ? x.show : x.movie)?.ids?.tmdb, n: x[by] || 0 })).filter((x) => Number.isInteger(x.id))));
    if (both.some((l) => l.length < 10)) throw new Error(`hardly anything ${what} came back`);
    return both.flat().sort((a, b) => b.n - a.n);
  };
  const look = (x, extra) => tmdb(`/${x.type}/${x.id}`, { language: 'en-GB', append_to_response: extra }).catch(() => null);
  const shape = (d, type) => { const { url, popularity, ...it } = toItem(d, type); return it; };

  // anticipated: what isn't out yet, twice a day. A film's date is its UK one where there is one
  let want = old?.want, wantAt = old?.wantAt;
  if (!want?.length || hoursOld({ generatedAt: wantAt }) > 12) {
    const why = { unread: 0, 'no poster': 0, 'out already': 0 }, not = (k) => { why[k]++; return null; }, asked = await list('anticipated', 'list_count');
    const now = (await pool(asked.map((x) => async () => {
      const d = await look(x, x.type === 'movie' ? 'release_dates' : 'content_ratings'); if (!d) return not('unread'); if (!d.poster_path || d.adult) return not('no poster');
      const gb = d.release_dates?.results?.find((r) => r.iso_3166_1 === REGION)?.release_dates?.filter((r) => r.type > 1).map((r) => r.release_date.slice(0, 10)).sort()[0];
      const late = x.type === 'movie' ? {} : ukLate(d);   // a show: the day it gets here, or none if only America's is known
      const date = gb || (x.type === 'movie' ? d.release_date : late.us ? '' : plus(d.first_air_date, late.dl)) || '';
      return (date && date <= today) || /^(Released|Ended|Canceled|Returning Series)$/.test(d.status) && !date ? not('out already') : { ...shape(d, x.type), date };
    }))).filter(Boolean).slice(0, 30);
    if (now.length >= 10) { want = now; wantAt = stamp; }
    else {   // a poor answer: what it does say goes first, then what's still to come from the last list, whose date stays (check-live.mjs says when that's getting old)
      const had = new Set(now.map((x) => x.type + x.id)); want = [...now, ...(old?.want || []).filter((x) => !had.has(x.type + x.id) && (!x.date || x.date > today))].slice(0, 30);
      console.log(`Trakt: only ${now.length} of ${asked.length} anticipated could be used (${Object.entries(why).map(([k, n]) => `${n} ${k}`).join(', ')}): ${asked.slice(0, 12).map((x) => `${x.type}${x.id}:${x.n}`).join(' ')}`);
    }
  }
  return { v: TRAKT_V, generatedAt: stamp, wantAt, want };
}

// ---------- A page for each title, for link previews ----------
// t/m123/index.html for every title Tenner has details for: its name, artwork and where it streams in the tags that
// Messages, WhatsApp, Slack and the rest read when a link is shared, and straight on to the title's sheet for people.
// Built from the data files just written, so it follows the hour's chart, Browse and New.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BRAND = (n) => { const s = serviceFor(n); return s ? s.label : n.replace(/ (Standard|Basic|Premium)? ?with Ads$/i, '').replace(/^Amazon Prime Video$/, 'Prime Video').replace(/^Disney Plus$/, 'Disney+').replace(/^Tubi TV$/, 'Tubi').replace(/^(ITVX) Premium$|^(Channel 4) Plus$/, '$1$2'); };
export async function buildTitlePages() {
  const read = async (n) => { try { return JSON.parse(await readFile(join(OUT, n), 'utf8')); } catch { return null; } };
  const [trending, browse, more, fresh, titles, trakt] = await Promise.all(['trending.json', 'browse.json', 'browse-more.json', 'new.json', 'titles.json', 'trakt.json'].map(read));
  if (!titles?.items || Object.keys(titles.items).length < 300) return 0;
  await rm(join(ROOT, 'site', 't'), { recursive: true, force: true });   // titles that have gone don't leave a page saying where they used to be (the site sends old links on)
  const info = new Map();   // k → { title, year, overview, art }
  const put = (k, x) => { const o = info.get(k) || {}; for (const [f, v] of Object.entries(x)) if (v && !o[f]) o[f] = v; info.set(k, o); };
  const fromChart = (it, t) => /^\d+$/.test(String(it.id)) && put(`${t[0]}${it.id}`, { title: it.title, year: it.year, overview: it.overview, art: it.backdrop || it.poster });
  for (const sv of trending?.services || []) for (const t of ['tv', 'movie']) for (const it of sv[t] || []) fromChart(it, t);
  for (const t of ['tv', 'movie']) for (const it of [...(trending?.overall?.[t] || []), ...(trending?.world?.[t] || [])]) fromChart(it, t);
  for (const it of trakt?.want || []) if (it.title) fromChart(it, it.type);
  for (const it of [...(fresh?.items || []), ...(fresh?.leaving || [])]) if (it.id) put(`${it.type === 'movie' ? 'm' : 't'}${it.id}`, { title: it.title, art: it.poster });
  for (const x of browse?.items || []) {
    const k = `${x.t[0]}${x.i}`, m = more?.items?.[k];
    put(k, { title: x.n, year: (x.d || '').slice(0, 4), overview: m?.[0], art: m?.[1] && more.img ? more.img + m[1] : x.img && browse.img ? browse.img + x.img : null });
  }
  let n = 0;
  for (const [k, x] of Object.entries(titles.items)) {
    const t = info.get(k); if (!t?.title || !/^[mt]\d+$/.test(k)) continue;
    const seen = new Set(), names = [...(x.f || []), ...(x.fr || [])].map((id) => titles.providers?.[id]?.[0]).filter(Boolean), own = names.filter((s) => !RESELLER.test(norm(s)));
    // the service itself, not also its channel on Amazon or Apple TV ("HBO Max, HBO Max Amazon Channel and Sky Go")
    const on = (own.length ? own : names).map(BRAND).filter((b) => !seen.has(b) && seen.add(b)).slice(0, 3);
    const where = on.length ? `On ${on.length > 1 ? `${on.slice(0, -1).join(', ')} and ${on.at(-1)}` : on[0]} in the UK` : (x.re?.length || x.bu?.length) ? 'To rent or buy in the UK' : 'Where to watch it in the UK';
    const kind = k[0] === 'm' ? 'Film' : 'Show', year = t.year ? ` · ${t.year}` : '';
    const ov = String(t.overview || '').replace(/\s+/g, ' ').trim(), desc = `${kind}${year} · ${where}.${ov ? ` ${ov.length > 160 ? `${ov.slice(0, 157).replace(/\s+\S*$/, '').replace(/[\s.,;:–—-]+$/, '')}…` : ov}` : ''}`;
    const url = `https://tenner.stream/t/${k}/`, art = /^https:\/\/image\.tmdb\.org\//.test(t.art || '') ? t.art : '', tall = /\/w(185|342)\//.test(art);   // tall: a poster, for a title with no wide picture. Asked for bigger (some apps won't show one under 200 wide), and shown whole, not cut to a strip
    const img = art.replace(/\/w(185|342)\//, '/w500/') || 'https://tenner.stream/og.jpg?v=2';
    const html = `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(calm(t.title))} · Tenner</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="noindex">
<link rel="icon" href="../../favicon.svg?v=2" type="image/svg+xml"><link rel="apple-touch-icon" href="../../apple-touch-icon.png?v=2">
<meta property="og:type" content="${k[0] === 'm' ? 'video.movie' : 'video.tv_show'}"><meta property="og:site_name" content="Tenner">
<meta property="og:title" content="${esc(calm(t.title))}${t.year ? ` (${esc(t.year)})` : ''}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="${tall ? 'summary' : 'summary_large_image'}">
<style>html{background:#000;color-scheme:dark}</style>
<script>location.replace('../../?t=${k}')</script>
<noscript><meta http-equiv="refresh" content="0; url=../../?t=${k}"></noscript>
</head><body></body></html>
`;
    await mkdir(join(ROOT, 'site', 't', k), { recursive: true });
    await writeFile(join(ROOT, 'site', 't', k, 'index.html'), html); n++;
  }
  console.log(`Title pages: ${n}`);
  return n;
}

// ---------- Featured: the homepage's big banner, chosen once a day ----------
// This week's most talked-about titles (TMDB) that are on Tenner's services, then the UK chart.
export async function buildFeatured(data, cat) {
  const prev = await liveCopy('featured.json'), day = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
  if (prev?.v === 3 && prev.day === day && prev.items?.length >= 12) return prev;
  const on = new Map((cat?.items || []).map((x) => [`${x.t[0]}${x.i}`, x.s])), picks = new Map();
  const pages = await Promise.all([1, 2, 3, 4].map((page) => tmdb('/trending/all/week', { page, language: 'en-GB' })));
  for (const r of pages.flatMap((p) => p.results || [])) {
    if (r.media_type !== 'movie' && r.media_type !== 'tv') continue;
    const k = `${r.media_type[0]}${r.id}`; if (on.has(k) && r.backdrop_path && r.poster_path) picks.set(k, { ...toItem(r, r.media_type), on: on.get(k) });
  }
  for (const t of ['tv', 'movie']) for (const { mv, top, ...it } of data.overall[t]) { const k = `${t[0]}${it.id}`; if (it.backdrop && !picks.has(k)) picks.set(k, it); }
  const items = [...picks.values()].slice(0, 24);
  if (items.length < 12) throw new Error(`only ${items.length} titles found`);
  return { v: 3, day, generatedAt: new Date().toISOString(), items };
}

// ---------- main ----------
async function write(name, obj) {
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, name), JSON.stringify(obj));   // compact: smaller downloads for every visitor
  console.log('wrote', join('site/data', name));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--sample')) {
    const { trending, fresh } = sample();
    await write('trending.json', trending);
    await write('new.json', fresh);
    const sd = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), sf = (i, n) => ({ id: 9000 + i, title: `Sample Film ${i + 1}`, year: Number(sd(n).slice(0, 4)),
      date: sd(n), cert: ['PG', '12A', '15', 'U'][i % 4], overview: 'Fictional sample film.', rating: null, popularity: 100 - i, poster: null, backdrop: null });
    await write('trakt.json', { v: TRAKT_V, generatedAt: new Date().toISOString(), sample: true, off: true, want: [] });
    await write('cinema.json', { v: CINEMA_V, generatedAt: new Date().toISOString(), sample: true, now: Array.from({ length: 8 }, (_, i) => sf(i, -3 * i - 1)), soon: Array.from({ length: 8 }, (_, i) => sf(i + 8, 4 * i + 2)) });
    // sample title details: a few made-up services and runtimes, so the title sheet can be tried without keys
    const sp = { 8: ['Netflix', ''], 337: ['Disney Plus', ''], 9: ['Amazon Prime Video', ''], 2: ['Apple TV', ''], 130: ['Sky Store', ''], 1899: ['HBO Max', ''] };
    const sItems = {};
    for (const sv of trending.services) for (const t of ['tv', 'movie']) for (const it of sv[t] || []) {
      const n = it.id; sItems[`${t[0]}${n}`] = { at: Date.now(), rt: t === 'movie' ? 88 + (n * 7) % 60 : 40 + (n * 3) % 25, se: t === 'tv' ? 1 + n % 4 : undefined,
        c: ['U', 'PG', '12', '15', '18'][n % 5], g: ['Drama', 'Comedy', 'Crime'].slice(0, 1 + n % 3), tl: n % 2 ? 'A fictional tagline for a sample title.' : undefined,
        f: [[8, 337, 9, 1899][n % 4]], fr: n % 5 === 0 ? [9] : [], re: [2, 130].slice(0, 1 + n % 2), bu: [2], tr: undefined,
        nx: t === 'tv' && n % 3 === 0 ? [new Date(Date.now() + (1 + n % 9) * 864e5).toISOString().slice(0, 10), 1 + n % 4, 3 + n % 6] : undefined,
        sz: t === 'tv' ? Array.from({ length: 1 + n % 4 }, (_, s) => 6 + ((n + s) % 5)) : undefined,
        ln: n % 2 ? { at: Date.now(), nf: String(80000000 + n), ap: `${t === 'movie' ? 'movie' : 'show'}/umc.cmc.sample${n}` } : undefined };
    }
    // sample trackers: a made-up week of charts (each day nudged a little), so the history and round-up can be tried
    let sh = { v: 1, hours: {}, days: {} };
    const keyOf = (it) => `${it.type === 'movie' ? 'm' : 't'}${it.id}`;
    for (let i = 7; i >= 0; i--) {
      const when = new Date(Date.now() - i * 864e5), snap = {};
      const jig = (k) => [...k].reduce((n, ch) => n + ch.charCodeAt(0), 0);
      const nudge = (list) => { const k = list.map(keyOf).map((key, j) => [key, j + (i ? ((jig(key) + i * 7) % 7) - 3 : 0)]).sort((p, q) => p[1] - q[1]).map((p) => p[0]); return i > 4 ? k.slice(0, -2) : k; };
      for (const sv of trending.services) for (const t of ['tv', 'movie']) if (sv[t]?.length) snap[`${sv.key}:${t}`] = nudge(sv[t]);
      for (const t of ['tv', 'movie']) snap[`all:${t}`] = nudge(trending.overall[t]);
      sh.days[when.toISOString().slice(0, 10)] = snap;
      if (i === 0) for (let x = 23; x >= 1; x--) sh.hours[new Date(Date.now() - x * 3600e3).toISOString().slice(0, 13)] = x > 12 ? sh.days[new Date(Date.now() - 864e5).toISOString().slice(0, 10)] : snap;
    }
    sh = addMovement(trending, sh);
    await write('trending.json', trending); await write('week.json', buildWeek(trending, sh));
    await write('titles.json', { v: 1, generatedAt: trending.generatedAt, logo: '', providers: sp, items: sItems, sample: true });
    const pItems = {};   // sample prices, for a few of the chart's films
    for (const it of trending.overall.movie.slice(0, 5)) pItems[`m${it.id}`] = { at: Date.now(), o: [['Apple TV', 'rent', 3.99 + (it.id % 3), 'HD', ''], ['Sky Store', 'rent', 4.99, 'HD', ''], ['Apple TV', 'buy', 9.99 + (it.id % 5), '4K', '']].sort((x, y) => x[2] - y[2]) };
    await write('prices.json', { generatedAt: trending.generatedAt, items: pItems, sample: true });
    const sc = sampleCatalogue();
    await write('browse.json', sc);
    await write('browse-more.json', { generatedAt: sc.generatedAt, img: '', sample: true,
      items: Object.fromEntries(sc.items.map((x) => [`${x.t[0]}${x.i}`, ['Fictional sample title. Add your TMDB key and run the workflow to see real descriptions and artwork.', '']])) });
    await buildTitlePages();
  } else if (!process.env.TMDB_TOKEN && !process.env.TMDB_API_KEY) {
    const msg = 'No TMDB_TOKEN secret found, so the site is still showing sample data. Add it under Settings > Secrets and variables > Actions.';
    console.warn(process.env.GITHUB_ACTIONS ? `::warning title=Sample data::${msg}` : msg);
  } else {
    // 1. The chart. If TMDB has a bad hour, keep the chart that's live (it says how old it is); with nothing live to
    //    fall back on, the run fails and GitHub keeps the last deployment up.
    console.log(`TMDB key type: ${tmdbShort ? 'short API key' : /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(tmdbSecret) ? 'long access token' : 'not recognised as either TMDB key'}`);
    bare = (await liveCopy('titles.json'))?.items || {};
    let built = null;
    try { built = await buildTrending(); checkTrending(built.data); }
    catch (err) { warn('Chart', `TMDB failed (${err.message}), so keeping the live chart`); built = null; }
    let gaps = [], pull = {}, flix = {};
    if (built) try { const d = await buildFlix(await liveCopy('flixpatrol.json'), (process.env.FLIXPATROL_API_KEY || '').trim(), { warn, late: END }); await write('flixpatrol.json', d); flix = flixNow(d); } catch (err) { warn('FlixPatrol', `not read (${err.message})`); }
    if (built) try { const uk = await buildUK(); await write('uk.json', uk); pull = pullOf(uk); } catch (err) { const prev = await liveCopy('uk.json'); warn('UK interest', `not read (${err.message})`); if (prev) { await write('uk.json', prev); pull = pullOf(prev); } }
    if (built) try { const f = await findGaps(built.data, pull, flix); gaps = f.gaps; fillGaps(built.data, gaps, f.carried); if (f.unplaced.length) { built.data.unplaced = f.unplaced; console.log('Popular, but nobody says where in the UK:', f.unplaced.map((x) => x.n).join(', ')); } } catch (err) { const was = await liveCopy('trending.json'); for (const k of ['gaps', 'unplaced']) if (was?.[k]) built.data[k] ||= was[k]; warn('Chart', `what TMDB hasn't placed yet couldn't be looked up (${err.message})`); }
    const live = built ? null : await liveCopy('trending.json');
    if (!built && !live) throw new Error('No chart from TMDB and no live chart to fall back on');
    const data = built ? built.data : live;

    // Netflix's own UK Top 10 for the Netflix tab (the "All" chart counts it too, see rankUK).
    if (built) {
      const nf = data.services.find((x) => x.key === 'netflix');
      let prevNf = (await liveCopy('trending.json'))?.services?.find((x) => x.key === 'netflix');
      if (prevNf?.flix) { const own = await liveCopy('netflix-status.json'); prevNf = own?.tv?.length ? { ...prevNf, tv: own.tv, movie: own.movie } : null; }   // (FlixPatrol's is on show: Netflix's own is kept beside it)
      // re-read twice a day; if last time only the (week-behind) file worked, try the page again sooner
      const fresh = prevNf?.official?.v === NETFLIX_V && hoursOld({ generatedAt: prevNf.official.fetchedAt }) < (prevNf.official.from === 'page' ? 12 : 3);
      let status;
      try {
        let off;
        if (fresh) { off = prevNf.official; Object.assign(nf, { tv: prevNf.tv, movie: prevNf.movie }); console.log('Reusing Netflix official Top 10 for', off.week); }
        else {
          const o = await buildNetflixOfficial(); if (prevNf?.official?.week > o.week) throw new Error(`only the week of ${o.week} could be read`);
          Object.assign(nf, { tv: o.tv, movie: o.movie }); off = { source: 'netflix', v: NETFLIX_V, week: o.week, from: o.from, fetchedAt: new Date().toISOString() };
          console.log('Netflix official UK Top 10, week ending', o.week);
        }
        nf.official = off; status = { ok: true, week: off.week, from: off.from, fetchedAt: off.fetchedAt };
      } catch (err) {
        // keep last week's official chart for up to ten days; otherwise TMDB's ranking stands in
        if (prevNf?.official && hoursOld({ generatedAt: prevNf.official.fetchedAt }) < 240) {
          Object.assign(nf, { tv: prevNf.tv, movie: prevNf.movie, official: prevNf.official });
        }
        warn('Netflix Top 10', `couldn't read Netflix's chart (${err.message})${nf.official ? ', keeping the last one' : ', using TMDB for now'}`);
        status = { ok: false, error: String(err.message).slice(0, 300), at: new Date().toISOString(), kept: !!nf.official, week: nf.official?.week, fetchedAt: nf.official?.fetchedAt };
      }
      if (nf.official) Object.assign(status, { tv: nf.tv, movie: nf.movie });
      await write('netflix-status.json', status);
      try { await useFlix(data, flix, built.cands); } catch (err) { warn('FlixPatrol', `its charts weren’t used (${err.message})`); }
    }
    if (built) {   // TMDB's order is the world's, so it's kept as that; then the charts take the UK's
      data.world = structuredClone(data.overall); for (const t of ['tv', 'movie']) for (const x of data.world[t] || []) { delete x.mv; delete x.top; }   // (a kept chart still has last hour's arrows)
      try { const hits = (await findHits(pull)).concat(gaps.map(({ g, type, d }) => ({ type, it: toItem(d, type), on: [g.s] }))); const picks = promoted(await readFile(join(OUT, '..', 'tenner.js'), 'utf8').catch(() => ''), new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/London' })); rankUK(data, built.cands, pull, hits, picks); console.log(`UK order: ${hits.length} of ${Object.keys(pull).length} titles the UK is looking up stream here. ${['tv', 'movie'].map((t) => data.overall[t].map((x) => x.title).join(', ')).join(' | ')}`); }
      catch (err) { warn('UK interest', `charts not put in the UK's order (${err.message})`); }
    }
    // chart movement, only when the chart is fresh (a kept chart has nothing new to compare)
    if (built) {
      try {
        const h = addMovement(data, await liveCopy('history.json'));
        await write('history.json', h);
        await write('ten.json', { generatedAt: data.generatedAt, uk: h.uk, from: h.from, days: h.days, x: h.names });
        const week = buildWeek(data, h), wasWeek = week.climbers.length ? null : await liveCopy('week.json'); await write('week.json', wasWeek?.climbers?.length && hoursOld({ generatedAt: `${h.uk}T00:00:00Z` }) < 48 ? { ...wasWeek, generatedAt: week.generatedAt } : week);
      }
      catch (err) { warn('Movement', `couldn't work out chart movement (${err.message})`); }
    }
    await write('trending.json', data);
    if (built) console.log('Matched on TMDB:', JSON.stringify(built.providers));

    // 2. The Browse catalogue, rebuilt with the chart; otherwise the live one carries on.
    let catalogue = null, newList = null;
    try {
      if (!built) throw new Error('the chart was not rebuilt this hour');
      const { cat, more } = await buildCatalogue(built.ids, gaps), wasCat = await liveCopy('browse.json');
      for (const { key, label } of SERVICES) for (const type of ['tv', 'movie']) {   // a service whose shows or films suddenly don't come back keeps the ones it had, for as long as its chart is kept
        const sv = data.services.find((x) => x.key === key); if (!(hoursOld({ generatedAt: sv?.kept?.[type] || sv?.unlisted?.[type] }) <= 336) || cat.items.filter((x) => x.t === type && x.s.includes(key)).length >= 5) continue;
        const lost = (wasCat?.items || []).filter((x) => x.t === type && x.s.includes(key)), wasMore = lost.length ? await liveCopy('browse-more.json') : null; if (!lost.length) continue;
        warn('Browse', `no ${type === 'tv' ? 'shows' : 'films'} came back for ${label}, so keeping its last ${lost.length}`);
        for (const x of lost) { const it = cat.items.find((y) => y.i === x.i && y.t === x.t); if (it) { if (!it.s.includes(key)) it.s.push(key); } else { const k = `${x.t[0]}${x.i}`; cat.items.push({ ...x, s: [key] }); if (wasMore?.items?.[k]) more.items[k] = wasMore.items[k]; } }
      }
      if (cat.items.length < 100) throw new Error(`only ${cat.items.length} titles came back`);
      await write('browse.json', cat);
      await write('browse-more.json', more);
      catalogue = cat;
      console.log(`Browse catalogue: ${cat.items.length} titles`);
    } catch (err) {
      const prev = await liveCopy('browse.json'), prevMore = await liveCopy('browse-more.json');
      warn('Browse', `catalogue not rebuilt (${err.message}), ${prev ? 'keeping the live one' : 'and there is no live one yet'}`);
      if (prev) await write('browse.json', prev);
      if (prevMore) await write('browse-more.json', prevMore);
      catalogue = prev;
    }

    // 3. New this week (Watchmode, once a day). If it fails, the live list carries on.
    try {
      const fresh = await buildNew();
      for (const it of fresh?.items || []) it.un = 1;   // not to be shown until its date's been checked, below
      await write('new.json', fresh || { generatedAt: data.generatedAt, disabled: true, items: [] });
      newList = fresh;
    } catch (err) {
      const prev = await liveCopy('new.json');
      const keep = realNew(prev), today = new Date().toISOString().slice(0, 10), still = (x) => x.date >= today;
      warn('New this week', `Watchmode step failed (${err.message})${keep ? ', keeping the live list' : ''}`);
      // after three days only what's still to come is worth keeping. Its date stays as it was, so check-live.mjs says it's old
      newList = !keep ? null : hoursOld(prev) < 72 ? prev : { ...prev, items: prev.items.filter(still), leaving: (prev.leaving || []).filter(still) };
      await write('new.json', newList || { generatedAt: data.generatedAt, error: true, items: [] });
    }

    // 2a. The homepage's banner; yesterday's carries on if it can't be made.
    let feat = null;
    try { await write('featured.json', feat = await buildFeatured(data, catalogue)); }
    catch (err) { const prev = await liveCopy('featured.json'); warn('Featured', `not rebuilt (${err.message})`); if (prev) await write('featured.json', prev); }

    // 3a. At the cinema; the live copy carries on for up to three days if TMDB has a bad moment.
    try { await write('cinema.json', await buildCinema()); }
    catch (err) {
      const prev = await liveCopy('cinema.json');
      warn('Cinema', `not rebuilt (${err.message})${prev && hoursOld(prev) < 72 ? ', keeping the live list' : ''}`);
      await write('cinema.json', prev && hoursOld(prev) < 72 ? prev : { generatedAt: prev?.generatedAt, now: [], soon: [] });
    }

    // 3a2. Trakt's most anticipated. The last list carries on for up to three days, then goes
    let trakt = null;
    {
      const prev = await liveCopy('trakt.json');
      try { trakt = await buildTrakt(prev); if (!trakt.off && trakt.want.length < 10) throw new Error(`only ${trakt.want.length} anticipated`); if (!trakt.off) console.log(`Trakt: ${trakt.want.length} anticipated`); }
      catch (err) { const keep = prev && !prev.off && hoursOld(prev) < 72; warn('Trakt', `not read (${err.message})${keep ? ', keeping the last list' : ''}`); trakt = keep ? prev : { v: TRAKT_V, generatedAt: prev?.generatedAt, want: [] }; }
      await write('trakt.json', trakt);
    }

    // 3b. Rent and buy prices for new films to buy or rent (Watchmode); the live copy carries on if it fails.
    if (built?.buyRent) {
      const prevP = await liveCopy('prices.json');
      try { const pr = await buildPrices(built.buyRent, prevP); if (pr) await write('prices.json', pr); else if (prevP) await write('prices.json', prevP); }
      catch (err) { warn('Prices', err.message); if (prevP) await write('prices.json', prevP); }
    }

    // 4. Title details (where to watch, runtime, age rating, trailer) for everything Tenner shows.
    try {
      const key = (type, id) => (typeof id === 'number' || /^\d+$/.test(String(id)) ? `${type === 'movie' ? 'm' : 't'}${id}` : null);
      const chartKeys = new Set();
      for (const sv of data.services) for (const t of ['tv', 'movie']) for (const it of sv[t] || []) { const k = key(t, it.id); if (k) chartKeys.add(k); }
      for (const t of ['tv', 'movie']) for (const it of [...(data.overall?.[t] || []), ...(data.world?.[t] || [])]) { const k = key(t, it.id); if (k) chartKeys.add(k); }
      for (const it of [...(newList?.items || []), ...(newList?.leaving || [])]) { const k = it.id && key(it.type, it.id); if (k) chartKeys.add(k); }
      const catalogueKeys = new Set([...(catalogue?.items || []).map((x) => `${x.t[0]}${x.i}`), ...trakt.want.map((x) => key(x.type, x.id))]);
      const prevTitles = await liveCopy('titles.json');
      const newKeys = new Set([...(newList?.items || []), ...(newList?.leaving || [])].map((it) => it.id && key(it.type, it.id)).filter(Boolean));
      const titles = await buildTitles(chartKeys, catalogueKeys, prevTitles, newKeys);
      if (newList) {   // Watchmode's list is America's: a show that already streams here, but not on the service it names, isn't coming to that service,
        // and nor is a season TMDB doesn't know of yet
        const home = (it) => { const x = it.id && titles.items[key(it.type, it.id)]; return new Set([...(x?.f || []), ...(x?.fr || [])].map((id) => serviceFor((titles.providers[id]?.[0] || '').replace(/ (Amazon|Apple TV) channel$/i, ''), id)?.key || 'other')); };
        const was = JSON.stringify(newList), not = [], charted = new Set(data.services.flatMap((v) => ['tv', 'movie'].flatMap((t) => (v[t] || []).map((i) => `${v.key} ${key(t, i.id)}`)))); newList.leaving = (newList.leaving || []).filter((v) => v.gb);
        // one Watchmode has no picture for: TMDB's
        await pool(newList.items.filter((it) => it.id && !it.poster).map((it) => async () => { const d = await tmdb(`/${it.type}/${it.id}`).catch(() => null); if (d?.poster_path) it.poster = `${IMG}/w342${d.poster_path}`; }));
        newList.items = newList.items.filter((it) => {
          const x = it.id && titles.items[key(it.type, it.id)], s = home(it), se = it.type === 'tv' && x?.se;
          if (it.type === 'movie' && newList.items.some((o) => o.type === 'tv' && o.service === it.service && o.title === it.title)) { not.push(`${it.title}, the film`); return false; }   // the series' second half, filed as an old film of the same name
          if ((se && it.season > se) || (s.size && !s.has(it.service))) return false;
          const d = really(it, x, s.has(it.service) || charted.has(`${it.service} ${key(it.type, it.id)}`)); if (!d) { not.push(`${it.title}${it.season ? ` ${it.season}` : ''}`); return false; }
          if (d !== it.date) { not.push(`${it.title} moved to ${d}`); it.date = d; } return true;
        }).sort((a, b) => a.date.localeCompare(b.date));
        if (not.length) console.log(`New: dates put right: ${not.join(', ')}`);
        if (JSON.stringify(newList) !== was) await write('new.json', newList);
      }
      try {   // each title's own link on each service (see buildLinks); kept from the last run if Wikidata is down
        const oldLn = Object.fromEntries(Object.entries(prevTitles?.items || {}).filter(([, x]) => x.ln).map(([k, x]) => [k, x.ln]));
        const { ln, asked, answered } = await buildLinks(titles.items, oldLn);
        for (const [k, x] of Object.entries(titles.items)) if (ln[k]) x.ln = ln[k];
        // when Wikidata last answered, and how many titles open on the service itself: the watchdog keeps an eye on both
        const checked = answered || !asked ? new Date().toISOString() : prevTitles?.links?.checked;
        titles.links = { ...(checked ? { checked } : {}), ...linkStats(titles) };
        const any = Object.values(titles.items).filter((x) => hasLinks(x.ln)).length;
        const msg = `${titles.links.direct} of ${titles.links.of} places to stream open the title itself; ${any} of ${Object.keys(titles.items).length} titles have a direct link`
          + (asked ? ` (${answered} of ${asked} lookups answered)` : '');
        console.log(process.env.GITHUB_ACTIONS ? `::notice title=Links::${msg}` : `Links: ${msg}`);
      } catch (err) { warn('Links', err.message); }
      for (const { g } of gaps) { const x = g.on && titles.items[g.k], id = x && !x.f && !x.fr && Object.entries(titles.providers).find(([, p]) => p[0] === g.on)?.[0]; if (id) x.fr = [+id]; }   // on a free channel TMDB hasn't listed yet
      await write('titles.json', titles);
      if (feat) { for (const x of feat.items) { const lg = titles.items[key(x.type, x.id)]?.lg; if (lg) x.lg = lg; else delete x.lg; } feat.lead = +leading(await readFile(join(OUT, '..', 'tenner.js'), 'utf8').catch(() => ''), new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/London' }))?.slice(1) || undefined; await write('featured.json', feat); }   // each one's logo, so Home's splash is whole before the big files arrive
      try {   // awards and weeks at No. 1, for the title pages (the last copy carries on if a source is down)
        const named = {};
        for (const x of catalogue?.items || []) named[`${x.t[0]}${x.i}`] = { title: x.n, year: +String(x.d || '').slice(0, 4) || null };
        for (const l of [...data.services, data.overall]) for (const t of ['tv', 'movie']) for (const it of l?.[t] || []) { const k = key(t, it.id); if (k) named[k] = { title: it.title, year: it.year }; }
        const own = await liveCopy('netflix-status.json'); for (const t of ['tv', 'movie']) for (const it of own?.[t] || []) { const x = named[key(t, it.id)]; if (x && it.title && norm(it.title) !== norm(x.title)) x.nm = it.title; }
        const hon = await buildHonours(titles.items, named, (await liveCopy('history.json'))?.life, await liveCopy('honours.json'));
        await write('honours.json', hon);
        console.log(`Honours: ${Object.values(hon.items).filter((x) => x.aw).length} titles with awards, ${Object.values(hon.items).filter((x) => x.n).length} with weeks at No. 1`);
      } catch (err) { const prev = await liveCopy('honours.json'); warn('Honours', err.message); if (prev) await write('honours.json', prev); }
      console.log(`Title details: ${Object.keys(titles.items).length} titles (${titles.refreshed} refreshed this run)`);
    } catch (err) {
      const prev = await liveCopy('titles.json');
      warn('Title details', `not rebuilt (${err.message})${prev ? ', keeping the live copy' : ''}`);
      if (prev) await write('titles.json', prev);
    }

    // 5. A page for each title, so a shared link shows its artwork (never a reason for the run to fail)
    try { await buildTitlePages(); } catch (err) { warn('Title pages', err.message); }

    // 6. How well each source answered, for check-live.mjs (the full catalogue adds its own)
    await write('sources.json', { ...await savedCopy('sources.json'), generatedAt: new Date().toISOString(), hourly: answers() }); sayAnswers();
  }
}
