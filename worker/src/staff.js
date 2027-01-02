// Tenner's staff page (tenner.stream/staff): looking after accounts. One Tenner account can use it, by being signed in to
// it: the only row the `staff` table can hold. That row is put in by hand, in the database: nothing here can write to it,
// and every request checks it. Anyone else gets the answer a page that isn't there would give.
//   GET  /staff/overview                totals, accounts that need a look, ones opened lately, what was done last
//   GET  /staff/find?q=                 up to ten accounts by name or email
//   GET  /staff/held?kind=              everyone locked, suspended or banned
//   GET  /staff/log?kind=&before=       what was done, newest first
//   GET  /staff/account/:id             one account. Never its Watchlist, notes, passwords, passkeys or sessions' codes
//   POST /staff/account/:id/:action     reset, signout, lock, suspend, lift, ban, delete
//   POST /staff/unban                   { email }: lifts a ban whose account has been deleted
// The rest of this file is what the accounts service asks before it lets anyone in: gate(), held(), lockedIn() and barred().
import { b64u, str, rand, sha, hashToken, sessionUser, unproved, over, dropAlerts, eraseUser, forgetPending, isVerified, post, resetMail, capped } from './auth.js';

const SITE = 'https://tenner.stream', HELP = 'support@tenner.stream', DAY = 864e5, KEEP = 365;   // days the log is kept
const now = () => Date.now();
const all = async (q) => (await q.all()).results;
class Say extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

// ---------- the tables (made when they're first needed; each statement only adds) ----------
export const TABLES = [
  'CREATE TABLE IF NOT EXISTS staff (one INTEGER PRIMARY KEY CHECK (one = 1), user_id TEXT NOT NULL)',   // one row, ever
  `CREATE TABLE IF NOT EXISTS holds (user_id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('lock', 'suspend', 'ban')), until INTEGER, at INTEGER NOT NULL)`,
  'CREATE TABLE IF NOT EXISTS bans (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS bans_user ON bans(user_id)',
  `CREATE TABLE IF NOT EXISTS stafflog (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, staff_id TEXT NOT NULL, action TEXT NOT NULL, user_id TEXT NOT NULL, name TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '')`,
  'CREATE INDEX IF NOT EXISTS stafflog_user ON stafflog(user_id, id)',
];
const RULES = [
  // the log can only be added to: the database itself refuses to change a line, or to remove one before its year is up
  `CREATE TRIGGER IF NOT EXISTS stafflog_fixed BEFORE UPDATE ON stafflog BEGIN SELECT RAISE(ABORT, 'The staff log cannot be changed'); END`,
  `CREATE TRIGGER IF NOT EXISTS stafflog_kept BEFORE DELETE ON stafflog WHEN OLD.at > (CAST(strftime('%s', 'now') AS INTEGER) - ${KEEP} * 86400) * 1000 BEGIN SELECT RAISE(ABORT, 'The staff log cannot be changed'); END`,
];
// (each remembered only once it's done: a request must never wait on another one's work. Signing in needs the tables, never the rules)
let made = false, ruled = false;
const make = (env, l) => env.DB.batch(l.map((q) => env.DB.prepare(q)));
const tables = async (env) => { if (!made) { await make(env, TABLES); made = true; } };
const rules = async (env) => { await tables(env); if (!ruled) { await make(env, RULES); ruled = true; } };
// what's run out, every hour: suspensions that have ended, and lines of the log over a year old
export async function tidy(env) {
  await rules(env);
  await env.DB.batch([env.DB.prepare('DELETE FROM holds WHERE until < ?').bind(now()), env.DB.prepare('DELETE FROM stafflog WHERE at < ?').bind(now() - (KEEP + 1) * DAY)]);
}

