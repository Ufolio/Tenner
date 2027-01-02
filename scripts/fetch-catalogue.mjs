#!/usr/bin/env node
// Builds site/data/all.json: everything streaming in the UK on Tenner's services, about 34,000 titles, twice a day. Browse and
// search load it when they're opened; Home and the rest use the small, hourly browse.json. A title counts once five people have
// rated it on TMDB, which keeps out empty and broken entries. If anything looks wrong nothing is written and the last one stays.
// Also site/data/picks.json: a few hundred of them, chosen afresh each day for Home and New, in the same columns; and
// site/data/ratings.json: the UK age ratings of shows, which TMDB only gives one show at a time, and what has left lately.
//
// The file is in columns, most popular first, because it's half the size that way:
//   t ids (a show's is negative)   n names   d dates as 20261225 (0: none)   r score x 10 (0: under 20 ratings)   v how many rated it
//   m minutes long (0: not known, or over 200)
//   i posters (no slash or .jpg)   g genres, a letter each from gi   s services, a bit each from sk   c age rating, from ck (0: none known)
import { mkdir, writeFile } from 'node:fs/promises';
import { buildCollections } from './collections.mjs';
import { AGE, AGES, ageOf, openOn } from './title.mjs';
import { usual } from './uk-day.mjs';
import { OCCASIONS, occasionsOn } from './occasions.mjs';
import { SERVICES, serviceFor, providersOf, tmdb, pool, savedCopy, warn, answers, sayAnswers } from './fetch-data.mjs';

const OUT = new URL('../site/data/', import.meta.url), began = Date.now(), secs = () => (Date.now() - began) / 1000, today = Math.floor(Date.now() / 864e5);
const BUSY = 24;
const old = await savedCopy('all.json'), memo = await savedCopy('ratings.json'), had = memo?.items || {}, left = memo?.left || {}, len = memo?.len || {}, films = memo?.films || {}, hours = await savedCopy('titles.json'), hourly = hours?.items || {}, picked = await savedCopy('picks.json'), arrivedBefore = await savedCopy('arrived.json');
const age = (Date.now() - Date.parse(old?.generatedAt || 0)) / 36e5;
if (age < 11 && !process.argv.includes('--now')) { console.log(`The full catalogue is ${age.toFixed(1)} hours old, so it isn't due`); process.exit(0); }

const lists = await Promise.all(['tv', 'movie'].map((t) => tmdb(`/watch/providers/${t}`, { watch_region: 'GB' })));
const ids = providersOf(lists.flatMap((l) => l.results || []), (await savedCopy('trending.json'))?.services);
const every = [...new Set(Object.values(ids).flatMap((x) => [...x]))].join('|');

const base = { watch_region: 'GB', with_watch_monetization_types: 'flatrate|free|ads', include_adult: 'false', language: 'en-GB', sort_by: 'popularity.desc', 'vote_count.gte': '5' };
const dated = { tv: 'first_air_date', movie: 'primary_release_date' };
// every page of a search. TMDB stops at 500 pages, so a longer one is cut in two by date, again and again, until each part fits
let lost = 0, again = 0, missed = 0, goes = 3;
async function whole(type, q, from = '1890-01-01', to = new Date(Date.now() + 366 * 864e5).toISOString().slice(0, 10), split = false) {
  const span = split ? { [`${dated[type]}.gte`]: from, [`${dated[type]}.lte`]: to } : {}, ask = (page, o) => tmdb(`/discover/${type}`, { ...base, ...q, ...span, ...o, page });
  const one = await ask(1);
  if (one.total_pages > 500) {
    const a = Date.parse(from), b = Date.parse(to); if (b - a < 2 * 864e5) throw new Error(`too many ${type} titles on ${from}`);
    // most films are recent, so the cut falls nearer the end
    const mid = a + (b - a) * (split ? .5 : .9), day = (t) => new Date(t).toISOString().slice(0, 10);
    return (await Promise.all([whole(type, q, from, day(mid), true), whole(type, q, day(mid + 864e5), to, true)])).flat();
  }
  // TMDB sometimes puts its list in a new order while it's being read, and titles slip between the pages (a fifth of them, on 28 December 2026). So what came
  // is held against how many it says there are, and while any are missing it's read again in another order: by date first, as those don't move
  const got = new Map(), take = (p) => { for (const r of p.results || []) got.set(r.id, r); }, short = () => one.total_results - got.size;
  take(one); (await pool(Array.from({ length: Math.max(0, one.total_pages - 1) }, (_, i) => () => ask(i + 2)), BUSY)).forEach(take);
  for (const sort_by of [`${dated[type]}.desc`, 'vote_count.desc', 'popularity.asc'].slice(0, goes)) {
    if (one.total_pages < 2 || short() <= one.total_results * .003 || secs() > 330) break; lost += short(); again++;
    (await pool(Array.from({ length: one.total_pages }, (_, i) => () => ask(i + 1, { sort_by }).catch(() => ({}))), BUSY)).forEach(take);   // (a page that doesn't come: what's here already is kept, and it's counted as missing)
  }
  missed += Math.max(0, short()); return [...got.values()];
}

