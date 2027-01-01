// Tenner accounts: optional. Sign in with a passkey (Face ID, Touch ID or a security key; WebAuthn, verified here) or
// with Google (an ID token from Google's own button, checked against Google's public keys). Then everything you keep
// on a device (Watchlist, progress, services, settings) is merged with what's in your account and kept in step on
// every device you sign in on. Stored in Cloudflare D1 (DB); see ../schema.sql.
//   POST /auth/passkey/start      { name? } (new account) or with a session (add a passkey) → options for the browser
//   POST /auth/passkey/finish     { id, credential } → { token, user }
//   POST /auth/login/start        → options for the browser (any passkey for this site)
//   POST /auth/login/finish       { id, credential } → { token, user }
//   POST /auth/google             { credential } → { token, user } (links Google if you're signed in already)
//   POST /auth/password/signup    { email, name, key } → { token, user }; /login { email, key }; /forgot { email } (emails a
//                                 reset link); /reset { token, key } → { token, user }. The key is what the browser
//                                 stretched from the password (PBKDF2, 310,000 rounds); only a salted hash of it is kept
//   POST /me/password { email, key } (add or change), DELETE /me/password
//   POST /auth/logout
//   POST /me/prove                { key }, { id, credential } or { google } (the current password, a passkey or Google again) → { ok }; {} asks
//                                 whether it's needed, { later: true } → { from } (see "making sure it's you"). What needs it answers 403 with `prove`
//   GET  /me                      → { user, data, passkeys, sessions }
//   PATCH /me                     { name?, hue? }
//   PUT  /me/data                 { data } → { data } (merged with what's stored, and the result for this device)
//   POST /me/photo                { image } → { user }; DELETE /me/photo (up to 150 KB, kept in D1, served at /photo/:id)
//   POST /me/share                { on } → { share_id }
//   DELETE /me/sessions/:id (sign out one other device), DELETE /me/sessions (every other device)
//   DELETE /me/passkeys/:id, DELETE /me/google, DELETE /me (the account and everything in it)
//   GET  /share/:id               a shared Watchlist: { name, picture, hue, list }
// A session is a random token kept on the device (no cookies); only a hash of it is stored here.
// An account staff have locked, suspended or banned can't be used: see staff.js (gate, held, lockedIn, barred).
import { mailButton, mailPage } from '../../scripts/mail.mjs';
import { gate, held, heldIds, lockedIn, barred, isStaff, tidy } from './staff.js';
import { ratedOf } from './rated.js';
import { BELL_ROWS, bellOld, bellRoute, bellTables, signedIn, tellAll } from './bell.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4)), (c) => c.charCodeAt(0));
const rand = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
const hashToken = async (t) => b64u(await sha(`tenner:${t}`));
const now = () => Date.now();
const SESSION_IDLE = 180 * 864e5;
// links in Tenner's emails always point at the real site, whatever address the request came from
const SITE = 'https://tenner.stream';
// …or at the beta, for somebody using that: the same accounts, with the next version's pages. Only ever these two
export const BETA = 'https://beta.tenner.stream';
// nobody makes a new account at the beta: it's for people who already have one (the owner's rule)
const NOBODY_NEW = 'The beta is only open to people who already have a Tenner account';
const placeOf = (origin) => origin === BETA ? BETA : SITE;
// what a browser sends is read through these two: if it can't be read, that's a 400, and never a mistake of ours (500)
class Bad extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
const given = async (f) => { try { return await f(); } catch (e) { throw e instanceof Bad || (e.constructor === Error && e.message !== 'CBOR') ? e : new Bad('That didn’t arrive as it should. Try again'); } };
const str = (v, n = 4000) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '');
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// the site's own name for passkeys: tenner.stream (also for www. and beta.), or whichever allowed address it's opened on
function rpFor(origin) {
  const host = new URL(origin).hostname;
  return /^(www|beta)\.tenner\.stream$/.test(host) ? 'tenner.stream' : host;   // (a passkey made on one works on the others)
}

// ---------- a small CBOR reader (enough for WebAuthn) ----------
function cbor(buf, at = 0) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const read = (depth = 0) => {
    if (depth > 16 || at >= buf.length) throw new Error('CBOR');
    const ib = buf[at++], mt = ib >> 5, ai = ib & 31;
    let len = ai;
    if (ai === 24) { if (at >= buf.length) throw new Error('CBOR'); len = buf[at++]; }
    else if (ai === 25) { if (at + 2 > buf.length) throw new Error('CBOR'); len = dv.getUint16(at); at += 2; }
    else if (ai === 26) { if (at + 4 > buf.length) throw new Error('CBOR'); len = dv.getUint32(at); at += 4; }
    else if (ai === 27) { if (at + 8 > buf.length) throw new Error('CBOR'); len = Number(dv.getBigUint64(at)); at += 8; }
    else if (ai > 27) throw new Error('CBOR');
    // a declared length can never exceed the bytes that are left (a map needs two items per entry)
    if ((mt === 2 || mt === 3 || mt === 4 || mt === 5) && (mt === 5 ? len * 2 : len) > buf.length - at) throw new Error('CBOR');
    if (mt === 0) return len;
    if (mt === 1) return -1 - len;
    if (mt === 2) { const v = buf.slice(at, at + len); at += len; return v; }
    if (mt === 3) { const v = dec.decode(buf.slice(at, at + len)); at += len; return v; }
    if (mt === 4) { const a = []; for (let i = 0; i < len; i++) a.push(read(depth + 1)); return a; }
    if (mt === 5) { const m = new Map(); for (let i = 0; i < len; i++) { const k = read(depth + 1); m.set(k, read(depth + 1)); } return m; }
    if (mt === 7) return ai === 20 ? false : ai === 21 ? true : null;
    throw new Error('CBOR');
  };
  const value = read();
  return { value, end: at };
}
function parseAuthData(ad) {
  const flags = ad[32], counter = new DataView(ad.buffer, ad.byteOffset + 33, 4).getUint32(0);
  const out = { rpIdHash: ad.slice(0, 32), up: !!(flags & 1), uv: !!(flags & 4), counter };
  if (flags & 64) {
    const len = (ad[53] << 8) | ad[54];
    out.credId = ad.slice(55, 55 + len);
    out.cose = cbor(ad, 55 + len).value;
  }
  return out;
}
// a COSE public key → a JWK WebCrypto can use (ES256 on Apple devices and most keys; RS256 on some Windows ones)
function coseToJwk(m) {
  const alg = m.get(3);
  if (m.get(1) === 2 && alg === -7 && m.get(-1) === 1) return { alg, jwk: { kty: 'EC', crv: 'P-256', x: b64u(m.get(-2)), y: b64u(m.get(-3)) } };
  if (m.get(1) === 3 && alg === -257) return { alg, jwk: { kty: 'RSA', n: b64u(m.get(-1)), e: b64u(m.get(-2)), alg: 'RS256' } };
  throw new Error('That kind of passkey isn’t supported');
}
// WebAuthn's ECDSA signatures are DER; WebCrypto wants the two numbers side by side
function derToRaw(der) {
  let i = 2; const part = () => { i++; let len = der[i++]; let v = der.slice(i, i + len); i += len; while (v.length > 32 && v[0] === 0) v = v.slice(1); const out = new Uint8Array(32); out.set(v, 32 - v.length); return out; };
  const r = part(), s = part(); const out = new Uint8Array(64); out.set(r); out.set(s, 32); return out;
}
const keyOf = (alg, jwk) => crypto.subtle.importKey('jwk', jwk, alg === -7 ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
async function verifySig(alg, jwk, data, sig) {
  const key = await keyOf(alg, jwk);
  return alg === -7 ? crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, derToRaw(sig), data) : crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, data);
}
async function checkClient(cdjB64, type, challenge, origin) {
  const cd = JSON.parse(dec.decode(unb64u(cdjB64)));
  if (cd.type !== type) throw new Error('Wrong kind of answer');
  if (cd.challenge !== challenge) throw new Error('That took too long. Try again');
  if (cd.origin !== origin) throw new Error('Wrong site');
  return sha(unb64u(cdjB64));
}

// ---------- sessions ----------
const bearer = (req) => (req.headers.get('authorization') || '').replace(/^Bearer ?/, '');
async function sessionUser(req, env) {
  const t = bearer(req);
  if (!t || t.length < 20) return null;
  const h = await hashToken(t);
  const row = await env.DB.prepare('SELECT s.user_id, s.seen, s.created AS since, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').bind(h).first();
  if (!row || await held(env, row.user_id)) return null;
  if (now() - row.seen > SESSION_IDLE) { await dropAlerts(env, row.user_id, '', h); await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(h).run(); return null; }   // unused for six months: signed out
  if (now() - row.seen > 864e5) await env.DB.prepare('UPDATE sessions SET seen = ? WHERE token = ?').bind(now(), h).run();
  return { ...row, token: h };
}
async function newSession(env, userId, req, hash = '') {
  await gate(env, userId);   // every way in comes through here
  const t = rand(32), ua = req.headers.get('user-agent') || '';
  const label = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : 'Browser';
  // (asked again as it's written: the account may have been deleted, suspended or banned, or its password changed, a moment ago)
  if (!(await env.DB.prepare("INSERT INTO sessions (token, user_id, label, created, seen) SELECT ?1, id, ?2, ?3, ?3 FROM users WHERE id = ?4 AND NOT EXISTS (SELECT 1 FROM holds WHERE user_id = ?4 AND kind != 'lock' AND (until IS NULL OR until > ?3)) AND (?5 = '' OR EXISTS (SELECT 1 FROM passwords WHERE user_id = ?4 AND hash = ?5))").bind(await hashToken(t), label, now(), userId, hash).run()).meta.changes) { await gate(env, userId); throw hash ? new Bad('That email and password don’t match', 401) : new Error('That account has been deleted'); }
  await signedIn(env, userId, await hashToken(t), label).catch((e) => console.log('signedIn', e.message));   // said on your other devices
  return t;
}
// a colour for a new account's initials: one of the seven the account page offers (HUES in account.js)
const START_HUES = [210, 265, 330, 5, 30, 145, 175];
const startHue = () => START_HUES[Math.floor(Math.random() * START_HUES.length)];
const publicUser = (u) => { if (!u) throw new Bad('That account has been deleted', 404); return { name: u.name, picture: u.picture || null, hue: u.hue, google: !!u.google_sub, email: u.email || null, share_id: u.share_id || null, created: u.created }; };

