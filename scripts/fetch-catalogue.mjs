#!/usr/bin/env node
// Builds site/data/all.json: everything streaming in the UK on Tenner's services, about 30,000 titles, once a day. Browse and
// search load it when they're opened; Home and the rest use the small, hourly browse.json. A title counts once five people have
// rated it on TMDB, which keeps out empty and broken entries. If anything looks wrong nothing is written and the last one stays.
// Also site/data/ratings.json: the UK age ratings of shows, which TMDB only gives one show at a time.
//
// The file is in columns, most popular first, because it's half the size that way:
//   t ids (a show's is negative)   n names   d dates as 20261225 (0: none)   r score x 10 (0: under 20 ratings)   v how many rated it
//   i posters (no slash or .jpg)   g genres, a letter each from gi   s services, a bit each from sk   c age rating, from ck (0: none known)
import { mkdir, writeFile } from 'node:fs/promises';
import { SERVICES, serviceFor, tmdb, pool, savedCopy, warn } from './fetch-data.mjs';

const OUT = new URL('../site/data/', import.meta.url), began = Date.now(), secs = () => (Date.now() - began) / 1000, today = Math.floor(Date.now() / 864e5);
const BUSY = 24, CERTS = ['U', 'PG', '12', '12A', '15', '18', 'R18'];
const old = await savedCopy('all.json'), had = (await savedCopy('ratings.json'))?.items || {};
const age = (Date.now() - Date.parse(old?.generatedAt || 0)) / 36e5;
if (age < 20 && !process.argv.includes('--now')) { console.log(`The full catalogue is ${age.toFixed(1)} hours old, so it isn't due`); process.exit(0); }

const lists = await Promise.all(['tv', 'movie'].map((t) => tmdb(`/watch/providers/${t}`, { watch_region: 'GB' })));
const ids = Object.fromEntries(SERVICES.map((s) => [s.key, new Set()]));
for (const p of lists.flatMap((l) => l.results || [])) { const s = serviceFor(p.provider_name, p.provider_id); if (s) ids[s.key].add(p.provider_id); }
const every = [...new Set(Object.values(ids).flatMap((x) => [...x]))].join('|');

const base = { watch_region: 'GB', with_watch_monetization_types: 'flatrate|free|ads', include_adult: 'false', language: 'en-GB', sort_by: 'popularity.desc', 'vote_count.gte': '5' };
const dated = { tv: 'first_air_date', movie: 'primary_release_date' };
// every page of a search. TMDB stops at 500 pages, so a longer one is cut in two by date, again and again, until each part fits
async function whole(type, q, from = '1890-01-01', to = new Date(Date.now() + 366 * 864e5).toISOString().slice(0, 10), split = false) {
  const span = split ? { [`${dated[type]}.gte`]: from, [`${dated[type]}.lte`]: to } : {}, ask = (page) => tmdb(`/discover/${type}`, { ...base, ...q, ...span, page });
  const one = await ask(1);
  if (one.total_pages > 500) {
    const a = Date.parse(from), b = Date.parse(to); if (b - a < 2 * 864e5) throw new Error(`too many ${type} titles on ${from}`);
    // most films are recent, so the cut falls nearer the end
    const mid = a + (b - a) * (split ? .5 : .9), day = (t) => new Date(t).toISOString().slice(0, 10);
    return (await Promise.all([whole(type, q, from, day(mid), true), whole(type, q, day(mid + 864e5), to, true)])).flat();
  }
  const rest = await pool(Array.from({ length: Math.max(0, one.total_pages - 1) }, (_, i) => () => ask(i + 2)), BUSY);
  return [one, ...rest].flatMap((p) => p.results || []);
}