const all = new Map();   // m123 -> what's kept
function put(type, r, bits) {
  const k = type[0] + r.id, x = all.get(k); if (x) { x.s |= bits; return; }
  const date = (type === 'tv' ? r.first_air_date : r.release_date) || '';
  all.set(k, { k, n: ((type === 'tv' ? r.name : r.title) || '').replace(/\s+/g, ' ').trim(), o: r.original_language, d: +date.replace(/-/g, '') || 0, r: r.vote_count >= 20 ? Math.round(r.vote_average * 10) : 0, v: r.vote_count, p: r.popularity, i: r.poster_path, g: r.genre_ids || [], s: bits, c: '', m: 0, b: (hourly[k]?.bd || r.backdrop_path || '').slice(1).replace(/\.jpg$/, '') });
}
for (const [bit, s] of SERVICES.entries()) {
  const on = [...ids[s.key]].join('|'); if (!on) { warn('Catalogue', `TMDB doesn't list ${s.label}`); continue; }
  for (const type of ['tv', 'movie']) for (const r of await whole(type, { with_watch_providers: on })) {
    if (r.poster_path && !r.adult) put(type, r, 1 << bit);
  }
}
console.log(`${all.size} titles after ${secs().toFixed(0)}s; ${again} lists read again for ${lost} that had slipped, ${missed} still missing`); if (missed > all.size * .02) throw new Error(`${missed} titles slipped between TMDB's pages`);

// the services each title was on last time, by name, so taking one out or adding one can't mix the rest up
const moved = (s) => (old.sk || []).reduce((b, k, i) => { const to = SERVICES.findIndex((x) => x.key === k); return s & 1 << i && to >= 0 ? b | 1 << to : b; }, 0);
const before = new Map((old?.t || []).map((id, i) => [(id < 0 ? 't' : 'm') + Math.abs(id), moved(old.s[i])]));
// Lists can still drop a title now and then (Dark, Coronation Street and The Good, the Bad and the Ugly were all missing on 29 December 2026). So whatever has gone from a
// service since last time, or is on one by the hourly details and not in the lists, is asked about by itself, and what its own page says stands
const onNow = (x) => [...(x.f || []), ...(x.fr || [])].reduce((b, id) => { const i = SERVICES.indexOf(serviceFor(hours.providers[id]?.[0] || '', id)); return i < 0 ? b : b | 1 << i; }, 0);
const doubt = [...new Set([...Object.keys(hourly).filter((k) => onNow(hourly[k]) & ~(all.get(k)?.s || 0)), ...[...before].filter(([k, s]) => s & ~(all.get(k)?.s || 0)).map(([k]) => k)])];
let put1 = 0, back = 0, unsaid = 0; const askTo = Math.min(330, Math.max(150, secs() + 75));   // (time of their own, however long the lists took)
// one nobody could be asked about stays as it was last time
const oldAt = new Map((old?.t || []).map((id, i) => [(id < 0 ? 't' : 'm') + Math.abs(id), i])), order = [...all.values()].map((x) => x.p).sort((a, b) => b - a);
const stay = (k) => { unsaid++; const i = oldAt.get(k), s = before.get(k), x = all.get(k); if (!s) return; if (x) { x.s |= s; return; }
  all.set(k, { k, n: old.n[i], o: old.lk?.[parseInt(old.o?.[i], 36)] || 'en', d: old.d[i], r: old.r[i], v: old.v[i], p: order[Math.min(i, order.length - 1)] || 0, i: `/${old.i[i]}.jpg`, g: [...String(old.g[i])].map((c) => old.gi[parseInt(c, 36)]), s, c: '', m: 0, b: (hourly[k]?.bd || '').slice(1).replace(/\.jpg$/, '') }); };