// ---------- merging what a device has with what the account has ----------
// watchlist: [{ k, type, title, year, poster, at }], removed: { k: when }, progress: { k: [s, e] | null }, pat: { k: when },
// services: [..] with sat (when), settings: {..} with pt ({ setting: when }) and pfat (when any last changed), stars: { k: [on (1 or 0), when] } (titles you've starred in
// a title's sheet, for recommendations; a 0 is an unstar, kept a while so other devices hear of it), swipes: { k: [1 or 0, when] }
// (Discover's right and left swipes, for For You).
// The newest change wins, item by item.
const putOn = (x) => +x?.on || +x?.at || 0;   // when a title was really put on the list: `at` also goes up when it's only been moved, and that mustn't undo a removal
export function merge(a = {}, b = {}) {
  const removed = { ...(a.removed || {}) };
  for (const [k, t] of Object.entries(b.removed || {})) if (!(removed[k] >= t)) removed[k] = t;
  const byK = new Map();
  for (const x of [...(a.watchlist || []), ...(b.watchlist || [])]) if (x?.k) { const y = byK.get(x.k), n = !y || (x.at || 0) > (y.at || 0) ? x : y, on = Math.max(putOn(x), putOn(y)); byK.set(x.k, { ...n, on: on < n.at ? on : undefined }); }
  const watchlist = [...byK.values()].filter((x) => !(removed[x.k] >= putOn(x))).sort((x, y) => (y.at || 0) - (x.at || 0)).slice(0, 600);   // (a list holds 500: two devices each filling it at once lose nothing)
  const cut = now() - 200 * 864e5; for (const k of Object.keys(removed)) if (removed[k] < cut) delete removed[k];
  const progress = {}, pat = {};
  for (const k of new Set([...Object.keys(a.progress || {}), ...Object.keys(b.progress || {}), ...Object.keys(a.pat || {}), ...Object.keys(b.pat || {})])) {
    const ta = a.pat?.[k] || 0, tb = b.pat?.[k] || 0, pick = tb > ta ? b : ta > tb ? a : null;
    let v = pick ? pick.progress?.[k] ?? null : (() => { const x = a.progress?.[k], y = b.progress?.[k]; if (!x) return y || null; if (!y) return x; return (y[0] > x[0] || (y[0] === x[0] && y[1] > x[1])) ? y : x; })();
    if (Array.isArray(v) && v.length === 2) progress[k] = v.map((n) => Math.max(0, Math.min(999, n | 0)));
    pat[k] = Math.max(ta, tb);
  }
  // the Sunday email's own time (dat): turned off from the email, it stays off until it's turned back on in Settings, whatever else a device saves
  const newer = (f, t) => ((b[t] || 0) > (a[t] || 0) ? b[f] : a[f] ?? b[f]);
  const stars = { ...(a.stars || {}) };
  for (const [k, v] of Object.entries(b.stars || {})) if (!stars[k] || v[1] > stars[k][1]) stars[k] = v;
  for (const k of Object.keys(stars)) if (!stars[k][0] && stars[k][1] < cut) delete stars[k];
  const rates = { ...(a.rates || {}) };   // your ratings: { k: [1 to 5, or 0 for taken off, when] }
  for (const [k, v] of Object.entries(b.rates || {})) if (!rates[k] || v[1] > rates[k][1]) rates[k] = v;
  for (const k of Object.keys(rates)) if (!rates[k][0] && rates[k][1] < cut) delete rates[k];
  // Discover's swipes: { k: [1 right or 0 left, when] }, the newest wins; the 1,500 most recent are kept
  const sw = { ...(a.swipes || {}) };
  for (const [k, v] of Object.entries(b.swipes || {})) if (!sw[k] || v[1] > sw[k][1]) sw[k] = v;
  const swipes = Object.fromEntries(Object.entries(sw).sort((x, y) => y[1][1] - x[1][1]).slice(0, 1500));
  // each setting has its own time (pt), so changing one here can't undo another changed elsewhere. Without them (an older page), they all go by pfat
  const settings = {}, pt = {}, whenSet = (d, k) => d.pt?.[k] || (d.pt && Object.keys(d.pt).length ? 0 : d.pfat || 0), da = a.dat || 0, db = b.dat || 0;
  for (const k of new Set([...Object.keys(a.settings || {}), ...Object.keys(b.settings || {})])) {
    const ta = whenSet(a, k), tb = whenSet(b, k), has = (d) => d.settings?.[k] !== undefined;
    settings[k] = has(b) && (!has(a) || tb > ta) ? b.settings[k] : a.settings[k]; if (Math.max(ta, tb)) pt[k] = Math.max(ta, tb);
  }
  // lists kept in one setting: what this device added and took off since it last heard from us, not its whole list
  for (const [k, max] of [['less', 22], ['weekly', 9]]) if (typeof b.base?.[k] === 'string' && typeof a.settings?.[k] === 'string') { const [A, B, W] = [a.settings[k], b.settings?.[k] || '', b.base[k]].map((x) => x.split(',').filter(Boolean)); settings[k] = [...A.filter((x) => B.includes(x) || !W.includes(x)), ...B.filter((x) => !W.includes(x) && !A.includes(x))].slice(-max).join(); }
  if (da !== db) settings.digest = !!(da > db ? a : b).settings?.digest;
  return { v: 1, watchlist, removed, progress, pat, stars, rates, swipes, services: (!a.sat && !a.services?.length ? b.services : newer('services', 'sat')) || [], sat: Math.max(a.sat || 0, b.sat || 0), settings, pt, pfat: Math.max(a.pfat || 0, b.pfat || 0), dat: Math.max(da, db),
    seen: mergeMarks(a.seen, b.seen, 3000), hidden: mergeMarks(a.hidden, b.hidden, 1000), notes: mergeMarks(a.notes, b.notes, 1000) };
}
// what you've watched, what you're not interested in and your notes: { k: [on or note, when, title, year, poster] },
// the newest change wins title by title; removals are forgotten after 200 days (longer than a device stays signed in, 180, so an old one never brings them back)
function mergeMarks(a = {}, b = {}, max = 1000) {
  const out = { ...(a || {}) }, cut = now() - 200 * 864e5;
  for (const [k, v] of Object.entries(b || {})) if (!out[k] || v[1] > out[k][1]) out[k] = v;
  for (const k of Object.keys(out)) if (!out[k][0] && out[k][1] < cut) delete out[k];
  return Object.fromEntries(Object.entries(out).sort((x, y) => !!y[1][0] - !!x[1][0] || y[1][1] - x[1][1]).slice(0, max));
}
// a device whose clock is wrong can't date a change in the future: nothing later could ever undo it
const at = (t) => Math.max(0, Math.min(+t || 0, now()));
const newest = (when) => (x, y) => when(y) - when(x);
function cleanMarks(o, note, max = 1200) {
  const str = (s, n) => (typeof s === 'string' ? s.slice(0, n) : '');
  return Object.fromEntries(Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {})
    .filter(([k, v]) => /^[mt]\d{1,9}$/.test(k) && Array.isArray(v) && +v[1]).sort(newest((x) => +x[1][1])).slice(0, max)
    .map(([k, v]) => [k, [note ? str(v[0], 280).trim() || 0 : v[0] ? 1 : 0, at(v[1]), str(v[2], 200), str(String(v[3] ?? ''), 4) || null,
      /^https:\/\/image\.tmdb\.org\//.test(v[4] || '') ? v[4].slice(0, 200) : null]]));
}
// keep what a device sends to the shape and size we expect
function clean(d) {
  const str = (s, n) => (typeof s === 'string' ? s.slice(0, n) : null);
  const back = new Map((Array.isArray(d?.watchlist) ? d.watchlist : []).map((x) => [x?.k, putOn(x)]));   // put back after it was removed
  const onOf = (x) => { const o = putOn(x), w = +d.seen?.[x.k]?.[1] || 0, on = w > o ? Math.min(at(o), at(w) - 1) : at(o); return on < at(x.at) ? { on } : {}; };   // (watched after it was put on: still after, once a fast clock's times are cut back to now)
  // (altv: Tenner TV's alerts, which has gone; pages opened before that still send it)
  // (again: when Start Again was pressed. Just before now at the latest, so skips made since, dated now, still count)
  return {
    watchlist: (Array.isArray(d?.watchlist) ? d.watchlist : []).filter((x) => /^[mt]\d{1,9}$/.test(x?.k)).sort(newest((x) => +x.at || 0)).slice(0, 600)
      .map((x) => ({ k: String(x.k), type: x.type === 'movie' ? 'movie' : 'tv', title: str(x.title, 200) || '', year: str(String(x.year ?? ''), 4) || null, poster: /^https:\/\/image\.tmdb\.org\//.test(x.poster || '') ? x.poster.slice(0, 200) : null, at: at(x.at), ...onOf(x) })),
    removed: Object.fromEntries(Object.entries(d?.removed || {}).filter(([k, t]) => /^[mt]\d{1,9}$/.test(k) && +t && !(back.get(k) > +t)).sort(newest((x) => +x[1])).slice(0, 3000).map(([k, t]) => [k, at(t)])),
    progress: Object.fromEntries(Object.entries(d?.progress || {}).filter(([k]) => /^t\d{1,9}$/.test(k)).sort(newest((x) => +d.pat?.[x[0]] || 0)).slice(0, 1500).map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, 2).map((n) => n | 0) : null])),
    pat: Object.fromEntries(Object.entries(d?.pat || {}).filter(([k, t]) => /^t\d{1,9}$/.test(k) && +t).sort(newest((x) => +x[1])).slice(0, 1500).map(([k, t]) => [k, at(t)])),
    stars: Object.fromEntries(Object.entries(d?.stars && typeof d.stars === 'object' ? d.stars : {})
      .filter(([k, v]) => /^[mt]\d{1,9}$/.test(k) && Array.isArray(v) && +v[1]).sort(newest((x) => +x[1][1])).slice(0, 2000).map(([k, v]) => [k, [v[0] ? 1 : 0, at(v[1])]])),
    rates: Object.fromEntries(Object.entries(d?.rates && typeof d.rates === 'object' ? d.rates : {})
      .filter(([k, v]) => /^[mt]\d{1,9}$/.test(k) && Array.isArray(v) && +v[1]).sort(newest((x) => +x[1][1])).slice(0, 3200).map(([k, v]) => [k, [Math.max(0, Math.min(5, Math.round(+v[0]) || 0)), at(v[1])]])),
    swipes: Object.fromEntries(Object.entries(d?.swipes && typeof d.swipes === 'object' ? d.swipes : {})
      .filter(([k, v]) => /^[mt]\d{1,9}$/.test(k) && Array.isArray(v) && +v[1]).sort(newest((x) => +x[1][1])).slice(0, 2000).map(([k, v]) => [k, [v[0] ? 1 : 0, at(v[1])]])),
    services: (Array.isArray(d?.services) ? d.services : []).filter((k) => /^[a-z+]{2,20}$/.test(k)).slice(0, 20), sat: at(d?.sat),
    settings: Object.fromEntries(Object.entries(d?.settings && typeof d.settings === 'object' ? d.settings : {}).filter(([k, v]) => /^[a-z0-9]{1,20}$/i.test(k) && k !== 'altv' && ['string', 'boolean', 'number'].includes(typeof v)).slice(0, 40).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 200) : k === 'again' ? Math.min(+v, now() - 1) : v])), pfat: at(d?.pfat), dat: at(d?.dat),
    pt: Object.fromEntries(Object.entries(d?.pt && typeof d.pt === 'object' ? d.pt : {}).filter(([k, t]) => /^[a-z0-9]{1,20}$/i.test(k) && k !== 'altv' && +t).slice(0, 40).map(([k, t]) => [k, at(t)])),
    ...(d?.base && typeof d.base === 'object' ? { base: { less: str(d.base.less, 200), weekly: str(d.base.weekly, 200) } } : {}),
    seen: cleanMarks(d?.seen, false, 3200), hidden: cleanMarks(d?.hidden), notes: cleanMarks(d?.notes, true),
  };
}

// ---------- Google: check the ID token Google's button gave the page ----------
// Google hands the page a signed ID token; it's checked against Google's published keys (cached for an hour)
async function jwks(url) {
  const cache = caches.default, key = new Request(`https://tenner-cache/jwks/${encodeURIComponent(url)}`);
  let r = await cache.match(key);
  if (!r) { r = await fetch(url, { signal: AbortSignal.timeout(10000) }).catch(() => null); if (!r?.ok) throw new Bad('Google sign-in couldn’t be checked. Try again', 502); r = new Response(await r.text(), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } }); await cache.put(key, r.clone()); }
  return (await r.json()).keys || [];
}
async function verifyIdToken(token, { keys, iss, aud, who }) {
  const [h, p, s] = str(token).split('.');
  if (!s) throw new Error(`Not a ${who} sign-in`);
  const head = JSON.parse(dec.decode(unb64u(h))), claims = JSON.parse(dec.decode(unb64u(p)));
  const jwk = (await jwks(keys)).find((k) => k.kid === head.kid);
  if (!jwk || head.alg !== 'RS256') throw new Error(`${who} sign-in couldn’t be checked`);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(s), enc.encode(`${h}.${p}`))) throw new Error(`${who} sign-in couldn’t be checked`);
  if (!iss.includes(claims.iss) || claims.aud !== aud) throw new Error(`${who} sign-in couldn’t be checked`);
  if (claims.exp * 1000 < now()) throw new Error(`${who} sign-in has expired. Try again`);
  return claims;
}
const verifyGoogle = (token, env) => given(() => verifyIdToken(token, { keys: 'https://www.googleapis.com/oauth2/v3/certs', iss: ['accounts.google.com', 'https://accounts.google.com'], aud: env.GOOGLE_CLIENT_ID, who: 'Google' }));

