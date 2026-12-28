// Watchlist alerts: a notification when something on your Watchlist arrives on a service, or gets a new season; and each
// morning, when a show on it has a new episode out that day, a title on it is about to leave its service, is on Freeview
// later that day, or has got cheaper to rent or buy.
// No accounts: each phone or computer that turns alerts on hands over its push address (from the browser) and the
// titles on its Watchlist, kept in Workers KV (PUSH) under a hash of that address. Every hour the Worker reads the
// site's New list; when it has changed, each subscriber with a match gets one notification, sent with the Web Push
// standard (VAPID-signed, end-to-end encrypted, RFC 8291). The signing key is a Worker secret (VAPID_JWK) made by the
// deploy workflow; the public half is worked out from it and handed to the site at /push/key.
//   GET  /push/key          { key }: the public key the browser subscribes with
//   POST /push/subscribe    { sub, watch: ['t123', 'm456', …] }: turn alerts on, or update the Watchlist
//   POST /push/unsubscribe  { endpoint }
// The hourly run works through subscribers in batches of ten.

import { ukNext } from '../../scripts/uk-day.mjs';
import { linkAlerts, unlinkAlerts, stillLinked, over, alertsFull, caller, network, sessionUser, capped } from './auth.js';

// the site's data, by its domain: Cloudflare won't let one Worker fetch another's workers.dev address in the same account
export const DATA = 'https://tenner.stream';
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const cat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };
const sha = async (s) => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
// the browsers' own push services only: nothing else can be handed to us as an address
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com|push\.services\.mozilla\.com)$/;

const vapid = (env) => { try { const j = JSON.parse(env.VAPID_JWK || ''); return j.d && j.x && j.y ? j : null; } catch { return null; } };
const publicKey = (j) => b64u(cat(new Uint8Array([4]), unb64u(j.x), unb64u(j.y)));
const ready = (env) => !!(env.PUSH && vapid(env));