await pool(doubt.map((k) => async () => {
  if (secs() > askTo) return stay(k);
  const type = k[0] === 'm' ? 'movie' : 'tv', d = await tmdb(`/${type}/${k.slice(1)}`, { language: 'en-GB', append_to_response: 'watch/providers' }).catch((e) => { if (!e.said) stay(k); return null; });
  if (!d?.id || !d.poster_path || d.adult || (d.vote_count < 5 && !hourly[k])) return;
  const has = openOn(d['watch/providers']?.results?.GB || {}).flat(), bits = SERVICES.reduce((b, s, i) => has.some((p) => ids[s.key].has(p.provider_id)) ? b | 1 << i : b, 0), had = all.get(k)?.s || 0;
  if (bits & ~had) { had ? back++ : put1++; put(type, { ...d, genre_ids: (d.genres || []).map((g) => g.id) }, bits); }
}), BUSY);
// a free first episode on Prime Video of another service's show isn't being on it (see openOn), but the lists say it is
const prime = 1 << SERVICES.findIndex((v) => v.key === 'prime'), sure = (k, on) => { const x = all.get(k); if (on.length && !on.some((p) => ids.prime.has(p.provider_id))) { x.s &= ~prime; if (!x.s) all.delete(k); } };
for (const [k, x] of all) if (x.s & prime && hourly[k] && !(onNow(hourly[k]) & prime)) sure(k, [...(hourly[k].f || []), ...(hourly[k].fr || [])].map((provider_id) => ({ provider_id })));
await pool([...all].filter(([k, x]) => x.s & prime && before.size && !(before.get(k) & prime) && !hourly[k]).slice(0, 400).map(([k]) => async () => {
  const d = await tmdb(`/${k[0] === 'm' ? 'movie' : 'tv'}/${k.slice(1)}`, { append_to_response: 'watch/providers' }).catch(() => null); if (d) sure(k, openOn(d['watch/providers']?.results?.GB || {}).flat());
}), BUSY);
console.log(`${doubt.length} titles asked about one by one: ${put1} put back, ${back} on a service the lists had missed, ${unsaid} not answered`);

// nothing pornographic: TMDB files some of it under films anyone can see, but labels it
const kw = memo?.kw || {};   // kw: each word's number, in case TMDB renames it
const rude = (await Promise.all(['softcore', 'erotic movie', 'pornography', 'hardcore', 'pornographic video'].map(async (w) => { const f = (await tmdb('/search/keyword', { query: w })).results?.find((x) => x.name.toLowerCase() === w); if (f) kw[w] = f.id; else console.log(`  no keyword "${w}"${kw[w] ? ', so by its number' : ''}`); return kw[w]; }))).filter(Boolean);
if (!rude.length) throw new Error('TMDB didn’t know any of the words pornography is filed under, so the last catalogue stays');
let cut = 0; for (const type of ['tv', 'movie']) for (const r of await whole(type, { with_watch_providers: every, with_keywords: rude.join('|') })) if (all.delete(type[0] + r.id)) cut++;
goes = 1;   // there are hundreds of searches from here on, and what they find matters less, so each is read again once at most: there has to be time left for the rest