// ---------- what the accounts service asks ----------
// a lock, suspension or ban that's in force on an account now, or null
export async function held(env, id) {
  await tables(env);
  return env.DB.prepare('SELECT kind, until, at FROM holds WHERE user_id = ? AND (until IS NULL OR until > ?)').bind(id, now()).first();
}
export async function heldIds(env) {
  await tables(env);
  return new Set((await all(env.DB.prepare('SELECT user_id FROM holds WHERE until IS NULL OR until > ?').bind(now()))).map((x) => x.user_id));
}
const ukDate = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });
const ukTime = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });
// stops a sign-in to an account that's suspended or banned, saying why it can't be used but never the reason given. A locked one
// can sign in, and is then told it's locked (lockedIn). What would change one says so instead (locked): moving its Google account, or confirming an email
export async function gate(env, id, locked = '') {
  const h = await held(env, id); if (!h || (h.kind === 'lock' && !locked)) return;
  if (h.kind === 'lock') throw new Error(`${locked}. Email ${HELP} for help`);
  if (h.kind === 'ban') throw new Error(`This account has been closed to sign-ins. If you think that’s a mistake, email ${HELP}`);
  throw new Error(`This account is suspended${h.until ? ` until ${ukDate(h.until)} at ${ukTime(h.until)}` : ''}. If you think that’s a mistake, email ${HELP}`);
}
// whether this session (its hash) is signed in to a locked account: it stays signed in, but all it can do is sign out
export async function lockedIn(env, token) {
  await tables(env); return !!await env.DB.prepare(`SELECT 1 FROM sessions s JOIN holds h ON h.user_id = s.user_id WHERE s.token = ? AND h.kind = 'lock'`).bind(token).first();
}
// a banned address, however it's written: capitals, +tags and Gmail's dots don't make it another one. Kept only as a scrambled code
const plain = (email) => { let [n, d] = String(email).trim().toLowerCase().split('@'); n = n.split('+')[0]; if (d === 'googlemail.com') d = 'gmail.com'; if (d === 'gmail.com') n = n.replace(/\./g, ''); return `${n}@${d}`; };
const banId = async (kind, v) => b64u(await sha(`tenner-ban|${kind}|${kind === 'email' ? plain(v) : v}`));
export async function barred(env, { email, google } = {}, id = '') {
  await tables(env);
  const ids = await Promise.all([email && banId('email', email), google && banId('google', google)].filter(Boolean));
  for (const b of ids) if (await env.DB.prepare('SELECT 1 FROM bans WHERE id = ? AND user_id != ?').bind(b, id).first()) throw new Error(`That email can’t be used for a Tenner account. If you think that’s a mistake, email ${HELP}`);
}

// ---------- who can use it ----------
// (the accounts service says so with that account's own data, which is what makes the Staff Portal button show)
export async function isStaff(env, id) { await tables(env); return !!await env.DB.prepare('SELECT 1 FROM staff WHERE user_id = ?').bind(id).first(); }
async function member(req, env) {
  const me = await sessionUser(req, env);
  if (!me) {
    const t = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
    if (t.length >= 20 && await lockedIn(env, await hashToken(t))) throw new Say('Your account is locked', 423);   // still signed in, so not a 401
    throw new Say('Signed out', 401);
  }
  if (!await isStaff(env, me.id)) throw new Say('Not found', 404);
  await rules(env);   // nothing is done here without a log that can't be changed
  return me;
}

// ---------- what staff can see ----------
const LIVE = '(h.until IS NULL OR h.until > ?1)';
const ROW = `SELECT u.id, u.name, u.hue, COALESCE(p.email, u.email) AS email, CASE WHEN ${LIVE} THEN h.kind END AS kind, CASE WHEN ${LIVE} THEN h.until END AS until, h.at AS held_at
  FROM users u LEFT JOIN passwords p ON p.user_id = u.id LEFT JOIN holds h ON h.user_id = u.id`;