const all = new Map();   // m123 -> what's kept
for (const [bit, s] of SERVICES.entries()) {
  const on = [...ids[s.key]].join('|'); if (!on) { warn('Catalogue', `TMDB doesn't list ${s.label}`); continue; }
  for (const type of ['tv', 'movie']) for (const r of await whole(type, { with_watch_providers: on })) {
    if (!r.poster_path || r.adult) continue;
    const k = type[0] + r.id, x = all.get(k); if (x) { x.s |= 1 << bit; continue; }
    const date = (type === 'tv' ? r.first_air_date : r.release_date) || '';
    all.set(k, { k, n: (type === 'tv' ? r.name : r.title) || '', d: +date.replace(/-/g, '') || 0, r: r.vote_count >= 20 ? Math.round(r.vote_average * 10) : 0, v: r.vote_count, p: r.popularity, i: r.poster_path, g: r.genre_ids || [], s: 1 << bit, c: '' });
  }
}
console.log(`${all.size} titles after ${secs().toFixed(0)}s`);

// nothing pornographic: TMDB files some of it under films anyone can see, but labels it
const rude = (await Promise.all(['softcore', 'erotic movie', 'pornography', 'hardcore', 'pornographic video'].map(async (w) => (await tmdb('/search/keyword', { query: w })).results?.filter((x) => x.name.toLowerCase() === w).map((x) => x.id) || []))).flat();
let cut = 0; if (rude.length) for (const type of ['tv', 'movie']) for (const r of await whole(type, { with_watch_providers: every, with_keywords: rude.join('|') })) if (all.delete(type[0] + r.id)) cut++;

// age ratings: films by asking for each rating in turn, shows one at a time (new ones first, then the oldest answers), as time allows
for (const c of CERTS) for (const r of await whole('movie', { with_watch_providers: every, certification_country: 'GB', certification: c })) { const x = all.get(`m${r.id}`); if (x) x.c = c; }
const shows = [...all.values()].filter((x) => x.k[0] === 't'), due = shows.filter((x) => !had[x.k] || today - had[x.k][1] > 60).sort((a, b) => (had[a.k]?.[1] || 0) - (had[b.k]?.[1] || 0) || b.p - a.p);
let asked = 0;
await pool(due.map((x) => async () => {
  if (secs() > 210) return;
  try { const l = (await tmdb(`/tv/${x.k.slice(1)}/content_ratings`)).results || []; had[x.k] = [l.find((r) => r.iso_3166_1 === 'GB')?.rating || '', today]; asked++; } catch { /* next time */ }
}), BUSY);
for (const x of shows) x.c = had[x.k]?.[0] || '';
for (const k of Object.keys(had)) if (!all.has(k)) delete had[k];

const l = [...all.values()].filter((x) => x.n).sort((a, b) => b.p - a.p), was = old?.t?.length || 0;
const per = SERVICES.map((s, bit) => [s.label, l.filter((x) => x.s & 1 << bit).length]);
console.log(`${l.length} titles, ${cut} left out, ${asked} of ${due.length} show ratings asked for, ${l.filter((x) => x.c).length} with an age rating, ${secs().toFixed(0)}s`, per.map((x) => x.join(' ')).join(', '));
if (l.length < 15000 || l.length < was * .7 || per.some(([, n]) => n < 100)) throw new Error(`only ${l.length} titles (${was} before)`);
const gi = [...new Set(l.flatMap((x) => x.g))].sort((a, b) => a - b), ck = ['', ...new Set(l.map((x) => x.c).filter(Boolean))], ABC = '0123456789abcdefghijklmnopqrstuvwxyz';
if (gi.length > ABC.length) throw new Error('more genres than letters');
await mkdir(OUT, { recursive: true });
await writeFile(new URL('all.json', OUT), JSON.stringify({ v: 1, generatedAt: new Date().toISOString(), gi, sk: SERVICES.map((s) => s.key), ck,
  t: l.map((x) => (x.k[0] === 't' ? -1 : 1) * x.k.slice(1)), n: l.map((x) => x.n), d: l.map((x) => x.d), r: l.map((x) => x.r), v: l.map((x) => x.v),
  i: l.map((x) => x.i.slice(1).replace(/\.jpg$/, '')), g: l.map((x) => x.g.slice(0, 4).map((g) => ABC[gi.indexOf(g)]).join('')), s: l.map((x) => x.s), c: l.map((x) => ck.indexOf(x.c)) }));
await writeFile(new URL('count.json', OUT), JSON.stringify({ n: l.length }));   // for the About page
await writeFile(new URL('ratings.json', OUT), JSON.stringify({ generatedAt: new Date().toISOString(), items: had }));