// ---------- limits: how many times one connection, or one email address, can try something ----------
// Counted in one step, so asking many times at once doesn't slip past. A connection's address is only ever kept
// scrambled, with the date mixed in, and forgotten after a day.
const once = (q) => { let made = false; return async (env) => { if (!made) { await env.DB.prepare(q).run(); made = true; } }; };
const triesTable = once('CREATE TABLE IF NOT EXISTS tries (id TEXT PRIMARY KEY, n INTEGER NOT NULL, at INTEGER NOT NULL)');
export async function over(env, id, max, ms) {
  await triesTable(env);
  const k = b64u(await sha(`tries|${new Date().toISOString().slice(0, 10)}|${id}`)).slice(0, 22), t = now();
  const row = await env.DB.prepare(`INSERT INTO tries (id, n, at) VALUES (?1, 1, ?2) ON CONFLICT(id) DO UPDATE SET
    n = CASE WHEN at < ?3 THEN 1 ELSE n + 1 END, at = CASE WHEN at < ?3 THEN ?2 ELSE at END WHERE n <= ?4 OR at < ?3 RETURNING n`).bind(k, t, t - ms, max).first();
  return !row || row.n > max;   // (already over: nothing's written, so nothing comes back)
}
// What each plan allows, in two settings (Cloudflare, tenner-api, Settings, Variables): PAID is yes once Cloudflare's paid plan is on, and MAIL_DAY is how many
// emails a day the mail service allows, when that's more than its free plan's 100
export const roomy = (env) => /^(1|yes|true|on)$/i.test(String(env.PAID || '').trim());
export const mailDay = (env) => Math.max(100, Math.floor(+env.MAIL_DAY) || 0);
// changes to the alerts store: the free plan takes 1,000 a day, so some are always left for the hourly jobs
// (and no one connection takes the lot, however many accounts it's signed in to)
export const alertsFull = async (env, who, conn) => await over(env, `kw:${who}`, 150, DAY) || (conn && conn !== who && await over(env, `kw:${conn}`, 150, DAY)) || await over(env, 'kw', roomy(env) ? 1e5 : 600, DAY);
const clearTries = async (env, id) => env.DB.prepare('DELETE FROM tries WHERE id = ?').bind(b64u(await sha(`tries|${new Date().toISOString().slice(0, 10)}|${id}`)).slice(0, 22)).run();
// whose connection it is: one address, or for IPv6 the block a home or phone is given
export const caller = (req) => { const ip = req.headers.get('cf-connecting-ip') || ''; return ip.includes(':') ? block(ip, 4) : ip; };
function block(ip, n) { const [a, b] = ip.split('::').map((x) => (x ? x.split(':') : [])); return (b ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b] : a).slice(0, n).join(':'); }
// an IPv6 network can hold thousands of those blocks, so whole networks are counted too, more loosely
export const network = (req) => { const ip = req.headers.get('cf-connecting-ip') || ''; return ip.includes(':') ? `${block(ip, 3)}::` : ip; };
// passwords: a few tries at one account from one connection, then a quarter of an hour's wait; and only so many at any accounts.
// When others are trying an account, a connection that has hardly tried it still gets a turn, so it's hard for anyone to lock you out (a crowd of connections still can for a while: a password reset gets you in)
// The count is kept under the password's own salt, so a reset, which changes it, starts every connection afresh
async function tooMany(env, req, email, salt) {
  const c = caller(req), at = salt || email;
  if (await over(env, `lc:${c}`, 60, 36e5) || await over(env, `ln:${network(req)}`, 300, 36e5) || await over(env, `li:${at}|${c}`, 8, 9e5)) return true;
  return await over(env, `li:${at}`, 60, 9e5) && (await over(env, `lt:${at}|${c}`, 2, 9e5) || await over(env, `lx:${at}`, 300, 9e5));
}
// what's run out and will never be used: hourly, with the alerts
export async function sweep(env, ctx) {
  if (!env.DB) return; await verifiedIndex(env);
  await triesTable(env); await notesTable(env); await goneTable(env); await alertsTable(env); await bellTables(env);
  const t = now(), old = [['notes', 'expires', t], ['gone', 'at', t - SESSION_IDLE], ['tries', 'at', t - 864e5], ['challenges', 'expires', t], ['resets', 'expires', t], ['verifies', 'expires', t], ['sessions', 'seen', t - SESSION_IDLE]];
  // a device signed out for being unused stops getting alerts too
  for (const s of (await env.DB.prepare('SELECT DISTINCT s.user_id, s.token FROM sessions s JOIN pushses p ON p.token = s.token WHERE s.seen < ? LIMIT 50').bind(t - SESSION_IDLE).all()).results) await dropAlerts(env, s.user_id, '', s.token);
  // a device signed out while the alerts store wasn't answering: it goes now
  if (env.PUSH) for (const { sub_key } of (await env.DB.prepare('SELECT p.sub_key FROM pushses p WHERE NOT EXISTS (SELECT 1 FROM sessions s WHERE s.token = p.token) LIMIT 20').all()).results) await env.PUSH.delete(sub_key).then(() => unlinkAlerts(env, sub_key)).catch(() => {});
  await env.DB.batch([...old.map(([table, col, before]) => env.DB.prepare(`DELETE FROM ${table} WHERE ${col} < ?`).bind(before)), ...bellOld(env, t)]);
  await tidy(env);   // the staff page's own (staff.js)
  // a sign-up nobody ever confirmed, and so nobody could ever use, goes after a month: the address may be somebody else's
  if (!env.RESEND_API_KEY) return;
  const off = await heldIds(env), { results = [] } = await env.DB.prepare(`SELECT u.id FROM users u JOIN passwords p ON p.user_id = u.id WHERE u.created < ? AND p.created < ? AND u.google_sub IS NULL
    ${['verified', 'verifies', 'resets', 'challenges', 'sessions', 'passkeys', 'userdata'].map((x) => `AND NOT EXISTS (SELECT 1 FROM ${x} WHERE user_id = u.id)`).join(' ')} LIMIT 20`).bind(t - 30 * 864e5, t - 30 * 864e5).all();
  for (const { id } of results) if (!off.has(id)) await eraseUser(env, ctx, id);
}
export async function capped(req, max) {   // what was sent, never more than max of it: a request needn't say its size
  const r = req.body?.getReader(), l = []; let n = 0; if (!r) return {};
  for (;;) { const { done, value } = await r.read(); if (done) break; if ((n += value.length) > max) { await r.cancel(); return {}; } l.push(value); }
  try { return JSON.parse(await new Blob(l).text()); } catch { return {}; }
}
const DAY = 864e5, SLOW = 'That’s a lot of tries. Wait a while, then try again';