export async function pushRoute(req, env, ctx, url, json, cors) {
  if (!ready(env)) return json({ error: 'Alerts aren’t set up yet' }, 503, cors);
  const j = vapid(env);
  if (url.pathname === '/push/key') return json({ key: publicKey(j) }, 200, { ...cors, 'cache-control': 'public, max-age=3600' });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405, cors);
  if (+req.headers.get('content-length') > 2e4) return json({ error: 'Bad request' }, 413, cors);
  const body = await capped(req, 2e4);
  if (url.pathname === '/push/unsubscribe') {
    if (typeof body?.endpoint === 'string') { const id = `sub:${await sha(body.endpoint)}`;
      if (!env.DB || await env.PUSH.get(id) !== null || !await over(env, `pu:${caller(req)}`, 10, 864e5)) await env.PUSH.delete(id);   // (one we don't know: only a few, as the store allows so many a day)
      if (env.DB) await unlinkAlerts(env, id); }
    return json({ ok: true }, 200, cors);
  }
  if (url.pathname === '/push/subscribe') {
    const sub = body?.sub, ep = sub?.endpoint;
    let host = ''; try { host = new URL(ep).hostname; } catch {}
    if (typeof ep !== 'string' || ep.length > 1000 || !/^https:\/\//.test(ep) || !PUSH_HOSTS.test(host) || !/^B[\w-]{86}=?$/.test(sub.keys?.p256dh) || !/^[\w-]{22}(==)?$/.test(sub.keys?.auth) || !await encrypt(sub.keys, enc.encode('x')).catch(() => null)) return json({ error: 'Not a push address' }, 400, cors);
    let watch = [...new Set((Array.isArray(body.watch) ? body.watch : []).filter((k) => /^[mt]\d{1,9}$/.test(k)))].slice(0, 500);
    if (env.DB && await over(env, `pa:${caller(req)}`, 300, 36e5)) return json({ error: 'That’s a lot of tries. Wait a while, then try again' }, 429, cors);
    if (env.DB && req.headers.get('authorization') && !await sessionUser(req, env)) return json({ error: 'Signed out' }, 401, cors);
    const id = `sub:${await sha(ep)}`, old = await env.PUSH.get(id, 'json');
    if (!old && env.DB) {   // a new device: a few a day from one connection, and only an address its push service answers to
      if (await over(env, `ps:${caller(req)}`, 20, 864e5) || await over(env, `pp:${network(req)}`, 60, 864e5)) return json({ error: 'That’s a lot of tries. Wait a while, then try again' }, 429, cors);
      const hello = await send(sub, { title: 'Alerts are on', body: 'Tenner will tell you when something on your Watchlist arrives, has a new episode or is about to leave.', url: '/#watchlist', tag: 'tenner-hello' }, env).catch(() => null);
      if (!hello?.ok) return json({ error: 'Not a push address' }, 400, cors);
    }
    const acct = await linkAlerts(req, env, id).catch(() => 'no');   // signed in: this device's alerts follow the account's Watchlist
    if (acct === 'no') return json({ error: 'Something went wrong. Try again' }, 500, cors);   // (never kept without whose it is, or it couldn't be found to delete)
    if (acct) watch = acct.watch;
    const entry = { sub: { endpoint: ep, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, watch, ...(acct ? { al: acct.al } : {}) }, same = ['sub', 'watch', 'al'].every((k) => JSON.stringify(old?.[k]) === JSON.stringify(entry[k]));
    if (!same && env.DB && await alertsFull(env, caller(req))) return json({ error: 'That’s a lot of tries. Wait a while, then try again' }, 429, cors);
    if (!same) await env.PUSH.put(id, JSON.stringify({ ...entry, seen: old?.seen || [], at: Date.now() }));
    if (env.DB && req.headers.get('authorization') && !await stillLinked(env, id)) return json({ error: 'Signed out' }, 401, cors);
    return json({ ok: true }, 200, cors);
  }
  return json({ error: 'Not found' }, 404, cors);
}

// what's been told is added to the device's entry as it is now: another run, or a Watchlist change, may have written it since
async function told(env, id, tags) {
  const keep = async () => { const v = await env.PUSH.get(id, 'json'); if (v) await env.PUSH.put(id, JSON.stringify({ ...v, seen: [...new Set([...(v.seen || []), ...tags])].slice(-300) })); if (v?.al && env.DB) await stillLinked(env, id); };
  await keep().catch(() => new Promise((r) => setTimeout(r, 1100)).then(keep));   // (one write a second to a key)
}
// Settings (signed in): an alert you've switched off, or quiet hours (UK time) when arrivals wait until they're over
const wants = (s, c) => !s.al?.off?.includes(c);
export const quietNow = (q, hour = ukNow().hour) => !!q && (q[0] > q[1] ? hour >= q[0] || hour < q[1] : hour >= q[0] && hour < q[1]);

// ---------- the hourly run ----------
export async function pushRun(env, force = false) {
  if (!ready(env)) return;
  const r = await fetch(`${DATA}/data/new.json?v=${Date.now()}`, { cf: { cacheTtl: 0 }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) return;
  const fresh = await r.json();
  if (!force && fresh.generatedAt && (await env.PUSH.get('meta:new')) === fresh.generatedAt && (await env.PUSH.get('meta:held')) !== fresh.generatedAt) return;   // nothing new since last time
  await env.PUSH.put('meta:new', fresh.generatedAt || String(Date.now()));
  await env.PUSH.delete('meta:held');   // someone's quiet hours held an alert back: this run tries again
  let cursor; const ids = [];
  do { const page = await env.PUSH.list({ prefix: 'sub:', cursor }); ids.push(...page.keys.map((k) => k.name)); cursor = page.list_complete ? null : page.cursor; } while (cursor);
  for (let i = 0; i < ids.length; i += 10) await sendBatch(env, ids.slice(i, i + 10), fresh);
}
// ---------- the morning run (once a day, from 9am UK time) ----------
// New episodes out today of the shows on each Watchlist (TMDB's next episode, looked up once a day per show and shared by
// everyone through the edge cache), and Watchlist titles leaving their service in the next three days (the site's
// Leaving soon list). Each is told once, remembered in the subscriber's seen list like the arrivals.
export const ukNow = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour };
};
// Today's look-ups, kept in KV and shared by everyone and by each hour's run (Cloudflare allows fifty requests a run, and its cache
// does nothing at this address), and the devices finished with for the day. Whoever's left is carried on with the next hour
const LAST = 20;   // the hour the day's alerts stop trying
let book = { day: '', n: {}, f: {}, done: [] };
export async function openBook(env) {
  const { day } = ukNow(), b = await env.PUSH.get('meta:book', 'json').catch(() => null), today = b?.day === day; let f = b?.f || {}; if (Object.keys(f).length > 3000) f = {};
  book = { day, n: (today && b.n) || {}, f, done: (today && b.done) || [] };
}
export const saveBook = (env) => env.PUSH.put('meta:book', JSON.stringify(book)).catch(() => {});
export async function pushMorning(env, force = false) {
  if (!ready(env) || !env.TMDB_TOKEN) return;
  const { day, hour } = ukNow();
  if (!force && (hour < 9 || (await env.PUSH.get('meta:morning')) === day)) return;
  const r = await fetch(`${DATA}/data/new.json?v=${Date.now()}`, { cf: { cacheTtl: 0 }, signal: AbortSignal.timeout(10000) }), fresh = r.ok ? await r.json().catch(() => ({})) : {};   // no answer at all: the next hour tries again
  if (!r.ok && hour < 12) return;
  if ((await env.PUSH.get('meta:drops', 'json').catch(() => null))?.day !== day) await priceDrops(env, day).catch(() => {});
  let cursor; const ids = [];
  do { const page = await env.PUSH.list({ prefix: 'sub:', cursor }); ids.push(...page.keys.map((k) => k.name)); cursor = page.list_complete ? null : page.cursor; } while (cursor);
  await env.PUSH.put('meta:trying', day);   // if nothing can be written down, nobody's told: they'd be told again every hour
  await openBook(env); const was = new Set(force ? [] : book.done), left = ids.filter((x) => !was.has(x));
  const long = [];   // whoever has a lot still to look up goes last, or one long Watchlist would use up every hour's requests
  let missed = false; for (let i = 0; i < left.length; i += 10) missed = await morningBatch(env, left.slice(i, i + 10), fresh, hour, long) || missed;
  if (long.length) missed = await morningBatch(env, long, fresh, hour) || missed;
  await saveBook(env);
  if (!missed || hour >= LAST) await env.PUSH.put('meta:morning', day);   // something that couldn't be looked up or sent is tried again each hour until the evening (nobody's told twice)
}
// Cheaper to rent or buy: the site's prices (data/prices.json: popular new films to buy or rent) against the
// day before's. A drop of a tenth or more is kept for the day's batches (meta:drops); today's prices are remembered.
async function priceDrops(env, day) {
  const r = await fetch(`${DATA}/data/prices.json?v=${Date.now()}`, { cf: { cacheTtl: 0 }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) return;
  const items = (await r.json())?.items || {}, was = (await env.PUSH.get('meta:prices', 'json')) || {}, now = {}, drops = [];
  for (const [k, x] of Object.entries(items)) {
    for (const [i, kind] of ['rent', 'buy'].entries()) {
      const best = (x.o || []).filter((o) => o[1] === kind && o[2] > 0).sort((a, b) => a[2] - b[2])[0];
      if (!best) continue;
      (now[k] ||= [0, 0])[i] = best[2];
      const before = was[k]?.[i];
      if (before && best[2] <= before * 0.9) drops.push({ k, kind, price: best[2], was: before, on: best[0] });
    }
  }
  await env.PUSH.put('meta:prices', JSON.stringify(now));
  await env.PUSH.put('meta:drops', JSON.stringify({ day, drops }));
}
// a film's name (for matching it in the TV listings), looked up once a week and shared through the edge cache
async function filmName(env, id) {
  if (book.f[id]) return book.f[id];
  const key = new Request(`https://tenner-cache/film/${id}`), hit = await caches.default.match(key);
  if (hit) return hit.text();
  const r = await fetch(`https://api.themoviedb.org/3/movie/${id}?language=en-GB`, { headers: { authorization: `Bearer ${env.TMDB_TOKEN}`, accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (r.status === 404) return (book.f[id] = ' ');   // TMDB has taken it down
  if (!r.ok) return '';
  const t = (await r.json()).title || ''; if (t) book.f[id] = t;
  await caches.default.put(key, new Response(t, { headers: { 'cache-control': 'public, max-age=604800' } }));
  return t;
}
// names folded the way Tenner TV's On TV this week list folds them (scripts/fetch-tv.mjs)
const fold = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '');
const ukTime = (t) => {
  const [h, m] = new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
};
export async function nextEpisode(env, id) {
  const { day } = ukNow(); if (book.day === day && book.n[id]) return book.n[id];
  const key = new Request(`https://tenner-cache/next3/${day}/${id}`), hit = await caches.default.match(key);
  if (hit) { const e = await hit.json(); if (book.day === day) book.n[id] = e; return e; }
  const r = await fetch(`https://api.themoviedb.org/3/tv/${id}?language=en-GB`, { headers: { authorization: `Bearer ${env.TMDB_TOKEN}`, accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) { if (r.status !== 404) return null; const none = { title: '', nx: null }; if (book.day === day) book.n[id] = none; return none; }   // TMDB has taken it down
  const d = await r.json(), { nx, us, e: n } = ukNext(d, day);   // the UK's day, not America's
  const lastSeason = n && n.season_number === Math.max(0, ...(d.seasons || []).map((x) => x.season_number));
  const ending = /Ended|Canceled/.test(d.status || '') || d.in_production === false || /\bfinal\b/i.test((d.seasons || []).find((x) => x.season_number === n?.season_number)?.name || '');
  const out = { title: d.name || '', nx: nx || null, us, fin: !!(n?.episode_type === 'finale' && lastSeason && ending) };   // fin: the very last episode
  if (book.day === day) book.n[id] = out;
  await caches.default.put(key, new Response(JSON.stringify(out), { headers: { 'cache-control': 'public, max-age=43200' } }));
  return out;
}
const ukDayOf = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
const dayName = (iso, today) => {
  const gap = Math.round((Date.parse(iso) - Date.parse(today)) / 864e5);
  return gap <= 0 ? 'today' : gap === 1 ? 'tomorrow' : `on ${new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })}`;
};
async function morningBatch(env, ids, fresh, hour, long) {
  const { day } = ukNow(), last = new Date(Date.parse(day) + 3 * 864e5).toISOString().slice(0, 10);
  const label = { netflix: 'Netflix', disney: 'Disney+', prime: 'Prime Video', hbomax: 'HBO Max', paramount: 'Paramount+', appletv: 'Apple TV', now: 'NOW', discovery: 'Discovery+', tubi: 'Tubi', free: 'Free to watch' };
  const leaving = (fresh.leaving || []).filter((x) => x.id && x.date >= day && x.date <= last);
  // On Freeview today (Tenner TV's list, rebuilt every hour), and what's got cheaper (pushMorning)
  const air = await fetch('https://tenner.stream/data/tv/onair.json', { cf: { cacheTtl: 900 }, signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const drops = await env.PUSH.get('meta:drops', 'json').then((d) => (d?.day === day ? d.drops : [])).catch(() => []);
  const money = (n) => `£${n.toFixed(2)}`; const noAir = !air && hour < 12; let missed = false;
  for (const id of ids) {
    let bad = noAir;   // something of theirs couldn't be looked up, so they're not finished with
    const s = await env.PUSH.get(id, 'json').catch(() => null); if (!s) continue;
    const want = new Set(s.watch), seen = new Set(s.seen || []); let hits = [];
    if (long && [...want].filter((k) => !book[k[0] === 't' ? 'n' : 'f'][k.slice(1)]).length > 25) { long.push(id); continue; }
    for (const x of leaving) {
      const k = `${x.type === 'movie' ? 'm' : 't'}${x.id}`, tag = `l${k}:${x.date}`;
      if (want.has(k) && !seen.has(tag)) hits.push({ tag, k, short: `${x.title} (leaving ${dayName(x.date, day)})`,
        title: `${x.title} leaves ${label[x.service] || 'its service'} ${dayName(x.date, day)}`, body: 'From your Watchlist. There’s still time to watch it.' });
    }
    const names = {};
    for (const k of [...want].filter((k) => k[0] === 't')) {
      const e = await nextEpisode(env, k.slice(1)).catch(() => null);
      if (!e) bad = true; if (e?.title) names[k] = e.title;
      if (!e?.nx || e.nx[0] !== day) continue;
      const tag = `e${k}:${e.nx[1]}:${e.nx[2]}`;
      if (!seen.has(tag)) hits.push({ tag, k, ep: 1, short: `${e.title} S${e.nx[1]} E${e.nx[2]}${e.fin ? ' (the finale)' : ''}`,
        title: e.us ? `New episode of ${e.title} in the US` : e.fin ? `The series finale of ${e.title} is out today` : `New episode of ${e.title} today`, body: e.us ? `Season ${e.nx[1]}, episode ${e.nx[2]}${e.fin ? ', the very last one,' : ''} has just been shown there. It may take longer to reach the UK.` : e.fin ? `Season ${e.nx[1]}, episode ${e.nx[2]}: the very last one.` : `Season ${e.nx[1]}, episode ${e.nx[2]} is out today.` });
    }
    if (air?.titles) {
      for (const k of [...want].filter((k) => k[0] === 'm')) if (!(names[k] = await filmName(env, k.slice(1)).catch(() => ''))) bad = true;
      const later = Date.now();
      for (const [k, name] of Object.entries(names)) {
        const x = (Object.hasOwn(air.titles, fold(name)) ? air.titles[fold(name)] : []).find((s) => s[2] === (k[0] === 'm' ? 1 : 0) && (!s[4] || s[4] === k) && s[1] > later && ukDayOf(s[1]) === day);
        const tag = `v${k}:${day}`;
        if (x && !seen.has(tag)) hits.push({ tag, k, short: `${name} (${x[0]}, ${ukTime(x[1])})`,
          title: `${name} is on ${x[0]} at ${ukTime(x[1])}`, body: 'From your Watchlist, on Freeview today.' });
      }
    }
    for (const x of drops) {
      const tag = `p${x.k}:${x.kind}:${x.price}`;
      if (!want.has(x.k) || seen.has(tag)) continue;
      const name = names[x.k] || (x.k[0] === 'm' ? await filmName(env, x.k.slice(1)).catch(() => '') : '');
      if (name.trim()) hits.push({ tag, k: x.k, short: `${name} (${money(x.price)} to ${x.kind})`,
        title: `${name} is cheaper to ${x.kind}`, body: `${money(x.price)} on ${x.on}, down from ${money(x.was)}.` });
    }
    hits = hits.filter((h) => wants(s, h.tag[0]));
    if (bad) missed = true;
    if (bad && hour < LAST) continue;   // one alert when everything's known, not several
    if (!hits.length) { if (!bad) book.done.push(id); continue; }
    const msg = hits.length === 1 ? { title: hits[0].title, body: hits[0].body, url: `/?t=${hits[0].k}` }
      : { title: `${hits.length} things from your Watchlist today`, body: hits.slice(0, 4).map((h) => h.short).join(', '), url: '/#watchlist' };
    const res = await send(s.sub, { ...msg, tag: 'tenner-morning', badge: hits.filter((h) => h.ep).length }, env).catch(() => null);
    if (res && (res.status === 404 || res.status === 410)) { await env.PUSH.delete(id).catch(() => {}); continue; }
    if (res?.ok) { await told(env, id, hits.map((h) => h.tag)).catch(() => {}); if (!bad) book.done.push(id); } else missed = true;
  }
  return missed;
}
async function sendBatch(env, ids, fresh) {
  const today = new Date().toISOString().slice(0, 10), since = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
  const label = { netflix: 'Netflix', disney: 'Disney+', prime: 'Prime Video', hbomax: 'HBO Max', paramount: 'Paramount+', appletv: 'Apple TV', now: 'NOW', discovery: 'Discovery+', tubi: 'Tubi', free: 'Free to watch' };
  const arrived = (fresh.items || []).filter((x) => x.id && !x.un && x.date <= today && x.date >= since);
  for (const id of ids) {
    const s = await env.PUSH.get(id, 'json').catch(() => null); if (!s || !wants(s, 'a')) continue;
    const want = new Set(s.watch), seen = new Set(s.seen || []);
    const tag = (x) => `${x.type[0]}${x.id}:${x.season || 0}:${x.service}`;   // told once for each service it arrives on
    const hits = arrived.filter((x) => want.has(`${x.type === 'movie' ? 'm' : 't'}${x.id}`) && !seen.has(tag(x)) && !(today < '2027-01-05' && seen.has(`${x.type[0]}${x.id}:${x.season || 0}`)));   // (how it was remembered until the end of 2026)
    if (!hits.length) continue;
    if (quietNow(s.al?.quiet)) { if (fresh.generatedAt) await env.PUSH.put('meta:held', fresh.generatedAt, { expirationTtl: 2 * 86400 }).catch(() => {}); continue; }   // quiet hours: told once they're over
    const what = (x) => `${x.title}${x.season ? ` season ${x.season}` : ''}`;
    const msg = hits.length === 1
      ? { title: `${what(hits[0])} is on ${label[hits[0].service] || 'streaming'}`, body: hits[0].season > 1 ? 'A new season from your Watchlist has landed.' : 'From your Watchlist, ready to watch now.', url: `/?t=${hits[0].type === 'movie' ? 'm' : 't'}${hits[0].id}` }
      : { title: `${hits.length} from your Watchlist are on now`, body: hits.slice(0, 4).map((x) => `${what(x)} (${label[x.service] || 'streaming'})`).join(', '), url: '/#watchlist' };
    const res = await send(s.sub, { ...msg, tag: 'tenner-watchlist' }, env).catch(() => null);
    if (res && (res.status === 404 || res.status === 410)) { await env.PUSH.delete(id).catch(() => {}); continue; }   // that browser turned alerts off
    if (res?.ok) await told(env, id, hits.map(tag)).catch(() => {});
  }
}

// ---------- Web Push: sign (VAPID, RFC 8292) and encrypt (aes128gcm, RFC 8291) ----------
async function send(sub, payload, env) {
  const j = vapid(env), aud = new URL(sub.endpoint).origin;
  const jwt = await sign({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:support@tenner.stream' }, j);
  const body = await encrypt(sub.keys, enc.encode(JSON.stringify(payload))).catch(() => null);
  if (!body) return new Response(null, { status: 410 });   // keys nothing can be locked with: never a real device
  return fetch(sub.endpoint, { method: 'POST', signal: AbortSignal.timeout(10000), body, headers: {
    TTL: '172800', Urgency: 'normal', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
    Authorization: `vapid t=${jwt}, k=${publicKey(j)}`, Topic: (payload.tag || 'tenner').slice(0, 32) } });
}
async function sign(claims, j) {
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: j.d, x: j.x, y: j.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const data = `${b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))}.${b64u(enc.encode(JSON.stringify(claims)))}`;
  return `${data}.${b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(data)))}`;
}
const hmac = async (key, data) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), data));
export async function encrypt(keys, plain) {
  const ua = unb64u(keys.p256dh), auth = unb64u(keys.auth);
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = await hmac(await hmac(auth, shared), cat(enc.encode('WebPush: info\0'), ua, as, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(plain, new Uint8Array([2]))));
  const head = new Uint8Array(21); head.set(salt); new DataView(head.buffer).setUint32(16, 4096); head[20] = 65;
  return cat(head, as, ct);
}