// how long each one is, by asking for every length Tonight's slider can reach. A show can come up twice: the longer one is safer
const long = (type, from, to) => pool(Array.from({ length: to - from + 1 }, (_, i) => async () => { const m = from + i; for (const r of await whole(type, { with_watch_providers: every, 'with_runtime.gte': m, 'with_runtime.lte': m })) { const x = all.get(type[0] + r.id); if (x && m > x.m) x.m = m; } }), 4);
// (a film or show already asked about by itself has its own, below: once nearly all have, this isn't needed)
const newest = +new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10).replace(/-/g, ''), untimed = [...all.values()].filter((x) => x.k[0] === 'm' && (!len[x.k] || x.d >= newest)).sort((a, b) => !!len[a.k] - !!len[b.k] || b.v - a.v);
if (untimed.length > 2500) await long('movie', 20, 200); if ([...all.keys()].filter((k) => k[0] === 't' && !had[k]?.[2]).length > 2500) await long('tv', 5, 120);
for (const x of all.values()) if (!x.m) x.m = +old?.m?.[oldAt.get(x.k)] || 0;   // (what was known last time stands)
console.log(`running times after ${secs().toFixed(0)}s`);

// age ratings: films by asking for each rating in turn, shows one at a time, with their length (new ones first, then the oldest answers), as time allows
const twice = new Set();
for (const c of AGES) for (const r of await whole('movie', { with_watch_providers: every, certification_country: 'GB', certification: c })) { const x = all.get(`m${r.id}`); if (x) { if (x.c) twice.add(x); x.c = c; } }
for (const x of all.values()) if (!x.c && x.k[0] === 'm') x.c = old?.ck?.[old.c[oldAt.get(x.k)]] || '';   // (one the searches missed keeps the rating it had)
// a film rated more than once comes up under each (the strictest stands until it's known): which one is newest is in the hourly details, or asked for, and again after 60 days
// (but nothing found under a 12 or over today is let into Family Mode by an older answer that says U or PG: Jaws was, for a day)
const young = (c) => AGES.indexOf(c) < 2, oldC = (x) => films[x.k]?.[0] || old?.ck?.[old.c[oldAt.get(x.k)]] || '', eased = (x) => x.k[0] === 'm' && young(x.c) && oldC(x) && !young(oldC(x));
for (const x of all.values()) if (eased(x)) twice.add(x);   // (12 or over last time and a U or PG now: TMDB's stricter list may just have skipped it, so it's asked about)
const behind = (x, c) => young(c) && !young(x.c), of = (x) => hourly[x.k]?.c || (today - films[x.k]?.[1] <= 60 ? films[x.k][0] : '');
let aged = 0; const unsure = [...twice].filter((x) => !of(x) || behind(x, of(x)));
await pool(unsure.map((x) => async () => {
  if (secs() > 270) return;
  try { films[x.k] = [ageOf({ id: +x.k.slice(1), release_dates: await tmdb(`/movie/${x.k.slice(1)}/release_dates`) }, 'movie') || x.c, today]; aged++; } catch { /* next time */ }
}), BUSY);
console.log(`${twice.size} films rated more than once, ${aged} of ${unsure.length} asked about`);
for (const k of Object.keys(films)) if (!all.has(k)) delete films[k]; for (const x of twice) if (films[x.k] && !behind(x, films[x.k][0])) x.c = films[x.k][0] || x.c; else if (!films[x.k] && eased(x)) x.c = oldC(x);
// (the 2: asked since a crime drama marked U or PG stopped being believed, and a whole series' length was no longer taken for one episode's, 29 December 2026)
const shows = [...all.values()].filter((x) => x.k[0] === 't'), due = shows.filter((x) => !had[x.k] || had[x.k].length < 4 || today - had[x.k][1] > 60 || (had[x.k][3] !== 2 && (/^(U|PG)$/.test(had[x.k][0]) || had[x.k][2] > 100))).sort((a, b) => (had[a.k]?.[1] || 0) - (had[b.k]?.[1] || 0) || b.p - a.p);
let asked = 0;
await pool(due.map((x) => async () => {
  if (secs() > 270) return;
  try { const d = await tmdb(`/tv/${x.k.slice(1)}`, { append_to_response: 'content_ratings,season/1' }); if (!d?.id) return; had[x.k] = [ageOf(d, 'tv'), today, usual(d) || 0, 2]; asked++; } catch { /* next time */ }
}), BUSY);
for (const x of shows) { x.c = had[x.k]?.[0] || ''; x.m = had[x.k]?.[2] || x.m; }
for (const k of Object.keys(had)) if (!all.has(k)) delete had[k];
// a film's own length: the search above also finds it by the longer cuts shown elsewhere. Asked for once, the best known first, as time allows (after the
// shows' ratings, which Family Mode goes by: for two days this took all the time there was). A film out in the last three months is asked about each time, as its length can still be put right
let timed = 0;
await pool(untimed.map((x) => async () => {
  if (secs() > 270) return;
  try { const m = (await tmdb(`/movie/${x.k.slice(1)}`)).runtime; if (m) { len[x.k] = m; timed++; } } catch { /* next time */ }
}), BUSY);
console.log(`${timed} of ${untimed.length} film lengths asked for, ${secs().toFixed(0)}s`);
for (const k of Object.keys(len)) if (all.has(k)) all.get(k).m = len[k]; else delete len[k];
for (const x of all.values()) if (hourly[x.k] && (x.k[0] === 't' || !behind(x, hourly[x.k].c))) x.c = hourly[x.k].c || '';   // what the hourly files say, so the two agree
for (const k in AGE) if (all.has(k)) all.get(k).c = AGE[k];