// ---------- the routes ----------
export async function authRoute(req, env, ctx, url, json, cors, origin) {
  if (!env.DB) return json({ error: 'Accounts aren’t set up yet' }, 503, cors);
  const p = url.pathname, m = req.method;
  if (+req.headers.get('content-length') > 2e6) return json({ error: 'That’s too much to send' }, 413, cors);
  const sent = ['POST', 'PUT', 'PATCH'].includes(m) ? await capped(req, 2e6) : {}, body = sent && typeof sent === 'object' ? sent : {};
  const ok = (o, status = 200) => json(o, status, cors);
  const fail = (msg, status = 400) => json({ error: msg }, status, cors);
  const rpId = rpFor(origin), rpHash = await sha(rpId);
  // a sign-in was sent, but it's ended, or it's to a locked account. That's never the same as being signed out
  const ended = async () => {
    const t = bearer(req), h = t.length >= 20 ? await hashToken(t) : '';
    if (h && await lockedIn(env, h)) {   // still signed in, but signing out is all a locked account can do
      if (p !== '/auth/logout' || m !== 'POST') return json({ error: 'Your account is locked', locked: true }, 423, cors);
      await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(h).run(); return ok({ ok: true });
    }
    if (h && await goneTable(env).then(() => env.DB.prepare('SELECT 1 FROM gone WHERE token = ?').bind(h).first()).catch(() => null)) return json({ error: 'That account has been deleted', deleted: true }, 401, cors);
    return fail('Signed out', 401);
  };
  try {
    // a shared Watchlist: anyone with the link
    let mm = p.match(/^\/share\/([\w-]{8,24})$/);
    if (mm && m === 'GET') {
      const u = await env.DB.prepare('SELECT u.id, u.name, u.picture, u.hue, d.data FROM users u LEFT JOIN userdata d ON d.user_id = u.id WHERE u.share_id = ?').bind(mm[1]).first();
      if (!u || await held(env, u.id)) return fail('This list isn’t shared any more', 404);
      const d = JSON.parse(u.data || '{}');
      return ok({ name: u.name, picture: u.picture, hue: u.hue, list: (d.watchlist || []).filter((x) => d.settings?.seenoff === false || !d.seen?.[x.k]?.[0] || putOn(x) >= d.seen[x.k][1]).map(({ k, type, title, year, poster }) => ({ k, type, title, year, poster })) });
    }

    // ---- passkeys: a new account, or another passkey for yours
    if (p === '/auth/passkey/start' && m === 'POST') {
      const me = await sessionUser(req, env);
      if (!me && bearer(req)) return await ended();
      const ask = me && await unproved(env, me); if (ask) return json(ask, 403, cors);
      const userId = me?.id || rand(16), id = (me ? 'add-' : '') + rand(16), challenge = rand(32);
      const name = me ? me.name : str(body.name).trim().slice(0, 40);
      if (!me && origin === BETA) return fail(NOBODY_NEW, 403);
      if (!me && !name) return fail('Add your name first');
      if (me ? await over(env, `pk:${me.id}`, 40, DAY) : await over(env, `pj:${caller(req)}`, 10, DAY) || await over(env, `pn:${network(req)}`, 30, DAY)) return fail(SLOW, 429);   // (new accounts are few from one place: nothing else stands in a program's way)
      await env.DB.prepare('INSERT INTO challenges (id, challenge, user_id, name, expires) VALUES (?, ?, ?, ?, ?)').bind(id, challenge, userId, name, now() + 5 * 60e3).run();
      const existing = me ? (await env.DB.prepare('SELECT id FROM passkeys WHERE user_id = ?').bind(me.id).all()).results.map((r) => ({ type: 'public-key', id: r.id })) : [];
      return ok({ id, options: { challenge, rp: { id: rpId, name: 'Tenner' }, user: { id: b64u(enc.encode(userId)), name: name || 'Tenner', displayName: name || 'Tenner' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 120000, attestation: 'none', excludeCredentials: existing,
        authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' } } });
    }
    if (p === '/auth/passkey/finish' && m === 'POST') {
      const ch = await takeChallenge(env, body.id); const c = body.credential?.response; if (!c) return fail('Something went wrong');
      const { ad, alg, jwk } = await given(async () => {
        await checkClient(c.clientDataJSON, 'webauthn.create', ch.challenge, origin);
        const x = parseAuthData(cbor(unb64u(c.attestationObject)).value.get('authData'));
        if (!same([...x.rpIdHash], [...rpHash]) || !x.up || !x.credId?.length || x.credId.length > 1023) throw new Error('That passkey isn’t for Tenner');
        const k = coseToJwk(x.cose); await keyOf(k.alg, k.jwk); return { ad: x, ...k };   // (one that couldn't be checked later is never kept)
      }), credId = b64u(ad.credId);
      if (await env.DB.prepare('SELECT 1 FROM passkeys WHERE id = ?').bind(credId).first()) throw new Error('That passkey is already linked to a Tenner account');
      const me = await sessionUser(req, env);
      if (!me && bearer(req)) return await ended();
      if (!me && origin === BETA) return fail(NOBODY_NEW, 403);
      if (!me && ch.id.startsWith('add-')) throw new Error('You’ve been signed out. Sign in, then add your passkey again');   // (never a new account under an old one's number)
      if (me && me.id !== ch.user_id) throw new Error('Something went wrong');
      const ua = req.headers.get('user-agent') || '', label = /iPhone|iPad|Mac/.test(ua) ? 'iCloud Keychain' : /Android/.test(ua) ? 'Google Password Manager' : /Windows/.test(ua) ? 'Windows Hello' : 'Passkey';
      const made = await env.DB.batch([...(me ? [] : [env.DB.prepare('INSERT INTO users (id, name, hue, created) VALUES (?, ?, ?, ?)').bind(ch.user_id, ch.name, startHue(), now())]),   // (both or neither)
        env.DB.prepare('INSERT INTO passkeys (id, user_id, jwk, alg, counter, label, created) SELECT ?1, id, ?2, ?3, ?4, ?5, ?6 FROM users WHERE id = ?7 AND (?8 = \'\' OR EXISTS (SELECT 1 FROM sessions WHERE token = ?8))').bind(credId, JSON.stringify(jwk), alg, ad.counter, label, now(), ch.user_id, me?.token || '')]);
      if (!made.at(-1).meta.changes) throw new Error('That account has been deleted');
      if (me) { await tellNew(env, ctx, me.id, 'passkey'); return ok({ ok: true }); }
      const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(ch.user_id).first();
      return ok({ token: await newSession(env, ch.user_id, req), user: publicUser(u) });
    }
    if (p === '/auth/login/start' && m === 'POST') {
      const id = rand(16), challenge = rand(32);
      if (await over(env, `ps:${caller(req)}`, 60, 36e5) || await over(env, `pt:${network(req)}`, 300, 36e5)) return fail(SLOW, 429);
      await env.DB.prepare('INSERT INTO challenges (id, challenge, expires) VALUES (?, ?, ?)').bind(id, challenge, now() + 5 * 60e3).run();
      return ok({ id, options: { challenge, rpId, timeout: 120000, userVerification: 'preferred', allowCredentials: [] } });
    }
    if (p === '/auth/login/finish' && m === 'POST') {
      const pk = await passkeyUsed(env, body, origin, rpHash);
      const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(pk.user_id).first();
      return ok({ token: await newSession(env, pk.user_id, req), user: publicUser(u) });
    }

    // ---- Google
    if (p === '/auth/google' && m === 'POST') {
      if (!env.GOOGLE_CLIENT_ID) return fail('Google sign-in isn’t set up yet', 503);
      const me = await sessionUser(req, env); if (!me && bearer(req)) return await ended();
      const g = await verifyGoogle(body.credential, env), mail = String(g.email_verified) === 'true' && g.email || null;   // (only an address Google has checked is theirs)
      const owner = await env.DB.prepare('SELECT * FROM users WHERE google_sub = ?').bind(g.sub).first();
      if (owner) await gate(env, owner.id, me && 'That Google account belongs to a Tenner account that’s locked'); else await barred(env, { email: g.email, google: g.sub }, me?.id);
      if (me) {   // linking Google to the account you're signed in to
        const ask = owner?.id !== me.id && await unproved(env, me); if (ask) return json(ask, 403, cors);
        if (owner && owner.id !== me.id) {
          if (!body.replace) {   // say whose it is, so the page can ask before that account is replaced
            const d = await env.DB.prepare('SELECT data FROM userdata WHERE user_id = ?').bind(owner.id).first().catch(() => null);
            let titles = 0; try { titles = (JSON.parse(d?.data || '{}').watchlist || []).length; } catch {}
            return json({ error: 'That Google account is already linked to another Tenner account', other: { name: owner.name, created: owner.created, titles } }, 409, cors);
          }
          if (!(g.iat * 1000 > now() - FRESH)) return fail('Google sign-in has expired. Try again');   // (an account's about to go: it has to be just now that they said so)
          const was = await addressOf(env, owner.id); await eraseUser(env, ctx, owner.id);
          if (was) await tell(env, ctx, owner.id, was, 'deletion', goneMail());
        }
        if (!owner || owner.id !== me.id) await tellNew(env, ctx, me.id, 'Google account');   // (to the address it had until now)
        await env.DB.prepare('UPDATE users SET google_sub = ?, email = ?, picture = COALESCE(picture, ?) WHERE id = (SELECT user_id FROM sessions WHERE token = ?)').bind(g.sub, mail, g.picture || null, me.token).run();
        return ok({ ok: true });
      }
      let u = owner;
      if (!u) {
        if (origin === BETA) return fail(`That Google account isn’t linked to a Tenner account yet. ${NOBODY_NEW}`, 403);
        // somebody who made their account with this address and a password: a second, empty one would look like everything had gone
        if (mail && await env.DB.prepare('SELECT 1 FROM verified WHERE email = ?').bind(normEmail(mail)).first()) return fail('You already have an account with that email. Sign in with your password, then link Google on your account page', 409);
        const id = rand(16);
        await env.DB.prepare('INSERT INTO users (id, name, picture, hue, google_sub, email, created) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(id, String(g.given_name || g.name || 'You').slice(0, 40), g.picture || null, startHue(), g.sub, mail, now()).run();
        u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
      }
      return ok({ token: await newSession(env, u.id, req), user: publicUser(u) });
    }

    // ---- email and password
    mm = p.match(/^\/auth\/password\/(signup|login|forgot|reset|verify|resend)$/);
    if (mm && m === 'POST') {
      const email = normEmail(body.email), key = str(body.key);
      // emails cost money and patience: a few a day for one connection, and for one address one a minute and three an hour
      const mayMail = async () => !!env.RESEND_API_KEY && !await tooMuchMail(env, req);
      if (email && env.RESEND_API_KEY && /^(forgot|resend)$/.test(mm[1]) && await tooMuchMail(env, req)) return fail(SLOW, 429);   // (it's about the connection, so it says nothing of who has an account)
      if (mm[1] === 'forgot') {
        const row = email && await env.DB.prepare('SELECT user_id FROM passwords WHERE email = ?').bind(email).first();
        if (email && env.RESEND_API_KEY && !await over(env, `m1:${email}`, 1, 60e3) && !await over(env, `m3:${email}`, 3, 36e5) && row) {
          const ok1 = await env.DB.prepare('SELECT at FROM verified WHERE email = ? AND user_id = ?').bind(email, row.user_id).first(), known = !!ok1, t = rand(32);   // (only while the address is still that account's)
          await env.DB.prepare('INSERT INTO resets (token, user_id, expires) SELECT ?, user_id, ? FROM passwords WHERE user_id = ? AND email = ?').bind(await hashToken(t), now() + 36e5, row.user_id, email).run();
          ctx.waitUntil(post(env, email, 'Reset your Tenner password', { ...resetMail(`${known ? placeOf(origin) : SITE}/account.html#reset=${t}&e=${encodeURIComponent(email)}`), reset: known && ok1.at < now() - DAY }).catch(() => {}));
        }
        return ok({ ok: true });   // the same answer, just as quickly, either way: it never says who has an account
      }
      // The link in the welcome email shows the address is theirs. It doesn't show the account is: anyone can type your
      // address into theirs. So it also takes the password, or the device that asked (signed in, or holding its ticket)
      if (mm[1] === 'verify') {
        const v = await env.DB.prepare('SELECT * FROM verifies WHERE token = ?').bind(await hashToken(str(body.token))).first();
        if (!v || v.expires < now()) return fail('That link has expired. Sign in to have a new one sent');
        const pw = await env.DB.prepare('SELECT * FROM passwords WHERE user_id = ?').bind(v.user_id).first(), wait = await waiting(env, v.user_id), next = wait?.email === v.email ? wait : pw?.email === v.email ? pw : null;
        if (!next) return fail('That link has expired. Sign in to have a new one sent');
        await gate(env, v.user_id, 'This account is locked, so its email can’t be confirmed yet');   // (before anything changes)
        const here = await sessionUser(req, env);
        let mine = here?.id === v.user_id || (!!body.ticket && !!await env.DB.prepare('SELECT 1 FROM challenges WHERE id = ? AND user_id = ? AND expires > ?').bind(`t:${await hashToken(str(body.ticket))}`, v.user_id, now()).first());
        if (!mine) {
          if (!validKey(key)) return json({ error: 'Enter your password to confirm this email', needKey: v.email }, 403, cors);
          if (await tooMany(env, req, v.email, next.salt)) return fail(SLOW, 429);
          mine = await pwHash(next.salt, key) === next.hash;
          if (!mine) return json({ error: 'That password doesn’t match', needKey: v.email }, 403, cors);
        }
        if (here?.id !== v.user_id && await env.DB.prepare('SELECT 1 FROM users WHERE google_sub IS NOT NULL AND lower(email) = ? AND id != ?').bind(v.email, v.user_id).first()) return fail('You already have a Tenner account with this email. Choose Sign in with Google to open it', 409);   // (a second, empty one would look like everything had gone)
        const told = pw && pw.email !== v.email && await isVerified(env, pw.email, v.user_id) ? pw.email : '';
        if (!pw) await tellNew(env, ctx, v.user_id, 'password');
        await claim(env, ctx, v.user_id, v.email, next.salt, next.hash, here?.id === v.user_id ? here.token : '');
        if (next === wait) { await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').bind(v.user_id, here?.id === v.user_id ? here.token : '').run(); await dropAlerts(env, v.user_id, here?.id === v.user_id ? here.token : ''); }   // a new password: other devices sign in again
        const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(v.user_id).first();
        if (!u) return fail('That account has been deleted', 404);
        const token = here?.id === v.user_id && (await env.DB.prepare('UPDATE sessions SET created = ?1, seen = ?1 WHERE token = ?2').bind(now(), here.token).run()).meta.changes ? bearer(req) : await newSession(env, v.user_id, req, next.hash);   // (this device keeps the one it has: ended, its other requests just then would sign it out)
        if (told) await tell(env, ctx, v.user_id, told, 'email address');
        return ok({ token, user: publicUser(u), verified: v.email });
      }
      if (mm[1] === 'resend') {
        const row = email && await env.DB.prepare('SELECT user_id FROM passwords WHERE email = ?').bind(email).first();
        if (email && env.RESEND_API_KEY && row && !await isVerified(env, email, row.user_id)) ctx.waitUntil(sendVerify(env, row.user_id, email, origin).catch(() => {}));
        return ok({ ok: true });
      }
      if (mm[1] === 'reset') {
        const r = await env.DB.prepare('SELECT r.user_id, r.expires, p.email FROM resets r JOIN passwords p ON p.user_id = r.user_id WHERE r.token = ?').bind(await hashToken(str(body.token))).first();
        if (!r || r.expires < now()) return fail('That reset link has expired. Ask for a new one');
        if (!validKey(key)) return fail('Something went wrong');
        await gate(env, r.user_id);   // (before anything changes)
        await barred(env, { email: r.email }, r.user_id);
        if (origin === BETA && env.RESEND_API_KEY && !await isVerified(env, r.email, r.user_id)) return fail('That email hasn’t been confirmed yet. Reset your password at tenner.stream first', 403);   // (it can make an account of its own, below)
        if (!(await env.DB.prepare('DELETE FROM resets WHERE token = ?').bind(await hashToken(str(body.token))).run()).meta.changes) return fail('That reset link has expired. Ask for a new one');   // (one use, even twice at once)
        let uid = r.user_id;
        // An address that was never confirmed may have been typed into someone else's account. Proving it's yours gives
        // you an account of your own, never theirs
        if (env.RESEND_API_KEY && !await isVerified(env, r.email, uid)) {
          const old = await env.DB.prepare('SELECT name, google_sub, share_id FROM users WHERE id = ?').bind(uid).first() || {}, bare = !old.google_sub && !old.share_id
            && !await env.DB.prepare('SELECT 1 FROM passkeys WHERE user_id = ?1 UNION ALL SELECT 1 FROM sessions WHERE user_id = ?1 UNION ALL SELECT 1 FROM userdata WHERE user_id = ?1 LIMIT 1').bind(uid).first();
          if (!bare) {   // (an account nobody has ever been inside is just your own, half made)
            const id = rand(16);
            await env.DB.batch([env.DB.prepare('INSERT INTO users (id, name, hue, created) VALUES (?, ?, ?, ?)').bind(id, r.email.split('@')[0].slice(0, 40), startHue(), now()),
              env.DB.prepare('UPDATE passwords SET user_id = ? WHERE user_id = ? AND email = ?').bind(id, uid, r.email),
              env.DB.prepare('DELETE FROM resets WHERE user_id = ?').bind(uid), env.DB.prepare('DELETE FROM verifies WHERE user_id = ? AND email = ?').bind(uid, r.email)]);
            uid = id;
          }
        }
        const salt = rand(16), hash = await pwHash(salt, key);
        await env.DB.batch([env.DB.prepare('UPDATE passwords SET salt = ?, hash = ? WHERE user_id = ? AND email = ?').bind(salt, hash, uid, r.email),
          env.DB.prepare('DELETE FROM resets WHERE user_id = ?').bind(uid), ...forgetPending(env, uid), env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
          env.DB.prepare('INSERT OR REPLACE INTO verified (email, user_id, at) SELECT email, user_id, ? FROM passwords WHERE user_id = ? AND email = ?').bind(now(), uid, r.email)]);   // the reset link proved the address
        await dropAlerts(env, uid);
        const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first();
        if (!u) return fail('That account has been deleted', 404);
        const pks = (await env.DB.prepare('SELECT COUNT(*) AS n FROM passkeys WHERE user_id = ?').bind(uid).first()).n; if (pks || u.google_sub) await tell(env, ctx, uid, r.email, 'reset', stillMail(pks, !!u.google_sub));
        return ok({ token: await newSession(env, uid, req, hash), user: publicUser(u), reset: r.email });
      }
      if (!email) return fail('Enter your email address');
      if (!validKey(key)) return fail('Something went wrong');
      if (mm[1] === 'signup') {
        if (origin === BETA) return fail(NOBODY_NEW, 403);
        const name = str(body.name).trim().slice(0, 40);
        if (!name) return fail('Add your name first');
        if (await over(env, `su:${caller(req)}`, 12, DAY) || await over(env, `sn:${network(req)}`, 40, DAY)) return fail(SLOW, 429);
        await barred(env, { email });
        if (await env.DB.prepare('SELECT 1 FROM passwords WHERE email = ?').bind(email).first()) return fail('There’s already an account with that email. Sign in instead', 409);
        const uid = rand(16), salt = rand(16);
        await env.DB.batch([env.DB.prepare('INSERT INTO users (id, name, hue, created) VALUES (?, ?, ?, ?)').bind(uid, name, startHue(), now()),
          env.DB.prepare('INSERT INTO passwords (user_id, email, salt, hash, created) VALUES (?, ?, ?, ?, ?)').bind(uid, email, salt, await pwHash(salt, key), now())]);
        if (env.RESEND_API_KEY) { return await mayMail() && await sendVerify(env, uid, email, origin).catch(() => false) ? ok({ verify: email, ticket: await ticket(env, uid) }) : fail('Your account’s made, but we can’t send its email just now. Sign in tomorrow and tap Resend the Email', 503); }   // signed in once they've clicked the link
        const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first();
        return ok({ token: await newSession(env, uid, req), user: publicUser(u) });
      }
      const row = await env.DB.prepare('SELECT * FROM passwords WHERE email = ?').bind(email).first();
      if (await tooMany(env, req, email, row?.salt)) return fail('Too many tries. Wait a quarter of an hour, or reset your password', 429);
      if (!row || await pwHash(row.salt, key) !== row.hash) return fail('That email and password don’t match', 401);
      await clearTries(env, `li:${row.salt}|${caller(req)}`);
      if (env.RESEND_API_KEY && !await isVerified(env, email, row.user_id)) return json({ error: 'Confirm your email first: tap the link we sent you', unverified: email, ticket: await ticket(env, row.user_id) }, 403, cors);
      const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(row.user_id).first();
      return ok({ token: await newSession(env, row.user_id, req, row.hash), user: publicUser(u) });
    }

    // ---- everything else needs you signed in
    const me = await sessionUser(req, env);
    if (!me) return await ended();
    if (p === '/auth/logout' && m === 'POST') { await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(me.token).run(); await dropAlerts(env, me.id, '', me.token); return ok({ ok: true }); }
    if (p === '/me' && m === 'GET') {
      const [d, pks, ss] = await Promise.all([
        env.DB.prepare('SELECT data FROM userdata WHERE user_id = ?').bind(me.id).first(),
        env.DB.prepare('SELECT id, label, created, used FROM passkeys WHERE user_id = ? ORDER BY created').bind(me.id).all(),
        env.DB.prepare('SELECT rowid AS id, label, created, seen, token FROM sessions WHERE user_id = ? ORDER BY seen DESC LIMIT 20').bind(me.id).all()]);
      return ok({ user: publicUser(me), data: d ? JSON.parse(d.data) : null,
        passkeys: pks.results.map((x) => ({ id: x.id, label: x.label, created: x.created, used: x.used })),
        sessions: ss.results.map((x) => ({ id: x.id, label: x.label, created: x.created, seen: x.seen, here: x.token === me.token })),
        ...await (async () => { const pw = (await env.DB.prepare('SELECT email FROM passwords WHERE user_id = ?').bind(me.id).first())?.email || null;
          return { password: pw, password_ok: !pw || !env.RESEND_API_KEY || await isVerified(env, pw, me.id), waiting: (await waiting(env, me.id))?.email || null }; })() });
    }
    if (((p === '/me' && m === 'PATCH') || p === '/me/photo' || p === '/me/share') && await over(env, `ch:${me.id}`, 100, 36e5)) return fail(SLOW, 429);
    if (p === '/me' && m === 'PATCH') {
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 40) : null, hue = typeof body.hue === 'number' && Number.isFinite(body.hue) ? ((Math.round(body.hue) % 360) + 360) % 360 : null;
      if (name !== null && !name) return fail('Your name can’t be empty');
      await env.DB.prepare('UPDATE users SET name = COALESCE(?, name), hue = COALESCE(?, hue) WHERE id = ?').bind(name, hue, me.id).run();
      return ok({ user: publicUser(await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(me.id).first()) });
    }
    if (p === '/me/photo') await photosTable(env);
    if (p === '/me/photo' && m === 'POST') {
      const img = photoCheck(body.image);
      if (!img) return fail('That photo couldn\u2019t be used. Try another photo');
      const id = rand(12), pic = `${url.origin}/photo/${id}`, old = await env.DB.prepare('SELECT id FROM photos WHERE user_id = ?').bind(me.id).first();
      if (old) ctx.waitUntil(caches.default.delete(new Request(`https://tenner-cache/photo/${old.id}`)));
      await env.DB.batch([
        env.DB.prepare('DELETE FROM photos WHERE user_id = ?').bind(me.id),
        env.DB.prepare('INSERT INTO photos (id, user_id, type, data, created) SELECT ?, id, ?, ?, ? FROM users WHERE id = ?').bind(id, img.type, img.b64, now(), me.id),
        env.DB.prepare('UPDATE users SET picture = ? WHERE id = ?').bind(pic, me.id)
      ]);
      return ok({ user: publicUser(await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(me.id).first()) });
    }
    if (p === '/me/photo' && m === 'DELETE') {
      const old = await env.DB.prepare('SELECT id FROM photos WHERE user_id = ?').bind(me.id).first();
      if (old) ctx.waitUntil(caches.default.delete(new Request(`https://tenner-cache/photo/${old.id}`)));
      await env.DB.batch([env.DB.prepare('DELETE FROM photos WHERE user_id = ?').bind(me.id), env.DB.prepare('UPDATE users SET picture = NULL WHERE id = ?').bind(me.id)]);
      return ok({ user: publicUser(await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(me.id).first()) });
    }
    if (p === '/me/data' && m === 'PUT') {
      if (!body.data || typeof body.data !== 'object') return fail('That didn’t arrive as it should. Try again');
      const theirs = await given(() => clean(body.data)); let merged, done = false;
      for (let i = 0; i < 8 && !done; i++) {   // two devices saving at once: the second sees what the first wrote
        const row = await env.DB.prepare('SELECT data, updated FROM userdata WHERE user_id = ?').bind(me.id).first();
        merged = merge(row ? clean(JSON.parse(row.data)) : {}, theirs);
        const text = JSON.stringify(merged), t = Math.max(now(), (row?.updated || 0) + 1);
        if (row?.data === text) { done = true; break; }   // nothing's changed: nothing's written
        if (!i && await over(env, `pd:${me.id}`, 900, 36e5)) return fail(SLOW, 429);
        if (enc.encode(text).length > (me.created > now() - DAY ? 8e5 : 15e5)) return fail('That’s too much to keep', 413);
        const w = row ? env.DB.prepare('UPDATE userdata SET data = ?, updated = ? WHERE user_id = ? AND updated = ?').bind(text, t, me.id, row.updated)
          : env.DB.prepare('INSERT OR IGNORE INTO userdata (user_id, data, updated) SELECT id, ?, ? FROM users WHERE id = ?').bind(text, t, me.id);
        done = !!(await w.run()).meta.changes;
      }
      if (!done) return fail('Busy. Try again in a moment', 409);
      ctx.waitUntil(syncAlerts(env, me.id, merged.watchlist.map((x) => x.k), alertPrefs(merged.settings), caller(req)));   // alerts on all your devices watch the same list
      return ok({ data: merged, user: publicUser(me), ...(await isStaff(env, me.id) ? { staff: true } : {}) });
    }
    if (p === '/me/rated' && m === 'GET') return ok(await ratedOf(env));
    if (p === '/me/bell' || p === '/me/looks') return await bellRoute(env, me, p, m, { ok, fail, body, slow: () => over(env, `bl:${me.id}`, 600, 36e5),
      end: async (token) => { if (token && await env.DB.prepare('DELETE FROM sessions WHERE token = ? AND user_id = ?').bind(token, me.id).run().then((r) => r.meta.changes)) { await env.DB.batch(forgetPending(env, me.id)); await dropAlerts(env, me.id, '', token); await tellOut(env, ctx, me); } } });
    if (p === '/me/share' && m === 'POST') {
      const sid = body.on ? (me.share_id || rand(9)) : null;
      await env.DB.prepare('UPDATE users SET share_id = ? WHERE id = ?').bind(sid, me.id).run();
      return ok({ share_id: sid });
    }
    if ((mm = p.match(/^\/me\/passkeys\/([\w-]{1,1400})$/)) && m === 'DELETE') {
      const ask = await unproved(env, me); if (ask) return json(ask, 403, cors);
      const others = await ways(env, me, 'passkeys');   // (checked as it's removed, so two at once can't take the last)
      const gone = await env.DB.prepare('DELETE FROM passkeys WHERE id = ?1 AND user_id = ?2 AND ((?3 > 0 AND (EXISTS (SELECT 1 FROM users WHERE id = ?2 AND google_sub IS NOT NULL) OR EXISTS (SELECT 1 FROM passwords WHERE user_id = ?2))) OR (SELECT COUNT(*) FROM passkeys WHERE user_id = ?2) > 1)').bind(mm[1], me.id, others).run();
      if (!gone.meta.changes && await env.DB.prepare('SELECT 1 FROM passkeys WHERE id = ? AND user_id = ?').bind(mm[1], me.id).first()) return fail('This is your only way to sign in. Add another passkey, link Google or confirm a password first');
      return ok({ ok: true });
    }
    if (p === '/me/google' && m === 'DELETE') {
      const ask = await unproved(env, me); if (ask) return json(ask, 403, cors);
      if (await ways(env, me, 'google') < 1) return fail('Google is your only way to sign in. Add a passkey or a password first');
      await env.DB.prepare(`UPDATE users SET google_sub = NULL, email = NULL, picture = CASE WHEN instr(picture, 'googleusercontent.com') > 0 THEN NULL ELSE picture END WHERE id = ?1 AND (EXISTS (SELECT 1 FROM passkeys WHERE user_id = ?1) OR EXISTS (SELECT 1 FROM passwords WHERE user_id = ?1))`).bind(me.id).run();
      return ok({ ok: true });
    }
    if (p === '/me/password' && m === 'POST') {
      const email = normEmail(body.email), key = str(body.key);
      if (!email) return fail('Enter your email address');
      if (!validKey(key)) return fail('Something went wrong');
      const ask = await unproved(env, me); if (ask) return json(ask, 403, cors);
      if (await over(env, `pc:${me.id}`, 20, DAY)) return fail(SLOW, 429);
      const taken = await env.DB.prepare('SELECT user_id FROM passwords WHERE email = ?').bind(email).first();
      if (taken && taken.user_id !== me.id && (!env.RESEND_API_KEY || await isVerified(env, email, taken.user_id))) return fail('That email is already used by another Tenner account', 409);
      const salt = rand(16), hash = await pwHash(salt, key);
      if (env.RESEND_API_KEY && !await isVerified(env, email, me.id)) {   // kept to one side until the link's been tapped, so a slip changes nothing
        if (await tooMuchMail(env, req)) return fail(SLOW, 429);
        await env.DB.batch([env.DB.prepare('INSERT OR REPLACE INTO challenges (id, challenge, user_id, name, expires) SELECT ?, ?, user_id, ?, ? FROM sessions WHERE token = ?').bind(`pw:${me.id}`, `${salt}|${hash}`, email, now() + DAY, me.token),
          env.DB.prepare('DELETE FROM verifies WHERE user_id = ? AND email != ?').bind(me.id, email)]);
        return await sendVerify(env, me.id, email, origin, true).catch(() => false) ? ok({ verify: email }) : fail('We couldn’t send the email. Try again later', 502);
      }
      await claim(env, ctx, me.id, email, salt, hash, me.token);
      await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').bind(me.id, me.token).run(); await dropAlerts(env, me.id, me.token);
      await tell(env, ctx, me.id, email, 'password');
      return ok({ ok: true, out: true });   // your other devices sign in again with the new one
    }
    if (p === '/me/verify' && m === 'POST') {   // send the link again
      const email = (await waiting(env, me.id))?.email || (await env.DB.prepare('SELECT email FROM passwords WHERE user_id = ?').bind(me.id).first())?.email;
      if (email && env.RESEND_API_KEY && !await isVerified(env, email, me.id)) {
        if (await tooMuchMail(env, req)) return fail(SLOW, 429);
        await env.DB.prepare('UPDATE challenges SET expires = ? WHERE id = ?').bind(now() + DAY, `pw:${me.id}`).run();
        if (!await sendVerify(env, me.id, email, origin, true).catch(() => false)) return fail('We couldn’t send the email. Try again later', 502);
      }
      return ok({ ok: true });
    }
    if (p === '/me/password' && m === 'DELETE') {
      const ask = await unproved(env, me); if (ask) return json(ask, 403, cors);
      if (await ways(env, me, 'password') < 1) return fail('Your password is your only way to sign in. Add another way first');
      const had = (await env.DB.prepare('SELECT p.email FROM passwords p JOIN verified v ON v.email = p.email AND v.user_id = p.user_id WHERE p.user_id = ?').bind(me.id).first())?.email;
      await env.DB.batch(['DELETE FROM passwords WHERE user_id = ?1 AND (EXISTS (SELECT 1 FROM passkeys WHERE user_id = ?1) OR EXISTS (SELECT 1 FROM users WHERE id = ?1 AND google_sub IS NOT NULL))', 'DELETE FROM verified WHERE user_id = ?1 AND NOT EXISTS (SELECT 1 FROM passwords WHERE user_id = ?1)', 'DELETE FROM resets WHERE user_id = ?1'].map((q) => env.DB.prepare(q).bind(me.id)).concat(forgetPending(env, me.id)));
      if (had) await tell(env, ctx, me.id, had, 'password');
      return ok({ ok: true });
    }
    if ((mm = p.match(/^\/me\/sessions\/(\d{1,15})$/)) && m === 'DELETE') {   // sign out one device (never this one: that's the slide)
      const was = await env.DB.prepare('DELETE FROM sessions WHERE rowid = ? AND user_id = ? AND token != ? RETURNING token').bind(+mm[1], me.id, me.token).first();
      if (was) { await env.DB.batch(forgetPending(env, me.id)); await dropAlerts(env, me.id, '', was.token); await tellOut(env, ctx, me); }
      return ok({ ok: true });
    }
    if (p === '/me/sessions' && m === 'DELETE') {   // sign out everywhere else
      const [went] = await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').bind(me.id, me.token), ...forgetPending(env, me.id)]);
      await dropAlerts(env, me.id, me.token); if (went.meta.changes) await tellOut(env, ctx, me);
      return ok({ ok: true });
    }
    // it's you again: nothing sent asks whether it needs to be
    if (p === '/me/prove' && m === 'POST') {
      const key = str(body.key); let sure = false;
      if (await over(env, `pv:${me.id}`, 60, 36e5)) return fail(SLOW, 429);
      if (key) {
        const pw = await env.DB.prepare('SELECT p.* FROM passwords p JOIN verified v ON v.email = p.email AND v.user_id = p.user_id WHERE p.user_id = ?').bind(me.id).first();
        if (!pw) return fail('This account doesn’t have a password');
        if (await tooMany(env, req, pw.email, pw.salt)) return fail('Too many tries. Wait a quarter of an hour, or reset your password', 429);
        if (await pwHash(pw.salt, key) !== pw.hash) return fail('That password doesn’t match');   // (never a 401: this device is still signed in)
        await clearTries(env, `li:${pw.salt}|${caller(req)}`); sure = true;
      } else if (body.google) {
        const g = await verifyGoogle(body.google, env);
        if (g.sub !== me.google_sub) return fail('That isn’t the Google account linked to this one');
        if (!(g.iat * 1000 > now() - FRESH)) return fail('Google sign-in has expired. Try again');
        sure = true;
      } else if (body.credential) {
        if ((await passkeyUsed(env, body, origin, rpHash)).user_id !== me.id) return fail('That passkey is for another Tenner account');
        sure = true;
      }
      if (sure) await env.DB.prepare('UPDATE sessions SET created = ? WHERE token = ?').bind(now(), me.token).run();
      const ask = !sure && await unproved(env, me); if (!ask) return ok({ ok: true });
      if (body.later !== true || ask.prove.password) return json(ask, 403, cors);
      if (!ask.prove.from) {
        if (me.google_sub && me.email && env.RESEND_API_KEY) {   // the wait only starts once they've been told: a stolen sign-in mustn't run it out in silence
          const mail = laterMail(); if (await over(env, `lt:${me.id}`, 3, DAY) || !await post(env, me.email, mail.subject, { ...mail, reset: true, warns: true })) return fail('We can’t send the email this needs right now. Try again tomorrow', 503);
        }
        await env.DB.prepare('INSERT OR REPLACE INTO challenges (id, challenge, user_id, expires) VALUES (?, ?, ?, ?)').bind(`wait:${me.token}`, '', me.id, now() + LATER + OPEN).run();
        await tellAll(env, [{ u: me.id, tag: `later:${me.token.slice(0, 16)}:${now()}`, kind: 'signin', title: 'Was this you?', line: 'Someone signed in to your account asked to change it without your passkey or Google sign-in. In three days, their device will be able to.', ref: me.token }]);
      }
      return ok({ from: ask.prove.from || now() + LATER });
    }
    if (p === '/me' && m === 'DELETE') {
      const ask = await unproved(env, me); if (ask) return json(ask, 403, cors);
      const to = await addressOf(env, me.id); await eraseUser(env, ctx, me.id);
      if (to) await tell(env, ctx, me.id, to, 'deletion', goneMail());
      return ok({ ok: true });
    }
    return fail('Not found', 404);
  } catch (err) {
    if (err instanceof Bad) return fail(err.message, err.status);
    if (/UNIQUE constraint/.test(err.message || '')) return fail('Busy. Try again in a moment', 409);   // the same thing twice at once: the other one got there first
    // our own messages are for reading; anything the database or the code says isn't
    if (/^(D1_|KV |SQLITE|CBOR|Network connection lost|internal error)|JSON|undefined|null|not a function|Invalid|base64|atob/i.test(err.message || '') || err instanceof TypeError || err instanceof SyntaxError || err instanceof RangeError) { console.log(p, err.message); return fail('Something went wrong. Try again', 500); }
    return fail(err.message || 'Something went wrong');
  }
}
// ---------- making sure it's you ----------
// Changing how an account is signed in to, or deleting it, takes a sign-in on that device in the last ten minutes, or the
// same again there without signing out (POST /me/prove): the password, a passkey or Google. A device's `created` is when that last was.
// Nobody's shut out by it: a forgotten password is reset by email, an account with no working way in isn't asked, and one without a
// password, whose passkey or Google may be lost, can ask to go without it on that device: three days on, for a week (`from`)
const FRESH = 10 * 60e3, LATER = 3 * DAY, OPEN = 7 * DAY;
export async function unproved(env, me) {   // null, or what to answer: which ways it could be, and for pages from before this, what to do
  if (now() - me.since < FRESH) return null;
  const pw = await env.DB.prepare('SELECT p.email FROM passwords p JOIN verified v ON v.email = p.email AND v.user_id = p.user_id WHERE p.user_id = ?').bind(me.id).first(),
    pk = await env.DB.prepare('SELECT 1 FROM passkeys WHERE user_id = ?').bind(me.id).first(), google = !!me.google_sub;
  if (!pw && !pk && !google) return null;
  const wait = !pw && await env.DB.prepare('SELECT expires FROM challenges WHERE id = ? AND expires > ?').bind(`wait:${me.token}`, now()).first(), from = wait ? wait.expires - OPEN : null;
  if (from && from <= now()) return null;
  return { error: `First, check it’s you: sign out, sign in again with ${pw ? 'your password' : pk ? 'your passkey' : 'Google'}, then try again within 10 minutes`, prove: { password: pw?.email || null, passkey: !!pk, google, from } };
}
// a passkey, just used: its row, once everything about it checks out
async function passkeyUsed(env, body, origin, rpHash) {
  const ch = await takeChallenge(env, body.id), cred = body.credential, c = cred?.response; if (!c) throw new Bad('Something went wrong');
  const pk = await env.DB.prepare('SELECT * FROM passkeys WHERE id = ?').bind(str(cred.id)).first();
  if (!pk) throw new Bad('That passkey isn’t linked to a Tenner account any more', 404);
  const ad = await given(async () => {
    const cdHash = await checkClient(c.clientDataJSON, 'webauthn.get', ch.challenge, origin), adBytes = unb64u(c.authenticatorData), x = parseAuthData(adBytes);
    if (!same([...x.rpIdHash], [...rpHash]) || !x.up) throw new Error('That passkey isn’t for Tenner');
    const data = new Uint8Array(adBytes.length + 32); data.set(adBytes); data.set(cdHash, adBytes.length);
    if (!await verifySig(pk.alg, JSON.parse(pk.jwk), data, unb64u(c.signature))) throw new Error('That passkey didn’t check out');
    return x;
  });
  if (ad.counter && pk.counter && ad.counter <= pk.counter) throw new Error('That passkey looks copied');
  await env.DB.prepare('UPDATE passkeys SET counter = ?, used = ? WHERE id = ?').bind(ad.counter, now(), pk.id).run();
  return pk;
}
// ---------- profile photos, and closing an account ----------
const PHOTO_MAX = 15e4;   // bytes
// an account and everything in it, gone. Its sessions are remembered so its other devices know to clear themselves
async function eraseUser(env, ctx, id) {
  await photosTable(env);
  const pic = await env.DB.prepare('SELECT id FROM photos WHERE user_id = ?').bind(id).first();
  if (pic) ctx.waitUntil(caches.default.delete(new Request(`https://tenner-cache/photo/${pic.id}`)));
  await alertsTable(env);
  const subs = (await env.DB.prepare('SELECT sub_key FROM pushsubs WHERE user_id = ?').bind(id).all()).results;
  if (env.PUSH) for (const s of subs) await env.PUSH.delete(s.sub_key);   // first: if this fails nothing else has gone, and it can be asked for again
  await env.DB.prepare('DELETE FROM pushses WHERE sub_key IN (SELECT sub_key FROM pushsubs WHERE user_id = ?)').bind(id).run();
  await goneTable(env); await env.DB.prepare(DIGESTS).run(); await bellTables(env);
  // all of it or none of it: what tells the other devices, and everything else
  await env.DB.batch([env.DB.prepare('INSERT OR IGNORE INTO gone (token, at) SELECT token, ? FROM sessions WHERE user_id = ?').bind(now(), id), ...[...BELL_ROWS.map((x) => `DELETE FROM ${x} WHERE user_id = ?`), 'DELETE FROM digests WHERE user_id = ?', 'DELETE FROM holds WHERE user_id = ?', 'DELETE FROM passkeys WHERE user_id = ?', 'DELETE FROM passwords WHERE user_id = ?', 'DELETE FROM resets WHERE user_id = ?', 'DELETE FROM verified WHERE user_id = ?', 'DELETE FROM verifies WHERE user_id = ?', 'DELETE FROM sessions WHERE user_id = ?', 'DELETE FROM userdata WHERE user_id = ?', 'DELETE FROM pushsubs WHERE user_id = ?', 'DELETE FROM photos WHERE user_id = ?', 'DELETE FROM challenges WHERE user_id = ?', 'DELETE FROM users WHERE id = ?'].map((q) => env.DB.prepare(q).bind(id))]);
}
export const DIGESTS = 'CREATE TABLE IF NOT EXISTS digests (user_id TEXT PRIMARY KEY, day TEXT NOT NULL, sent INTEGER NOT NULL)';
// The alerts of devices that are no longer signed in stop with them: all of an account's but one session's, or only one
// session's. (Which session turned them on is kept beside them; ones from before that was kept count as another device's.)
const alertsTable = once('CREATE TABLE IF NOT EXISTS pushses (sub_key TEXT PRIMARY KEY, token TEXT NOT NULL)');
async function dropAlerts(env, id, keep = '', only = '') {
  if (!env.PUSH) return;
  await alertsTable(env);
  const l = (await env.DB.prepare('SELECT p.sub_key, s.token FROM pushsubs p LEFT JOIN pushses s ON s.sub_key = p.sub_key WHERE p.user_id = ?').bind(id).all()).results.filter((x) => only ? x.token === only : !keep || x.token !== keep);
  for (const { sub_key } of l) { if (await env.PUSH.delete(sub_key).then(() => 0, () => 1)) continue;   // (one that won't go keeps its row, so it's found again)
    await env.DB.batch([env.DB.prepare('DELETE FROM pushsubs WHERE sub_key = ?').bind(sub_key), env.DB.prepare('DELETE FROM pushses WHERE sub_key = ?').bind(sub_key)]); }
}
const verifiedIndex = once('CREATE INDEX IF NOT EXISTS verified_user ON verified(user_id)');
const goneTable = once('CREATE TABLE IF NOT EXISTS gone (token TEXT PRIMARY KEY, at INTEGER NOT NULL)');
const photosTable = once('CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, type TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL)');
// a real JPEG, PNG or WebP by its first bytes, whatever it says it is
function photoCheck(v) {
  const m = str(v, 3e5).match(/^(?:data:image\/(?:jpeg|png|webp);base64,)?([A-Za-z0-9+/]+={0,2})$/);
  if (!m || m[1].length > Math.ceil(PHOTO_MAX / 3) * 4) return null;
  let b;
  try {
    b = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  const at = (i, ...xs) => xs.every((x, j) => b[i + j] === x);
  const type = at(0, 255, 216, 255) ? 'image/jpeg' : at(0, 137, 80, 78, 71, 13, 10, 26, 10) ? 'image/png' : at(0, 82, 73, 70, 70) && at(8, 87, 69, 66, 80) ? 'image/webp' : null;
  return type && b.length >= 100 ? { type, b64: m[1] } : null;
}
// GET /photo/:id  a profile photo, for anyone with its address
export async function photoGet(req, env, ctx, url) {
  const id = (url.pathname.match(/^\/photo\/([\w-]{16})$/) || [])[1];
  const none = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'public, max-age=300' } });
  if (!id || req.method !== 'GET' || !env.DB) return none();
  const cache = caches.default, key = new Request(`https://tenner-cache/photo/${id}`);
  const hit = await cache.match(key);
  if (hit) return hit;
  await photosTable(env);
  const row = await env.DB.prepare('SELECT type, data FROM photos WHERE id = ?').bind(id).first();
  if (!row) return none();
  const res = new Response(Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0)), { headers: {
    'content-type': row.type,
    'cache-control': 'public, max-age=604800, immutable',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'",
    'cross-origin-resource-policy': 'cross-origin',
    'access-control-allow-origin': '*'
  } });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}
// how many ways you have of signing in (passkeys, Google, a password): the last one can't be taken away
// A password counts once its email is confirmed: before that it can't get you in. but: not counting this kind
async function ways(env, me, but) {
  const pk = but === 'passkeys' ? 0 : (await env.DB.prepare('SELECT COUNT(*) AS n FROM passkeys WHERE user_id = ?').bind(me.id).first()).n;
  const pw = but === 'password' ? 0 : (await env.DB.prepare('SELECT COUNT(*) AS n FROM passwords p WHERE p.user_id = ?1 AND (?2 = 0 OR EXISTS (SELECT 1 FROM verified v WHERE v.email = p.email AND v.user_id = p.user_id))').bind(me.id, env.RESEND_API_KEY ? 1 : 0).first()).n;
  return pk + pw + (me.google_sub && but !== 'google' ? 1 : 0);
}
// a password you've asked for whose email isn't confirmed yet
async function waiting(env, id) {
  const w = await env.DB.prepare('SELECT challenge, name FROM challenges WHERE id = ? AND expires > ?').bind(`pw:${id}`, now()).first();
  if (!w) return null; const [salt, hash] = w.challenge.split('|'); return { email: w.name, salt, hash };
}
// held by the device that asked for a confirmation link, for the link's day: opening it there needs no password
async function ticket(env, id) {
  const t = rand(32); await env.DB.prepare('INSERT INTO challenges (id, challenge, user_id, expires) VALUES (?, ?, ?, ?)').bind(`t:${await hashToken(t)}`, '', id, now() + DAY).run(); return t;
}
// an email and password waiting to be confirmed, and the links for them: they go when devices are signed out, as one of those may have asked
const forgetPending = (env, id) => ['DELETE FROM challenges WHERE user_id = ?', 'DELETE FROM verifies WHERE user_id = ?'].map((q) => env.DB.prepare(q).bind(id));
// the address is proved: it, with this password, is this account's. Any half-made account someone began with it goes
async function claim(env, ctx, id, email, salt, hash, token = '') {
  const live = token ? ` AND EXISTS (SELECT 1 FROM sessions WHERE token = '${token}')` : '';
  await barred(env, { email }, id);
  const other = await env.DB.prepare('SELECT user_id FROM passwords WHERE email = ? AND user_id != ?').bind(email, id).first();
  if (other) {
    if (await isVerified(env, email, other.user_id)) throw new Error('That email is already used by another Tenner account');
    await env.DB.prepare('DELETE FROM passwords WHERE user_id = ? AND email = ?').bind(other.user_id, email).run();
    if (!await env.DB.prepare('SELECT 1 FROM passkeys WHERE user_id = ?1 UNION ALL SELECT 1 FROM sessions WHERE user_id = ?1 UNION ALL SELECT 1 FROM users WHERE id = ?1 AND google_sub IS NOT NULL LIMIT 1').bind(other.user_id).first()) await eraseUser(env, ctx, other.user_id);
  }
  const [made] = await env.DB.batch([env.DB.prepare(`INSERT INTO passwords (user_id, email, salt, hash, created) SELECT id, ?, ?, ?, ? FROM users WHERE id = ?${live} ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, salt = excluded.salt, hash = excluded.hash, created = excluded.created`).bind(email, salt, hash, now(), id),
    env.DB.prepare(`DELETE FROM verified WHERE user_id = ?${live}`).bind(id), env.DB.prepare(`INSERT OR REPLACE INTO verified (email, user_id, at) SELECT ?, id, ? FROM users WHERE id = ?${live}`).bind(email, now(), id),
    ...['verifies', 'resets', 'challenges'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?${live}`).bind(id))]);
  if (!made.meta.changes) throw new Bad('Signed out', 401);
}
// ---------- passwords: the browser stretches the password (slow on purpose); here it's salted and hashed once more ----------
const normEmail = (e) => { const x = str(e).trim().toLowerCase(); return x.length <= 200 && /^[^\s@<>",;:()\\[\]]+@[^\s@<>",;:()\\[\]]+\.[^\s@<>",;:()\\[\].]{2,}$/.test(x) ? x : null; };
const validKey = (k) => /^[\w-]{43}$/.test(k);   // 32 bytes, base64url
const pwHash = async (salt, key) => b64u(await sha(`${salt}|${key}`));
// email through Resend (RESEND_API_KEY, a Worker secret), from Tenner's own address
export async function sendMail(env, to, subject, { html, text, headers, idem, reply }) {
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(10000), headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json', ...(idem ? { 'idempotency-key': idem } : {}) },
    body: JSON.stringify({ from: 'Tenner <account@tenner.stream>', to: [to], subject, html, text, ...(reply ? { reply_to: reply } : {}), ...(headers ? { headers } : {}) }) });
  if (!r.ok) console.log('Resend', r.status, (await r.text()).slice(0, 200));
  return r.ok || (idem && r.status === 409) || (r.status === 400 || r.status === 422 ? null : false);   // null: it won't have this address, however often it's asked
}
// the mail service sends so many a day (100 on its free plan): stop short of it, whoever's asking, and say so once to the owner
// (and everything but password resets stops sooner still, so there's always some left for those. Warnings that something about an account changed have a few of their own)
export const othersFull = async (env) => {
  const most = Math.floor(mailDay(env) * .7); if (!await over(env, 'mail-o', most, DAY)) return false;
  if (!await over(env, 'mail-said', 1, DAY)) await sendMail(env, 'support@tenner.stream', 'Tenner has sent all the emails it can today', { text: `Tenner has reached its limit of ${most} sign-up and other emails for today, so anyone joining by email has to wait until tomorrow. Password resets still go. If this keeps happening, move Resend to a bigger plan, then set MAIL_DAY in Cloudflare (tenner-api, Settings, Variables) to how many a day it allows.` }).catch(() => {});
  return true;
};
export const post = async (env, to, subject, m) => !(!m.reset && await othersFull(env)) && !(m.warns && !await over(env, 'mail-w', Math.floor(mailDay(env) * .08), DAY) ? false : await over(env, 'mail', Math.floor(mailDay(env) * .9), DAY)) && await sendMail(env, to, subject, m) === true;
// (an address confirmed only today has its resets sent from everybody's share, so made-up accounts can't use up what's kept for real ones)
// emails asked for from one connection, and from one network
const tooMuchMail = async (env, req) => await over(env, `ml:${caller(req)}`, 6, DAY) || await over(env, `mn:${network(req)}`, 15, DAY);
// The Contact page's form: it goes to support once they've confirmed their address, with Reply going to whoever wrote it.
// Three a day from one connection, and thirty in all, so there's always post left for people's accounts
export async function feedback(req, env, json, cors) {
  const b = await capped(req, 8000), text = typeof b?.text === 'string' ? b.text.trim().slice(0, 1000) : '';
  if (!text) return json({ error: 'Write something first' }, 400, cors);
  const w = b.contact && typeof b.contact === 'object' ? b.contact : {}, line = (v, n) => typeof v === 'string' ? v.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').trim().slice(0, n) : '';
  const name = line(w.name, 50), at = line(w.email, 200), reply = normEmail(at), body = (typeof w.text === 'string' && w.text.trim().slice(0, 1000)) || text;
  if (!reply) return json({ error: 'Check your email address' }, 400, cors);   // (a slip isn't one of the day's few)
  if (await over(env, `fb|${caller(req)}`, 3, DAY) || await over(env, `fn|${network(req)}`, 6, DAY)) return json({ error: 'That’s a lot for one day. Try again tomorrow' }, 429, cors);
  // signed in, with the address their account has already confirmed: it goes straight away. Otherwise it waits, for a day,
  // until the link in an email to that address is tapped, so nobody can write to us as somebody else
  const me = req.headers.get('authorization') ? await sessionUser(req, env).catch(() => null) : null;
  const mine = me && await env.DB.prepare('SELECT 1 FROM verified WHERE email = ?1 AND user_id = ?2 UNION SELECT 1 FROM users WHERE id = ?2 AND google_sub IS NOT NULL AND lower(email) = ?1').bind(reply, me.id).first();
  if (await over(env, mine ? 'fm' : 'fb', mine ? 10 : 20, DAY)) return json({ error: 'Try again tomorrow' }, 503, cors);
  if (mine) return await mailNote(env, { name, email: reply, text: body }) ? json({ ok: true }, 200, cors) : json({ error: 'That didn’t send. Try again later' }, 502, cors);
  if (await over(env, `cn:${reply}`, 3, DAY)) return json({ error: 'That’s a lot for one day. Try again tomorrow' }, 429, cors);
  await notesTable(env); const t = rand(32), h = await hashToken(t);
  await env.DB.prepare('INSERT INTO notes (token, name, email, text, expires) VALUES (?, ?, ?, ?, ?)').bind(h, name, reply, body, now() + DAY).run();
  const sent = await post(env, reply, 'Confirm your message to Tenner', noteMail(`${SITE}/contact.html#confirm=${t}`)).catch(() => false);   // (none of what was typed is in it: it could be going to anyone)
  if (sent) return json({ ok: true, check: true }, 200, cors);
  await env.DB.prepare('DELETE FROM notes WHERE token = ?').bind(h).run(); return json({ error: 'That didn’t send. Try again later' }, 502, cors);
}
const notesTable = once('CREATE TABLE IF NOT EXISTS notes (token TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, text TEXT NOT NULL, expires INTEGER NOT NULL)');
const mailNote = (env, n) => { const e = (s) => s.replace(/[&<>"]/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]), from = `Sent from tenner.stream/contact by ${[n.name, n.email].filter(Boolean).join(', ')} (email confirmed)`;
  return post(env, 'support@tenner.stream', `Tenner contact form${n.name ? `: ${n.name}` : ''}`, { reply: n.email, text: `${n.text}\n\n${from}`, html: `<p style="font:16px/1.5 -apple-system,sans-serif;white-space:pre-wrap">${e(n.text)}</p><p style="font:13px -apple-system,sans-serif;color:#6e6e73">${e(from)}</p>` }).catch(() => false); };
function noteMail(link) {
  const lede = 'Someone (hopefully you) used the contact form on Tenner with this email address. Tap below to confirm it’s yours and send your message. We’ll reply to this address.', fine = 'The link works for a day. If it wasn’t you, ignore this email: we won’t get the message, and it’ll be deleted.';
  return { text: `${lede.replace('Tap below', 'Open the link below')}\n\n${link}\n\n${fine}\n\nTenner · tenner.stream`, html: mailShell('Confirm Your Message', lede, link, 'Send My Message', fine) };
}
// the link was tapped: the message comes to us and isn't kept. If it can't be sent just then it goes back, for another try
export async function noteSent(req, env, json, cors) {
  const t = str((await capped(req, 2000))?.token);
  if (await over(env, `nc:${caller(req)}`, 40, DAY)) return json({ error: 'That’s a lot of tries. Try again tomorrow' }, 429, cors);
  await notesTable(env);
  const n = /^[\w-]{20,64}$/.test(t) ? await env.DB.prepare('DELETE FROM notes WHERE token = ? AND expires > ? RETURNING *').bind(await hashToken(t), now()).first() : null;
  if (!n) return json({ error: 'That link has been used or has run out' }, 410, cors);
  if (await mailNote(env, n)) return json({ ok: true }, 200, cors);
  await env.DB.prepare('INSERT OR IGNORE INTO notes (token, name, email, text, expires) VALUES (?, ?, ?, ?, ?)').bind(n.token, n.name, n.email, n.text, n.expires).run();
  return json({ error: 'That didn’t send. Try again in a while' }, 502, cors);
}
const isVerified = async (env, email, userId) => !!(await env.DB.prepare('SELECT 1 FROM verified WHERE email = ? AND user_id = ?').bind(email, userId).first());
// whether it went: the welcome email with its "Confirm your email" link (a day to use it; at most one a minute and five a day for an account)
async function sendVerify(env, userId, email, origin, change = false) {   // change: for an account that's already in use
  if (await over(env, `v1:${email}|${userId}`, 1, 60e3) && await env.DB.prepare('SELECT 1 FROM verifies WHERE user_id = ? AND email = ? AND expires > ?').bind(userId, email, now()).first()) return true;   // it's only just gone, and its link still works
  if (await over(env, `v5:${email}|${userId}`, 5, DAY) || await over(env, `${change ? 'vc' : 'v9'}:${email}`, change ? 3 : 15, DAY)) return false;   // (counted apart, so somebody asking to move to your address can't stop you signing up with it)
  const t = rand(32);
  await env.DB.prepare('INSERT INTO verifies (token, user_id, email, created, expires) VALUES (?, ?, ?, ?, ?)').bind(await hashToken(t), userId, email, now(), now() + 864e5).run();
  const sent = await post(env, email, 'Confirm your email for Tenner', verifyMail(`${placeOf(origin)}/account.html#verify=${t}`, change)).catch(() => false);
  if (!sent) await clearTries(env, `v1:${email}|${userId}`);   // (it didn't go, so asking again isn't too soon)
  return sent;
}
function verifyMail(link, change) {
  if (change) return { text: `Confirm this is your email address, and it becomes the one you sign in to Tenner with: ${link}\n\nUntil then, nothing about your account changes. The link works for a day. If you didn’t ask for this, ignore this email.\n\nTenner · tenner.stream`, html: mailShell('Confirm Your Email', 'Tap below to confirm this is your email address, and it becomes the one you sign in to Tenner with.', link, 'Confirm My Email', 'Until then, nothing about your account changes. The link works for a day. If you didn’t ask for this, ignore this email.') };
  const text = `Welcome to Tenner.\n\nConfirm this is your email address to finish making your account: ${link}\n\nThe link works for a day. If you didn’t sign up, ignore this email and nothing happens.\n\nTenner · tenner.stream`;
  const html = mailShell('Confirm Your Email', 'Welcome to Tenner. Tap below to confirm this is your email address and finish making your account. Your Watchlist and settings will be kept in step on every device you sign in on.', link, 'Confirm My Email', 'The link works for a day. If you didn’t sign up, ignore this email and nothing happens.');
  return { html, text };
}
const mailShell = (title, lede, link, cta, fine) => mailPage(title, lede, `${mailButton(link, cta)}<p class="d" style="font-size:14px;line-height:1.5;color:#66666b;margin:0">${fine}</p>`);
function resetMail(link) {
  const text = `Someone (hopefully you) asked to reset the password for your Tenner account.\n\nChoose a new password: ${link}\n\nThe link works for an hour. If you didn’t ask, ignore this email and nothing changes.\n\nTenner · tenner.stream`;
  return { reset: true, text, html: mailShell('Reset Your Password', 'Someone (hopefully you) asked to reset the password for your Tenner account.', link, 'Choose a New Password', 'The link works for an hour. If you didn’t ask, ignore this email and nothing changes.') };
}
// to the address an account had, when its email or password is changed: if it wasn't them, they need to know
const tell = async (env, ctx, id, to, what, mail) => { if (env.RESEND_API_KEY && !await over(env, `nt:${id}|${what}`, 2, DAY)) ctx.waitUntil(post(env, to, mail?.subject || `Your Tenner ${what} was changed`, { ...(mail || changedMail(what)), reset: true, warns: true }).catch(() => {})); };
function changedMail(what) {
  const text = `The ${what} for your Tenner account was just changed.\n\nIf that was you, there’s nothing to do. If it wasn’t, write to support@tenner.stream straight away.\n\nTenner · tenner.stream`;
  return { text, html: mailShell(`Your ${what === 'password' ? 'Password' : 'Email Address'} Was Changed`, `The ${what} for your Tenner account was just changed. If that was you, there’s nothing to do.`, 'mailto:support@tenner.stream', 'It Wasn’t Me', 'If it wasn’t you, tell us straight away and we’ll help you get your account back.') };
}
// a new way in was added: said to the address the account already has, if it has one that's been checked
async function tellNew(env, ctx, id, what) {
  const to = (await env.DB.prepare('SELECT COALESCE((SELECT p.email FROM passwords p JOIN verified v ON v.email = p.email AND v.user_id = p.user_id WHERE p.user_id = ?1), (SELECT email FROM users WHERE id = ?1)) AS email').bind(id).first())?.email; if (!to) return;
  const lede = `A ${what} was just added to your Tenner account, so it can be used to sign in.`, yes = 'If that was you, there’s nothing to do.', no = `If it wasn’t, open your account and remove it, then press Sign Out All under Signed In On.`;
  await tell(env, ctx, id, to, what, { subject: `A ${what} was added to your Tenner account`, text: `${lede}\n\n${yes} ${no}\n\nYour account: ${SITE}/account.html\n\nTenner · tenner.stream`, html: mailShell('A New Way to Sign In', `${lede} ${yes}`, `${SITE}/account.html`, 'Open My Account', no) });
}
// a device nobody has said was theirs (its Was This You? is still there) signing the others out would take the question with them: so it's emailed
async function tellOut(env, ctx, me) {
  await bellTables(env); if (!await env.DB.prepare("SELECT 1 FROM bells WHERE user_id = ?1 AND kind = 'signin' AND gone = 0 AND tag LIKE 'signin:%' AND id <= (SELECT MIN(id) FROM bells WHERE user_id = ?1 AND ref = ?2 AND tag LIKE 'signin:%')").bind(me.id, me.token).first()) return;
  const to = await addressOf(env, me.id); if (to) await tell(env, ctx, me.id, to, 'sign-ins', outMail());
}
function outMail() {
  const lede = 'A device that just signed in to your Tenner account has signed out one or more of your others.', yes = 'If that was you, there’s nothing to do.', no = 'If it wasn’t, reset your password: that signs it out.';
  return { subject: 'Was this you? Your devices were signed out', text: `${lede}\n\n${yes} ${no}\n\nYour account: ${SITE}/account.html\n\nTenner · tenner.stream`, html: mailShell('Was This You?', `${lede} ${yes}`, `${SITE}/account.html`, 'Open My Account', no) };
}
const addressOf = async (env, id) => (await env.DB.prepare('SELECT COALESCE((SELECT p.email FROM passwords p JOIN verified v ON v.email = p.email AND v.user_id = p.user_id WHERE p.user_id = ?1), (SELECT email FROM users WHERE id = ?1)) AS email').bind(id).first())?.email;
// an account's been deleted: the last email it's sent, as the address goes with it
function goneMail() {
  const lede = 'Your Tenner account has been deleted, with your Watchlist, ratings and everything else in it. Thanks for giving us a go.', no = 'If that wasn’t you, tell us at support@tenner.stream. We can’t bring the account back, but we’d want to know. You’re welcome to make a new one any time.';
  return { subject: 'Your Tenner account has been deleted', text: `${lede}\n\n${no}\n\nTenner · tenner.stream`, html: mailShell('Your Account Is Gone', lede, SITE, 'Open Tenner', no) };
}
// a new password doesn't stop the account's other ways in, so what they are is said
function stillMail(n, google) {
  const l = [n && (n > 1 ? `${n} passkeys` : 'a passkey'), google && 'Google'].filter(Boolean).join(' and '), lede = `Your Tenner password was just reset, and every device was signed out. Your account can still be opened with ${l}.`, no = 'If you don’t recognise one of those, open your account and remove it.';
  return { subject: 'Your Tenner password was reset', text: `${lede}\n\n${no}\n\nYour account: ${SITE}/account.html\n\nTenner · tenner.stream`, html: mailShell('Your Password Was Reset', lede, `${SITE}/account.html`, 'Check My Account', no) };
}
// somebody without their passkey or Google has asked to go without it (making sure it's you, above)
function laterMail() {
  const lede = 'Someone signed in to your Tenner account asked to change it without your passkey or Google sign-in. In three days, their device will be able to.', yes = 'If that was you, there’s nothing to do.', no = 'If it wasn’t, open your account, press Sign Out All under Signed In On, and it won’t happen.';
  return { subject: 'Was this you? A change to your Tenner account', text: `${lede}\n\n${yes} ${no}\n\nYour account: ${SITE}/account.html\n\nTenner · tenner.stream`, html: mailShell('Was This You?', `${lede} ${yes}`, `${SITE}/account.html`, 'Open My Account', no) };
}
async function takeChallenge(env, id) {
  if (/:/.test(str(id))) throw new Error('That took too long. Try again');   // (pw:, t: and wait: are kept there too, and aren't passkeys')
  // consume the challenge in one step, so the same one can never be accepted twice
  const ch = await env.DB.prepare('DELETE FROM challenges WHERE id = ? RETURNING *').bind(str(id)).first();
  await env.DB.prepare('DELETE FROM challenges WHERE expires < ?').bind(now()).run();   // and sweep the expired ones
  if (!ch || ch.expires < now()) throw new Error('That took too long. Try again');
  return ch;
}
// which alerts you want and when to stay quiet (Settings, signed in): { off: ['a' arrivals, 'e' episodes, 'l' leaving,
// 'p' cheaper], quiet: [from hour, to hour] or null }
export function alertPrefs(st = {}) {
  st ||= {};
  const off = [['alarr', 'a'], ['alep', 'e'], ['alleave', 'l'], ['alprice', 'p']].filter(([k]) => st[k] === false).map(([, c]) => c);
  const q = String(st.quiet || '').match(/^(\d{1,2})-(\d{1,2})$/);
  return { off, quiet: q && +q[1] < 24 && +q[2] < 24 ? [+q[1], +q[2]] : null };
}
// the alerts on every device signed in to this account follow the account's Watchlist
async function syncAlerts(env, userId, watch, al, conn) {
  if (!env.PUSH) return;
  const subs = (await env.DB.prepare('SELECT sub_key FROM pushsubs WHERE user_id = ?').bind(userId).all()).results;
  for (const { sub_key } of subs) {
    const v = await env.PUSH.get(sub_key, 'json');
    if (!v) { await unlinkAlerts(env, sub_key); continue; }
    if (v.watch?.length === watch.length && v.watch.every((k, i) => k === watch[i]) && JSON.stringify(v.al || null) === JSON.stringify(al)) continue;
    if (await alertsFull(env, userId, conn)) return;   // (tomorrow's first save puts it right)
    await env.PUSH.put(sub_key, JSON.stringify({ ...v, watch, al })); await stillLinked(env, sub_key);
  }
}
// just written: if the account was deleted, or the device signed out, at that moment, what was written goes too
export async function stillLinked(env, key) {
  if (await env.DB.prepare('SELECT 1 FROM pushsubs WHERE sub_key = ?').bind(key).first()) return true;
  await env.PUSH.delete(key).catch(() => new Promise((r) => setTimeout(r, 1100)).then(() => env.PUSH.delete(key)));   // (one write a second to a key)
  return false;
}
// a device turning its alerts off
export const unlinkAlerts = (env, subKey) => alertsTable(env).then(() => env.DB.batch(['pushsubs', 'pushses'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE sub_key = ?`).bind(subKey))));
// a device turning alerts on while signed in: remember whose it is
export async function linkAlerts(req, env, subKey) {
  if (!env.DB) return null;
  const me = await sessionUser(req, env).catch(() => null);
  if (!me) return null;
  await alertsTable(env);   // (only while it's still signed in)
  await env.DB.batch([env.DB.prepare('INSERT INTO pushsubs (sub_key, user_id) SELECT ?, user_id FROM sessions WHERE token = ? ON CONFLICT(sub_key) DO UPDATE SET user_id = excluded.user_id').bind(subKey, me.token),
    env.DB.prepare('INSERT OR REPLACE INTO pushses (sub_key, token) SELECT ?, token FROM sessions WHERE token = ?').bind(subKey, me.token)]);
  const d = await env.DB.prepare('SELECT data FROM userdata WHERE user_id = ?').bind(me.id).first();
  if (!d) return null;
  const data = JSON.parse(d.data);
  return { watch: (data.watchlist || []).map((x) => x.k), al: alertPrefs(data.settings) };
}
// used by the staff page (staff.js)
export { b64u, str, rand, sha, hashToken, sessionUser, dropAlerts, eraseUser, forgetPending, isVerified, resetMail };
