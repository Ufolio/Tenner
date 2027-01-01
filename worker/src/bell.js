// Notifications: what the bell at the top right of Tenner opens, for anyone signed in. Every feature that has something to
// tell somebody goes through tellAll() below; nothing else writes to the list.
//   GET    /me/bell       { list, looks }: the newest fifty, and how many titles are kept as looked at
//   POST   /me/bell       { read: true | [ids] }, { gone: [ids] } or { id, act: 'want' | 'no' | 'me' | 'notme' }
//   POST   /me/looks      { k }: a title was opened. One opened twice or more is one to keep an eye on
//   DELETE /me/looks      forget them all
// Tables of their own, so somebody's saved things aren't rewritten each time:
//   bells   what's been said, once for each tag. One you've put away keeps its row, so it's never said again
//   looks   how many times a title's been opened, and whether you've asked to be told about it (1) or not to be (-1)
//   belled  the day each account was last gone through
// A sign-in is told to every device but the one that made it, which can't see, clear or answer it.
import { DATA, LABEL, onIt, ukNow } from './push.js';

const DAY = 864e5, KEEP = 120 * DAY, SHOWN = 50, LOOKED = 300, EACH = 20, MOST = 8;
const now = () => Date.now(), KEY = /^[mt]\d{1,9}$/, pic = (p) => (/^https:\/\/image\.tmdb\.org\//.test(p || '') ? p.slice(0, 200) : null);
const TABLES = ['CREATE TABLE IF NOT EXISTS bells (id INTEGER PRIMARY KEY, user_id TEXT NOT NULL, tag TEXT NOT NULL, kind TEXT NOT NULL, k TEXT, title TEXT NOT NULL, line TEXT NOT NULL, poster TEXT, ref TEXT, ask INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0, UNIQUE (user_id, tag))',
  'CREATE TABLE IF NOT EXISTS looks (user_id TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL, want INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, k)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS belled (user_id TEXT PRIMARY KEY, day TEXT NOT NULL) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS bells_ref ON bells(user_id, ref) WHERE ref IS NOT NULL', 'CREATE INDEX IF NOT EXISTS bells_new ON bells(user_id, at) WHERE gone = 0'];
let made = new WeakSet();
export async function bellTables(env) { if (made.has(env.DB)) return; await env.DB.batch(TABLES.map((q) => env.DB.prepare(q))); made.add(env.DB); }
export const BELL_ROWS = ['bells', 'looks', 'belled'];   // cleared with an account (auth.js)

// Adds notifications: [{ u: whose, tag, kind, k, title, line, poster, ref, ask }]. The same tag is only ever told once to one person, unless
// its ref has changed (a season's date that's moved), when it's put right and is new again. All in one statement, whatever there is to say
export async function tellAll(env, l) {
  if (!l.length) return; await bellTables(env);
  await env.DB.prepare(`INSERT INTO bells (user_id, tag, kind, k, title, line, poster, ref, ask, at)
    SELECT u.id, j.value ->> 'tag', j.value ->> 'kind', j.value ->> 'k', j.value ->> 'title', j.value ->> 'line', j.value ->> 'poster', j.value ->> 'ref', COALESCE(j.value ->> 'ask', 0), ?1 FROM json_each(?2) j JOIN users u ON u.id = j.value ->> 'u' WHERE true
    ON CONFLICT (user_id, tag) DO UPDATE SET line = excluded.line, ref = excluded.ref, at = excluded.at, read = 0 WHERE ref IS NOT excluded.ref AND gone = 0`).bind(now(), JSON.stringify(l)).run();
}

// ---------- the routes (auth.js has checked who's asking) ----------
// o: what auth.js lends: { ok, fail, body, slow(), end(token) }, end signing one of your devices out
export async function bellRoute(env, me, p, m, { ok, fail, body, slow, end }) {
  await bellTables(env); const mine = "((ref IS NULL OR ref <> ?2) AND (kind NOT IN ('signin', 'done') OR id > COALESCE((SELECT MIN(b.id) FROM bells b WHERE b.user_id = ?1 AND b.ref = ?2 AND b.tag LIKE 'signin:%'), 0)))";   // (nor sign-ins from before its own: two in a row can't answer for each other)
  if (p === '/me/bell' && m === 'GET') {
    await bellRun(env, false, me.id).catch((e) => console.log('bellRun', e.message));
    const l = await env.DB.prepare(`SELECT id, kind, k, title, line, poster, ask, at, read FROM bells WHERE user_id = ?1 AND gone = 0 AND ${mine} ORDER BY at DESC, id DESC LIMIT ${SHOWN}`).bind(me.id, me.token).all();
    return ok({ list: l.results.map((x) => ({ ...x, read: !!x.read, ask: !!x.ask })) });
  }
  if (p === '/me/looks' && m === 'GET') return ok({ looks: (await env.DB.prepare('SELECT COUNT(*) AS n FROM looks WHERE user_id = ? AND n > 0').bind(me.id).first()).n });   // only its settings ask: it's a row for every title
  if (await slow()) return fail('That’s a lot of tries. Wait a while, then try again', 429);
  if (p === '/me/looks' && m === 'DELETE') { await env.DB.batch([env.DB.prepare('DELETE FROM looks WHERE user_id = ? AND want = 0').bind(me.id), env.DB.prepare('UPDATE looks SET n = 0 WHERE user_id = ?').bind(me.id)]); return ok({ ok: true }); }
  if (p === '/me/looks' && m === 'POST') {
    const k = String(body.k || ''); if (!KEY.test(k)) return fail('That didn’t arrive as it should. Try again');
    // (once in half an hour: coming back to a page you've only just left isn't another look)
    await env.DB.prepare('INSERT INTO looks (user_id, k, n, at) SELECT id, ?2, 1, ?3 FROM users WHERE id = ?1 ON CONFLICT (user_id, k) DO UPDATE SET n = n + 1, at = excluded.at WHERE at < excluded.at - 1800000').bind(me.id, k, now()).run();
    return ok({ ok: true });
  }
  if (p !== '/me/bell' || m !== 'POST') return fail('Not found', 404);
  const ids = (l) => JSON.stringify((Array.isArray(l) ? l : []).filter(Number.isInteger).slice(0, 100)), some = 'id IN (SELECT value FROM json_each(?3))';
  if (body.read === true) await env.DB.prepare(`UPDATE bells SET read = 1 WHERE user_id = ?1 AND read = 0 AND ${mine} AND at <= ?3`).bind(me.id, me.token, Math.min(+body.to || now(), now())).run();
  else if (body.read) await env.DB.prepare(`UPDATE bells SET read = 1 WHERE user_id = ?1 AND read = 0 AND ${mine} AND ${some}`).bind(me.id, me.token, ids(body.read)).run();
  if (body.gone) await env.DB.prepare(`UPDATE bells SET read = 1, gone = 1, title = '', line = '' WHERE user_id = ?1 AND ${mine} AND ${some}`).bind(me.id, me.token, ids(body.gone)).run();
  if (!body.act) return ok({ ok: true });
  const x = await env.DB.prepare(`SELECT id, kind, k, ref FROM bells WHERE user_id = ?1 AND gone = 0 AND ${mine} AND id = ?3`).bind(me.id, me.token, +body.id || 0).first();
  if (!x) return fail('That notification has gone', 404);
    if (x.kind === 'signin' && body.act === 'me') { await env.DB.prepare('UPDATE bells SET read = 1, gone = 1 WHERE id = ?').bind(x.id).run(); return ok({ ok: true }); }
  if (x.kind === 'signin' && body.act === 'notme') { await end(x.ref); const line = 'That device has been signed out. Next, open your account and check every way to sign in: change your password if you have one, and remove anything you don’t recognise.'; await env.DB.prepare("UPDATE bells SET read = 1, kind = 'done', line = ? WHERE id = ?").bind(line, x.id).run(); return ok({ ok: true, line }); }
  if (x.k && (body.act === 'want' || body.act === 'no')) {
    const want = env.DB.prepare('INSERT INTO looks (user_id, k, n, at, want) SELECT id, ?2, 0, ?3, ?4 FROM users WHERE id = ?1 ON CONFLICT (user_id, k) DO UPDATE SET want = excluded.want').bind(me.id, x.k, now(), body.act === 'want' ? 1 : -1);
    if (body.act === 'no') await env.DB.batch([want, env.DB.prepare('UPDATE bells SET read = 1, gone = 1 WHERE user_id = ? AND k = ?').bind(me.id, x.k)]);
    else await env.DB.batch([want, env.DB.prepare('UPDATE bells SET read = 1, ask = 0 WHERE id = ?').bind(x.id)]);
    return ok({ ok: true });
  }
  return fail('That didn’t arrive as it should. Try again');
}

// Was This You?: a new sign-in, said on your other devices. (Nobody else is signed in: there's no one to tell, and a new password is emailed)
export async function signedIn(env, uid, token, label) {
  await bellTables(env);
  if (!await env.DB.prepare('SELECT 1 FROM sessions WHERE user_id = ? AND token <> ? LIMIT 1').bind(uid, token).first()) return;
  await tellAll(env, [{ u: uid, tag: `signin:${token.slice(0, 16)}`, kind: 'signin', title: 'Was this you?', line: `Someone signed in to your account on ${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${label === 'Browser' ? 'device we don’t recognise' : label}.`, ref: token }]);
}

// ---------- what's worth telling ----------
// Each account's gone through once a day, when its bell's first asked for, from when the day's own titles have landed and prices have been looked at (nobody sees one without opening Tenner, and each then has its own request's allowance): what's on its Watchlist, watched, loved
// or looked at more than once, against what's new, what's coming and what's joined a service. One reading of each file does for everybody
export async function bellRun(env, force = false, only = null) {
  if (!env.DB) return; const { day, hour } = ukNow(), early = !force && hour < 10, mark = early ? new Date(Date.parse(day) - DAY).toISOString().slice(0, 10) : day; if (!force && !only && (early || hour > 21)) return;   // (before 10 it's yesterday's turn, for whoever hadn't looked since: today's own is still to come)
  await bellTables(env);
  const { results = [] } = await env.DB.prepare(`SELECT d.user_id AS id, d.data FROM userdata d LEFT JOIN belled b ON b.user_id = d.user_id WHERE COALESCE(b.day, '') < ?1 ${only ? 'AND d.user_id = ?2' : 'AND ?2 IS NULL'} ORDER BY COALESCE(b.day, ''), d.user_id LIMIT ${EACH}`)
    .bind(mark, only).all();
  if (!results.length) return;
  const get = (p) => fetch(`${DATA}/data/${p}?v=${now()}`, { cf: { cacheTtl: 0 }, signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [fresh, joined, drops] = await Promise.all([get('new.json'), get('arrived.json'), env.PUSH?.get('meta:drops', 'json').catch(() => null)]);
  if (!fresh?.items) return;   // the site didn't answer: the next hour tries again
  const who = JSON.stringify(results.map((x) => x.id)), looked = new Map();
  for (const x of (await env.DB.prepare('SELECT user_id, k, n, want FROM looks WHERE user_id IN (SELECT value FROM json_each(?)) AND (n > 1 OR want <> 0)').bind(who).all()).results) looked.set(`${x.user_id} ${x.k}`, x);
  const had = new Map(), said = new Set();
  for (const x of (await env.DB.prepare('SELECT user_id, tag, ref FROM bells WHERE user_id IN (SELECT value FROM json_each(?))').bind(who).all()).results) { had.set(`${x.user_id} ${x.tag}`, x.ref); const a = x.tag.match(/^a:(\w+):\d+:(\w+)$/); if (a) said.add(`${x.user_id} j:${a[1]}:${a[2]}`); }
  const untold = (x) => had.get(`${x.u} ${x.tag}`) !== x.ref && !(x.kind === 'joined' && said.has(`${x.u} ${x.tag.replace(/:[^:]*$/, '')}`));
  const news = newsOf(fresh, joined, [day, mark].includes(drops?.day) ? drops.drops.map((x) => ({ ...x, day: drops.day })) : [], day).filter((x) => !early || x.kind !== 'out' || x.d < day), out = [];
  for (const { id, data } of results) { let d; try { d = JSON.parse(data); } catch { continue; } out.push(...forOne(id, d, news, (k) => looked.get(`${id} ${k}`)).filter(untold).slice(0, MOST).reverse()); }   // (the list's newest first: the most pressing goes in last)
  await tellAll(env, out);
  // something coming that isn't any more (it's out, or its date's been taken away) isn't still said to be. (Not when the list looks short)
  if (fresh.items.length > 20) await env.DB.prepare("DELETE FROM bells WHERE kind = 'soon' AND gone = 0 AND user_id IN (SELECT value FROM json_each(?1)) AND tag NOT IN (SELECT value FROM json_each(?2))").bind(who, JSON.stringify([...news.filter((x) => x.kind === 'soon').map((x) => x.tag), ...fresh.items.filter((x) => x.un || (early && x.date === day)).map((x) => `s:${x.type === 'movie' ? 'm' : 't'}${x.id}:${x.season}:${x.service}`)])).run();
  await env.DB.prepare("DELETE FROM bells WHERE kind = 'leaving' AND ref < ?2 AND user_id IN (SELECT value FROM json_each(?1))").bind(who, day).run();
  if (fresh.leaving?.length) await env.DB.prepare("DELETE FROM bells WHERE kind = 'leaving' AND gone = 0 AND ref >= ?3 AND user_id IN (SELECT value FROM json_each(?1)) AND tag NOT IN (SELECT value FROM json_each(?2))").bind(who, JSON.stringify(news.filter((x) => x.kind === 'leaving').map((x) => x.tag)), day).run();
  await env.DB.prepare(`DELETE FROM looks WHERE want = 0 AND user_id IN (SELECT value FROM json_each(?1)) AND (user_id, k) IN (SELECT user_id, k FROM (SELECT user_id, k, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY at DESC) AS r FROM looks WHERE user_id IN (SELECT value FROM json_each(?1))) WHERE r > ${LOOKED})`).bind(who).run();
  await env.DB.prepare('INSERT OR REPLACE INTO belled (user_id, day) SELECT id, ?2 FROM users WHERE id IN (SELECT value FROM json_each(?1))').bind(who, mark).run();
}
// everything there is to tell today, the most pressing first
export function newsOf(fresh, joined, drops, day) {
  const gap = (d) => Math.round((Date.parse(d) - Date.parse(day)) / DAY), k = (x) => `${x.type === 'movie' ? 'm' : 't'}${x.id}`, items = fresh.items.filter((x) => x.id && !x.un && !x.gu && /^\d{4}-\d\d-\d\d$/.test(x.date) && LABEL[x.service]), l = [];
  const on = (d) => { const t = new Date(`${d}T12:00:00Z`), f = (o) => t.toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' }); return `on ${f({ weekday: 'long' })} ${f({ day: 'numeric', month: 'long' })}`; };   // (never 'tomorrow': it may be read next week)
  for (const x of fresh.leaving || []) if (x.id && gap(x.date) >= 0 && gap(x.date) <= 3) l.push({ kind: 'leaving', k: k(x), tag: `l:${k(x)}:${x.service}`, ref: x.date, title: x.title, poster: x.poster, line: `${x.season ? `Season ${x.season}` : 'It'} leaves ${x.service === 'free' ? 'its free service' : LABEL[x.service] || 'its service'} ${on(x.date)}. There’s still time.` });
  for (const x of items) { const n = gap(x.date); if (n <= 0 && n >= -7) l.push({ kind: 'out', d: x.date, k: k(x), s: x.season || 0, on: [x.service], tag: `a:${k(x)}:${x.season || 0}:${x.service}`, title: x.title, poster: x.poster, line: x.season > 1 ? `Season ${x.season} is out now, ${onIt(x.service)}.` : `It’s here, and it’s ${onIt(x.service)}.` }); }
  for (const x of items) { const n = gap(x.date); if (n > 0 && n <= 14 && x.season > 1) l.push({ kind: 'soon', k: k(x), s: x.season, on: [x.service], tag: `s:${k(x)}:${x.season}:${x.service}`, ref: x.date, title: x.title, poster: x.poster, line: `Season ${x.season} arrives ${on(x.date)}, ${onIt(x.service)}.` }); }
  // joined a service (arrived.json): told the day after it was first seen there, if it's still there, as TMDB's lists come and go
  for (const x of joined?.items || []) if (KEY.test(x.k) && x.sure && gap(x.d) <= -1 && gap(x.d) >= -6 && !l.some((y) => y.k === x.k && y.kind === 'out')) for (const s of (x.on || []).filter((s) => LABEL[s])) l.push({ kind: 'joined', d: x.d, k: x.k, on: [s], tag: `j:${x.k}:${s}:${x.d.slice(0, 7)}`, title: x.t, poster: x.p, line: s === 'free' ? 'It’s just become free to watch.' : `It’s just arrived on ${LABEL[s]}.` });
  for (const x of drops || []) if (KEY.test(x.k) && x.price > 0) l.push({ kind: 'cheaper', k: x.k, tag: `p:${x.k}:${x.kind}:${x.price}:${(x.day || day).slice(0, 7)}`, line: `It’s now £${x.price.toFixed(2)} to ${x.kind} on ${x.on === 'AppleTV' ? 'Apple TV' : x.on}, down from £${x.was.toFixed(2)}.` });
  return l;
}
// which of it this person wants, and why
export function forOne(u, d, news, look) {
  const set = d.settings || {}, saved = new Map((d.watchlist || []).map((x) => [x.k, x])), mine = d.services || [], has = (s) => !mine.length || mine.includes(s) || s === 'free', off = (k) => set[k] === false, out = [];
  const seen = (k) => !!d.seen?.[k]?.[0] || !!d.progress?.[k], loves = (k) => !!d.stars?.[k]?.[0];
  for (const x of news) {
    const { k } = x, l = look(k); if (d.hidden?.[k]?.[0] || l?.want === -1) continue;
    if (x.d && (saved.get(k)?.at >= Date.parse(x.d) + DAY || (x.s > 1 && d.progress?.[k]?.[0] >= x.s))) continue;   // (already out when it was saved, or being watched: that's not news)
    const w = saved.has(k) && !off('nlist'), knows = (seen(k) || loves(k)) && !off('nseen'), looks = l?.n > 1 && !off('nlook'), asked = l?.want === 1;
    let why = '', ask = false;
    if (x.kind === 'leaving' || x.kind === 'cheaper') { if (!w) continue; }
    else if (x.kind === 'joined') { if (off('nours') || !x.on.some(has) || !(w || asked || (loves(k) && !off('nseen')) || looks) || (seen(k) && !asked)) continue; why = w ? 'It’s on your Watchlist.' : asked ? 'You asked us to say.' : loves(k) ? 'You loved this one.' : 'You’ve looked at this one a few times.'; }
    else {   // a season that's out or on its way, or something on your Watchlist that's landed
      const next = x.s > 1; if (!(w || asked || (next && (knows || looks)))) continue;
      why = w ? 'It’s on your Watchlist.' : asked ? 'You asked us to say.' : knows ? loves(k) ? 'You loved this one.' : 'You’ve watched this one before.' : 'You’ve looked at this one a few times.';
      ask = x.kind === 'soon' && !w && !asked && !knows; if (x.kind === 'out' && !w && !asked && !knows && !x.on.some(has)) continue;
    }
    const t = x.title || saved.get(k)?.title; if (!t) continue;
    out.push({ u, kind: x.kind, k, tag: x.tag, ref: x.ref || null, ask: ask ? 1 : 0, title: String(t).slice(0, 200), line: why ? `${x.line} ${why}` : x.line, poster: pic(x.poster) || pic(saved.get(k)?.poster) });
  }
  return out;
}
// what's run its course: once a day, as it reads every row there is
export const bellOld = (env, t) => (ukNow().hour !== 4 ? [] : [env.DB.prepare('DELETE FROM bells WHERE at < ?').bind(t - KEEP), env.DB.prepare('DELETE FROM looks WHERE want = 0 AND at < ?').bind(t - 180 * DAY),
  ...BELL_ROWS.map((n) => env.DB.prepare(`DELETE FROM ${n} WHERE user_id NOT IN (SELECT id FROM users)`))]);