const l = [...all.values()].filter((x) => x.n).sort((a, b) => b.p - a.p);
const was = [...before.values()].filter(Boolean), per = SERVICES.map((s, bit) => [s.label, l.filter((x) => x.s & 1 << bit).length, was.filter((b) => b & 1 << bit).length]);
console.log(`${l.length} titles, ${cut} left out, ${asked} of ${due.length} show ratings asked for, ${l.filter((x) => x.c).length} with an age rating, ${l.filter((x) => x.m).length} with a running time, ${secs().toFixed(0)}s`, per.map(([s, n]) => `${s} ${n}`).join(', '));
// how far it has fallen since last time, counting only the services Tenner still has, so taking one out isn't a fall. From day to day it moves by one in a hundred,
// so a twelfth of it gone, or a fifth of one service, is a slip for the first three days, and the last one stays. After that it's the truth (a service that has closed or merged), and check-live.mjs says so
const fell = [...(l.length < was.length * .92 ? [['Everything', l.length, was.length]] : []), ...per.filter(([, n, w]) => n < w * .8)].map(([s, n, w]) => `${s} from ${w} to ${n}`);
if (l.length < 15000 || (age < 72 && fell.length)) throw new Error(`only ${l.length} titles. ${fell.join(', ')}`);
const gi = [...new Set(l.flatMap((x) => x.g))].sort((a, b) => a - b), ck = ['', ...new Set(l.map((x) => x.c).filter(Boolean))], ABC = '0123456789abcdefghijklmnopqrstuvwxyz';
if (gi.length > ABC.length) throw new Error('more genres than letters');
const pack = (l) => ({ generatedAt: new Date().toISOString(), gi, sk: SERVICES.map((s) => s.key), ck,
  t: l.map((x) => (x.k[0] === 't' ? -1 : 1) * x.k.slice(1)), n: l.map((x) => x.n), d: l.map((x) => x.d), r: l.map((x) => x.r), v: l.map((x) => x.v), m: l.map((x) => x.m),
  i: l.map((x) => x.i.slice(1).replace(/\.jpg$/, '')), g: l.map((x) => x.g.slice(0, 4).map((g) => ABC[gi.indexOf(g)]).join('')), s: l.map((x) => x.s), c: l.map((x) => ck.indexOf(x.c)) });
await mkdir(OUT, { recursive: true });
// the language each was made in, a letter a title: the 35 commonest here, and 0 for the rest
const said = new Map(); for (const x of l) if (x.o) said.set(x.o, (said.get(x.o) || 0) + 1);
const lk = ['', ...[...said].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, ABC.length - 1).map(([o]) => o)];
await writeFile(new URL('all.json', OUT), JSON.stringify({ ...pack(l), lk, o: l.map((x) => ABC[lk.indexOf(x.o)] || '0').join(''), pi: SERVICES.map((s) => [...ids[s.key]]) }));   // pi: TMDB's numbers for each service, so one it has just gained isn't taken for a hundred arrivals

