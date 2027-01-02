// Tenner's saved things (Watchlist, watched, progress, notes, services, settings) and the account that keeps them in
// step. The names and shapes in localStorage are the ones Tenner has always used and the accounts Worker merges
// (worker/src/auth.js), so nobody loses anything: never change one without the other. frame.js (every page's frame)
// and account.js read the same things.
(() => {
  // pages go straight out, without the Worker: always over https, and tv.tenner.stream is only its notice
  if (/(^|\.)tenner\.stream$/.test(location.hostname)) { if (location.protocol === 'http:') location.replace('https:' + location.href.slice(5)); else if (/^tv\./.test(location.hostname)) location.replace('/tv'); }
  const API = 'https://api.tenner.stream';
  const mem = {};   // a browser that won't keep anything: choices last until the page is closed
  const get = (k) => { try { return localStorage.getItem(k); } catch { return mem[k] ?? null; } };
  // the alerts' own script can't read what's kept here, so whether Family Mode is on is left where it can (sw.js)
  const family = (on) => { try { caches.open('tenner-family-v1').then((c) => (on ? c.put('family', new Response('1')) : c.delete('family'))).catch(() => {}); } catch {} };
  const put = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); if (k === 'tenner-lock') family(v === '1'); return true; } catch { try { localStorage.length; } catch { mem[k] = v; } return false; } };
  const obj = (k) => { try { const x = JSON.parse(get(k) || '{}'); return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; } catch { return {}; } };
  const arr = (k) => { try { const x = JSON.parse(get(k) || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } };
  // the big lists are read many times in one drawing: each is only taken apart again once it's changed. For looking at, never for changing
  const looked = new Map(), look = (k, as = obj) => { const raw = get(k), was = looked.get(k); if (was && was.raw === raw) return was.v; const v = as(k); looked.set(k, { raw, v }); return v; };
  const say = (n) => dispatchEvent(new Event(n));
  const KINDS = ['tn:saved', 'tn:mine', 'tn:prefs', 'tn:swiped', 'tn:marks'];   // what a page hears when something kept here changes
  const MONTHS = 200 * 864e5;   // how long something taken off is remembered: longer than a device stays signed in, so an old one never brings it back
  // when a change was made: always after the one it replaces, even if that came from a device whose clock runs fast
  const stamp = (was) => Math.max(Date.now(), (+was || 0) + 1);
  // when each thing last changed, so the newest wins when two devices meet
  const sync = { get: () => ({ removed: {}, pat: {}, pt: {}, sat: 0, pfat: 0, dat: 0, ...obj('tenner-sync') }), edit(f) { const s = sync.get(); f(s); return put('tenner-sync', JSON.stringify(s)); } };

  // the Watchlist is part of your account: signed out, there's nothing to read or change. One saved here before that joins the account you sign in to
  const moved = new Set();
  const saved = {
    MAX: 500,
    all: () => (get('tenner-session') ? look('tenner-watchlist', arr) : []).filter((x) => typeof x?.k === 'string' && x.k),
    has: (k) => saved.all().some((x) => x.k === k),
    set(list) {
      if (!get('tenner-session')) return false;
      const keep = new Set(list.map((x) => x.k)), gone = saved.all().filter((x) => !keep.has(x.k));
      if (gone.length && !sync.edit((s) => { for (const x of gone) s.removed[x.k] = stamp(x.at); })) return false;   // no room to note what's gone: it would only come back
      const ok = put('tenner-watchlist', JSON.stringify(list)); say('tn:saved'); return ok;
    },
    // true: it's on now. false: it's off. null: nothing changed, because it's full or this browser won't keep anything
    toggle(t) {
      const l = saved.all(), on = l.some((x) => x.k === t.k);
      if (!on && l.length >= saved.MAX) return null;
      return saved.set(on ? l.filter((x) => x.k !== t.k) : [{ k: t.k, type: t.type, title: t.title, year: t.year || null, poster: t.poster || null, at: stamp(Math.max(sync.get().removed[t.k] || 0, seen.map()[t.k]?.[1] || 0)) }, ...l]) ? !on : null;
    },
    // what's still there to watch. A watched title leaves (seenoff), unless it was put on, or kept, after it was watched: waiting for its next season
    due() { const m = prefs.get().seenoff === false ? {} : seen.map(); return saved.all().filter((x) => !m[x.k]?.[0] || (x.on || x.at || 0) >= m[x.k][1]); },
    keep(k) { saved.set(saved.all().map((x) => x.k === k ? { ...x, on: undefined, at: stamp(Math.max(x.at || 0, seen.map()[k]?.[1] || 0)) } : x)); },
    // puts a title straight after another, or first. Accounts keep the list newest first and trust the newer copy of a title, so times only ever go up
    move(k, after) {
      const on = new Set(saved.due().map((y) => y.k)), l = saved.all(), x = l.find((y) => y.k === k), r = l.filter((y) => y !== x && on.has(y.k)); if (!x) return;
      r.splice(after ? r.findIndex((y) => y.k === after) + 1 : 0, 0, x);
      for (let i = r.length - 2; i >= 0; i--) if ((r[i].at || 0) <= (r[i + 1].at || 0)) { r[i] = { ...r[i], at: (r[i + 1].at || 0) + 1, on: r[i].on || r[i].at }; moved.add(r[i].k); }
      saved.set([...r, ...l.filter((y) => y !== x && !on.has(y.k))].sort((a, b) => (b.at || 0) - (a.at || 0)));
    },
  };
  // watched, not interested and notes: { k: [value, when, title, year, poster] }
  const marks = (key, MAX = 1000, LOST = MAX > 1000 ? 200 : MAX) => ({   // LOST: how many taken off are remembered (Show Again can bring back a whole list at once)
    MAX, count: () => Object.values(look(key)).filter((v) => v?.[0]).length, map: () => look(key), get(k) { const v = look(key)[k]; return v?.[0] ? v : null; }, has(k) { return !!this.get(k); },
    list: () => Object.entries(look(key)).filter(([, v]) => v?.[0]).sort((a, b) => b[1][1] - a[1][1]).map(([k, v]) => ({ k, v: v[0], at: v[1], title: v[2] || '', year: v[3] || null, poster: v[4] || null, type: k[0] === 'm' ? 'movie' : 'tv' })),
    set(t, v) {
      const m = obj(key), old = Date.now() - MONTHS, on = !!m[t.k]?.[0];
      m[t.k] = [v || 0, stamp(Math.max(m[t.k]?.[1] || 0, key === 'tenner-seen' && saved.all().find((x) => x.k === t.k)?.at || 0)), String(t.title || '').slice(0, 200), t.year ? String(t.year).slice(0, 4) : null, t.poster || null];
      for (const [k, x] of Object.entries(m)) if (!x?.[0] && x?.[1] < old) delete m[k];
      if (!v && !get('tenner-session')) delete m[t.k];   // signed out, taking a mark off leaves nothing behind to undo your account's own
      const ks = Object.keys(m), off = ks.filter((k) => !m[k][0]);
      if (v && !on && ks.length - off.length > MAX) return false;   // full: nothing of yours is dropped to make room
      if (off.length > LOST) off.filter((k) => k !== t.k).sort((a, b) => m[a][1] - m[b][1]).slice(0, off.length - LOST).forEach((k) => delete m[k]);   // (what's been taken off is kept apart, until your account knows)
      const ok = put(key, JSON.stringify(m)); say('tn:marks'); return ok;
    },
  });
  const seen = marks('tenner-seen', 3000), hidden = marks('tenner-hidden'), notes = marks('tenner-notes');
  const lit = (m) => Object.values(m).filter((v) => v?.[0]).length;
  const stars = {
    MAX: 1900, count: () => lit(stars.map()),   // (an account holds 2,000, counting those lately taken off)
    map: () => obj('tenner-stars'), has: (k) => !!look('tenner-stars')[k]?.[0],
    add(l, again) { const m = stars.map(); let room = stars.MAX - lit(m); const n = l.filter((k) => m[k]?.[0] ? again : room-- > 0); for (const k of n) m[k] = [1, stamp(m[k]?.[1])]; if (!n.length || !put('tenner-stars', JSON.stringify(m))) return 0; say('tn:saved'); return n.length; },   // many at once, from an import or from Settling In (again: those loved already move to the front)
    toggle(k) {
      const m = stars.map(), on = !m[k]?.[0], old = Date.now() - MONTHS; if (on && lit(m) >= stars.MAX) return null; m[k] = [on ? 1 : 0, stamp(m[k]?.[1])];
      for (const [x, v] of Object.entries(m)) if (!v?.[0] && v?.[1] < old) delete m[x];
      if (!on && !get('tenner-session')) delete m[k];
      const ok = put('tenner-stars', JSON.stringify(m)); say('tn:saved'); return ok ? on : null;
    },
  };
  // your ratings, from 1 to 5, of what you've watched: { k: [n, when] }, 0 once it's been taken off
  const rates = {
    map: () => look('tenner-rates'), get: (k) => rates.map()[k]?.[0] || 0,
    set(k, n) {
      const m = obj('tenner-rates'), old = Date.now() - MONTHS; m[k] = [n, stamp(m[k]?.[1])]; for (const [x, v] of Object.entries(m)) if (!v?.[0] && v?.[1] < old) delete m[x];
      if (Object.values(m).filter((v) => v?.[0]).length > 3000) return false; const ok = put('tenner-rates', JSON.stringify(m)); say('tn:marks'); return ok;
    },
    add(o) { const m = rates.map(), n = Object.entries(o).filter(([k]) => !m[k]?.[0]), room = 3000 - Object.values(m).filter((v) => v?.[0]).length, l = n.slice(0, Math.max(0, room)), to = { ...m }; for (const [k, v] of l) to[k] = [v, stamp(m[k]?.[1])]; if (!l.length || !put('tenner-rates', JSON.stringify(to))) return 0; say('tn:marks'); return l.length; },   // many at once, from an import: the ones you've given here stay
  };
  const swipes = {
    map: () => obj('tenner-swipes'),
    save(m) { const ks = Object.keys(m); if (ks.length > 1500) ks.sort((a, b) => m[a][1] - m[b][1]).slice(0, ks.length - 1500).forEach((k) => delete m[k]); put('tenner-swipes', JSON.stringify(m)); say('tn:swiped'); },
    set(k, yes) { const m = swipes.map(); m[k] = [yes ? 1 : 0, stamp(m[k]?.[1])]; swipes.save(m); },
    // Start Again: skips from before now don't count, on any of your devices
    live() { const m = { ...look('tenner-swipes') }, from = prefs.get().again; for (const k in m) if (!m[k]?.[0] && m[k]?.[1] <= from) delete m[k]; return m; },
    clear() { prefs.set('again', Math.max(Date.now(), ...Object.values(swipes.map()).map((v) => +v?.[1] || 0))); swipes.save(swipes.live()); },
  };
  // how far you are in a show: [season, episode] last watched
  const progress = {
    all: () => obj('tenner-progress'), get(k) { const v = progress.all()[k]; return Array.isArray(v) && v.length === 2 ? v : null; },
    set(k, v) { const m = progress.all(); if (v) m[k] = v; else delete m[k]; put('tenner-progress', JSON.stringify(m)); if (get('tenner-session')) sync.edit((s) => { s.pat[k] = stamp(s.pat[k]); }); say('tn:saved'); },   // (signed out it has no time, so it never outranks what your account knows)
    fill(o) {   // from a backup or another device: only shows you haven't started here, saved in one go
      const m = progress.all(), ks = Object.keys(o).filter((k) => !progress.get(k)); if (!ks.length) return 0;
      for (const k of ks) m[k] = o[k]; put('tenner-progress', JSON.stringify(m)); sync.edit((s) => { for (const k of ks) s.pat[k] = (s.pat[k] || 0) + 1; }); say('tn:saved'); return ks.length;
    },
  };
  // signed out, a choice is only this device's: it never outranks the ones your account already has
  const mark = (...of) => { if (get('tenner-session')) sync.edit((s) => { for (const f of of) s[f] = stamp(s[f]); }); };
  const services = { get: () => arr('tenner-services'), set(l) { put('tenner-services', l.length ? JSON.stringify(l) : null); mark('sat'); say('tn:mine'); }, fill(l) { put('tenner-services', JSON.stringify(l)); sync.edit((s) => { s.sat = (s.sat || 0) + 1; }); say('tn:mine'); } };
  const DEF = { moves: true, ratings: true, trailers: 'here', no18: false, digest: false, spoil: false, seenoff: true, seenask: true, again: 0, alarr: true, alep: true, alleave: true, alprice: true, quiet: 'off', nlist: true, nseen: true, nlook: true, nours: true, settled: false, kind: '', told: 0, ungone: 0, lagtold: 0, laggone: 0, less: '', plan: '', weekly: '' };
  const prefs = {
    get: () => { const o = obj('tenner-settings'), p = { ...DEF }; for (const k in DEF) if (typeof o[k] === typeof DEF[k]) p[k] = o[k]; return p; },
    set(k, v, worked) { put('tenner-settings', JSON.stringify({ ...prefs.get(), [k]: v })); if (get('tenner-session')) sync.edit((s) => { if (worked) { s.pt = { ...s.pt, [k]: (s.pt[k] || 0) + 1 }; return; } const t = stamp(Math.max(s.pt[k] || 0, s.pfat)); s.pt = { ...s.pt, [k]: t }; s.pfat = t; if (k === 'digest') s.dat = stamp(s.dat); }); say('tn:prefs'); },
  };

  // ---------- the account ----------
  const SES = 'tenner-session', ACC = 'tenner-account', KEEP = 'tenner-keep', HELD = 'tenner-held', ALIVE = 'tenner-alive', HERE = 'tenner-here', UNSENT = 'tenner-unsent', LEFT = 'tenner-left', OWED = 'tenner-owed', SENT = 'tenner-sent';
  const dropKeys = () => [SES, ACC, KEEP, ALIVE, HELD, OWED, SENT, 'tenner-staff', 'tenner-signup', 'tenner-ticket', 'tenner-forgot'].forEach((k) => put(k, null));   // everything that says who's signed in
  if (Date.now() - obj(LEFT).at > 2592e6) put(LEFT, null);   // kept a month at most, whoever comes back
  { const ASKED = 'tenner-asked', was = obj(ASKED), is = {};   // an address left by a sign-up that was never finished goes after a month, and one from Forgot Password after a day, counted from when it's first seen here
    for (const [k, days] of [['tenner-forgot', 1], ['tenner-signup', 30], ['tenner-ticket', 30], ['tenner-want', 30]]) if (get(k)) { if (Date.now() - was[k] > days * 864e5) put(k, null); else is[k] = was[k] || Date.now(); }
    if (JSON.stringify(is) !== JSON.stringify(was)) put(ASKED, Object.keys(is).length ? JSON.stringify(is) : null); }
  if (!get(SES)) ['tenner-bell', 'tenner-behind', 'tenner-tonight', 'tenner-alike'].forEach((k) => get(k) && put(k, null));   // signed out by an older Tenner, which didn't know about these: they're not the next person's
  const brief = () => get(KEEP) === '0' && !!get(SES);   // signed in without "stay signed in": ends soon after the last window closes
  let beat = 0;
  const alive = () => {
    if (!brief()) { clearInterval(beat); beat = 0; return; }
    try { sessionStorage.setItem(HERE, '1'); } catch {} put(ALIVE, String(Date.now()));
    beat ||= setInterval(alive, 3e4);
  };
  addEventListener('tn:account', alive);   // signing in starts it too
  addEventListener('pagehide', () => { if (brief()) put(ALIVE, String(Date.now())); });

  // (sw.js's copies: the titles you've opened, the Watchlist kept for offline, and the pictures of both)
  const uncache = () => {
    ['tenner-api-v1', 'tenner-keep-v2', 'tenner-img-v2'].forEach((n) => window.caches?.delete(n).catch(() => {}));
    window.caches?.keys().then((l) => l.filter((n) => n.startsWith('tenner-shell-')).forEach(async (n) => { const c = await caches.open(n); for (const r of await c.keys()) if (/^\/(still|t)\//.test(new URL(r.url).pathname)) c.delete(r); })).catch(() => {});
  };
  const undraft = () => { try { sessionStorage.removeItem('tenner-draft'); } catch { /* storage blocked */ } };   // a half-written message on Contact goes with whoever wrote it
  let busy = null, busyFor = '', fails = 0, timer = 0, quiet = false, dropping = false, owed = !!get(SES) && get(OWED) !== '0', leaving = null;   // owed: something here may not have reached the account yet
  const account = {
    token: () => get(SES), stale: false, full: false,   // full: more than a day-old account may keep, so it waits here till tomorrow
    user() { try { return get(SES) ? JSON.parse(get(ACC) || 'null') : null; } catch { return null; } },
    staff: () => !!get(SES) && get('tenner-staff') === '1',   // shows the Staff Portal button; what it opens is checked by the server
    // locked by the Staff Portal: still signed in, but there's nothing you can use until it's unlocked (frame.js covers the page)
    locked: () => !!get(SES) && get(HELD) === '1',
    lock(on) { if (on === account.locked()) return; put(HELD, on ? '1' : null); say('tn:locked'); if (!on) { say('tn:saved'); soon(); } },
    // signed out, however it came about: your Watchlist and the rest leave with you (the account keeps them), and so do this device's alerts
    forget() { undraft(); dropKeys(); alive(); account.wipe(); alerts.disable(); uncache(); say('tn:locked'); say('tn:account'); },
    // Sign Out: anything not in the account yet goes there first. If it can't, you choose. True once you're out
    leave() {
      return leaving ||= (async () => {
        if (owed && !account.locked()) {
          const done = (async () => { await busy; for (let i = 0; i < 3 && owed; i++) await account.sync(); return !owed; })();   // (again if something changed on the way)
          if (!await Promise.race([done, new Promise((r) => setTimeout(r, 6000))]) && get(SES) && !confirm('Your latest changes haven’t reached your account. If you sign out now, they’ll be lost. Sign out anyway?')) return false;
        }
        if (get(SES)) { fetch(`${API}/auth/logout`, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', authorization: `Bearer ${get(SES)}` } }).catch(() => {}); account.forget(); } undraft();
        say('tn:out'); return true;
      })().finally(() => { leaving = null; });
    },
    // the account and everything in it, gone. (Already deleted on another device is the same thing)
    async drop() {
      clearTimeout(timer); dropping = true;
      try {   // (no answer: it may have gone all the same, so that's asked)
        await account.call('DELETE', '/me').catch((e) => { if (e.status) throw e; return account.call('GET', '/me').then(() => { throw e; }); });
      } catch (e) { if (!e.data?.deleted) throw e; } finally { dropping = false; }
      await Promise.race([alerts.disable(), new Promise((r) => setTimeout(r, 1500))]); put(LEFT, null); if (get(SES)) account.forget();
    },
    async call(method, path, body) {
      const t = get(SES), lost = () => { throw new TypeError('No answer'); };   // (too slow, dropped half way, or not our service's own answer: all the same as no connection)
      const r = await fetch(API + path, { method, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout?.(method === 'PUT' ? 6e4 : 3e4) }).catch(lost);
      const d = await r.json().catch(() => r.ok ? lost() : {});
      if (r.status === 401 && t && get(SES) === t && !path.startsWith('/auth/password/')) { if (owed && !d.deleted && !leaving && account.user()) put(LEFT, JSON.stringify({ who: account.user().created, at: Date.now(), data: account.local() })); account.forget(); if (!d.deleted) say('tn:outed'); else if (!dropping) say('tn:gone'); }   // (a wrong password isn't the end of a session)
      if (t && get(SES) === t) { if (r.status === 423) account.lock(true); else if (r.ok && path.startsWith('/me')) account.lock(false); }
      if (r.status === 403 && d.prove && account.prove) {   // it has to be sure it's you first: the account page asks (account.js), then this is tried again
        if (await account.prove(d.prove, path)) return account.call(method, path, body); d.error = 'Cancelled';
      }
      if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong'), { status: r.status, data: d });
      return d;
    },
    wipe() {
      clearTimeout(timer);
      ['tenner-watchlist', 'tenner-progress', 'tenner-services', 'tenner-stars', 'tenner-rates', 'tenner-others', 'tenner-swipes', 'tenner-sync', 'tenner-settings', 'tenner-recent-finds', 'tenner-like-cache', 'tenner-featured', 'tenner-alike', 'tenner-tips', 'tenner-seen', 'tenner-hidden', 'tenner-notes', 'tenner-before-all', 'tenner-place', 'tenner-bell', 'tenner-tonight', 'tenner-behind', 'tenner-part', 'tenner-kind'].forEach((k) => put(k, null));
      if (get('tenner-told')) { const t = obj('tenner-told'); for (const n of ['seen', 'off']) t[n] = (Array.isArray(t[n]) ? t[n] : []).filter((x) => /^n-/.test(x)); put('tenner-told', JSON.stringify(t)); }   // (what's been read of Tenner's own news stays: the rest was yours)
      KINDS.forEach(say);
    },
    local() {
      const s = sync.get();
      return { watchlist: saved.all(), removed: s.removed, progress: progress.all(), pat: s.pat, stars: stars.map(), rates: rates.map(), swipes: swipes.map(), services: services.get(), sat: s.sat, settings: prefs.get(), pfat: s.pfat, pt: s.pt, dat: s.dat, base: s.base, seen: seen.map(), hidden: hidden.map(), notes: notes.map() };
    },
    // send what's here, get back both sides merged; anything changed here meanwhile goes round again
    sync() {
      const t = get(SES); if (!t) return Promise.resolve(null); if (busy) return busyFor === t ? busy : busy.then(() => account.sync());   // (whoever was here before's isn't yours)
      busyFor = t;
      const was = JSON.stringify(account.local()), l = obj(LEFT), from = Date.now(); let again = false;
      // changes made here before this device was signed out from somewhere else go back to the same account, for a month
      const mine = l.data && l.who === account.user()?.created; if (l.at && !mine) put(LEFT, null);
      const first = mine ? account.call('PUT', '/me/data', { data: l.data }).then(() => put(LEFT, null), (e) => { if (e.status === 400 || e.status === 413) put(LEFT, null); }) : Promise.resolve();   // (kept until the account has them)
      busy = first.then(() => { if (get(SES) !== t) throw 0; return account.call('PUT', '/me/data', { data: JSON.parse(was) }); }).then(({ data, user, staff }) => {
        if (get(SES) !== t) return null; if (!Array.isArray(data?.watchlist)) throw 0;   // (not our service's answer: some networks put their own page in the way)
        if (!!staff !== account.staff()) { put('tenner-staff', staff ? '1' : null); say('tn:account'); }
        if (user && JSON.stringify(user) !== JSON.stringify(account.user())) { put(ACC, JSON.stringify(user)); say('tn:account'); }
        account.stale = account.full = false; fails = 0;
        if (JSON.stringify(account.local()) !== was) { again = true; const { less, weekly } = JSON.parse(was).settings; sync.edit((s) => { s.base = { less, weekly }; }); } else { take(data); owed = false; put(OWED, '0'); put(SENT, String(from)); moved.clear(); }
        return data;
      }).catch((e) => { if (get(SES) === t) { account.stale = true; account.full = e?.status === 413; if (get(OWED) !== '0') { owed = true; if (!account.locked()) { clearTimeout(timer); timer = setTimeout(account.sync, Math.min(18e5, 3e4 * 2 ** fails++)); } } say('tn:late'); } return null; }).finally(() => { busy = null; if (again || (get(SES) && get(SES) !== t)) soon(); });
      return busy;
    },
  };
  function take(d) {
    if (!d) return;
    const was = JSON.stringify(account.local()); quiet = true;
    put('tenner-watchlist', JSON.stringify(d.watchlist || [])); put('tenner-progress', JSON.stringify(d.progress || {})); put('tenner-stars', JSON.stringify(d.stars || {}));
    if (d.swipes) put('tenner-swipes', JSON.stringify(d.swipes));
    for (const n of ['seen', 'hidden', 'notes', 'rates']) if (d[n]) put(`tenner-${n}`, JSON.stringify(d[n]));
    put('tenner-services', d.services?.length ? JSON.stringify(d.services) : null);
    if (d.settings && Object.keys(d.settings).length) put('tenner-settings', JSON.stringify({ ...DEF, ...d.settings }));
    put('tenner-sync', JSON.stringify({ removed: d.removed || {}, pat: d.pat || {}, sat: d.sat || 0, pfat: d.pfat || 0, pt: d.pt || {}, dat: d.dat || 0, base: { less: d.settings?.less || '', weekly: d.settings?.weekly || '' } }));
    if (JSON.stringify(account.local()) !== was) KINDS.forEach(say);
    quiet = false;
  }
  const soon = () => { if (quiet || !get(SES)) return; owed = true; put(OWED, '1'); clearTimeout(timer); timer = setTimeout(account.sync, 1200); };
  KINDS.forEach((e) => addEventListener(e, soon));
  // the page is being left: what's changed goes now, on its own (a browser lets a page that's closing send 64 KB). It's all sent again next time, so nothing hangs on the answer
  let parted = '';
  const parting = () => {
    if (!owed || !get(SES) || leaving || account.locked()) return;
    const l = account.local(), from = +get(SENT) || 0, some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => (Array.isArray(v) ? v[1] : v) >= from)), pat = some(l.pat);
    const data = { ...l, watchlist: l.watchlist.filter((x) => (x.at || 0) >= from || moved.has(x.k)), removed: some(l.removed), pat, progress: Object.fromEntries(Object.keys(pat).map((k) => [k, l.progress[k] || null])), ...Object.fromEntries(['stars', 'rates', 'swipes', 'seen', 'hidden', 'notes'].map((n) => [n, some(l[n])])) };
    const said = JSON.stringify({ data }); if (said === parted) return; parted = said;   // (hidden and then closed: once is enough)
    fetch(`${API}/me/data`, { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json', authorization: `Bearer ${get(SES)}` }, body: said }).catch(() => { parted = ''; });
  };
  addEventListener('pagehide', parting); document.addEventListener('visibilitychange', () => { if (document.hidden) parting(); });
  // without "stay signed in", the last window closed a while ago: out, with anything unsent sent first
  { let here = null; try { here = sessionStorage.getItem(HERE); } catch {}
    if (brief() && !(Date.now() - (+get(ALIVE) || 0) < (here ? 432e5 : 18e4))) {   // (a tab brought back by the browser says it was here, so that only counts for half a day; offline counts too: what's unsent waits below)
      put(UNSENT, JSON.stringify({ t: get(SES), at: Date.now(), ...(owed ? { who: account.user()?.created, data: account.local() } : {}) }));   // (nothing unsent: the sign-in is still ended at the other end)
      dropKeys(); account.wipe(); uncache();
      addEventListener('load', () => alerts.disable());
    } }
  // what that left behind waits here until the account has it, however long the connection takes (two weeks at most)
  let sending = false, tries = 0;
  const unsent = async () => {
    const u = obj(UNSENT); if (!u.t || sending) return; if (Date.now() - u.at > 12096e5) { put(UNSENT, null); return; }
    sending = true; const headers = { 'content-type': 'application/json', authorization: `Bearer ${u.t}` };
    try {
      if (!u.data) { const r = await fetch(`${API}/auth/logout`, { method: 'POST', headers }); if (r.ok || r.status === 401) put(UNSENT, null); else throw new Error(r.status); return; }
      const r = await fetch(`${API}/me/data`, { method: 'PUT', headers, body: JSON.stringify({ data: u.data }) });
      if (r.ok && !Array.isArray((await r.json()).data?.watchlist)) throw 0;
      if (r.ok || r.status === 401) {
        put(UNSENT, null);
        if (r.status === 401 && u.who && !(await r.json().catch(() => ({}))).deleted) put(LEFT, JSON.stringify({ who: u.who, at: u.at, data: u.data }));   // that sign-in was ended elsewhere: kept for when they're next in
        if (r.ok) fetch(`${API}/auth/logout`, { method: 'POST', keepalive: true, headers }).catch(() => {});
      } else if (r.status === 400 || r.status === 413) put(UNSENT, null); else throw new Error(r.status);
    } catch { setTimeout(unsent, tries++ < 4 ? 1500 : 6e4); } finally { sending = false; }
  };
  unsent(); addEventListener('online', unsent);
  alive();
  if (get(SES)) setTimeout(account.sync, 600);
  // an account locked or unlocked while a page is open: asked when you come back to it, and every so often while you're there
  let asked = Date.now(), used = asked; const check = (gap = 8e3) => { if (document.hidden || !get(SES) || Math.abs(Date.now() - asked) < gap) return; asked = Date.now(); account.sync(); }; account.fresh = () => check();   // (and what your other devices have changed comes with it, so this one can't put it back)
  // a page left open beside another device keeps up with it, every five minutes; one nobody's touched for a quarter of an hour, every fifteen. Each asking counts towards Cloudflare's daily allowance
  document.addEventListener('visibilitychange', () => { used = Date.now(); check(); }); addEventListener('pageshow', (e) => { if (e.persisted) check(); }); for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => { const idle = Date.now() - used > 3e4; used = Date.now(); if (idle) check(12e4); }, { passive: true, capture: true });
  setInterval(() => check(Date.now() - used < 9e5 ? 3e5 : 9e5), 3e4);
  // another window changed something
  addEventListener('storage', (e) => {
    if (e.key === SES && !e.newValue) undraft();
    const n = { 'tenner-watchlist': 'tn:saved', 'tenner-progress': 'tn:saved', 'tenner-stars': 'tn:saved', 'tenner-rates': 'tn:marks', 'tenner-swipes': 'tn:swiped', 'tenner-services': 'tn:mine', 'tenner-settings': 'tn:prefs', 'tenner-seen': 'tn:marks', 'tenner-hidden': 'tn:marks', 'tenner-notes': 'tn:marks', 'tenner-session': 'tn:account', 'tenner-held': 'tn:locked', 'tenner-account': 'tn:account' }[e.key];
    if (n) { owed = true; quiet = true; say(n); quiet = false; }   // signing out here sends that window's changes too
  });

  // ---------- Watchlist alerts (web push; worker/src/push.js) and the offline copy (sw.js) ----------
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const sub = async () => { try { return await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription() || null; } catch { return null; } };
  const post = (path, body) => { const t = get(SES); return fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: JSON.stringify(body) }); };
  const watch = async (s) => { if (!(await post('/push/subscribe', { sub: s.toJSON(), watch: saved.all().map((x) => x.k) })).ok) throw new Error('subscribe'); };
  const alerts = {
    async state() {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return apple && !installed() ? 'install' : 'unsupported';
      return Notification.permission === 'denied' ? 'blocked' : (await sub()) ? 'on' : 'off';
    },
    async enable() {
      const p = await Notification.requestPermission(); if (p !== 'granted') return p === 'denied' ? 'blocked' : 'off';
      const reg = await navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready), { key } = await (await fetch(`${API}/push/key`)).json();
      if (!key) throw new Error('Alerts aren’t ready yet');
      const k = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((key.length + 3) % 4)), (c) => c.charCodeAt(0));
      const s = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }); try { await watch(s); } catch (e) { await alerts.disable(); throw e; } return 'on';
    },
    async disable() { const s = await sub(); if (s) { post('/push/unsubscribe', { endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe().catch(() => {}); } return 'off'; },
  };
  const keep = () => navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ type: 'keep', items: saved.all().map((x) => ({ k: x.k, poster: x.poster })) })).catch(() => {});
  let later = 0, told = '';   // told: the address this page has sent already. Once a page is enough: the account has the list itself
  addEventListener('tn:saved', () => { clearTimeout(later); later = setTimeout(async () => { keep(); const s = await sub(); if (s && s.endpoint !== told) watch(s).then(() => { told = s.endpoint; }, () => {}); }, 1800); });
  if ('serviceWorker' in navigator && !/^(localhost|127\.)/.test(location.hostname)) addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(keep).catch(() => {}));
  // the morning's alert puts a number on the app's icon (sw.js): once you've opened Tenner, it goes
  const read = () => { if (!document.hidden) navigator.clearAppBadge?.().catch(() => {}); }; read(); document.addEventListener('visibilitychange', read);
  if (installed()) navigator.serviceWorker?.ready.then(async (r) => { if (r.periodicSync && (await navigator.permissions?.query({ name: 'periodic-background-sync' }).catch(() => null))?.state === 'granted') await r.periodicSync.register('tenner-charts', { minInterval: 36e5 }); }).catch(() => {});

  family(get('tenner-lock') === '1');
  window.tnStore = { API, get, put, obj, look, saved, seen, hidden, notes, stars, rates, swipes, progress, services, prefs, account, alerts };
})();