const person = (r) => ({ id: r.id, name: r.name, hue: r.hue, email: r.email || null, kind: r.kind || null, until: r.until || null, held_at: r.kind ? r.held_at : null });
const line = (r) => ({ id: r.id, at: r.at, action: r.action, user: r.live ? r.user_id : null, name: r.name, reason: r.reason, detail: r.detail });
const LOG = 'SELECT l.*, u.id AS live FROM stafflog l LEFT JOIN users u ON u.id = l.user_id';
const logged = (env, who, action, u, reason = '', detail = '') => env.DB.prepare('INSERT INTO stafflog (at, staff_id, action, user_id, name, reason, detail) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(now(), who.id, action, u.id, u.name, reason, detail);

async function overview(env) {
  const t = now(), n = (q, ...b) => env.DB.prepare(q).bind(...b).first().then((r) => r.n);
  const [total, joined, active, restricted, look, recent, latest] = await Promise.all([
    n('SELECT COUNT(*) AS n FROM users'), n('SELECT COUNT(*) AS n FROM users WHERE created > ?', t - 7 * DAY), n('SELECT COUNT(DISTINCT user_id) AS n FROM sessions WHERE seen > ?', t - 7 * DAY),
    n('SELECT COUNT(*) AS n FROM holds h WHERE until IS NULL OR until > ?', t),
    all(env.DB.prepare(`${ROW} WHERE h.kind IN ('lock', 'suspend') AND ${LIVE} ORDER BY h.at DESC LIMIT 8`).bind(t)),
    all(env.DB.prepare(`${ROW} JOIN (SELECT user_id, MAX(id) AS last FROM stafflog WHERE action = 'view' GROUP BY user_id) v ON v.user_id = u.id ORDER BY v.last DESC LIMIT 6`).bind(t)),
    all(env.DB.prepare(`${LOG} WHERE l.action != 'view' ORDER BY l.id DESC LIMIT 8`))]);
  return { total, joined, active, restricted, look: look.map(person), recent: recent.map(person), log: latest.map(line), counts: await counts(env) };
}
async function counts(env) {
  const c = { lock: 0, suspend: 0, ban: 0 };
  for (const r of await all(env.DB.prepare('SELECT kind, COUNT(*) AS n FROM holds WHERE until IS NULL OR until > ? GROUP BY kind').bind(now()))) c[r.kind] = r.n;
  return c;
}
async function find(env, who, q) {
  q = q.trim().slice(0, 100); if (q.length < 2) return { people: [], more: false };
  if (await over(env, `sf:${who.id}`, 600, 36e5)) throw new Say('That’s a lot of searches. Wait a while, then try again', 429);
  const like = q.toLowerCase(), caps = like.replace(/(^|[^\p{L}\p{M}])(\p{L})/gu, (m, a, b) => a + (b > '\x7f' ? b.toUpperCase() : b)), l =   // (the database only makes plain letters small: É stays É)
    await all(env.DB.prepare(`${ROW} WHERE (instr(lower(u.name), ?2) OR instr(lower(u.name), ?3) OR instr(lower(p.email), ?2) OR instr(lower(u.email), ?2)) ORDER BY u.name COLLATE NOCASE, u.id LIMIT 11`).bind(now(), like, caps));
  // an email that's banned though its account has gone: it can still be lifted
  const left = !l.length && /^\S+@\S+\.\S+$/.test(q) && await env.DB.prepare('SELECT 1 FROM bans WHERE id = ?').bind(await banId('email', q)).first();
  return { people: l.slice(0, 10).map(person), more: l.length > 10, ...(left ? { banned: q } : {}) };
}
async function account(env, who, id) {
  const r = await env.DB.prepare(`${ROW.replace('SELECT u.id', 'SELECT u.created, u.share_id, u.google_sub, u.email AS gmail, p.email AS pmail, u.id')} WHERE u.id = ?2`).bind(now(), id).first();
  if (!r) throw new Say('That account isn’t there any more', 404);
  const [ok, keys, devices, history] = await Promise.all([r.pmail ? isVerified(env, r.pmail, id) : false, env.DB.prepare('SELECT COUNT(*) AS n FROM passkeys WHERE user_id = ?').bind(id).first(),
    all(env.DB.prepare('SELECT label, created, seen FROM sessions WHERE user_id = ? ORDER BY seen DESC LIMIT 20').bind(id)), all(env.DB.prepare(`${LOG} WHERE l.user_id = ? AND l.action != 'view' ORDER BY l.id DESC LIMIT 50`).bind(id))]);
  return { ...person(r), created: r.created, seen: devices[0]?.seen || null, password: r.pmail || null, confirmed: r.pmail ? ok : null, google: r.google_sub ? r.gmail || true : null, passkeys: keys.n, shared: !!r.share_id,
    devices, history: history.map(line), you: who.id === id };
}

// ---------- what staff can do ----------
const WHY = new Set(['lock', 'suspend', 'ban', 'delete']);
async function act(env, ctx, who, id, action, body) {
  const u = await account(env, who, id), reason = str(body.reason).trim().slice(0, 300), t = now();
  if (u.you) throw new Say('You can’t do this to your own account here', 403);
  if (WHY.has(action) && !reason) throw new Say('Add a reason first');
  // these can't be taken back, or shut somebody out: a staff device left open isn't enough
  if ((action === 'delete' || action === 'ban') && await unproved(env, who)) throw new Say('For this, sign out, sign back in, then try again within 10 minutes', 403);
  if (await over(env, `sa:${who.id}`, 120, 36e5)) throw new Say('That’s a lot of changes. Wait a while, then try again', 429);
  const db = (q, ...b) => env.DB.prepare(q).bind(...b), log = (detail = '') => logged(env, who, action, u, reason, detail);
  const out = () => [db('DELETE FROM sessions WHERE user_id = ?', id), db('DELETE FROM resets WHERE user_id = ?', id), ...forgetPending(env, id)], n = u.devices.length;
  if (action === 'reset') {
    if (!u.password || !u.confirmed) throw new Say(u.password ? 'They haven’t confirmed that email address yet, so a reset can’t be sent to it' : 'They don’t use a password, so there’s nothing to reset');
    if (u.kind && u.kind !== 'lock') throw new Say('Lift this first: a reset won’t let them in');
    if (!env.RESEND_API_KEY) throw new Say('Email isn’t set up', 503);
    if (await over(env, `m1:${u.password}`, 1, 60e3) || await over(env, `m3:${u.password}`, 3, 36e5)) throw new Say('They’ve just been sent one. Wait a while, then try again', 429);
    const link = rand(32);
    await env.DB.batch([db('INSERT INTO resets (token, user_id, expires) VALUES (?, ?, ?)', await hashToken(link), id, t + 36e5), log()]);
    if (!await post(env, u.password, 'Reset your Tenner password', resetMail(`${SITE}/account.html#reset=${link}&e=${encodeURIComponent(u.password)}`)).catch(() => false)) {
      await logged(env, who, 'reset-failed', u).run(); throw new Say('The email didn’t send. Try again later', 502);
    }
  } else if (action === 'signout') {
    await env.DB.batch([...out(), log(String(n))]); await dropAlerts(env, id);
  } else if (action === 'lock' || action === 'suspend' || action === 'ban') {
    if (action === 'lock' && u.kind) throw new Say(`This account is already ${u.kind === 'lock' ? 'locked' : u.kind === 'ban' ? 'banned' : 'suspended'}`);
    if (action !== 'ban' && u.kind === 'ban') throw new Say('Lift the ban first');
    if (action === 'suspend' && u.kind === 'lock') throw new Say('Unlock it first: a suspension ends by itself, and the lock would go with it');
    const days = [0, 1, 7, 30].includes(body.days) ? body.days : null; if (action === 'suspend' && days === null) throw new Say('Choose how long first');
    const until = action === 'suspend' && days ? t + days * DAY : null;
    const bans = action !== 'ban' ? [] : await Promise.all([u.confirmed && ['email', u.password], typeof u.google === 'string' && ['email', u.google], u.google && ['google', (await db('SELECT google_sub AS g FROM users WHERE id = ?', id).first())?.g]].filter(Boolean).map(([k, v]) => banId(k, v)));
    await env.DB.batch([db('INSERT OR REPLACE INTO holds (user_id, kind, until, at) VALUES (?, ?, ?, ?)', id, action, until, t),
      ...bans.map((b) => db('INSERT OR IGNORE INTO bans (id, user_id, at) VALUES (?, ?, ?)', b, id, t)), ...(action === 'lock' ? forgetPending(env, id) : out()), log(action === 'suspend' ? until ? String(until) : 'open' : '')]);
    await dropAlerts(env, id);
  } else if (action === 'lift') {
    if (!u.kind) throw new Say('There’s nothing to lift');
    // an address another banned account shares stays banned, for that account
    const own = new Set((await all(db('SELECT id FROM bans WHERE user_id = ?', id))).map((b) => b.id)), kept = [];
    if (own.size) for (const r of await all(db(`SELECT h.user_id AS id, v.email AS pmail, u.google_sub AS g, u.email AS gmail FROM holds h JOIN users u ON u.id = h.user_id LEFT JOIN passwords p ON p.user_id = u.id
      LEFT JOIN verified v ON v.email = p.email AND v.user_id = u.id WHERE h.kind = 'ban' AND h.user_id != ? ORDER BY h.at DESC LIMIT 1000`, id)))
      for (const b of await Promise.all([r.pmail && banId('email', r.pmail), r.g && r.gmail && banId('email', r.gmail), r.g && banId('google', r.g)].filter(Boolean))) if (own.has(b)) kept.push([b, r.id]);
    await env.DB.batch([db('DELETE FROM holds WHERE user_id = ?', id), db('DELETE FROM bans WHERE user_id = ?', id), ...kept.map(([b, who2]) => db('INSERT OR IGNORE INTO bans (id, user_id, at) VALUES (?, ?, ?)', b, who2, t)), log(u.kind)]);
  } else if (action === 'delete') {
    if (str(body.confirm).trim().toLowerCase() !== 'delete') throw new Say('Type the word delete to confirm');
    await log().run();   // written down first, so it can't go without a record
    await eraseUser(env, ctx, id);   // (its hold goes with it; a ban stays: the same email still can't sign up)
    return { gone: true };
  } else throw new Say('Not found', 404);
  return { account: await account(env, who, id) };
}

// ---------- the routes ----------
export async function staffRoute(req, env, ctx, url, json, cors, origin) {
  const send = (o, status = 200) => json(o, status, cors), p = url.pathname.slice('/staff'.length), m = req.method;
  try {
    if (!env.DB || (origin !== SITE && origin !== env.STAFF_ORIGIN) || !['GET', 'POST'].includes(m)) throw new Say('Not found', 404);   // from tenner.stream itself, and nowhere else (STAFF_ORIGIN is for a test copy)
    if (+req.headers.get('content-length') > 2e4) throw new Say('That’s too much to send', 413);
    const who = await member(req, env), sent = m === 'POST' ? await capped(req, 2e4) : {}, body = sent && typeof sent === 'object' ? sent : {};
    if (p === '/overview' && m === 'GET') return send(await overview(env));
    if (p === '/find' && m === 'GET') return send(await find(env, who, url.searchParams.get('q') || ''));
    if (p === '/held' && m === 'GET') {
      const kind = url.searchParams.get('kind'); if (!['lock', 'suspend', 'ban'].includes(kind)) throw new Say('Not found', 404);
      return send({ people: (await all(env.DB.prepare(`${ROW} WHERE h.kind = ?2 AND ${LIVE} ORDER BY h.at DESC LIMIT 200`).bind(now(), kind))).map(person), counts: await counts(env) });
    }
    if (p === '/log' && m === 'GET') {
      const before = Math.min(+url.searchParams.get('before') || Infinity, Number.MAX_SAFE_INTEGER), views = url.searchParams.get('kind') === 'view';
      const l = await all(env.DB.prepare(`${LOG} WHERE l.id < ? AND l.action ${views ? '=' : '!='} 'view' ORDER BY l.id DESC LIMIT 51`).bind(before));
      return send({ log: l.slice(0, 50).map(line), more: l.length > 50, counts: await counts(env) });
    }
    if (p === '/unban' && m === 'POST') {
      const row = await env.DB.prepare('SELECT user_id FROM bans WHERE id = ?').bind(await banId('email', str(body.email))).first(); if (!row) throw new Say('That email isn’t banned', 404);
      if (await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(row.user_id).first()) throw new Say('Open the account to lift its ban');
      await env.DB.batch([env.DB.prepare('DELETE FROM bans WHERE user_id = ?').bind(row.user_id), logged(env, who, 'lift', { id: row.user_id, name: 'A deleted account' }, '', 'ban')]);
      return send({ ok: true });
    }
    const a = p.match(/^\/account\/([\w-]{6,64})(?:\/([a-z]{3,10}))?$/);
    if (a && !a[2] && m === 'GET') {
      if (await over(env, `sv:${who.id}`, 300, 36e5)) throw new Say('That’s a lot of accounts. Wait a while, then try again', 429);
      const u = await account(env, who, a[1]);
      await logged(env, who, 'view', u).run();   // opening an account is written down too
      return send({ account: u, counts: await counts(env) });
    }
    if (a && a[2] && m === 'POST') return send({ ...await act(env, ctx, who, a[1], a[2], body), counts: await counts(env) });
    throw new Say('Not found', 404);
  } catch (e) {
    if (e instanceof Say) return send({ error: e.message }, e.status);
    console.log('staff', p.split('/')[1], e.message); return send({ error: 'Something went wrong. Try again' }, 500);
  }
}