// today's picks: 14 for each service from the best 150 that qualify, shuffled by the date, taking turns so every service has some near the front
const mix = (x) => Math.imul(+x.k.slice(1) ^ today * 7919, 2654435761) >>> 0, score = (x) => (x.r * x.v + 63 * 300) / (x.v + 300), ymd = (days) => +new Date(Date.now() - days * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
const film = (x) => x.k[0] === 'm', dull = new Set([99, 10402, 10763, 10764, 10767, 10770]), known = new Set(l.slice(0, 1200));   // dull: documentaries, concerts, news, reality, chat and TV films, which score high with few votes
// everything TMDB files under these words. unknown: whatever's named in occasions.mjs and collections.mjs that nobody knows any more, for check-live.mjs
const unknown = new Set();
const filed = async (words) => {
  const nums = (await Promise.all(words.map(async (w) => { const f = (await tmdb('/search/keyword', { query: w })).results?.find((x) => x.name.toLowerCase() === w); if (f) kw[w] = f.id; else console.log(`  no keyword "${w}"${kw[w] ? ', so by its number' : ''}`); return kw[w]; }))).filter(Boolean), out = new Set(); if (!nums.length) unknown.add(`“${words.join('” or “')}”`);
  if (nums.length) for (const type of ['tv', 'movie']) for (const r of await whole(type, { with_watch_providers: every, with_keywords: nums.join('|') })) out.add(type[0] + r.id); return out;
};
const festive = await filed(['christmas']);
const choose = (fits, xmas = false) => {
  const order = (a, b) => score(b) - score(a), best = l.filter((x) => festive.has(x.k) === xmas && fits(x) && !x.g.some((g) => dull.has(g))).sort(order), turns = SERVICES.map((_, bit) => best.filter((x) => x.s & 1 << bit).slice(0, 150).sort((a, b) => mix(a) - mix(b)).slice(0, 14)), out = new Set();
  for (let i = 0; i < 14; i++) for (const t of turns) if (t[i]) out.add(t[i]); return [...out];
};
const rows = {
  gems: choose((x) => !known.has(x) && x.r >= 73 && x.v >= 100 && x.v <= 1500 && x.d > 19900000),
  short: choose((x) => film(x) && x.m >= 60 && x.m < 90 && x.r >= 66 && x.v >= 400),
  classics: choose((x) => film(x) && x.d && x.d < 19900000 && x.r >= 73 && x.v >= 800),
  recent: l.filter((x) => x.d >= ymd(45) && x.d <= ymd(0) && !x.g.some((g) => g === 10763 || g === 10767)).slice(0, 60),
};
// Home's rows for the time of year: today's and the next two days', in case this doesn't run. --occasions prints every one, to see how they'd look
const here = Date.parse(new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' })), uk = (n) => new Date(here + n * 864e5).toISOString().slice(0, 10), show = process.argv.includes('--occasions'), on = Object.fromEntries([0, 1, 2].map((n) => [uk(n), occasionsOn(uk(n))]));
for (const o of OCCASIONS) if (show || Object.values(on).flat().some((x) => x.id === o.id)) try {
  const about = o.words && (o.id === 'christmas' ? festive : await filed(o.words));
  rows[o.id] = choose((x) => (!about || about.has(x.k)) && o.fits(x), o.id === 'christmas');
  if (show) console.log(`${o.id} (${rows[o.id].length}): ${rows[o.id].slice(0, 14).map((x) => x.n).join(' | ')}`);
} catch (e) { warn('Catalogue', `no ${o.id} row (${e.message})`); }

// what's turned up on a service since last time. Only a real arrival counts: not one that left and came back within a month (TMDB's lists
// flicker), nor an old title that has just had its fifth rating; and a service that gains hundreds at once is a slip, not news
const day = new Date().toISOString().slice(0, 10), came = before.size ? l.filter((x) => (x.s & ~(before.get(x.k) || 0)) && !(left[x.k] && today - left[x.k] < 30) && (x.v >= 30 || x.d >= ymd(60))) : [];
// (nor is a service Tenner has only just added, or that TMDB has given another number, as Amazon's HBO Max and Paramount+ were on 29 December 2026: that day's, and the first two days', when titles that had been there for years came up as new, can come out of here after 12 January. Nor one that grows by a tenth in a day)
const slip = SERVICES.map((v, bit) => !(old?.sk || []).includes(v.key) || (old.pi && [...ids[v.key]].some((id) => !old.pi[old.sk.indexOf(v.key)]?.includes(id))) || ((n) => { const had = [...before.values()].filter((b) => b & 1 << bit).length; return n > Math.min(300, Math.max(25, had * .1)); })(came.filter((x) => x.s & ~(before.get(x.k) || 0) & 1 << bit).length)), added = Object.fromEntries((picked?.added || []).filter(([, d, on]) => Date.now() - Date.parse(d) < 14 * 864e5 && d > '2026-12-27' && !(d === '2026-12-29' && /^(hbomax|paramount)$/.test(on))).map(([k, d, on]) => [k, [d, on]]));
for (const x of came.filter((x) => SERVICES.some((_, bit) => !slip[bit] && x.s & ~(before.get(x.k) || 0) & 1 << bit)).slice(0, 40)) added[x.k] ??= [day, SERVICES.filter((_, bit) => !slip[bit] && x.s & ~(before.get(x.k) || 0) & 1 << bit).map((v) => v.key)];   // and which services it's new to
for (const [k, d] of Object.entries(left)) if (today - d >= 30) delete left[k]; for (const [k, s] of before) if (s & ~(all.get(k)?.s || 0)) left[k] = today;
// all of them, not just the forty Home picks from, for the notifications (worker/src/bell.js): only what's still there today
const day0 = (d) => Date.now() - Date.parse(d) < 14 * 864e5, told = Map.groupBy((arrivedBefore?.items || []).filter((x) => day0(x.d)), (x) => x.k), bitOf = (k) => 1 << SERVICES.findIndex((v) => v.key === k), fresh = new Set(came), joined = [];
for (const x of l) {
  const on = SERVICES.filter((_, bit) => !slip[bit] && fresh.has(x) && x.s & ~(before.get(x.k) || 0) & 1 << bit).map((v) => v.key);
  for (const h of [...(told.get(x.k) || []).map((h) => ({ ...h, sure: 1 })), ...(on.length ? [{ d: day, on }] : [])]) { const still = h.on.filter((k) => x.s & bitOf(k)); if (still.length) joined.push({ k: x.k, d: h.d, ...(h.sure ? { sure: 1 } : {}), on: still, t: x.n, p: x.i ? `https://image.tmdb.org/t/p/w185${x.i}` : null }); }
}
await writeFile(new URL('arrived.json', OUT), JSON.stringify({ generatedAt: new Date().toISOString(), items: joined }));
const byKey = new Map(l.map((x) => [x.k, x])), news = Object.entries(added).filter(([k]) => byKey.has(k)), some = [...new Set([...Object.values(rows).flat(), ...news.map(([k]) => byKey.get(k))])];
await writeFile(new URL('picks.json', OUT), JSON.stringify({ ...pack(some), rows: Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, r.map((x) => x.k)])), on, added: news.map(([k, [d, on]]) => on ? [k, d, on] : [k, d]) }));
console.log(`picks: ${Object.entries(rows).map(([k, r]) => `${k} ${r.length}`).join(', ')}, ${came.length} arrived`);
await writeFile(new URL('count.json', OUT), JSON.stringify({ n: l.length, ...(fell.length ? { fell } : {}), ...(unsaid > 50 ? { unsaid, since: (await savedCopy('count.json'))?.since || new Date().toISOString() } : {}) }));   // for the About page (and check-live.mjs)
await writeFile(new URL('ratings.json', OUT), JSON.stringify({ generatedAt: new Date().toISOString(), items: had, films, left, len, kw }));

// last, so nothing here can hold up the rest: if it fails, or takes too long, yesterday's collections stay
try { await Promise.race([new Promise((_, no) => setTimeout(() => no(new Error('it took too long')), Math.max(3e4, 48e4 - secs() * 1e3))), buildCollections({ all, whole, filed, base: { with_watch_providers: every }, spare: () => secs() < 270, dir: OUT, today, unknown })]); console.log(`all done after ${secs().toFixed(0)}s`); } catch (e) { warn('Collections', `not made (${e.message}), so the last ones stay`); }
await writeFile(new URL('sources.json', OUT), JSON.stringify({ ...await savedCopy('sources.json'), catalogue: { at: new Date().toISOString(), of: answers() } })); sayAnswers();
process.exit(0);
