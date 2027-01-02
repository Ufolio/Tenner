// Tenner: every page of the main site (Home, New, Top 10, Tonight, Browse, Watchlist, Christmas, Settings, a title, a
// person) drawn from the hourly data files. One state, one draw(): each page is a string of HTML, and paint() changes
// only what's different on screen, so pictures, focus and scrolling stay put. Saved things live in store.js.
(() => {
  // a file that didn't arrive (a bad connection, or the minute an update goes out): the page is asked for again, three times at most
  try { const n = +sessionStorage.getItem('tenner-again') || 0; if (!window.tnStore || !window.tnFrame || !window.tnFind) { if (n < 3) { sessionStorage.setItem('tenner-again', n + 1); setTimeout(() => location.reload(), 1500 * (n + 1)); } return; } if (n) sessionStorage.removeItem('tenner-again'); } catch { /* storage off */ }
  const st = window.tnStore, { API } = st, { esc, num, many, curl, unshout, I, pages, XMAS, side: sideOf, tabs: tabsOf, me: meOf, wall: wallOf, splash: splashOf, dear, tally: tallyOf, brand: brandOf, back: backOf } = window.tnFrame, IMG = 'https://image.tmdb.org/t/p/', VER = '4.2.8';
  const $ = (q, e = document) => e.querySelector(q);
  const { aka, core, fold, foldName, sameName, hit, sift, merge, series, slips, reach } = window.tnFind;   // (search.js)
  const url = (u) => /^https:\/\//.test(u || '') ? u : '';
  const file = (u) => { const m = /\/([\w.-]+\.(?:jpg|jpeg|png|webp|svg))$/i.exec(u || ''); return m ? '/' + m[1] : ''; };
  const S = window.tnFrame.SERVICES;
  const NAME = Object.assign(Object.create(null), Object.fromEntries(S)), FREE = new Set(['BBC iPlayer', 'ITVX', 'Channel 4', '5']), ico = (k) => `svc/${k}.${k === 'free' ? 'svg' : 'webp'}`;
  const DAY = 864e5, iso = window.tnFrame?.ukDate;
  const untilOf = (ms) => [[Math.floor(ms / DAY), 'Day'], [Math.floor(ms / 36e5) % 24, 'Hour'], [Math.floor(ms / 6e4) % 60, 'Minute']].filter(([v], i) => i || v);   // for a countdown
  const UKNOW = () => Date.parse(new Date().toLocaleString('sv-SE', { timeZone: 'Europe/London' }).replace(' ', 'T') + 'Z');   // the UK's clock, as if it were UTC
  let minute = 0, day = '';   // asked thousands of times in one drawing, so it's worked out once a minute
  const today = () => { const m = Math.floor(Date.now() / 6e4); if (m !== minute) { minute = m; day = iso(m * 6e4); } return day; };
  const MONTHS = 'January February March April May June July August September October November December'.split(' '), DAYS = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');   // (written out here, not asked of the browser: see ukDate in frame.js)
  const as1 = (f) => ({ format: (x) => { if (isNaN(x)) throw new RangeError('not a date'); return f(x.getUTCDate(), MONTHS[x.getUTCMonth()], x.getUTCFullYear(), DAYS[x.getUTCDay()]); } });
  const MONTH = as1((d, m) => m === 'September' ? 'Sept' : m.slice(0, 3)), WEEKDAY = as1((d, m, y, w) => w), DATE = as1((d, m) => `${d} ${m}`), DATE_S = as1((d, m) => `${d} ${m === 'September' ? 'Sept' : m.slice(0, 3)}`), DATED = as1((d, m, y) => `${d} ${m} ${y}`);
  let LANDS;
  const landOf = (c) => (/^[A-Z]{2}$/.test(c) ? (LANDS ||= new Intl.DisplayNames(['en-GB'], { type: 'region' })).of(c) : c).replace(/ SAR China$/, '').replace('Türkiye', 'Turkey');   // (where TMDB has only its code)
  const plus = (n) => iso(Date.parse(`${today()}T12:00Z`) + n * DAY);
  const loose = (d) => /^(?!20[1-9])\d{4}-01-01$/.test(d);   // before 2010, nine in ten of TMDB's 1 Januarys only mean the year
  const when = (d) => { if (isNaN(Date.parse(d + 'T12:00Z'))) return ''; if (loose(d)) return d.slice(0, 4); const n = Math.round((Date.parse(d) - Date.parse(today())) / DAY), x = new Date(d + 'T12:00:00Z'), far = n > 180 || (n < -180 && x.getUTCFullYear() !== +today().slice(0, 4));   /* (in January, "15 December" alone would be the one just gone) */ return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : (n > 1 && n < 7 ? WEEKDAY : far ? DATED : DATE).format(x); };
  const low = (d) => when(d).replace(/^(To|Ye)/, (m) => m.toLowerCase());   // the same in the middle of a sentence
  const dateOf = (d) => DATED.format(new Date(d + 'T12:00Z'));   // the whole date, year and all
  const mins = (m) => { const h = Math.floor(m / 60), r = m % 60; return [h && `${num(h)} hr`, r && `${r} min`].filter(Boolean).join(' '); };
  const list = (a) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;

  // ---------- the data ----------
  const T = new Map(), ch = {}, ranks = {};   // every title by key (m603, t1399); the charts: ch[service].tv / .movie
  let waited = 0, built = '', genres = {}, prov = {}, prices = {}, feat = [], fresh = [], leaving = [], cinema = { now: [], soon: [] }, wished = [], made = 0, flix = {}, settledData = false, loadedAt = 0;
  const data = {};
  // the titles being promoted, one after another: each is always one of the eight on the splash until its last day. The rest are what's trending.
  // svc: whose it is. from to lead: the days it leads every page. season and out: a new season of a show that's here already, and the day Netflix and co. gave for it
  const PINS = [{ k: 't224377', svc: 'hbomax', from: '2026-12-25', lead: '2026-12-31', until: '2027-01-13',
    with: ['m671', 'm672', 'm673', 'm674', 'm675', 'm767', 'm12444', 'm12445'], ov: 'Harry, Ron and Hermione start their first year at Hogwarts, in a new series from the books.',
    x: { title: 'Harry Potter', year: 2026, img: '/zqhAvZvEQ51ocWegraztkwAEucN.jpg', bd: '/8wWi0uWbHlsp2L304PnRI4CgeHY.jpg', lg: '/yt48YkQPnutGCyCXSXkHnpRjPFM.png', g: ['Sci-Fi and Fantasy', 'Action and Adventure'] } },
  { k: 't108545', svc: 'netflix', from: '2027-01-14', lead: '2027-01-20', until: '2027-02-14', season: 2, out: '2027-01-14',
    with: [], ov: 'An alien fleet is on its way, and it can hear every plan we make. The fight to save Earth goes on in Season 2.',
    x: { title: '3 Body Problem', year: 2024, img: '/ykZ7hlShkdRQaL2aiieXdEMmrLb.jpg', bd: '/ciizJ9Okzt9tBBGK7Q3T14LFT2j.jpg', lg: '/T04v7jUheJeMcUbsbe087Swg1j.png', g: ['Sci-Fi and Fantasy', 'Mystery', 'Drama'] } }];
  let PIN = PINS.find((p) => today() <= p.until) || PINS.at(-1); const pinned = () => today() <= PIN.until;
  // the promoted season's day: from the list of what's coming while it's ahead (so a move is followed, and with no word nothing's promised), then the day it came
  const pinDay = () => { const x = PIN.season && fresh.find((f) => f.k === PIN.k); return x ? x.date : PIN.out <= today() && T.get(PIN.k)?.info?.lo?.[0] >= PIN.season ? PIN.out : ''; };   // (and once it's off the list, only when an episode of it is out)
  const key = (x) => /^\d+$/.test(String(x.id)) ? (x.type === 'tv' ? 't' : 'm') + x.id : null;
  const cut80 = (q) => [...q].slice(0, 80).join('');   // never half an emoji: that can't go in an address
  const clean = (s) => curl(String(s || '').replace(/\\(?=['"’”])/g, ''));
  function put(k, x) {
    let t = T.get(k); if (!t && !/^[mt]\d+$/.test(k)) throw new Error('not a title'); if (!t) T.set(k, t = { k, type: k[0] === 'm' ? 'movie' : 'tv', title: '', year: null, date: '', ov: '', r: 0, pop: 0, img: '', bd: '', s: [], g: [] });
    if (t.nick && x.title) { t.title = ''; t.nick = 0; }   // (a Watch Order's short name only stands in until the real one comes)
    for (const [f, v] of Object.entries(x)) if (v != null && v !== '' && !(Array.isArray(v) && !v.length) && (!t[f] || f === 'soon' || f === 'info' || (Array.isArray(t[f]) && !t[f].length))) t[f] = f === 'g' ? v.map((g) => g.replace(' & ', ' and ')) : f === 'ov' ? v.replace(/&amp;/g, '&') : f === 'title' ? unshout(v) : v;
    if (+x.year && +x.year < t.year) t.year = +x.year;   // one list has the year it reached the UK, another the year it was made: the earlier is the film's own, whichever came first
    t.title = window.tnFrame.NAMES[k] || t.title; return t;
  }
  const on = (t, s, due) => { if (!s || !NAME[s]) return; if (!due) { t.here = true; t.far = false; } if (!t.s.includes(s)) { t.s = [...t.s, s]; if (due) t.due = s; } if (t.due === s && !(due > today())) t.due = ''; };   // due: only the list of what's new and coming says so, and the day it gives
  const nowAt = (t) => t.s.length > 1 && t.due ? t.s.filter((v) => v !== t.due) : t.s;   // where it can be watched: not the service only its next season is coming to
  const chartItem = (x) => { const k = key(x); if (!k) return null; const t = put(k, { title: clean(x.title), year: +x.year || null, ov: x.overview, r: +x.rating || 0, pop: +x.popularity || 0, img: file(x.poster), bd: file(x.backdrop) }); return t; };
  // outside data as it arrives: a list of things never holds a gap, so one bad entry can't take a page with it, and its apostrophes are ours
  const tidy = (v) => { if (typeof v === 'string') return v.startsWith('http') ? v : curl(v); if (Array.isArray(v)) return typeof v[0] !== 'string' && v.some((x) => x && typeof x === 'object') ? v.filter((x) => x && typeof x === 'object').map(tidy) : typeof v[0] === 'string' ? v.map(tidy) : v; if (v && typeof v === 'object') for (const k in v) v[k] = tidy(v[k]); return v; };
  const each = (l, f) => (Array.isArray(l) ? l : []).map((x) => { try { return f(x); } catch { return null; } }).filter((x) => x);
  // what one bad file can't stop: the rest is still drawn
  const sure = (f) => { try { f(); } catch (e) { console.error(e); } };
  function build() {
    stock++; for (const n in inbox) { data[n] = inbox[n]; delete inbox[n]; } for (const t of T.values()) if (!t.far) { t.s = t.cat || []; t.due = ''; }   // where each is, from these files alone: one that's left a service since the last ones doesn't stay on it (cat: what the full catalogue said)
    const { trending, browse, featured, titles } = data, more = data['browse-more'];
    if (browse) {
      genres = Object.fromEntries(Object.entries(browse.genres || {}).filter(([, g]) => typeof g === 'string'));
      each(browse.items, (x) => { const t = put(`${x.t[0]}${x.i}`, { title: clean(x.n), year: +(x.d || '').slice(0, 4) || null, date: x.d, r: x.r, pop: x.p, img: file(x.img), g: (x.g || []).map((g) => genres[g]).filter(Boolean), xm: x.xm, v: x.v }); if (x.r) t.r = x.r; if (x.p) t.pop = x.p; (x.s || []).forEach((s) => on(t, s)); });
    }
    if (trending) {
      made = Date.parse(trending.generatedAt) || 0; flix = {}; each(trending.services, (x) => { if (/^\d{4}-\d\d-\d\d$/.test(x.flix?.date) && Array.isArray(x.flix.of)) flix[x.key] = x.flix; });
      const byName = (x, type) => { const n = fold(clean(x.title)); for (const t of T.values()) if (t.type === type && fold(t.title) === n) return t; return null; };   // a chart entry Netflix names but TMDB has no number for
      const row = (l, type, s) => { const out = [], had = new Set(); let n = 0; each(l, (x) => { const t = chartItem({ ...x, type }) || byName(x, type); if (t && had.has(t.k)) return; n++; if (!t) return; had.add(t.k); if (s) { on(t, s); if (url(x.url)) (t.at ||= {})[s] = x.url; } out.push({ k: t.k, n, mv: x.own ? undefined : x.mv, top: x.top, ...(x.own && { own: true }) }); });   // n: its real place. One with no poster yet has its name on a tile: a chart is always ten
        // a service can name the same title twice: the next most popular on that service makes it up to ten, and under FlixPatrol's name the chart says that's ours (own)
        if (out.length && n < 10 && s) out.push(...[...T.values()].filter((t) => t.type === type && t.img && t.s.includes(s) && t.due !== s && !t.soon && !had.has(t.k)).sort((a, b) => b.pop - a.pop).slice(0, 10 - n).map((t) => ({ k: t.k, n: ++n, own: !!flix[s]?.of.includes(type) })));
        return out.slice(0, 10); };
      for (const s of each(trending.services, (x) => x)) ch[s.key] = { tv: row(s.tv, 'tv', s.key), movie: row(s.movie, 'movie', s.key) };
      for (const [w, l] of Object.entries(trending.ranks || {})) ranks[w] = new Map((Array.isArray(l) ? l : []).map((id, i) => [w[0] + id, i]));
      for (const g of each(trending.gaps, (x) => x)) if (g.on && T.has(g.k)) T.get(g.k).ch = g.on;   // the free channel it's on, while TMDB hasn't said
      ch.all = { tv: row(trending.overall?.tv, 'tv'), movie: row(trending.overall?.movie, 'movie') }; ch.world = { tv: row(trending.world?.tv, 'tv'), movie: row(trending.world?.movie, 'movie') };
    }
    if (featured) feat = each(featured.items, (x) => { const t = chartItem(x); if (t) { t.bd = file(x.backdrop) || t.bd; (x.on || []).forEach((s) => on(t, s)); if (x.lg) put(t.k, { lg: file(x.lg) }); } return t?.k; });
    if (data.new) {
      const day = today(), week = plus(-7); fresh = [];
      each(data.new.items, (x) => {   // (Just Landed is the last seven days, however old the list is)
        const t = !x.un && !(x.gu && x.date <= day) && when(x.date) && chartItem(x); if (!t) return; on(t, x.service, x.date); if (x.date >= week && !fresh.some((f) => f.k === t.k)) fresh.push({ k: t.k, date: x.date, on: x.service, season: x.season }); });
      leaving = each(data.new.leaving, (x) => { const t = x.date >= day && when(x.date) && chartItem(x); if (t) on(t, x.service); return t && { k: t.k, date: x.date, on: x.service, season: x.season }; });
    }
    if (data.cinema) for (const w of ['now', 'soon']) cinema[w] = each(data.cinema[w], (x) => { const t = when(x.date) && chartItem({ ...x, type: 'movie' }); if (t) { put(t.k, { c: x.cert, date: x.date }); t.cin = t.uk = x.date; } return t?.k; });
    if (data.trakt) wished = each(data.trakt.want, (x) => { const t = chartItem(x); if (t?.type === 'movie' && !t.here) t.uk ||= x.date; return t && { k: t.k, date: /^\d{4}-\d\d-\d\d$/.test(x.date) ? x.date : '' }; });   // Trakt's most anticipated, from people all over the world: the order is theirs, the rest is TMDB's
    if (titles) { prov = { ...prov, ...titles.providers }; each(Object.entries(titles.items || {}), ([k, d]) => { d.by = stock; if (T.has(k)) detail(k, d); }); }   // (by: which build it was last in)
    // not out yet: only what nobody streams here so far. A new season of a show you can already watch is something else
    built = today(); for (const t of T.values()) if (t.soon) t.soon = '';
    for (const x of fresh) {
      const t = T.get(x.k); if (!(x.date > built) || t.here || x.season > 1) continue;
      const at = nowOn(t.info); if (!at.length) t.soon = x.date; else if (!at.includes(x.on)) t.s = t.s.filter((v) => v !== x.on);
    }
    for (const t of T.values()) if (!t.far && !t.soon) { const gone = t.info?.by && t.info.by !== stock, was = gone && asked.get(`/title/${t.k}`), at = gone ? [] : nowOn(t.info); t.out = !!gone; if (was) was.old = 1; at.forEach((v) => on(t, v)); if ((at.length || t.info?.f?.length || t.info?.fr?.length) && !at.includes('prime') && t.s.includes('prime') && !['tv', 'movie'].some((w) => (ch.prime?.[w] || []).some((x) => x.k === t.k))) t.s = t.s.filter((v) => v !== 'prime'); }   // every service its own page says it's on, not only those whose lists it's high in (and not Prime Video for a free first episode of someone else's)
    if (more) each(Object.entries(more.items || {}), ([k, [ov, bd]]) => { if (T.has(k)) put(k, { ov, bd: file(bd) }); });
    if (data.prices) prices = data.prices.items || {};
    PIN = PINS.find((p) => today() <= p.until) || PINS.at(-1);
    if (pinned()) { const t = put(PIN.k, PIN.x); on(t, PIN.svc); if (!PIN.season) t.soon = today() < PIN.from ? PIN.from : ''; }
  }
  // the day an episode gets to the UK: i.dl is how many days after America's date (scripts/uk-day.mjs)
  // (Showtime's came two days early only once Paramount+ was here. Where just America's day is known, that's what an episode already out says)
  const ukDay = (d, i) => { if (!d || !i?.dl || d === '2026-12-25' || (i.dl < 0 && d < '2022-06-22') || (i.ap && [3, 5].includes(new Date(`${d}T12:00Z`).getUTCDay()))) return d; const n = new Date(Date.parse(`${d}T12:00Z`) + i.dl * DAY).toISOString().slice(0, 10); return i.us && n < today() ? d : n; };
  const nextOn = (i) => i.us ? new Date(Date.parse(`${i.nx[0]}T12:00Z`) - (i.dl || 0) * DAY).toISOString().slice(0, 10) : i.nx[0];   // the next episode's day as it's said: America's own, when that's whose it says it is
  const cameOut = (t, d = t.date) => t.uk && d && Math.abs(Date.parse(t.uk) - Date.parse(d)) < 400 * DAY ? t.uk : ukDay(d, t.info);   // a film in cinemas, or Most Anticipated: its day here, not America's (one back in cinemas years later keeps its first)
  const ageOf = (c) => !c || c === 'R18' ? '' : c;   // R18 is only for sex shops: on TMDB it's a slip, so the rating isn't known
  function detail(k, d) { if (d.sn && d.nx && !d.at1) { const i = d.sn.indexOf(d.nx[1]); if (i >= 0) d.nx = [d.nx[0], i + 1, ...d.nx.slice(2)]; d.at1 = 1; } /* (its next season by its place in the list, as the rest are) */ if (d.c === 'R18') delete d.c; const was = T.get(k)?.info; if (!d.lo && !d.nx && was?.lo && !was.nx) d.lo = was.lo; if (d.dl === undefined && was?.dl && d.nx) { d.dl = was.dl; d.us = was.us; d.nx = [ukDay(d.nx[0], d), ...d.nx.slice(1)]; } const t = put(k, { g: d.g, rt: d.rt, c: d.c, sz: d.sz, tr: d.tr, lg: file(d.lg), bd: file(d.bd), ov: d.ov, tl: d.tl }); for (const f of ['sz', 'rt', 'c']) if (d[f]?.length || d[f] > 0) t[f] = d[f]; t.info = d; if (t.lg && logos.get(k)?.none) logos.delete(k); return t; }
  let wideIn = false;   // browse-more.json is here (or won't be): until then most titles' wide pictures aren't known
  const lost = new Set();   // files that wouldn't load: the pages that need them say so, and they're tried again
  const inbox = {};   // the hourly files wait here until build() takes them in, so no page is drawn from half of them
  const load = async (n, to = inbox) => { try { const early = n === 'featured' && await window.tnLead; if (early) window.tnLead = null; const r = !early && await fetch(`data/${n}.json`, { signal: AbortSignal.timeout?.(n === 'all' ? 18e4 : 6e4) }), d = early || (r.ok ? await r.json() : null); if (!d || typeof d !== 'object' || !Object.keys(d).length) throw new Error(n); to[n] = n === 'all' ? d : tidy(d); lost.delete(n); } catch { lost.add(n); } };
  const breath = () => new Promise((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); })); });   // once what's been drawn is on the screen (a hidden tab draws nothing, so it doesn't wait)
  async function loadAll() {
    loadedAt = Date.now(); const first = !made;
    const wants = s.view === 'new' ? ['new'] : [], get = (l) => Promise.all(l.map((n) => load(n))), soon = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 1500, 'slow'))]);   // one slow file doesn't hold up the pages the others are for
    const lead = Promise.all([get(['trending', 'featured', 'browse', ...wants]), load('words').then(() => lost.delete('words'))]); await soon(lead); await new Promise((r) => setTimeout(r)); sure(build); if (first && s.view === 'home') sure(() => { if (window.tnPic) here.add(window.tnPic); const h = pickHeroes(); if (h) fetchPic(h); }); opening = first && !goal && body.scrollTop < 24; draw();   // (its big picture sets off before the page is drawn)
    const rest = Promise.all([lead, get(['new', 'titles', 'prices', 'cinema', 'honours', 'trakt', 'picks'].filter((n) => !wants.includes(n)))]);
    while (await soon(rest) === 'slow') if (Object.keys(inbox).length) { sure(build); draw(); }   // (what's come so far goes up while the slow ones are still on their way)
    // Home's big picture goes up before the rest is taken in, and that's done a piece at a time: a slower computer never stops for all of it at once
    if (first && s.view === 'home' && heroes[hi]) await Promise.race([fetchPic(heroes[hi]).wait.then(breath), new Promise((r) => setTimeout(r, 1200))]);
    sure(build); await breath(); sure(readPicks); settledData = true; pics.clear(); for (const [k, e] of logos) if (e.bad) logos.delete(k); await breath(); opening = first && !goal && body.scrollTop < 24; draw(); warm(); setTimeout(() => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/London' }), 2500);   // (the first date a browser writes takes it a moment: spent now, not on a tap)
    load('browse-more').then(() => { wideIn = true; sure(build); draw(); });   // stories and wide pictures for popular titles: a big file, so it holds nothing up
  }
  // Everything streaming here (about 40,000 titles, data/all.json): asked for when Browse or search first opens. The ones the hourly
  // files don't know are marked far, and only Browse and search show them, so Home stays quick and its rows stay well chosen
  let far = [], full = 0;   // full: 1 on its way, 2 here, -1 it didn't come
  const filling = () => full === 1 && !lost.has('all');   // for the first time, or asked for by hand: a quiet try after it failed leaves the page as it is
  // a file in columns (see scripts/fetch-catalogue.mjs), read one title at a time: a title nobody else knows comes back marked far
  function columns(d) {
    const n = d?.t?.length; if (!n || !['n', 'd', 'r', 'v', 'i', 'g', 's', 'c'].every((f) => d[f]?.length === n) || !['gi', 'sk', 'ck'].every((f) => Array.isArray(d[f]))) return null;
    const sets = new Map(), gs = (c) => { let l = sets.get(c); if (!l) sets.set(c, l = [...c].map((x) => genres[d.gi[parseInt(x, 36)]]?.replace(' & ', ' and ')).filter(Boolean)); return l; };
    const sv = new Map(), on = (b) => { let l = sv.get(b); if (!l) sv.set(b, l = d.sk.filter((x, i) => b & 1 << i && NAME[x])); return l; };
    const saidIn = typeof d.o === 'string' && d.o.length === n && Array.isArray(d.lk) ? d.o : '';   // (the day's picks don't say)
    return { n, read(i) {
      const id = d.t[i], k = (id < 0 ? 't' : 'm') + Math.abs(id), at = on(d.s[i]), day = String(d.d[i] || ''), t = T.get(k), title = clean(d.n[i]); if (!at.length || !title) return null;
      const x = { title, year: +day.slice(0, 4) || null, date: day && `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}`, r: d.r[i] / 10, v: +d.v[i] || 0, img: file(`/${d.i[i]}${String(d.i[i]).includes('.') ? '' : '.jpg'}`), g: gs(String(d.g[i])), c: ageOf(d.ck[d.c[i]]), rt: t?.rt || +d.m?.[i] || 0, cat: at }; if (saidIn) x.lang = d.lk[parseInt(saidIn[i], 36)];
      sameName(title);
      if (t && t.s.length && !t.far) { put(k, x); const own = nowOn(t.info); t.s = [...new Set([...t.s, ...at.filter((v) => v !== 'prime' || !own.length || own.includes(v))])]; if (!t.soon) t.here = true; return t; }
      const f = t ? put(k, x) : { k, type: k[0] === 'm' ? 'movie' : 'tv', ov: '', bd: '', ...x }; f.pop = 1 - i / n; f.s = at; f.here = true; f.far = true; return f;
    } };
  }
  async function loadFull() {
    if (full || !data.browse) return; full = 1; if (s.view === 'browse' && !s.q) { await new Promise((r) => setTimeout(r, 50)); await window.tnFrame.quiet(4000); }   // (Browse's first posters come before a file this size)
    await load('all', data); const c = columns(data.all), tongue = data.all?.lk, l = []; let at = performance.now(); delete data.all;
    if (!c) { full = -1; lost.add('all'); draw(); setTimeout(() => { if (full < 0) { full = 0; draw(); } }, 6e4); return; }
    const breathe = () => new Promise((r) => setTimeout(r));
    for (let i = 0; i < c.n; i++) { if (i % 64 === 63 && performance.now() - at > 8) { await breathe(); at = performance.now(); } const t = c.read(i); if (t?.far) l.push(t); }   // a little at a time, so the page never sticks
    far = []; for (const t of l) { const h = T.get(t.k); if (!h || h === t) { T.set(t.k, t); far.push(t); continue; }   // (one you opened while this was being read keeps what its own page found)
      const bare = !h.s.length || h.far; put(t.k, { ...t, far: null }); if (bare) { h.far = true; far.push(h); } }
    tongues = each((tongue || []).filter((c) => /^[a-z]{2}$/.test(c) && c !== 'xx').slice(0, 20), (c) => [c, tongueOf(c)]).sort((a, b) => (b[0] === 'en') - (a[0] === 'en') || a[1].localeCompare(b[1]));
    full = 2; stock++;
    for (const f of [popular, ...s.view === 'browse' ? [everything, ...groups.map((g) => () => setsIn(g))] : []]) { await breathe(); f(); }   // and what counts them all, each on its own and kept, so drawing them is quick
    draw();
  }
  // the day's picks from it, for Home and New: a small file, so those pages needn't wait for the big one
  let chosen = {}, added = [], today3 = {};   // today3: which rows suit the time of year, for today and the next two days
  function readPicks() {
    const c = columns(data.picks); if (!c) return; for (let i = 0; i < c.n; i++) { const t = c.read(i); if (t) T.set(t.k, t); } stock++;
    chosen = data.picks.rows || {}; today3 = data.picks.on || {}; added = each(data.picks.added, ([k, date, on]) => ({ k, date, on })); delete data.picks;
  }
  const pickOf = (id, had) => { const no = st.swipes.live(), l = few(each((chosen[id] || []).filter((k) => typeof k === 'string' && !had.has(k)), (k) => T.get(k)).filter((t) => ok(t) && !t.soon && !savedSet.has(t.k) && !seen(t.k) && !st.stars.has(t.k) && !no[t.k]).slice(0, 18)); l.forEach((t) => had.add(t.k)); return l; };   // had: what the page has shown, so nothing's in two rows
  // Browse's collections (data/collections.json, made once a day): film series, award winners, studios, directors, themes. Only names,
  // pictures and which titles: the titles themselves come with the full catalogue
  const extra = (f) => new Promise((yes, no) => { const e = document.createElement('script'); e.src = `${f}?v=${VER}`; e.onload = yes; e.onerror = () => { e.remove(); no(); }; document.head.append(e); });   // a part of Tenner that's only fetched when it's wanted
  let groups = [], setsAt = 0, whole = !/^#q=/.test(location.hash), wholeAt = 0; const setOf = new Map(), setsWith = new Map();   // setsAt: 1 on its way, 2 here. setsWith: a title -> the ones it's in
  async function loadSets() {
    if (setsAt) return; setsAt = 1; await Promise.all([load('collections', data), window.tnOrders || extra('orders.js').then(() => { if (!window.tnOrders) throw 0; }).catch(() => { lost.add('orders'); })]); const pic = (b) => file(`/${b}${String(b).includes('.') ? '' : '.jpg'}`);
    groups = each(data.collections?.groups, (g) => ({ id: slug(String(g.id)), name: clean(g.name), items: each(g.items, (c) => /^[a-z0-9-]{1,40}$/.test(c.id) && Array.isArray(c.k) && { id: c.id, name: clean(c.name), bd: pic(c.b), fam: c.f && pic(c.f), k: c.k.filter((k) => typeof k === 'string'), of: +c.of || 0, in: g.id }) })).filter((g) => g.items.length); delete data.collections;
    if (!groups.length) { lost.add('collections'); setTimeout(() => { if (setsAt < 2) { setsAt = 0; draw(); } }, 6e4); draw(); return; }
    // Watch Order (orders.js) is a group of its own, and comes first. A title nobody streams here still has its place, from the file
    const orders = each(window.tnOrders?.list, (o) => { const k = []; o.eras = o.eras.map(([name, line, l]) => ({ name, line, l: l.map((x) => { const [id, n, d, img, c] = x.split?.('|') || [x.k, x.n, x.d.replaceAll('-', '')]; if (!T.has(id)) put(id, { title: n, year: +d.slice(0, 4), img: `/${img}.jpg`, c }).nick = 1; k.push(id); return { k: id, n, d: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` }; }) })); return { id: o.id, name: o.name, bd: pic(o.b), fam: o.f && pic(o.f), eras: o.eras, of: 0, k, from: o.of, in: 'orders' }; });
    if (orders.length) groups.unshift({ id: 'orders', name: 'Watch in Order', items: orders });
    for (const g of groups) for (const c of g.items) { setOf.set(c.id, c); for (const k of c.k) { const l = setsWith.get(k); if (l) { if (!l.some((x) => x.id === c.id)) l.push(c); } else setsWith.set(k, [c]); } }
    setsAt = 2; draw();
  }
  // extras asked for as they're needed, from the search service; each answer redraws the page it belongs to
  const asked = new Map();
  let soonT = 0; const drawSoon = () => { soonT ||= setTimeout(() => { soonT = 0; draw(); }, 300); };   // (the Calendar asks for dozens of seasons at once: they're drawn together as they come)
  let sums = 20, dues = 48, loved6 = null;   // look-ups Settings' sums may make, and the loved titles looked up, each time you go somewhere (never each time a page is drawn: every answer draws it)
  // a long list that's mostly unknown waits for the whole catalogue, one file, before anything's asked about title by title
  const whole1 = (n) => { if (n <= 24 || full > 1 || lost.has('all')) return false; loadFull(); return true; };
  function ask(path) {
    const was = asked.get(path); if (was && !was.old) return was.d;
    const e = { d: was?.d, old: 0, n: (was?.n || 0) + 1 }; asked.set(path, e);   // d: undefined on its way, null it couldn't answer (old: time to ask again, and it says so till there's an answer), gone: there's no such thing
    reach(path).then((d) => { if (!d || typeof d !== 'object') throw 0; got(path, tidy(d)); e.d = d; }).catch((err) => { e.d = null; e.gone = err === 404; if (!e.gone) setTimeout(() => { e.old = 1; if (e.n < 5 && !document.hidden && [s.face, s.view === 'title' && s.id].some((k) => k && path.endsWith(`/${k}`))) draw(); }, 15e3); }).then(() => (/^\/(season|title)\//.test(path) && s.view !== 'title' ? drawSoon : draw)());
    return e.d;
  }
  const lostLink = (path, n, page = n) => asked.get(path)?.gone ? none(`${n} Not Found`, 'It may have changed since that link was made.', `<a class="btn pri" href="#browse" ${act('go', '#browse')}>Browse</a>`, 1) : none(`This ${page} Didn’t Load`, 'Check your connection, then try again.', btn('retry', 'Try Again'), 1);
  // the services a title's own details say it's on (Channel 4 Plus and ITVX Premium aren't the free ones)
  const nowOn = (x) => [...(x?.f || []), ...(x?.fr || [])].map((id) => { const n = prov[id]?.[0], s = S.find((v) => v[1] === brand(n)); return s ? s[0] : FREE.has(n) ? 'free' : ''; }).filter(Boolean);
  function got(path, d) {
    const [, what, k] = path.split('/');
    if (what === 'title' && d.info) { Object.assign(prov, d.providers); const i = d.info; put(k, { title: i.title, year: +i.year || null, ov: i.overview, r: +i.rating || 0, img: file(i.poster), bd: file(i.backdrop) }); const x = d.items?.[k]; if (x) { x.c = T.get(k).c || x.c; /* the rating the lists went by, or Family Mode could show a title and then hide its page */ const c = T.get(k).c, t = detail(k, x), far = t.far, was = `${t.s}`; if (t.c !== c) stock++; if (far) t.s = []; for (const v of nowOn(x)) on(t, v); t.far = far; if (`${t.s}` !== was) stock++; } }
    if (path.startsWith('/search')) each(d.results, (x) => { const had = T.has(x.k), t = put(x.k, { title: x.title, year: +x.year || null, r: +x.rating || 0, img: file(x.poster), bd: file(x.backdrop), ov: x.overview }); if (!had) t.far = true; });   // (nobody's told us its rating either)
    if (what === 'more') { pkKey = ''; if (k[0] === 'm' && T.has(k) && !T.get(k).soon) put(k, { year: +String(d.info?.released || '').slice(0, 4) || null }); each(d.like, card); if (d.col) d.col.name = latin(d.col.name); each(d.seasons, (v) => { v.name = latin(v.name); }); }
    if (what === 'credits') for (const l of [d.cast, d.crew]) each(l, (x) => { x.role = part(x.role); });
    if (what === 'person') { for (const l of [d.known, d.acting, d.crew]) each(l, (x) => { x.role = part(x.role); card(x); }); if (Array.isArray(d.known)) d.known = d.known.filter((x) => !bit(x)); d.place = placeOf(d.place); }
  }
  // TMDB's words where nobody has put them into English: other alphabets left out, someone as themselves, and a country's own name for itself
  const latin = (s) => { const o = String(s || ''), l = o.replace(/[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\p{sc=Cyrl}\p{sc=Grek}\p{sc=Arab}\p{sc=Hebr}\p{sc=Thai}\p{sc=Deva}\p{sc=Beng}\p{sc=Taml}\p{sc=Telu}\p{sc=Geor}\p{sc=Armn}]+/gu, ''); return l === o ? o : /\p{sc=Latn}{2}/u.test(l) ? l.replace(/\s*[(（]\s*[)）]/g, '').replace(/^[\s,/·-]*\(([^()]*)\)$/, '$1').split(/\s*[,/]\s*/).filter((x) => /[\p{sc=Latn}\d]/u.test(x)).join(', ').trim() : ''; };
  const part = (s) => latin(s).replace(/^(lui|elle|eux)[-\s]même\b|^s[eé] stess[oa]\b|^([eé]l|ella|s[ií]) mism[oa]\b|^(sich|er|sie) selbst\b/i, 'Self').replace(/\((voz|voix|voce|stimme)\)/gi, '(voice)').split(', ').filter((x, _, l) => l.length < 2 || !/^(Special )?Thanks$/.test(x)).join(', ');   // (being thanked goes without saying beside a job)
  const bit = (x) => /archiv\w* (footage|sound|voice)|^((Special )?Thanks|In Memory Of)$/i.test(x.role || '');   // they're in it, or thanked, but it isn't their work
  let abroad = null;
  function placeOf(s) {
    const l = latin(String(s || '').replace(/\s*\[[^\]]*\]/g, '')).split(',').map((x) => x.trim()).filter(Boolean), end = String(s || '').split(',').at(-1).trim(); if (!end || /^(UK|USA?)$/.test(end)) return l.join(', ');
    if (!abroad) { abroad = new Map(); const A = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'], all = A.flatMap((a) => A.map((b) => a + b)); for (const g of ['en-GB', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'pl', 'sv', 'tr', 'ru', 'uk', 'ja', 'ko', 'zh', 'ar', 'he', 'el']) { const n = new Intl.DisplayNames([g], { type: 'region', fallback: 'none' }); for (const c of all) { const x = n.of(c); if (x && !abroad.has(x)) abroad.set(x, landOf(c)); } } }
    const land = abroad.get(end); if (land) l.splice(latin(end) ? -1 : l.length, latin(end) ? 1 : 0, land); return l.join(', ');
  }
  const card = (x) => put(x.k, { title: x.title, year: +x.year || null, r: +x.rating || 0, img: file(x.poster), bd: file(x.bd || x.backdrop) });
  const brands = new Map(), brand = (n) => { let b = brands.get(n); if (b === undefined) brands.set(n, b = window.tnLinks?.brand(n || '') || n || ''); return b; };   // (the same few services, asked for thousands of times)

  // ---------- where you are ----------
  let scrolledAt = 0; const STEP = 60;   // titles added at a time on a long page, well before you reach the end
  const s = { view: 'home', id: null, set: '', q: '', kind: ({ tv: 'tv', movie: 'movie' })[st.get('tenner-kind') || st.prefs.get().kind] || '', genre: '', hero: Math.floor(Math.random() * 8), bul: 0, still: false, menu: '', toast: '', bye: false, mode: 'time', ord: 'story', len: 240, time: 120, who: 'me', min: '0', rt: '0', era: '0', age: '0', lang: '0', sort: 'pop', as: st.get('tenner-browse-view') === 'list' ? 'list' : 'posters', max: STEP, on: '', cal: '', wl: 'todo', season: null, long: false, full: '', alerts: '', sheet: false, filt: false, face: '', tab: 'you', svc: '', show: '', day: '', unseen: st.get('tenner-top-unseen') === '1', whole: '', hall: false, fan: false };
  const LENS = { 180: ['3', 'Hours', '3 hours'], 240: ['4', 'Hours', '4 hours'], 420: ['', 'All Night', 'All night'] };   // how long a Double Bill may take
  // how Tonight was set, for this visit: signing in is a page of its own, and coming back from it would start again at Just Me
  const TON = 'tenner-tonight'; let pairWas = null; try { const [m, n, w, l, x] = JSON.parse(sessionStorage.getItem(TON)) || []; pairWas = x || null; if (/^(deck|bill)$/.test(m)) s.mode = m; if (LENS[l]) s.len = l; if (n >= 20 && n <= 200) s.time = +n; if (/^(two|fam)$/.test(w)) s.who = w; } catch {}

  const HOME = () => s.view === 'home', UNDER = /^(calendar|newon)$/, LOGOS = () => HOME() || s.view === 'new' || s.view === 'calendar', kindSeg = () => `${seg('kind', s.kind, [['', 'All'], ['tv', 'Shows'], ['movie', 'Films']], 'Shows or films')}${s.view === 'browse' ? '' : pop('genre', s.genre, [['', 'All Genres'], ...allGenres().map((g) => [g, g])], 'Genre')}`;
  const filtBtn = () => btn('filter', I.filter, { c: `sq flt-b${filtered() ? ' on' : ''}`, al: filtered() ? 'Filter, on' : 'Filter' });
  const roomy = matchMedia('(min-width:1400px)');   // the top row has space for everything: otherwise the day, Hide Watched and the rest are on the line under it
  const small = matchMedia('(max-width: 760px)');   // a phone: Settings is a sheet over the page you're on
  const touch = matchMedia('(hover: none)');
  let under = '', shown = null;   // shown: the address of the page itself. A person opens over it, and it stays just as it was
  // the charts have addresses of their own (tenner.stream/netflix, and /top10 for the UK's: site-worker/index.js), which here count as #top10/netflix and #top10. So has what's new on each: /new-on-netflix is #new/netflix
  const urlOf = () => { const p = location.pathname.split('/').pop().replace(/\.html$/, ''), q = new URLSearchParams(location.search), chart = p === 'top10' || NAME[p], on = /^new-on-(\w+)$/.exec(p)?.[1]; return ((chart || NAME[on]) && !q.get('t') && !q.get('p') ? '' : location.search) + location.hash || (p === 'top10' ? '#top10' : NAME[p] ? `#top10/${p}` : NAME[on] ? `#new/${on}` : ''); };
  const addr = (to) => { const m = /^#top10(?:\/(\w+))?$/.exec(to), on = /^#new\/(\w+)$/.exec(to)?.[1]; return base() + (NAME[on] ? `new-on-${on}` : !m ? to : !m[1] || m[1] === 'all' ? 'top10' : NAME[m[1]] ? m[1] : to); };
  // reads the address. True if only the popup changed, and the page beneath it is the one already there
  let routed = 0; function route() { routed = Date.now();
    { const a = addr(urlOf()); if (a !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', a); }   // (an old link, or one that opened from a chart's page)
    const who = new URLSearchParams(location.search).get('p'), was = s.face; s.face = /^\d{1,9}$/.test(who || '') ? who : '';
    if (s.face) s.more = false; const at = s.face ? String(history.state?.on || '') : urlOf(); if (at === shown && (s.face || was)) { s.sheet = false; s.menu = ''; return true; }
    shown = at; const cut = at.indexOf('#'), t = new URLSearchParams(cut < 0 ? at : at.slice(0, cut)).get('t'); let h = cut < 0 ? '' : at.slice(cut + 1); if (h.startsWith('q=')) h = h.replace(/\+/g, ' ');   // (a real plus comes as %2B)
    try { h = decodeURIComponent(h); } catch { /* a stray % in a link: read it as it is */ }
    if (h.startsWith('take=')) { history.replaceState(history.state, '', base() + '#settings'); route(); if (st.account.token()) transfer((x) => x.take(h.slice(5))); else signIn({ take: h.slice(5) }); return; }
    s.cine = !t && P.trailers !== 'youtube' && /^trailers(\/soon)?$/.test(h) ? h : '';
    if (s.cine) { s.sheet = false; s.menu = ''; if (s.view === 'title' || !drawnFor) { s.view = 'home'; under = ''; } return; }
    s.sheet = h === 'settings' && !t && small.matches;
    if (s.sheet) { if (s.view === 'settings') s.view = 'home'; s.menu = ''; return; }
    s.menu = ''; if (noted.size) { noted.clear(); pkKey = ''; } s.season = s.held = null; s.long = false; s.full = ''; s.id = null; s.max = STEP; sums = 20; dues = 48; loved6 = null;
    if (t && !/^[mt]\d{1,9}$/.test(t)) { s.view = 'title'; s.id = 'm0'; asked.set('/title/m0', { d: null, gone: true }); return; }   // (a link that's been cut short or mistyped: it says so)
    if (t) { s.view = 'title'; s.id = t; dispatchEvent(new CustomEvent('tn:look', { detail: t })); return; }
    // what a search was narrowed to is that search's alone: Home and the rest keep the choice you made there. (search.js, on Tenner's other pages, hands it over like this)
    if (h.startsWith('q=')) try { const k = sessionStorage.getItem('tenner-found'); if (k !== null) { s.kind = W[k] ? k : ''; sessionStorage.removeItem('tenner-found'); } else if (history.state?.kind !== undefined) s.kind = history.state.kind; } catch { /* storage off */ }
    if (s.q && !h.startsWith('q=')) s.kind = ({ tv: 'tv', movie: 'movie' })[st.get('tenner-kind') || st.prefs.get().kind] || '';
    s.q = ''; if (s.hall) { s.genre = ''; s.hall = false; }   // a genre opened from Browse stays there
    if (h.startsWith('browse/')) { s.view = 'browse'; s.genre = Object.keys(HALLS).find((g) => slug(g) === h.slice(7)) || ''; s.hall = true; return; }
    if (h.startsWith('collection/')) { s.view = 'collection'; s.set = h.slice(11); return; }
    if (h === 'watchlist') st.account.fresh?.();   // what you've saved on another device is there as you open it
    if (h === 'collections' || h === 'calendar') { s.view = h; return; }
    if (h.startsWith('new/')) { s.view = NAME[h.slice(4)] ? 'newon' : 'new'; s.on = h.slice(4); return; }
    if (h.startsWith('q=')) { s.view = 'browse'; s.q = cut80(h.slice(2)); return; }
    if (h === 'search') { s.view = 'home'; history.replaceState(history.state, '', base()); setTimeout(() => window.tnFind.open(), 60); return; }
    if (h === 'discover') { s.view = 'tonight'; s.mode = 'deck'; history.replaceState(history.state, '', base() + '#tonight'); shown = urlOf(); return; }   // (read once: coming Back leaves it how you had it)
    if (/^top10(\/|$)/.test(h)) { if (s.view !== 'top10') s.show = history.state?.show || s.show; else history.replaceState({ ...history.state, show: s.show }, ''); }   // Shows or Films: Back or a reload brings back what the page was on, and from chart to chart it carries over
    if (h.startsWith('top10/')) {
      const [, v, w] = h.split('/'), k = S.some(([x]) => x === v) ? v : 'all'; if (w) { s.show = w === 'films' ? 'movie' : 'tv'; s.spot = s.day = ''; history.replaceState({ ...history.state, show: s.show }, '', addr(`#top10/${v}`)); shown = urlOf(); }   // Home's See All says which, in a new tab too
      if (k !== s.svc) s.spot = ''; s.view = 'top10'; s.svc = k; return;
    }
    if (h === 'top10') { if (s.view === 'top10' && NAME[s.svc]) s.spot = ''; s.svc = ''; }
    s.view = h === 'settings' || pages().some(([k]) => k === h) ? h : 'home';
  }
  let goal = 0, kept = 0, rowsGoal = null; const reslide = (rows) => { for (const k in rows || {}) { const r = $(`.shelf[data-k="${CSS.escape(k)}"] .row`, body); if (r) { slid.add(r); r.scrollLeft = rows[k]; } } }, slid = new Set(), rowsAt = () => Object.fromEntries([...slid].filter((r) => (body.contains(r) || !slid.delete(r)) && r.scrollLeft && r.closest('.shelf[data-k]')).map((r) => [r.closest('.shelf').dataset.k, r.scrollLeft]));   // slid: the rows that have been moved. Asking every row would lay out the ones far off the screen
  const linksTo = (at) => at ? [...body.querySelectorAll('a[href]')].filter((a) => a.getAttribute('href') === at) : [];   // (a title can be in several rows: `nth` says which was left by)
  addEventListener('pagehide', () => { try { sessionStorage.setItem(TON, JSON.stringify([s.mode, s.time, s.who, s.len, bills[0]])); } catch {} });
  const place = () => { clearTimeout(kept); if (s.view === 'browse') onBrowse = choices(); try { history.replaceState({ ...history.state, y: goal || body.scrollTop, genre: s.hall ? '' : s.genre, rows: rowsAt(), show: s.show, ...(s.q ? { kind: s.kind } : {}), at: body.contains(document.activeElement) ? document.activeElement.getAttribute('href') : null, nth: linksTo(document.activeElement.getAttribute('href')).indexOf(document.activeElement), max: s.max, whole: s.whole, pick: choices(), fold: [s.season, s.long, s.full], cal: s.cal, ord: s.ord, wl: s.wl, ...(s.face ? { py: $('.whos .sh-b')?.scrollTop || 0 } : {}) }, ''); } catch {} };
  // on a new page the keyboard and screen readers start at its top; going back, at the link they left by
  const land = (at, nth) => { if (document.activeElement && document.activeElement !== document.body && document.activeElement.isConnected && !body.contains(document.activeElement)) return; ((l) => l[nth] || l[0] || body)(linksTo(at)).focus({ preventScroll: true, ...(touch.matches && { focusVisible: false }) }); };   // (no keyboard's ring for a finger)
  // the order and score picked belong to their page: a collection starts In Order whatever Browse is on, and Back or a reload brings each page's own back
  const regenre = () => { if (!s.hall) s.genre = history.state?.genre || ''; };   // a genre belongs to the page it was picked on: another page starts without one, and Back brings it back
  const PLAIN = ['pop', '0', '0', '0', '0', '0'], choices = () => [s.sort, s.min, s.rt, s.era, s.age, s.lang], setPicked = (l) => { [s.sort, s.min, s.rt, s.era, s.age, s.lang] = PLAIN.map((v, i) => l[i] || v); };   // the order, then Browse's filters: score, length, decade, age rating and language
  let onBrowse = PLAIN; const repick = () => { if (/^(browse|collection)$/.test(s.view)) setPicked(history.state?.pick || (s.view === 'browse' ? onBrowse : PLAIN)); };
  const base = () => location.pathname.replace(/[^/]*$/, '');
  function go(to, y = 0) {   // to: '#new', '?t=m603', ''
    place(); goal = 0; const from = history.state?.n || 0, on = s.face ? history.state?.on || '' : urlOf(); if (!s.sheet && !s.cine) under = location.href;
    if (!s.face) shown = on;   // what you've typed or picked since is part of the page
    if (to !== urlOf()) history.pushState({ n: from + 1, tab: s.view === 'title' ? history.state?.tab : s.view, y: 0, show: s.show, ...(to.startsWith('?p=') ? { on, y: body.scrollTop } : {}) }, '', addr(to));
    const was = s.view, same = route() || !!s.cine; if (!s.sheet && !same) { if (!s.hall) s.genre = ''; repick(); arm(); opening = !y && s.view !== was; } draw(); if (!s.sheet && !same) { body.scrollTop = y; land(); place(); }
  }
  const came = history.length > 1 && document.referrer.startsWith(`${location.origin}/`) && /^\/(list|about|contact|legal|account(\.html)?$)/.test(document.referrer.slice(location.origin.length));   // worked out as the page opens: a new tab has nothing behind it
  const back = () => { if (history.state?.n || came) history.back(); else if (s.view === 'browse' && s.genre) { s.genre = ''; go('#browse'); } else go(s.face ? history.state?.on || '' : s.view === 'top10' ? '#top10' : s.view === 'collection' ? '#collections' : UNDER.test(s.view) ? '#new' : ''); };
  const plain = () => { if (!s.hall && !s.filt && location.hash.startsWith('#browse/')) history.replaceState(history.state, '', base() + '#browse'); };   // a phone can change the genre a link came with
  // a trailer, the chart's picture, or the code for another device: it's one step in the browser's history, so Back closes only that
  // Back with a menu or panel open closes that, and the page stays: the step back is undone as it's taken (on the page itself a menu is never a step of its own)
  const openOne = () => [...app.querySelectorAll('.svm,.me-p,.bells')].find((x) => x.showPopover && x.matches(':popover-open')), svmOpen = (at) => { const m = $('#svm', at); return m?.showPopover && m.matches(':popover-open') ? m : null; }; let wasN = 0, undoing = false;
  const asLeft = () => { const h = history.state || {}; regenre(); repick(); s.max = h.max || STEP; [s.season, s.long, s.full] = h.fold || [null, false, '']; if (h.cal) s.cal = h.cal; if (h.ord) s.ord = h.ord; if (h.wl) s.wl = h.wl; goal = h.y || 0; };   // the page as you left it
  addEventListener('popstate', (e) => {
    const n = history.state?.n || 0, from = wasN; wasN = n; if (undoing) { undoing = false; e.stopImmediatePropagation(); return; }
    const q = n === from - 1 && document.querySelector('dialog[data-q][open]'); if (q?.shut && !q.querySelector('.ring,.btn:disabled')) { e.stopImmediatePropagation(); undoing = true; history.forward(); q.shut(); return; }   // (a question: Back answers that, and the page or sheet beneath it stays)
    const o = openOne(); o?.hidePopover(); if (n !== from - 1 || popped || s.sheet || s.cine || s.filt || !(o || s.menu || s.fan)) return;
    e.stopImmediatePropagation(); undoing = true; s.menu = ''; s.fan = false; history.forward(); draw();
  }, true);
  let popped = null, layerN = 0; const popup = window.tnFrame.step = (d) => { place(); history.pushState({ ...history.state, n: layerN = (history.state?.n || 0) + 1, over: 1 }, ''); popped = d; d.addEventListener('close', () => { d.remove(); if (popped === d) history.back(); }); window.tnFrame.show(d); };
  addEventListener('popstate', () => {
    const one = (history.state?.n || 0) === layerN - 1;   // more than one step at once (Back held down) goes on to that page
    if (popped) { const d = popped; popped = null; d.shut(); if (one) return; }
    if (s.filt) { s.filt = false; if (one) { plain(); place(); draw(); return; } }
    if ((s.sheet || s.cine) && location.href === under) { s.sheet = false; s.cine = ''; draw(); return; }   // the page beneath hasn't moved
    const same = route(); if (s.cine) { under = ''; regenre(); } if (s.sheet || s.cine || same) { draw(); if (!s.sheet && !s.cine) setTimeout(() => { if (document.activeElement === document.body) land(history.state?.at, history.state?.nth); }, 300); return; }   // (once a popup's gone, back to the link it came from)
    asLeft(); opening = !goal && innerHeight < 1300 && !Object.keys(history.state?.rows || {}).length; now(); body.scrollTop = history.state?.y || 0;   // drawn first, so there's a page to scroll
    unslide(); reslide(history.state?.rows);
    land(history.state?.at, history.state?.nth); if (!history.state?.at && s.view === 'top10' && (document.activeElement === body || document.activeElement === document.body)) $('.ten-l [aria-pressed=true]', body)?.focus({ preventScroll: true }); const box = $('[data-i=q]', body); if (box && box.value !== s.q) box.value = s.q;   // (it's left alone while it's being typed in)
  });
  roomy.addEventListener('change', () => draw());
  small.addEventListener('change', () => { document.querySelectorAll('dialog.ask[open]:not(:has(.btn:disabled))').forEach((d) => d.shut?.()); if (location.hash === '#settings') { under = ''; route(); }
    const q = $('[data-i=q]:focus', body), at = q?.selectionStart; if (!q) { draw(); if (!small.matches && location.hash === '#settings') body.scrollTop = 0; return; } now(); const n = $('[data-i=q]', body); n?.focus({ preventScroll: true }); n?.setSelectionRange(at, at); });   // (what you're typing carries on)

  // ---------- which titles count ----------
  // the genres: TMDB files shows and films differently ("Science Fiction", "Sci-Fi and Fantasy"), so ones that belong together share a name
  const HALLS = { Drama: 0, Comedy: 0, 'Action and Adventure': ['Action', 'Adventure', 'Action and Adventure'], 'Sci-Fi and Fantasy': ['Science Fiction', 'Fantasy', 'Sci-Fi and Fantasy'], Crime: 0, 'Mystery and Thriller': ['Mystery', 'Thriller'], Animation: 0, 'Family and Kids': ['Family', 'Kids'], Romance: 0, Horror: 0, Documentary: 0, 'Reality and Talk': ['Reality', 'Talk', 'News'], 'History and War': ['History', 'War', 'War and Politics'], Music: 0, Soaps: ['Soap'], Sport: [], Western: 0 };
  const hallIn = new Map(); for (const g in HALLS) for (const x of HALLS[g] || [g]) hallIn.set(x, [...(hallIn.get(x) || []), g]);
  const hallMemo = new WeakMap(), hallsIn = (l) => { let h = hallMemo.get(l); if (!h) hallMemo.set(l, h = new Set(l.flatMap((x) => hallIn.get(x) || []))); return h; };   // the genres a title's in, worked out once
  // Sport isn't one of TMDB's genres: it's what TMDB's keywords say is about sport (the collection of that name, cartoons aside), and the documentaries and shows named after one
  const SPORTY = /\b(football|soccer|boxing|wrestl\w*|wwe|ufc|olympics?|cricket|rugby|tennis|formula 1|f1|grand prix|nba|nfl|golf|premier league|world cup|fifa|quarterback|tour de france|six nations|ryder cup|all or nothing|motogp|nascar|basketball|baseball|schumacher|federer|djokovic|ronaldinho|redeem team|foxcatcher|last dance|wrexham|sunderland|maradona|messi|ronaldo|full swing|break point|hard knocks|30 for 30)\b|^untold( uk)?:/i, NOSPORT = /sinatra|bombing|murder|cocaine|esports/i, isSport = new WeakMap();
  const sporty = (t) => { loadSets(); if (setOf.get('sport')?.k.includes(t.k)) return !t.g.includes('Animation'); let y = isSport.get(t); if (y === undefined && t.g.length) isSport.set(t, y = t.g.some((g) => /^(Documentary|Reality|Talk)$/.test(g)) && SPORTY.test(t.title) && !NOSPORT.test(t.title)); return !!y; };
  const inGenre = (t, g = s.genre) => !g || (g === 'Sport' ? sporty(t) : g in HALLS ? hallsIn(t.g).has(g) : t.g.includes(g));
  const slug = (g) => g.toLowerCase().replace(/[^a-z]+/g, '-');
  let P = st.prefs.get(), mine = [],   /* the services switched on at the top: nothing is every one of them */
    savedSet = new Set(), keptSet = new Set(), seenMap = {}, hiddenMap = {}, hiddenN = '', prog = {};
  function remember() { P = st.prefs.get(); const l = st.services.get(); mine = S.map(([k]) => k).filter((k) => l.includes(k)); if (mine.length === S.length) mine = []; savedSet = new Set(st.saved.all().map((x) => x.k)); seenMap = st.seen.map(); keptSet = new Set(st.saved.due().map((x) => x.k).filter(seen)); hiddenMap = st.hidden.map(); hiddenN = Object.keys(hiddenMap).filter((k) => hiddenMap[k]?.[0]).join(); prog = st.progress.all(); }
  const seen = (k) => !!seenMap[k]?.[0];
  // Family Mode: only titles rated U or PG, anywhere on Tenner. One without a UK rating stays hidden. Kept on this device
  let locked = st.get('tenner-lock') === '1';
  addEventListener('storage', (e) => { if (e.key === 'tenner-motion') draw(); if (e.key === 'tenner-lock') { locked = e.newValue === '1'; pics.clear(); draw(); } });   // another window's lock
  const fits = (t) => !locked || t.c === 'U' || t.c === 'PG';
  const inWork = (t) => fits(t) && !hiddenMap[t.k]?.[0] && !(P.no18 && t.c === '18');   // for everything someone's been in: what nobody has rated stays
  const may = (t) => t && !hiddenMap[t.k]?.[0] && !(P.no18 && (t.c === '18' || (!t.c && (t.far || !data.titles)))) && fits(t);   // (18s hidden: a far title nobody has rated might be one)
  const allowed = (t) => t?.img && may(t);   // (a chart's the one place for a title with no poster yet)
  const okAny = (t) => allowed(t) && (!s.kind || t.type === s.kind) && inGenre(t);
  const suits = (t) => (!s.kind || t.type === s.kind) && inGenre(t) && (!mine.length || t.s.some((x) => mine.includes(x))), ok = (t) => allowed(t) && suits(t);
  // Several services picked: one chart across them all, in the UK's order (trending.json's ranks), never one service's before another's. Without it, by each title's best place
  const blend = (kind) => {
    const l = new Map(), at = (k) => ranks[kind]?.get(k) ?? 999; for (const c of mine) (ch[c]?.[kind] || []).forEach((x, i) => { if (!(l.get(x.k) <= i)) l.set(x.k, i); });
    for (const x of ch.all?.[kind] || []) if (!l.has(x.k) && T.get(x.k).s.some((c) => mine.includes(c))) l.set(x.k, 10);
    const out = [...l].sort(([a, i], [b, j]) => (i === 10) - (j === 10) || at(a) - at(b) || i - j || T.get(b).pop - T.get(a).pop).map(([k]) => k);   // (what's only on a service, and not in its chart, makes up the numbers)
    // titles that only one of your services charts keep that service's order between them
    for (const c of mine) { const own = (ch[c]?.[kind] || []).map((x) => x.k).filter((k) => mine.every((o) => o === c || !ch[o]?.[kind]?.some((x) => x.k === k))), at = own.map((k) => out.indexOf(k)).sort((a, b) => a - b); own.forEach((k, i) => { out[at[i]] = k; }); }
    return out.slice(0, 10).map((k, i) => ({ k, n: i + 1 }));
  };
  const lead = () => mine.length > 1 ? 'mine' : mine[0] || 'all';   // the chart Home and Top 10 open with: the UK's, or what's left of it with some services switched off. One on its own has its own order
  const tenKey = () => NAME[s.svc] ? s.svc : 'all';   // Top 10 keeps no account of what's switched off: every service's chart is there, and the UK's has everything in it
  const chart = (k, kind) => (k === 'mine' ? blend(kind) : ch[k]?.[kind] || []).map((x) => ({ ...x, t: T.get(x.k) })).filter((x) => may(x.t) && suits(x.t));
  const numOf = (k, t) => (ch[k]?.[t.type] || []).find((x) => x.k === t.k && !x.own)?.n || 0;   // a title's place in a chart, 0 when it's not there (or only there to make ten)
  const kinds = () => s.kind ? [s.kind] : ['tv', 'movie'], W = { tv: 'Show', movie: 'Film' };
  const order = () => S.filter(([k]) => mine.includes(k)).map(([k]) => k);
  let popKey = '', popList = [], stock = 0;   // stock: goes up when what's streaming changes (not when search hears of a title nobody streams), so the long lists are only made again then
  function popular() {   // what's out now, the charts first, then by how much it's being watched
    const id = popId(s.genre);
    if (id === popKey) return popList;
    popKey = id; return popList = ranked();
  }
  const popId = (g) => [today(), mine, s.kind, g, P.no18, locked, stock, hiddenN, g === 'Sport' && setsAt].join('|');
  function ranked() {
    const rank = new Map(), from = mine.length ? mine : ['all', ...S.map((x) => x[0])]; if (mine.length > 1) for (const w of ['tv', 'movie']) blend(w).forEach((x, i) => rank.set(x.k, i));
    for (const c of from) for (const w of ['tv', 'movie']) (ch[c]?.[w] || []).forEach((x, i) => { const v = i + (c === 'all' || mine.length === 1 ? 0 : 10); if (!(rank.get(x.k) <= v)) rank.set(x.k, v); });
    return [...T.values()].filter((t) => !t.far && ok(t) && !t.soon && t.s.length).sort((a, b) => (rank.get(a.k) ?? 99) - (rank.get(b.k) ?? 99) || b.pop - a.pop);
  }
  // Browse's list: those, then everything else that streams here
  let allKey = '', allList = [], cutKey = '', cutList = [], nearKey = '', nearAs = '', near = [], counted = '';
  function everything() { const id = popId(s.genre) + full; if (id !== allKey) { allKey = id; allList = full < 2 ? popular() : [...popular(), ...far.filter((t) => t.far && ok(t))]; } return allList; }
  const fair = (t) => t.r ? (t.r * (t.v ?? 300) + 6.3 * 300) / ((t.v ?? 300) + 300) : 0;   // a score that needs plenty of people behind it before it can lead Top Rated
  let names;
  function sorted(l) {   // kept until the list, the score or the order changes: it's thousands long, and drawn often
    const id = [allKey, ...choices()].join('|'); if (id === cutKey) return cutList; cutKey = id;
    if (+s.min) l = l.filter((t) => (t.r || 0) >= +s.min && (t.v ?? 300) >= 50); l = cutBy(l); return cutList = s.sort === 'pop' ? l : bySort(l);
  }
  // Browse's own filters. A title whose length, year or rating nobody's given is left out of them
  const LENGTHS = [['0', 'Any Length'], ['30', 'Under 30 Min'], ['60', 'Under 1 Hour'], ['90', 'Under 1 Hr 30'], ['120', 'Under 2 Hours'], ['-120', '2 Hours and Up']], ERAS = [['0', 'Any Decade'], ...[2020, 2010, 2000, 1990, 1980, 1970, 1960].map((y) => [String(y), `${y}s`]), ['1', 'Before 1960']], AGED = [['0', 'Any Age'], ['U', 'U Only'], ['PG', 'PG and Under'], ['12', '12 and Under'], ['15', '15 and Under'], ['18', '18 Only']];
  // the languages titles were made in (the full catalogue's lk and o), from the 20 commonest here. TMDB keeps Cantonese under a code of its own
  let tongues = []; const tongueOf = (c) => c === 'cn' ? 'Cantonese' : c === 'zh' ? 'Mandarin' : (spoken ||= new Intl.DisplayNames(['en-GB'], { type: 'language' })).of(c); let spoken;
  const LANGS = () => [['0', 'Any Language'], ['x', 'Not in English'], ...tongues];
  function cutBy(l) {
    const rt = +s.rt, y = +s.era, up = ['U', 'PG', '12', '15'].indexOf(s.age);
    if (rt) l = l.filter((t) => t.rt && (rt > 0 ? t.rt < rt : t.rt >= -rt)); if (y) l = l.filter((t) => t.year && (y === 1 ? t.year < 1960 : t.year >= y && t.year < y + 10));
    if (s.lang !== '0') l = l.filter((t) => s.lang === 'x' ? t.lang && t.lang !== 'en' : t.lang === s.lang);
    return s.age === '0' ? l : l.filter((t) => up < 0 ? t.c === '18' : ['U', 'PG', '12', '15'].slice(0, up + 1).includes(t.c === '12A' ? '12' : t.c));
  }
  const outBy = (t) => { const d = t.date || String(t.year || ''); return d > built ? '' : d; };   // (one that isn't out yet, or whose date can't be right as it's streaming, goes last)
  const bySort = (l) => s.sort === 'top' ? l.map((t) => [fair(t), t]).sort((a, b) => b[0] - a[0]).map((x) => x[1]) : l.slice().sort({ new: (a, b) => { const x = outBy(a), y = outBy(b); return x < y ? 1 : x > y ? -1 : 0; }, az: (a, b) => (names ||= new Intl.Collator('en-GB', { ignorePunctuation: true, numeric: true })).compare(foldName(a.title), foldName(b.title)) }[s.sort]);
  // [season, episode] with the episode counted from its season's start: a few long shows are numbered right through (One Piece's 1,180th)
  const fit = (sz, p) => { const n = sz[p[0] - 1]; if (!n || p[1] <= n) return p; const e = p[1] - sz.slice(0, p[0] - 1).reduce((a, b) => a + b, 0); return [p[0], e > 0 && e <= n ? e : n]; };
  function nextUp(t) {
    const sz = t.sz || [], p = prog[t.k] && fit(sz, prog[t.k]), lo = t.info?.lo && !t.info.nx && fit(sz, t.info.lo); if (!p || (lo && (p[0] - lo[0] || p[1] - lo[1]) >= 0)) return null;   // (nothing's next after the last one that's out, even when the season's list is longer)
    if (sz[p[0] - 1] && p[1] < sz[p[0] - 1]) return [p[0], p[1] + 1];
    return sz.length ? (p[0] < sz.length && (!t.info?.lo || t.info.nx || p[0] < t.info.lo[0]) ? [p[0] + 1, 1] : null) : [p[0], p[1] + 1];   // (a season that's only been announced isn't next)
  }
  const snOf = (t, i) => t.info?.sn?.[i - 1] || i;   // a season's own number, from its place in the list: some shows skip a few
  const outSz = (t) => t.sz?.length && !t.soon ? t.sz.slice(0, lastOut(t)?.[0]) : t.sz;   // its seasons so far: one that's only been announced isn't counted
  // the last episode that's out: the one before the next, or lo (its place in sz), or else the end of the last season with a date
  function lastOut(t) {
    const sz = t.sz || [], nx = t.info?.nx, past = nx && nx[2] - (nx[0] > today()); if (!sz.length) return null;
    if (nx) return past ? fit(sz, [nx[1], past]) : nx[1] > 1 ? [nx[1] - 1, sz[nx[1] - 2] || 1] : null;
    if (t.info?.lo) return fit(sz, t.info.lo); let n = sz.length; const of = asked.get(`/more/${t.k}`)?.d?.seasons || [];
    while (n > 1) { const v = of.find((x) => x.n === snOf(t, n)); if (!v || (v.date && v.date <= today())) break; n--; } return [n, sz[n - 1]];
  }
  const at = (p) => p ? p[0] * 1e4 + p[1] : 0;
  // how far you were in a show before it was marked as watched, kept on this device: taking the mark off puts it back
  const before = () => st.obj('tenner-place'), setBefore = (k, p) => st.put('tenner-place', JSON.stringify(Object.fromEntries([...Object.entries(before()).filter(([x]) => x !== k), ...p === undefined ? [] : [[k, p || null]]].slice(-300))));
  // a show that's watched but stays on the Watchlist is watched to the last episode out, so its next one brings it back to Up Next
  const catchUp = (t) => { const p = prog[t.k], e = t.type === 'tv' && lastOut(t); if (!e) return; if (at(e) > at(p)) { setBefore(t.k, p || null); st.progress.set(t.k, e); } else if (!(t.k in before())) setBefore(t.k, p || null); };
  const rests = (t) => keptSet.has(t.k) && (!nextUp(t) || !!waits(t));   // watched and kept, with nothing new of it to watch yet: it has a place of its own, whether or not its next season has a day (the owner's: never mixed up with what's coming)
  const SEEN = 'You’ve Marked These as Watched';
  const poster = (t) => t.img ? `${IMG}w342${t.img}` : null;
  const asSaved = (t) => ({ k: t.k, type: t.type, title: t.title, year: t.year, poster: poster(t) });
  const best = (t) => everyOn(t)[0];   // (the one its logos show first)
  // the place to watch it: its own page on the service where that's known, else the service's search
  function link(t, name) {
    const s0 = S.find((x) => x[1] === brand(name)), known = s0 && t.at?.[s0[0]];
    return url(window.tnLinks?.link(name, t.title.replace(/[‘’]/g, "'"), t.info?.ln, { netflix: t.at?.netflix || '', watch: known || `https://www.themoviedb.org/${t.type}/${t.k.slice(1)}/watch?locale=GB` }));
  }
  // the free UK services a title's on. TMDB files BBC iPlayer under subscriptions as often as not, so they're known by name
  const freeOn = (t) => [...new Set([...(t.info?.fr || []), ...(t.info?.f || [])])].map((id) => prov[id]).concat(!t.info?.fr?.length && !t.info?.f?.length && t.ch ? [Object.values(prov).find((p) => p[0] === t.ch) || [t.ch, '']] : []).filter((p) => p && FREE.has(p[0]));
  function watch(t, on) {   // on: the service whose chart it's in
    let k = nowAt(t).includes(on) ? on : best(t); if (!k || t.soon) return null;   // (free first, among the ones you have)
    const n = k === 'free' && (freeOn(t)[0]?.[0] || (t.info?.fr || []).map((id) => prov[id]?.[0]).find(Boolean)); if (k === 'free' && !n) k = everyOn(t).find((v) => v !== 'free');   // (free, but nobody's said where: the next one)
    if (k && k !== 'free') return { label: `Watch on ${NAME[k]}`, face: `${im(ico(k), 'ico')}Watch`, href: link(t, NAME[k]) };
    return n ? { label: `Watch Free on ${brand(n)}`, face: 'Watch Free', href: link(t, n) } : null;
  }

  // ---------- pieces ----------
  const im = (src, cls = '') => `<img ${cls ? `class="${cls}" ` : ''}src="${esc(src)}" alt="" loading="lazy" decoding="async">`;
  const oneX = devicePixelRatio <= 1.1 && screen.width <= 2100, CARD = oneX ? 'w185' : 'w342', WIDE = oneX ? 'w500' : 'w780';   // the sizes posters and wide cards are fetched at: smaller on an ordinary screen, which can't show any more
  const ps = (t, w = CARD, n = 0) => `<span class="ps">${t.img ? im(IMG + w + t.img) : `<b>${esc(t.title)}</b>`}${n ? `<span class="rk">${n}</span>` : ''}</span>`;
  const badge = (t, on) => { const k = t.s.includes(on) ? on : best(t); return k ? im(ico(k), 'ico') : ''; };
  // every service it's on, your own first (or on: the one its words name)
  const everyOn = (t, on) => { const own = order(); return [...nowAt(t)].sort((a, b) => (b === on) - (a === on) || own.includes(b) - own.includes(a) || (b === 'free') - (a === 'free') || S.findIndex((x) => x[0] === a) - S.findIndex((x) => x[0] === b)); };
  // the first at an app's size, the rest tucked behind it: they glide out as you hover, or at a tap on a phone
  const onIt = (k) => k === 'free' ? 'Free to Watch' : `on ${NAME[k] || 'streaming'}`, OnIt = (k) => k === 'free' ? 'Free to Watch' : `On ${NAME[k] || 'streaming'}`;   // (nobody says 'on Free to Watch')
  const marks = (t, c = '', on = '', only = 0) => { const l = only && t.s.includes(on) ? [on] : everyOn(t, on), most = l.filter((k) => k !== 'free').map((k) => NAME[k]).join(', '), say = most && `On ${most}${l.includes('free') ? ' and free to watch' : ''}` || 'Free to Watch'; return l.length ? `<span class="svs${l.length > 1 ? ' many' : ''} ${c}" role="img" aria-label="${esc(say)}" title="${esc(say)}">${l.map((k, n) => `<i style="z-index:${9 - n}">${im(ico(k), 'ico')}</i>`).join('')}</span>` : ''; };
  const act = (a, v) => `data-a="${a}"${v === undefined ? '' : ` data-v="${esc(v)}"`}`;
  const breaks = (x) => String(x).replace(/^(\S+) (?=\S+ )/, '$1\u00a0').replace('Sci-', 'Sci-\u2060').replace('Documentary', 'Docu\u00admentary');   // words on a small card: they break where they read best, never mid-word
  // o.on: the service its date is for, so no other's icon stands beside it
  const cardOf = (t, o = {}) => t ? `<a class="card" data-k="${esc(t.k)}" href="?t=${esc(t.k)}" ${act('go', '?t=' + t.k)}>${ps(t, CARD, o.n)}<span class="cap"><span class="cp"><span class="nm">${esc(o.name || t.title)}</span><span class="sb">${marks(t, '', o.on, 1)}${o.mine ? `<span class="my" role="img" aria-label="You gave it ${many(o.mine, 'star')}">${'★'.repeat(o.mine)}<i>${'★'.repeat(5 - o.mine)}</i></span>` : `<span>${esc(breaks((o.sub ?? (t.soon ? when(t.soon) : '')) || t.g[0] || W[t.type]))}</span>`}</span></span></span></a>` : '';
  const move = (m) => !P.moves || !m ? '' : m === 'new' ? '<span class="mv">New</span>' : `<span class="mv ${m > 0 ? 'up' : 'dn'}" role="img" aria-label="${m > 0 ? 'Up' : 'Down'} ${Math.abs(m)}" title="${m > 0 ? 'Up' : 'Down'} ${Math.abs(m)}"><i>${m > 0 ? '▲' : '▼'}</i>${Math.abs(m)}</span>`;
  const row = (t, o = {}) => `<a class="li" data-k="${esc(t.k)}" href="?t=${esc(t.k)}" ${act('go', '?t=' + t.k)}>${o.n ? `<span class="no">${o.n}</span>` : ''}${ps(t, 'w154')}<span class="cp"><span class="nm">${esc(t.title)}</span><span class="sb">${o.sub || `<span>${esc([o.n ? '' : W[t.type], t.g[0], t.year].filter(Boolean).join(', '))}</span>`}</span></span><span class="rt">${move(o.mv)}${!o.n && P.ratings !== false && t.r ? `<span>★ ${t.r.toFixed(1)}</span>` : ''}</span></a>`;
  // the switches between a few choices: a small picture beside each word, and a flat grey piece behind the choice that's on (the owner's design)
  const cho = (p) => `<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`, CHO = {
    '': '<rect x="2" y="6.500" width="14" height="9" rx="2"/><path d="M4 4h10M6 1.800h6"/>', tv: '<rect x="1.900" y="5.700" width="14.200" height="9.800" rx="2.200"/><path d="M5.700 1.900L9 5.500l3.300-3.600"/>',
    movie: '<path d="M2 8.400h14v5.100a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 8.400l-.6-2.900 13-3.400.7 2.700zM6 4.300l2 2.300M10.300 3.200l2 2.300"/>', posters: '<rect x="2.500" y="2.500" width="5" height="5" rx="1.300"/><rect x="10.500" y="2.500" width="5" height="5" rx="1.300"/><rect x="2.500" y="10.500" width="5" height="5" rx="1.300"/><rect x="10.500" y="10.500" width="5" height="5" rx="1.300"/>',
    list: '<path d="M6.500 4.200h9M6.500 9h9M6.500 13.800h9M2.700 4.200h.01M2.700 9h.01M2.700 13.800h.01"/>', time: '<circle cx="9" cy="9" r="6.800"/><path d="M9 5.200V9l2.600 1.600"/>', deck: '<rect x="5.800" y="2.200" width="9.400" height="12" rx="2"/><path d="M3 5.200v8.600a2 2 0 0 0 2 2h6.500"/>',
    me: '<circle cx="9" cy="5.600" r="3"/><path d="M3.200 15.600c.4-3.400 2.500-5 5.800-5s5.400 1.600 5.800 5"/>', two: '<circle cx="6.300" cy="6.200" r="2.500"/><path d="M1.600 15c.3-2.900 1.900-4.300 4.700-4.300S10.700 12.100 11 15"/><path d="M11.500 3.900a2.500 2.500 0 0 1 0 4.600M13 11c2 .5 3.100 1.800 3.400 4"/>',
    todo: '<path d="M5 2.500h8a1 1 0 0 1 1 1v12L9 12.200 4 15.500v-12a1 1 0 0 1 1-1z"/>', seen: '<path d="M3.500 9.500l3.700 3.700 7.300-8"/>', rated: '<path d="M9 2.200l2.050 4.250 4.650.62-3.400 3.230.85 4.620L9 12.650l-4.150 2.270.85-4.620L2.300 7.070l4.650-.62z"/>',
    bill: '<path d="M2.500 5.500h8v8.500h-8zM7.500 5.500V3.500h8V12h-5"/>', night: '<path d="M14.500 10.800A6.300 6.300 0 1 1 7.200 3.500a5 5 0 0 0 7.300 7.300z"/>',
    story: '<path d="M9 4.600C7.400 3.300 5.200 2.900 2.500 3v11c2.700-.1 4.900.3 6.500 1.600 1.600-1.300 3.800-1.700 6.500-1.600V3C12.800 2.900 10.600 3.300 9 4.600zM9 4.600v11"/>', release: '<path d="M5 2.500v12.500M2.200 12.200L5 15l2.800-2.800M10.500 4h5M10.500 8.500h4M10.500 13h3"/>',
    hot: '<path d="M2.500 13l4.300-4.500 3 2.800L15.500 5.300M11.300 5h4.200v4.200"/>', soon: '<rect x="2.500" y="3.500" width="13" height="12" rx="2"/><path d="M2.500 7.500h13M6 1.900v3M12 1.900v3"/>' };
  const seg = (a, now, arr, label) => `<div class="seg" role="group" aria-label="${label}">${arr.map(([v, n]) => `<button type="button" ${act(a, v)} aria-pressed="${now === v}" title="${n}">${v === 'fam' ? I.family : cho(CHO[v])}<span class="sl"><span>${n}</span></span></button>`).join('')}</div>`;
  const pop = (a, now, arr, label, c = '') => `<select class="pop${c}" data-s="${a}" aria-label="${label}">${arr.map(([v, n]) => `<option value="${esc(v)}"${now === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  const btn = (a, label, o = {}) => `<button type="button" class="btn ${o.c || ''}" ${act(a, o.v)}${o.al ? ` aria-label="${esc(o.say || o.al)}" title="${esc(o.al)}"` : ''}>${label}</button>`;
  const watchBtn = (w) => w?.href ? `<a class="btn pri" href="${esc(w.href)}" target="_blank" rel="noopener" aria-label="${esc(w.label)}" title="${esc(w.label)}">${w.face}</a>` : '';   // w: what watch() gives, or nothing if there's no way to
  const sw = (a, v, name, onn, note) => `<button type="button" class="li" role="switch" aria-checked="${!!onn}" ${act(a, v)}><span class="cp">${name}${note ? `<span class="dim nt">${note}</span>` : ''}</span><span class="sw"></span></button>`;
  const none = (h, p, b = '', top = 0) => `<div class="none"><h2${top ? ' role="heading" aria-level="1"' : ''}>${h}</h2>${p ? `<p class="dim">${p}</p>` : ''}${b}</div>`;
  const shelf = (name, items, o = {}) => items.length ? `<section class="shelf ${o.c || ''}${o.line || name.length > 18 ? ' tall' : ''}" data-k="${esc(o.id || name)}-${mine}"><div class="hd">${o.line ? `<div class="ttl"><h2>${esc(name)}</h2>${o.line}</div>` : `<h2>${esc(name)}</h2>`}<div class="r"><div class="arr">${btn('left', I.prev, { c: 'sq', al: 'Scroll back', say: `Scroll back: ${name}` })}${btn('right', I.next, { c: 'sq', al: 'Scroll forward', say: `Scroll forward: ${name}` })}</div>${o.all ? `<a class="link" href="${o.all.replace(/^#top10\/(\w+)\/shows$/, (m, k) => k === 'all' ? 'top10' : k)}" ${act(o.do || 'go', o.all)} aria-label="${esc(`${o.see || 'See All'}: ${o.say || name}`)}">${o.see || 'See All'}</a>` : ''}${o.more || ''}</div></div><div class="row">${items.join('')}</div></section>` : '';
  const splashWait = `<main class="home" data-k="wait"><section class="hero gh"></section><div class="page" aria-hidden="true">${[1, 2].map(() => `<section class="shelf"><div class="hd"><span class="gh" style="width:130px;height:18px"></span></div><div class="row">${'<span class="card"><span class="ps gh"></span></span>'.repeat(9)}</div></section>`).join('')}</div></main>`;

  // ---------- the Watchlist on computers: how long it'll take, then what's next, in the order you've put it ----------
  // what you've given stars to, your favourites first. Each keeps its name where it was marked as watched, or saved
  const rated = () => { const m = st.rates.map(), by = new Map([...st.saved.all(), ...st.seen.list()].map((x) => [x.k, x])); const l = Object.entries(m).filter(([, v]) => v?.[0]); l.filter(([k]) => !by.has(k) && !T.has(k)).slice(0, 24).forEach(([k]) => ask(`/title/${k}`)); return l.filter(([k]) => by.has(k) || T.has(k)).sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]).map(([k]) => by.get(k) || { k }); };
  let wlHid = 0;   // how many of yours the filters are hiding
  const listHead = () => `<div class="hd"><h1>Watchlist</h1><div class="r">${seg('wl', s.wl, [['todo', 'To Watch'], ['seen', 'Watched'], ['rated', 'Rated']], 'List')}${btn('shareList', I.share, { c: 'sq', al: 'Share Watchlist' })}</div></div>${wlHid > 0 ? `<p class="dim wl-h" data-k="hid">${many(wlHid, 'title')} hidden by your filters ${btn('clear', 'Clear Filters')}</p>` : ''}`;
  const TINT = { netflix: '#f0323c', disney: '#19b5c5', prime: '#1f9bff', hbomax: '#8f7bff', paramount: '#2a5cff', appletv: '#98989d', now: '#0e9a86', discovery: '#6b7cff', free: '#2fb35a' };
  // the day a title you can't watch yet arrives: a new title, or the next episode of a show you've caught up with
  const waits = (t) => {
    if (t.soon) return t.soon; if (t.type === 'movie' && !t.here && t.uk > today() && !(t.year < +t.uk.slice(0, 4) - 1)) return t.uk; const nx = t.info?.nx, n = nextUp(t);   // a season's episodes are counted before they've all been shown
    return (prog[t.k] || keptSet.has(t.k)) && nx?.[0] > today() && (!n || n[0] > nx[1] || (n[0] === nx[1] && n[1] >= nx[2])) ? nx[0] : '';
  };
  // what's left of a title, in minutes, and how much of it you've seen. A length Tenner doesn't know yet is a usual one, as in What You've Watched
  // a season that lands all at once says only that its first is out today: its own list knows the rest
  const outNow = (t) => { const e = lastOut(t), nx = t.info?.nx; if (!e || !nx || nx[0] !== today() || t.info.us) return e; const l = ask(`/season/${t.k}/${snOf(t, nx[1])}`)?.eps || [], n = l.filter((x) => x.date && x.date <= nx[0]).length; return e[0] === nx[1] && n > e[1] ? [e[0], n] : e; };
  function toGo(t) {
    if (t.type === 'movie') return { m: t.rt || 110, pc: 0 };
    const sz = t.sz || [], p = prog[t.k] && fit(sz, prog[t.k]), to = ([a, b]) => sz.slice(0, a - 1).reduce((x, y) => x + y, 0) + b, end = outNow(t), all = end ? to(end) : t.info?.nx ? 0 : sz.reduce((x, y) => x + y, 0), done = p ? to(p) : 0;
    return { m: Math.max(0, (all || done + 1) - done) * (t.rt || 45), pc: all ? Math.min(1, done / all) : 0 };
  }
  function togo(up, wait) {   // how long what's waiting for you would take, and which services it's on
    if (up.length && !data.titles && !lost.has('titles')) return `<section class="togo wait" data-k="togo" aria-hidden="true"><p class="big"><b class="gh">0,000</b><span>hours to watch<span class="dim">${many(up.length, 'title')}</span></span></p><div class="split gh"></div><ul class="keys"><li class="gh"></li><li class="gh"></li></ul></section>`;   // (the seasons' lengths aren't here yet: no wrong number first)
    if (up.length && !data.titles) return `<section class="togo" data-k="togo"><p class="big"><b>${num(up.length)}</b><span>${up.length === 1 ? 'title' : 'titles'} to watch${wait ? `<span class="dim">and ${wait} coming soon</span>` : ''}</span></p></section>`;   // (they can't be had: the hours would be a guess)
    let m = 0; const by = {}; for (const t of up) { const g = toGo(t).m; m += g; by[best(t) || ''] = (by[best(t) || ''] || 0) + g; }
    const hrs = (n) => n.toLocaleString('en-GB'), on = Object.entries(by).filter((x) => x[1]).sort((a, b) => b[1] - a[1]), name = (k) => NAME[k] || 'Not Streaming';
    const all = Math.max(on.length, Math.round(m / 60)), part = on.map(([, v]) => Math.max(1, Math.floor(v / 60))); while (part.reduce((a, b) => a + b, 0) < all) { const i = on.reduce((a, [, v], j) => v / 60 - part[j] > on[a][1] / 60 - part[a] ? j : a, 0); part[i]++; } const sum = part.reduce((a, b) => a + b, 0);   // whole hours that add up to the big number
    return m ? `<section class="togo" data-k="togo"><p class="big"><b>${hrs(sum)}</b><span>${sum === 1 ? 'hour' : 'hours'} to watch<span class="dim">${many(up.length, 'title')}${wait ? `, and ${wait} coming soon` : ''}</span></span></p>
<div class="split" aria-hidden="true">${on.map(([k, v]) => `<i data-k="${k || 'no'}" style="flex-grow:${Math.round(v)};background:${TINT[k] || 'var(--seg)'}"></i>`).join('')}</div><ul class="keys">${on.map(([k], i) => `<li data-k="${k || 'no'}" style="--c:${TINT[k] || 'var(--seg)'}">${k ? im(ico(k), 'ico') : ''}${name(k)}<span class="dim">${hrs(part[i])} hr</span></li>`).join('')}</ul></section>` : '';
  }
  function queue(l, sub) {
    const done = l.filter(rests), up = l.filter((t) => !waits(t) && !rests(t)), wait = l.filter((t) => waits(t) && !rests(t)).map((t) => { const us = !t.soon && t.info?.us && t.info.nx && nextOn(t.info) >= today(); return { k: t.k, t, us, date: us ? nextOn(t.info) : waits(t) }; }).sort((a, b) => a.date.localeCompare(b.date));
    const line = (t, i) => {
      const n = nextUp(t), g = toGo(t), w = watch(t), what = n ? `Season ${snOf(t, n[0])}, Episode ${n[1]}` : prog[t.k] ? 'Up to date' : t.type === 'movie' ? 'Film' : t.sz?.length ? many(outSz(t).length, 'season') : 'Show';
      return `<li class="qr" data-k="${esc(t.k)}"><em>${i + 1}</em><a class="qt" href="?t=${esc(t.k)}" ${act('go', '?t=' + t.k)}><span class="qp">${t.bd || (wideIn && t.img) ? im(IMG + (t.bd ? 'w300' + t.bd : 'w342' + t.img)) : ''}</span><span class="cp"><span class="nm">${esc(t.title)}</span><span class="sb">${marks(t)}<span>${what}</span></span></span></a><span class="lf">${g.pc ? `<span class="pb"><i style="width:${Math.round(g.pc * 100)}%"></i></span>` : ''}${g.m ? `<span>${mins(g.m)}${g.pc ? ' left' : ''}</span>` : ''}</span>${w?.href ? `<a class="btn${i ? '' : ' pri'}" href="${esc(w.href)}" target="_blank" rel="noopener" aria-label="${esc(`${w.label}: ${t.title}`)}" title="${esc(w.label)}">${w.face.replace(/^<img[^>]*>/, '')}</a>` : `<a class="btn" href="?t=${esc(t.k)}" ${act('go', '?t=' + t.k)} aria-label="${esc(`More Info: ${t.title}`)}">More Info</a>`}${n && !waits(t) ? `<button type="button" class="qk" ${act('nextEp', `${t.k}-${n.join('-')}`)} aria-label="${esc(`Watched ${t.title}, ${what}`)}" title="Mark ${what} as Watched">${I.tick}</button>` : '<span></span>'}${up.length > 1 ? `<button type="button" class="grip" aria-label="${esc(`Move ${t.title}, number ${i + 1} of ${up.length}. Use the up and down arrow keys`)}">${I.grip}</button>` : ''}</li>`;
    };
    return `<main class="page" data-k="wq">${listHead()}${catchUps()}${togo(up, wait.length)}
${up.length ? `<section data-k="next"><div class="hd"><h2>Up Next</h2>${up.length > 1 ? '<span class="dim">Drag to change the order</span>' : ''}</div><ol class="qu">${up.map(line).join('')}</ol></section>` : ''}${wait.length ? `<section data-k="wait"><div class="hd"><h2>Coming Soon</h2></div><div class="grid">${wait.map(dated).join('')}</div></section>` : ''}${done.length ? `<section data-k="done"><div class="hd"><h2>${SEEN}</h2></div><div class="grid">${done.map((t) => cardOf(t, { sub: sub(t) })).join('')}</div></section>` : ''}</main>`;
  }
  // moving a row: it follows its handle, the others make room, and it drops into place. The arrow keys move it one at a time
  let lift = null, landing = 0;
  const hold = (r) => { settle(); const l = [...r.parentNode.children]; lift = { r, l, i: l.indexOf(r), to: l.indexOf(r), h: r.offsetHeight }; r.parentNode.classList.add('on'); r.classList.add('held'); };
  const shift = (to) => { const { r, l, i, h } = lift; lift.to = to; l.forEach((x, n) => { const by = x === r ? 0 : n > i && n <= to ? -1 : n < i && n >= to ? 1 : 0; if (x !== r) x.style.transform = by ? `translateY(${by * h}px)` : ''; x.firstChild.textContent = (x === r ? to : n + by) + 1; }); };
  const setDown = () => { const g = lift; if (!g) return; g.r.classList.add('drop'); g.r.style.transform = `translateY(${(g.to - g.i) * g.h}px)`; clearTimeout(landing); landing = setTimeout(settle, calm() ? 0 : 240); };
  function settle() {
    const g = lift; if (!g) return; clearTimeout(landing); lift = null; const { r, l, i, to } = g, had = r.contains(document.activeElement), box = r.parentNode;
    l.forEach((x) => { x.style.transform = ''; }); r.classList.remove('held', 'drop'); box?.classList.remove('on');
    if (box && to !== i) { const rest = l.filter((x) => x !== r); box.insertBefore(r, rest[to] || null); st.saved.move(r.dataset.k, rest[to - 1]?.dataset.k); }
    if (had) { now(); r.querySelector('.grip')?.focus({ preventScroll: true }); } else draw();   // (focusing again reads out its new number)
  }

  // ---------- the splash ----------
  let heroes = [], hi = 0, lay = [], layN = 0, layOn = '', held = false, timer = 0, want = null;
  const pics = new Map(), logos = new Map();   // pictures fetched ahead; each title's own logo: { w, h } once it's been measured, 0 if it can't be used
  let winW = 0; const winWide = () => winW ||= innerWidth; addEventListener('resize', () => { winW = 0; });   // the window's width, kept: asking for it in the middle of a drawing lays the page out an extra time
  const bigPic = (t) => `${IMG}${winWide() * Math.min(devicePixelRatio || 1, 2) > 1500 && !navigator.connection?.saveData ? 'w1920_and_h1080_multi_faces' : 'w1280'}${t.bd}`;
  const less = matchMedia('(prefers-reduced-motion: reduce)'), calm = () => st.get('tenner-motion') === '0' || less.matches;
  function measure(t) {
    if (logos.has(t.k)) return logos.get(t.k).p;
    if (!t.lg && !settledData) return Promise.resolve();   // the list of logos is still on its way
    const e = { v: undefined }; logos.set(t.k, e);
    if (!t.lg || t.lg.endsWith('.svg')) { e.v = 0; e.none = !t.lg; return e.p = Promise.resolve(); }
    const img = new Image(); img.crossOrigin = 'anonymous'; img.src = `${IMG}w500${t.lg}?logo`;   // an address of its own: the plain one may be kept in a form that can't be measured
    return e.p = Promise.race([img.decode(), new Promise((_, no) => setTimeout(no, 6000))]).then(() => {
      const c = document.createElement('canvas'), w = c.width = 60, h = c.height = Math.max(1, Math.round(60 * img.naturalHeight / img.naturalWidth)), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; let sum = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { sum += .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]; n++; }
      const W0 = img.naturalWidth, H0 = img.naturalHeight, z = Math.min(392 / W0, 152 / H0, Math.sqrt(25000 / (W0 * H0)));
      e.v = n && sum / n > 70 ? { src: img.src, w: Math.round(W0 * z), h: Math.round(H0 * z) } : 0;   // a black logo would vanish into the picture: its name is shown instead
    }).catch(() => { e.v = 0; e.bad = true; });
  }
  function fetchPic(t) {
    let p = pics.get(t.k); if (p) return p;
    p = { ok: 0 }; pics.set(t.k, p); const img = new Image(); if (t === heroes[hi]) img.fetchPriority = 'high'; img.src = bigPic(t);   // (the one you're looking at comes before the posters under it)
    p.wait = Promise.all([img.decode().then(() => { p.ok = 1; here.add(img.src); }, () => { p.ok = -1; }), measure(t)]); return p;
  }
  const arm = () => { clearInterval(timer); timer = setInterval(turn, 7000); };
  function turn() {
    if (s.view !== 'home' || s.sheet || s.cine || s.still || calm() || held || swipe || document.hidden || window.tnFind.on || heroes.length < 2 || body.scrollTop > 300 || $('.hero :focus-visible', body)) return;   // (nor while the keyboard's on its buttons)
    for (let i = 1; i < heroes.length; i++) { const n = (hi + i) % heroes.length, p = fetchPic(heroes[n]); if (p.ok === 1) { s.hero = n; dragged = Date.now(); draw(); warm(); return; } if (!p.ok) return; }
  }
  function show(i) { arm(); const t = heroes[i]; if (!t) return; want = t.k; Promise.race([fetchPic(t).wait, new Promise((r) => setTimeout(r, 600))]).then(() => { if (want === t.k && heroes[i]?.k === t.k) { s.hero = i; draw(); warm(); } }); }
  function warm() { setTimeout(() => { if (navigator.connection?.saveData || s.view !== 'home') return; [1, 2].forEach((i) => heroes.length > i && fetchPic(heroes[(hi + i) % heroes.length])); }, 1200); }
  const placed = (t) => { const l = (mine.length ? order() : ['all', ...SVCS()]).map((k) => [numOf(k, t), k]).filter(([n]) => n); return l[0]?.[1] === 'all' ? l[0] : l.sort((a, b) => a[0] - b[0])[0] || []; };   // the UK's place, or its best on your services, and whose chart: the badge and Watch beside the words are that service's too
  const claim = (t) => { const d = t.k === PIN.k && leads() && PIN.season && pinDay(); if (d > today()) return `Season ${PIN.season}, ${low(d)} on ${NAME[PIN.svc]}`; if (t.soon) return `${t.soon.endsWith('-12-25') ? 'Christmas Day' : when(t.soon)} ${onIt(best(t))}`; const [n, k] = placed(t); if (n) return k === 'free' ? `No. ${n} Free ${W[t.type]}` : `No. ${n} ${W[t.type]} ${k === 'all' ? 'in the UK' : `on ${NAME[k]}`}`; const b = best(t), and = b === 'free' ? 'and Free to Watch' : `on ${NAME[b]}`; if (t.k === PIN.k && pinned()) return `${PIN.season && pinDay() <= today() && pinDay() ? `Season ${PIN.season}, ${pinDay() === today() ? 'today' : 'new'}` : 'New'} ${and}`; const now = feat.includes(t.k) ? 'Trending Now' : 'Popular Now'; return mine.length ? `${now} ${and}` : now; };   // (TMDB's own list of what's trending, which isn't only the UK's)
  const leads = () => today() >= PIN.from && today() <= PIN.lead && (!PIN.season || pinDay()) && T.get(PIN.k)?.s.length && ok(T.get(PIN.k)) ? T.get(PIN.k) : null;   // the title in the spotlight: only with every service showing, or its own switched on
  function pickHeroes() {
    const pl = popular(), inn = new Set(pl.map((t) => t.k)), out = new Map();
    for (const k of feat) if (inn.has(k)) out.set(k, T.get(k));
    const top = leads(), pin = top || (pinned() && ok(T.get(PIN.k)) && T.get(PIN.k)); if (pin && (top || ![...out.keys()].slice(0, 8).includes(pin.k))) { const l = [...out].filter(([k]) => k !== pin.k); l.splice(top ? 0 : 2, 0, [pin.k, pin]); out.clear(); for (const [k, t] of l) out.set(k, t); }
    for (const t of pl) { if (out.size >= 8) break; out.set(t.k, t); }
    const one = mine.length && kinds().flatMap((w) => chart(lead(), w)).find((x) => x.t.bd && x.t.ov)?.t; if (one && one !== top) { const l = [...out.values()].filter((t) => t !== one); l.splice(top ? 1 : 0, 0, one); out.clear(); for (const t of l) out.set(t.k, t); }   // yours start with your No. 1: the first of your charts with a picture and a story to show
    const was = heroes[s.hero]?.k, had = top ? heroes[0] === top : !one || heroes.includes(one); heroes = [...out.values()].filter((t) => t.bd && (t.ov || t === pin)).slice(0, 8);
    const at = heroes.findIndex((t) => t.k === was); if (!had) s.hero = 0; else if (at >= 0) s.hero = at; else if (heroes.length) s.hero %= heroes.length;
    if (window.tnFirst && heroes.length) { const n = heroes.findIndex((t) => t.k === window.tnFirst); window.tnFirst = ''; if (!top && n >= 0 && at < 0) s.hero = n; }   // the one index.html has already sent for, unless one's up already
    hi = Math.min(s.hero, Math.max(0, heroes.length - 1));
    const h = s.view === 'home' && !homeLost() ? heroes[hi] : null;
    if (!h && !/^(new|browse)$/.test(s.view)) layOn = ''; return h;
  }
  // Home's and New's splash: its pictures, the newest on top, each from when it's here (at). One still fading in stays under the next, so turning again mid-fade never jumps
  function layers(k) {
    const now = Date.now(); if (layOn !== s.view) { layOn = s.view; lay = []; }
    if (lay.at(-1)?.k !== k) lay = [...lay.slice(Math.max(0, lay.findLastIndex((x) => now - x.at > 1200))), { k, id: `${k}-${layN++}`, at: Infinity }];
    return lay.filter((x) => { const t = T.get(x.k), y = !!t?.bd && ready(t); if (y) x.at = Math.min(x.at, now); return y; });
  }
  function nameOf(t) {   // its logo, once measured, or its name
    const e = logos.get(t.k), v = e?.v; if (v === undefined && !e?.told) { const p = measure(t), n = logos.get(t.k); if (n) n.told = 1; p.then(() => logos.has(t.k) && draw()); }
    return v ? `<img class="lg" src="${esc(v.src)}" crossorigin="anonymous" alt="" style="width:${v.w}px;height:${v.h}px">` : `<span class="${v === 0 ? '' : 'wait'}">${esc(t.title)}</span>`;
  }
  // a big picture behind a page, faded in once it's here
  const here = new Set(), onWay = new Map();
  function ready(t) {
    const u = bigPic(t); if (here.has(u)) return true;
    const p = onWay.get(u) || seePic(t); if (!p.told) { p.told = 1; p.then(draw); } return false;
  }
  function seePic(t) { const u = bigPic(t); let p = onWay.get(u); if (!p) { const i = new Image(); i.src = u; onWay.set(u, p = i.decode().catch(() => {}).then(() => { here.add(u); })); } return p; }
  const backdrop = (t, id = t?.k) => t?.bd && ready(t) ? `<div class="bg soft" data-k="${esc(id)}" style="background-image:url(${bigPic(t)})"></div>` : '';
  function hero(h) {
    const on = placed(h)[1], w = watch(h, on), off = s.still || calm(), name = nameOf(h); fetchPic(h);   // (in this order: fetching measures the logo too)
    return `<section class="hero" aria-label="Trending now"><div class="art" aria-hidden="true">${layers(h.k).map(({ k, id }) => backdrop(T.get(k), id)).join('')}<div class="shade"></div></div>
<div class="tx" data-k="tx-${h.k}"><p class="on">${badge(h, on)}${esc(claim(h))}</p><h1 aria-label="${esc(h.title)}">${name}</h1><p class="ln">${esc(h.ov || PIN.ov)}</p>
<div class="acts">${watchBtn(w) || (h.soon && !savedSet.has(h.k) ? btn('save', saveFace(h), { c: 'pri', v: h.k, al: keepFor(h) }) : '')}<a class="btn" href="?t=${h.k}" ${act('go', '?t=' + h.k)}>More Info</a>${h.soon && !savedSet.has(h.k) ? '' : btn('save', savedSet.has(h.k) ? I.tick : I.plus, { c: 'sq', v: h.k, al: savedSet.has(h.k) ? 'In Watchlist' : 'Add to Watchlist' })}</div></div>
${heroes.length > 1 ? `<div class="dots" role="group" aria-label="Trending titles">${heroes.map((t, i) => `<button type="button" ${act('dot', i)} aria-pressed="${i === hi}" aria-label="${esc(t.title)}"><i></i></button>`).join('')}${less.matches ? '' : `<button type="button" ${act('pause')} aria-label="${off ? 'Play' : 'Pause'}" title="${off ? 'Play' : 'Pause'}">${off ? I.play : I.pause}</button>`}</div>` : ''}</section>`;
  }

  // ---------- the Chart Bulletin: Home's charts, told with a bit of cheek (never race commentary: the owner's word on it). Every word of it is from the charts (mv: places moved in a day, top: days at No. 1) and each title's own story ----------
  const NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'], nth = (n) => NTH[n] || `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`, inWords = (n) => ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || num(n);
  // the one sentence that says what it's about: the first that can stand by itself, or its tagline
  function gist(t) {
    const l = String(t.ov || '').replace(/(\S+[.!?][”’)]?)\s+(?=[“‘(]?\p{Lu})/gu, (m, w) => /^(Mr|Mrs|Ms|Dr|St|Jr|Sr|Lt|Sgt|Capt|vs|No|\p{Lu})\.$/u.test(w) || w.endsWith('...') ? m : `${w}\n`).split('\n').map((x) => x.trim());
    return l.find((x) => x.length > 39 && x.length < 176 && /[^.]\.[”’)]?$/.test(x) && !/^(There|It|This|That|These|But|And|So|Now|Then|However|Meanwhile|He|She|They|His|Her|Their|Its)\b/.test(x)) || t.info?.tl || '';
  }
  // nothing cheeky beside what may be somebody's real tragedy: these get a plain line. A comedy or a fantasy isn't one
  const GRIM = /\b(murder|kill|rap(e|ist)\b|abus|abduct|kidnap|suicid|terroris|massacre|genocid|holocaust|nazi|auschwitz|slave|cancer|terminal|traged|tragic|disaster|victim|grief|griev|traffick|groom(ed|ing)|paedophil|assault|cult\b|missing (girl|boy|child|woman)|true (crime|story)|real-life)/i;
  const grave = (t) => GRIM.test(`${t.title} ${t.ov || ''}`) && !hallsIn(t.g || []).has('Comedy') && !hallsIn(t.g || []).has('Sci-Fi and Fantasy');
  const named = (x) => `\u0001${x}\u0002`, told = (line) => esc(line).replace(/No\. (?=\d)/g, 'No.\u00a0').replace(/\u0001/g, '<strong>').replace(/\u0002/g, '</strong>');   // the shows' names, marked so they can be bold
  function bulletin() {
    const day = iso(made), said = (l, k) => l[[...`${day}${k}`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % l.length], out = [], plainly = (x) => `${named(x.t.title)} is at No. ${x.n}${x.at === x.n && x.mv === 'new' ? ', new to the Top 10' : ''}`,
      add = (x, line) => { if (x && grave(x.t)) line = plainly(x); if (x && line && !out.some((o) => o.t === x.t)) out.push({ t: x.t, line, n: x.n }); };
    const field = (w) => {   // with some services off, the places are Home's own, and who passed whom is the UK chart's
      const uk = mine.length > 1 && new Map((ch.all?.[w] || []).map((x) => [x.k, x])), l = chart(lead(), w).filter((x) => x.t.bd).map((x) => uk ? { ...x, at: uk.get(x.k)?.n, mv: uk.get(x.k)?.mv, top: uk.get(x.k)?.top } : { ...x, at: x.n });
      if (uk) for (const x of l) if (x.mv === 'new' && mine.some((k) => ch[k]?.[w]?.some((y) => y.k === x.k && y.mv !== 'new'))) x.mv = undefined;   // (new to the UK's chart, but not to the ones this is made from)
      for (const x of l) x.was = typeof x.mv === 'number' && x.at ? x.at + x.mv : 0; const passed = (x) => x.was ? l.filter((y) => y.was && y.was < x.was && y.at > x.at).slice(0, 2) : []; return { l, passed };
    };
    const first = ({ l }, films) => {
      const x = l[0]; if (!x) return; const X = named(x.t.title), Y = l.find((y) => y.was === 1 && y.at > 1 && !grave(y.t)), n = x.top > 1 ? inWords(x.top) : '';
      const line = x.n !== 1 ? [`${X} is your best bet today, up in ${nth(x.n)} place`] : x.at !== 1 ? [`${X} is top of your pile`]
        : x.top > 1 ? x.t.type === 'movie' ? [`${X} won’t budge from No. 1`, `${films ? 'it’s' : 'It’s'} ${X} again. That’s ${n} days at No. 1 now`] : [`${X} is still No. 1, ${n} days in. Somebody change the locks`, `Still ${X} at No. 1, ${n} days on. There are other shows, you know`, `${X} has had ${n} days at No. 1. It’s getting comfortable up there`]
        : x.mv === 'new' ? [`${X} has only just got here and it’s already No. 1. What a show-off`] : x.mv > 0 ? [Y ? `${X} has pinched No. 1 off ${named(Y.t.title)}. How awkward` : `${X} is the new No. 1. Try to look surprised`] : [`${X} is today’s No. 1. Nobody tell the others`];
      add(x, `${films ? 'Over in films, ' : ''}${said(line, x.k)}`);
    };
    const a = field(kinds()[0]), one = a.l.length ? a : kinds()[1] ? field(kinds()[1]) : a, { l, passed } = one; first(one);
    const two = l.find((x) => x.n === 2), rest = l.filter((x) => x.n > 2);
    if (two && l[0].n === 1) { const X = named(two.t.title); add(two, said(two.mv > 0 && two.at === 2 ? [`${X} is up to second place. It’s clearly getting ideas`] : two.mv === 'new' && two.at === 2 ? [`${X} strolls straight in at No. 2, as if it owns the place`] : two.mv < 0 && two.at === 2 ? [`${X} slips to second place and is being very brave about it`] : [`${X} is second, and not at all bitter about it`, `${X} is second, and pretending to be fine with it`, `${X} is in second place, giving No. 1 the side-eye`], two.k)); }
    const up = rest.filter((x) => x.mv > 0 && passed(x).length).sort((x, y) => y.mv - x.mv || x.n - y.n)[0], fresh1 = rest.find((x) => x.mv === 'new'), down = rest.filter((x) => x.mv < -2 && x.at === x.n).sort((x, y) => x.mv - y.mv)[0];
    if (up) { const X = named(up.t.title), who = passed(up).filter((y) => !grave(y.t)).map((y) => named(y.t.title)).join(' and '), n = nth(up.n); add(up, said(!who ? [`${X} is up to ${n} place. Somebody’s feeling confident`] : [`${X} sneaks past ${who} into ${n} place. How rude`, `${X} is up to ${n} place. ${who} would rather not talk about it`, `${X} helps itself to ${n} place. Sorry, ${who}`], up.k)); }
    if (fresh1) { const X = named(fresh1.t.title); add(fresh1, said([`${X} turns up at No. ${fresh1.n}. Budge up, everyone`, `Look who’s turned up at No. ${fresh1.n}. Hello, ${X}`], fresh1.k)); }
    if (down && out.length < 4) add(down, `${named(down.t.title)} is down to ${nth(down.n)} place. It’s had better days`);
    if (out.length < 4 && rest[0]) add(rest[0], `${named(rest[0].t.title)} is ${nth(rest[0].n)}${rest[0].mv === 0 && rest[0].at === rest[0].n ? ' again, and perfectly happy there, thank you' : ', and there’s nothing wrong with that'}`); out.sort((x, y) => x.n - y.n);
    if (one === a && kinds()[1]) first(field('movie'), true);
    return out;
  }
  // the day's own lines (data/words.json, written each day: scripts/words.mjs), each only while what it says still holds: the same places, and moves, as when it was written. The saved ones above fill in for the rest
  function written(old) {
    const w = data.words, age = Date.now() - Date.parse(w?.at); if (mine.length || !(age < 30 * 36e5)) return old;
    const at = new Map(['tv', 'movie'].flatMap((v) => chart('all', v)).map((x) => [x.k, x])), l = each(w.lines, (x) => { const me = at.get(x.k); if (!me?.t.bd || (s.kind && me.t.type !== s.kind) || (x.on && x.on !== today()) || (x.top && x.top !== me.top)) return null;
      return x.at.every(([k, n, mv], i) => { const y = at.get(k); return y?.n === n && (w.day === today() || (y.mv ?? null) === mv) && !(i && grave(y.t)); }) && { t: me.t, n: me.n, line: grave(me.t) ? `${named(me.t.title)} is at No. ${me.n}` : x.line.replace(/\*([^*]+)\*/g, (m, v) => named(v)) }; });
    if (l.length < 2) return old; const top = old.find((x) => x.n === 1); return top && l[0].n !== 1 && !l.some((x) => x.t === top.t) ? [top, ...l] : l;
  }
  // it moves on by itself while it's on the screen. Its height is its tallest line's (bulH), so nothing under it ever moves
  let bulH = 0, bulFor = '', bulT = 0, bulOn = false;
  const bulPic = (t) => `<img class="bpic" data-k="bp-${t.k}" src="${esc(`${IMG}${small.matches ? 'w780' : 'w1280'}${t.bd}`)}" alt="" loading="lazy" decoding="async">`;
  function bul() {
    const l = s.genre ? [] : written(bulletin()); if (l.length < 2) return ''; const n = s.bul %= l.length, off = s.still || calm(), d = new Date(`${iso(made)}T12:00Z`);
    return `<section class="bul" data-k="bul" aria-label="Chart Bulletin"${bulH ? ` style="--h:${bulH}px"` : ''}>${bulPic(l[n].t)}<div class="bsay"><div class="bhd"><h2>Chart Bulletin</h2><span>${mine.length === 1 ? `${NAME[mine[0]]}, ` : ''}${WEEKDAY.format(d)} ${DATE.format(d)}</span></div>
<ol>${l.map(({ t, line }, i) => `<li data-k="bl-${i}" class="${i === n ? 'on' : i === (n + 1) % l.length ? 'nx' : ''}"><a href="?t=${t.k}" ${act('bul', i)} data-bd="${esc(t.k)}"${i === n ? ' aria-current="true"' : ''}><b>${told(line)}.</b><small>${esc(gist(t))}</small></a></li>`).join('')}</ol></div>${small.matches ? `<div class="bdots" role="group" aria-label="Bulletins">${l.map((_, i) => `<button type="button" ${act('blt', i)} aria-pressed="${i === n}" aria-label="Bulletin ${i + 1} of ${l.length}"><i></i></button>`).join('')}</div>` : ''}<div class="bgo">${small.matches ? '' : btn('flick', I.prev, { v: -1, c: 'sq', al: 'Previous bulletin' })}${less.matches ? '' : btn('pause', off ? I.play : I.pause, { c: 'sq', al: off ? 'Play' : 'Pause' })}${small.matches ? '' : btn('flick', I.next, { v: 1, c: 'sq', al: 'Next bulletin' })}</div></section>`;
  }
  const midway = (l) => { l = l.filter(Boolean); l.splice(Math.max(2, Math.ceil(l.length / 2) - 1), 0, bul()); return l; };   // the owner's place for it: a row above halfway down Home, to break the rows up
  const lightUp = (l, n) => l.forEach((x, i) => { x.className = i === n ? 'on' : i === (n + 1) % l.length ? 'nx' : ''; if (i === n) x.firstChild.setAttribute('aria-current', 'true'); else x.firstChild.removeAttribute('aria-current'); });
  function bulFit() {   // measured once for each day's words and each width
    const el = $('.bul', body), ol = el && $('ol', el), id = ol ? innerWidth + ol.textContent : ''; if (!ol || id === bulFor) return; bulFor = id;
    const all = document.createElement('div'); all.inert = true; all.style.cssText = `--h:0px;position:absolute;visibility:hidden;width:${ol.clientWidth}px`;   // (a hidden copy with each line lit, so the page is laid out once, not once a line)
    [...ol.children].forEach((_, i) => { const c = ol.cloneNode(true); lightUp([...c.children], i); all.append(c); }); ol.after(all);
    bulH = Math.max(...[...all.children].map((c) => Math.ceil(c.getBoundingClientRect().height))); all.remove(); el.style.setProperty('--h', `${bulH}px`);
  }
  function bulTo(n, dir = 0, by = 0) {   // dir: the way it was flicked (-1 back, 1 on); by: whether a person did it, who gets longer before it moves on again
    const el = $('.bul', body), l = el ? [...el.querySelectorAll('ol:not(.was) li')] : []; if (!l[n] || n === s.bul) return; bulArm(by ? 2 : 1); el.querySelectorAll('.bdots button').forEach((x, i) => x.setAttribute('aria-pressed', i === n));
    const slide = dir && small.matches, at = () => l.map((x) => x.getClientRects().length ? x.firstChild.firstChild.getBoundingClientRect() : null), was = !calm() && !slide && at(), old = s.bul; s.bul = n; lightUp(l, n);
    if (slide && !calm()) { const ol = l[0].parentNode, g = ol.cloneNode(true); lightUp([...g.children], old); g.inert = true; g.style.cssText = `position:absolute;top:${ol.offsetTop}px;left:${ol.offsetLeft}px;width:${ol.offsetWidth}px;pointer-events:none`; [...g.children].forEach((x, i) => { if (i !== old) x.remove(); }); ol.parentNode.querySelector('.was')?.remove(); g.className = 'was'; ol.after(g);
      g.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${dir * -56}px)` }], { duration: 220, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).then(() => g.remove());
      l[n].animate([{ opacity: 0, transform: `translateX(${dir * 56}px)` }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
    if (was) { const is = at(), o = { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' };
      l.forEach((x, i) => { const a = was[i], b = is[i], w = x.firstChild.firstChild; if (!b) return; if (!a) { x.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], o); return; } const z = i === n ? .72 : i === old ? 1.3 : 1; if (a.top !== b.top || z !== 1) w.animate([{ transform: `translateY(${a.top - b.top}px) scale(${z})`, ...z !== 1 && { opacity: .35 } }, { transform: 'none' }], o); });
      l[n].firstChild.lastChild.animate([{ opacity: 0 }, { opacity: 0, offset: .3 }, { opacity: 1 }], { duration: 700 }); }
    const t = T.get(l[n].firstChild.dataset.bd), pics = [...el.querySelectorAll('.bpic')]; if (!t) return; tpl.innerHTML = bulPic(t); const pic = tpl.content.firstChild; pic.loading = 'eager';
    pic.decode().catch(() => {}).then(() => { if (s.bul !== n || !el.isConnected || pics.at(-1).dataset.k === pic.dataset.k) return; pics.at(-1).after(pic); const gone = () => pics.forEach((x) => x.remove()); if (calm()) gone(); else pic.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 800, easing: 'ease' }).finished.then(gone, gone); });
  }
  function bulTurn() {
    const el = s.view === 'home' && !(s.sheet || s.cine || s.filt || s.face || s.still || s.menu || calm() || document.hidden) && $('.bul', body); if (!el || el.matches(':hover') && !touch.matches || $(':focus-visible', el) || fl?.on) return;
    const r = el.getBoundingClientRect(); const on = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) > r.height * .6, was = bulOn; bulOn = on; if (on && was) bulTo((s.bul + 1) % el.querySelectorAll('ol:not(.was) li').length);   // (not the moment you scroll to it)
  }
  const bulArm = (n = 1) => { clearTimeout(bulT); bulT = setTimeout(() => { bulArm(); bulTurn(); }, n * 1e4); }; bulArm();
  const flick = (d) => { const n = $('.bul', body)?.querySelectorAll('ol:not(.was) li').length; if (n) bulTo((s.bul + d + n) % n, d, 1); };

  // the title in the spotlight, on Tonight and Browse. Its X puts it away on this device until there's another
  const bandId = (t) => `${t.k} ${PIN.from}`;
  const promo = () => { const t = leads(); return t?.bd && s.noBand !== t.k && st.get('tenner-band-off') !== bandId(t) ? t : null; };
  // room for the banner while its title is still on the way
  const bandDue = () => today() >= PIN.from && today() <= PIN.lead && !locked && !P.no18 && !hiddenMap[PIN.k]?.[0] && (!mine.length || mine.includes(PIN.svc)) && s.noBand !== PIN.k && st.get('tenner-band-off') !== `${PIN.k} ${PIN.from}`, bandGap = '<section class="band gh" data-k="band" aria-hidden="true"></section>';
  function band() {
    const t = promo(); if (!t) return !settledData && bandDue() && !(PIN.season && data.titles) ? bandGap : ''; const on = placed(t)[1], w = watch(t, on);
    return `<section class="band" data-k="band" aria-label="${esc(t.title)}">${im(bigPic(t))}<div class="tx"><p class="on">${badge(t, on)}${esc(claim(t))}</p><h2><a href="?t=${t.k}" ${act('go', '?t=' + t.k)}>${esc(t.title)}</a></h2><p class="ln">${esc(PIN.ov)}</p><div class="acts">${watchBtn(w)}<a class="btn" href="?t=${t.k}" ${act('go', '?t=' + t.k)}>More Info</a></div></div>${btn('noBand', I.x, { c: 'sq', al: `Remove the ${t.title} banner` })}</section>`;
  }

  // ---------- New: the next big arrival with a countdown, then what's out and what's coming ----------
  const byDay = (l, up) => l.sort((a, b) => a.date === b.date ? (b.t.pop || 0) - (a.t.pop || 0) : (a.date < b.date) === up ? -1 : 1);   // by day, the most popular first in each
  function premiere() {   // the pinned or biggest title arriving in the next week, or the next to come, or the newest
    const c = coming().filter((x) => x.t.bd), week = c.filter((x) => x.date <= plus(7)), top = (week.length ? week : c.slice(0, 5)).sort((a, b) => (b.t.pop || 0) - (a.t.pop || 0))[0];
    const lead = leads(), day = PIN.season ? pinDay() : PIN.from; if (lead?.bd && day) return { k: PIN.k, t: lead, date: day, on: PIN.svc, season: PIN.season || 1 };
    return (pinned() && week.find((x) => x.k === PIN.k)) || top || arrived().find((x) => x.t.bd);
  }
  const chip = (d) => `<span class="dchip"><b>${+d.slice(8)}</b>${MONTH.format(new Date(d + 'T12:00Z'))}</span>`;
  const landed = (x) => `<a class="lnd" data-k="${esc(x.k)}" href="?t=${esc(x.k)}" ${act('go', '?t=' + x.k)}>${x.t.bd || x.t.img ? im(`${IMG}${WIDE}${x.t.bd || x.t.img}`) : ''}<span class="cp"><b>${esc(x.t.title)}</b><span>${marks(x.t, '', x.on, 1)}<span>${esc([when(x.date), x.season > 1 ? `Season ${x.season}` : x.t.g[0]].filter(Boolean).join(', '))}</span></span></span></a>`;
  const dated = (x) => `<div class="due">${cardOf(x.t, { on: x.on, sub: x.us ? 'In the US' : x.season > (x.gone ? 0 : 1) ? `Season ${x.season}` : x.t.g[0] || W[x.t.type] })}${chip(x.date)}</div>`;
  // one row that See All opens out into every title
  const opens = (id, name, l, face, by = '') => { if (!l.length) return ''; const all = s.whole.includes(id), more = `<button type="button" class="link" ${act('whole', id)} aria-expanded="${all}" aria-label="${all ? 'Show Less' : 'See All'}: ${name}">${all ? 'Show Less' : 'See All'}</button>`;
    return all ? `<section data-k="${id}-all"><div class="hd"><h2>${name}</h2><div class="r">${by}${more}</div></div><div class="grid ${id}">${l.map(face).join('')}</div></section>`
      : shelf(name, l.slice(0, 18).map(face), { id, more: by + (l.length > 4 ? more : ''), c: id }); };
  function bigNew(rest) {
    const p = premiere(), t = p.t, soon = p.date > today(), w = !soon && watch(t), name = nameOf(t);
    const z = Date.parse(p.date + 'T00:00Z'), left = Math.max(0, 2 * z - Date.parse(new Date(z).toLocaleString('sv-SE', { timeZone: 'Europe/London' }).replace(' ', 'T') + 'Z') - Date.now()), n = untilOf(left);
    return `<main class="home prem" data-k="new"><section class="hero" aria-label="${soon ? 'Next big arrival' : 'Newest arrival'}"><div class="art" aria-hidden="true">${layers(t.k).map(({ k, id }) => backdrop(T.get(k), id)).join('')}<div class="shade"></div></div>
<div class="tx" data-k="nx-${t.k}"><p class="on">${badge(t, p.on)}${esc(soon ? `${p.season > 1 ? `Season ${p.season}, ` : ''}${p.date.endsWith('-12-25') ? 'Christmas Day' : p.season > 1 ? low(p.date) : when(p.date)} ${onIt(p.on)}` : `${p.season > 1 ? `Season ${p.season}, ${p.date === today() ? 'today' : 'new'}` : p.date === today() ? 'Today' : 'New'} ${p.on === 'free' ? 'and ' : ''}${onIt(p.on)}`)}</p><h1 aria-label="${esc(t.title)}">${name}</h1><p class="ln">${esc(t.ov || (t.k === PIN.k ? PIN.ov : ''))}</p>
${soon ? `<div class="cdw" role="timer" aria-label="${n.map(([v, u]) => many(v, u.toLowerCase())).join(', ')} to go">${n.map(([v, u]) => `<span><b>${v}</b>${u}${v === 1 ? '' : 's'}</span>`).join('')}</div>` : ''}
<div class="acts">${watchBtn(w) || btn('save', saveFace(t), { c: savedSet.has(t.k) ? '' : 'pri', v: t.k, al: keepFor(t) })}${t.tr ? btn('trailer', `${I.play}Trailer`, { v: t.tr, al: 'Trailer' }) : ''}<a class="btn" href="?t=${t.k}" ${act('go', '?t=' + t.k)}>More Info</a></div></div></section>
<div class="page">${opens('out-now', 'Just Landed', byDay(arrived().filter((x) => x.k !== p.k), false), landed)}${opens('coming-up', 'Coming Soon', byDay(coming().filter((x) => x.k !== p.k || s.whole.includes('coming-up')), true), dated, toCal())}${eachNew()}${rest}</div></main>`;
  }

  // ---------- the calendar: what's out and what's coming, day by day (#calendar) ----------
  const toCal = () => fresh.length ? `<a class="link" href="#calendar" ${act('go', '#calendar')}>Calendar</a>` : '';
  // every episode still to come of the shows you follow, from each season's own list. Ones that land together are one line
  function epsLater(had) {
    const out = [], l = [...new Set([...savedSet, ...Object.keys(prog)])].map((k) => T.get(k)).filter((t) => t?.info?.nx && !t.info.us && ok(t) && nextOn(t.info) >= today()).sort((a, b) => nextOn(a.info).localeCompare(nextOn(b.info))).slice(0, 80);
    for (const t of l) { const [d0, sn] = t.info.nx, by = new Map(); for (const e of ask(`/season/${t.k}/${snOf(t, sn)}`)?.eps || []) { const d = ukDay(e.date, t.info); if (d > d0 && !had.has(t.k + d)) by.set(d, [d, sn, Math.min(e.n, by.get(d)?.[2] ?? e.n), Math.max(e.n, by.get(d)?.[3] ?? e.n)]); } for (const [date, ep] of by) out.push({ k: t.k, t, date, on: best(t), ep }); }
    return out;
  }
  const nextEps = (t) => { const [d, sn, n] = t.info.nx; return [d, sn, n, Math.max(n, ...(ask(`/season/${t.k}/${snOf(t, sn)}`)?.eps || []).filter((e) => ukDay(e.date, t.info) === d).map((e) => e.n))]; };
  // (a show you follow that isn't in the hourly lists is asked about first, a couple of dozen at a time, 48 a visit: the ones you've started first)
  const due = () => { if (settledData) [...new Set([...Object.keys(prog), ...savedSet])].filter((k) => k[0] === 't' && !T.get(k)?.info && !asked.has(`/title/${k}`)).slice(0, Math.max(0, Math.min(24, dues))).forEach((k) => { dues--; ask(`/title/${k}`); }); const l = [...arrived(), ...coming()], had = new Set(l.map((x) => x.k + x.date)); return [...l, ...[...new Set([...savedSet, ...Object.keys(prog)])].map((k) => T.get(k)).filter((t) => t?.info?.nx && !t.info.us && ok(t) && nextOn(t.info) >= today() && !had.has(t.k + nextOn(t.info))).map((t) => ({ k: t.k, t, date: nextOn(t.info), on: best(t), ep: nextEps(t) })), ...epsLater(had)]; }, sortsOf = (x) => x.ep ? `Season ${snOf(x.t, x.ep[1])}, ${x.ep[3] > x.ep[2] ? `Episodes ${x.ep[2]} to ${x.ep[3]}` : `Episode ${x.ep[2]}`}` : x.t.type === 'movie' ? 'Film' : x.season > 1 ? `Season ${x.season}` : x.season === 1 ? 'New series' : 'Show';
  const mineOf = (t) => savedSet.has(t.k) ? 'On your Watchlist' : prog[t.k] ? 'You’ve started this' : st.stars.map()[t.k]?.[0] ? 'You loved this' : '';
  function calPage() {
    const l = due(), on = new Map(); for (const x of l) { if (!on.has(x.date)) on.set(x.date, []); on.get(x.date).push(x); } for (const v of on.values()) v.sort((a, b) => !!mineOf(b.t) - !!mineOf(a.t) || (b.t.pop || 0) - (a.t.pop || 0));
    const days = [...on.keys()].sort(), now = today(), first = (days[0] || now) < now ? days[0] : now, last = days.at(-1) || now, m = (s.cal || days.find((d) => d >= now) || now).slice(0, 7), pick = on.has(s.cal) ? s.cal : s.cal ? '' : days.find((d) => d >= now) || days.at(-1) || '', coming1 = days.find((d) => d > now);
    const at = new Date(`${m}-01T12:00Z`), lead = (at.getUTCDay() + 6) % 7, n = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate(), name = at.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const cell = (d) => { const v = on.get(d) || [], y = v.some((x) => mineOf(x.t)), num = +d.slice(8), c = `cl-d${d === now ? ' now' : ''}${y ? ' y' : ''}`; if (!v.length) return `<div class="${c}"><b>${num}</b></div>`;
      return `<button type="button" class="${c}" data-k="${d}" ${act('day1', d)} aria-pressed="${d === pick}"${d === now ? ' aria-current="date"' : ''} aria-label="${esc(`${DATE.format(new Date(d + 'T12:00Z'))}: ${many(v.length, 'title')}${y ? ', with something of yours' : ''}`)}"><b>${num}</b><i>${v.length}</i><span class="cl-p">${v.slice(0, 3).map((x) => im(`${IMG}w154${x.t.img}`)).join('')}</span></button>`; };
    const row = (x) => { const why = mineOf(x.t), soon = x.date >= now; return `<div class="cl-r" data-k="cl-${x.k}"><a href="?t=${x.k}" ${act('go', '?t=' + x.k)} tabindex="-1" aria-hidden="true">${ps(x.t, 'w154')}</a><div><b><a href="?t=${x.k}" ${act('go', '?t=' + x.k)}>${esc(x.t.title)}</a></b><p class="dim">${esc(`${sortsOf(x)} ${onIt(x.on)}`)}</p><div class="acts">${soon && x.ep ? btn('epCal', 'Add to Calendar', { v: `${x.k}~${x.date}~${sortsOf(x)}`, c: why ? 'pri' : '', al: 'Add to Calendar', say: `Add to Calendar: ${x.t.title}, ${sortsOf(x)}` }) : soon ? `<a class="btn${why ? ' pri' : ''}" href="cal/${x.k}${x.season ? `-${x.season}` : ''}.ics" aria-label="${esc(`Add to Calendar: ${x.t.title}`)}">Add to Calendar</a>` : ''}${why ? `<em>${why}</em>` : ''}</div></div></div>`; };
    const got = on.get(pick) || [];
    return `<main class="page cl" data-k="calendar"><div class="hd"><h1>${small.matches ? name.split(' ')[0] : name}</h1><div class="r">${btn('month', I.prev, { c: 'sq', v: '-1', al: 'Previous month' }).replace('>', m > first.slice(0, 7) ? '>' : ' aria-disabled="true">')}${btn('month', 'Today', { v: '0' }).replace('>', l.length || !data.new ? '>' : ' aria-disabled="true">')}${btn('month', I.next, { c: 'sq', v: '1', al: 'Next month' }).replace('>', m < last.slice(0, 7) ? '>' : ' aria-disabled="true">')}</div></div>${l.length || !data.new ? `<div class="cl-w"><div class="cl-g" data-k="m-${m}">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => `<span class="cl-h" aria-hidden="true">${w[0]}<u>${w.slice(1)}</u></span>`).join('')}${'<div class="cl-d off"></div>'.repeat(lead)}${Array.from({ length: n }, (_, i) => cell(`${m}-${String(i + 1).padStart(2, '0')}`)).join('')}</div>
<section class="cl-l" aria-live="polite">${!data.new ? `<h2><span class="gh" style="display:block;width:11em">\u00a0</span></h2>${'<div class="cl-r" aria-hidden="true"><span class="ps gh"></span></div>'.repeat(5)}` : got.length ? `<h2>${new Date(pick + 'T12:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(',', '')}</h2>${got.map(row).join('')}` : s.cal === now && l.length ? `<h2>Today</h2><p class="dim">Nothing new lands today.${coming1 ? ` Next up: ${esc(on.get(coming1)[0].t.title)}, ${esc(low(coming1))}.` : ''}</p>` : `<h2>Nothing Dated</h2><p class="dim">${inWay() ? `Nothing in ${name.split(' ')[0]} fits ${inWay()}.` : `Nothing’s been dated for ${name.split(' ')[0]} yet. It fills in by itself as the services announce things.`}</p>`}</section></div>` : mine.length && !fresh.some((x) => mine.includes(x.on)) ? none('No Dates Yet', `${list(mine.map((k) => k === 'free' ? 'The free channels' : NAME[k]))} ${mine.length > 1 || mine[0] === 'free' ? 'don’t' : 'doesn’t'} give dates ahead, so there’s nothing to put here. What’s just arrived is on New.`, `<a class="btn pri" href="#new" ${act('go', '#new')}>New</a>`) : noneFit()}</main>`;
  }

  // ---------- what's new on one service, at an address of its own (/new-on-netflix; the words Google reads are site-worker/index.js's). The services you've switched off don't matter here ----------
  const newOn = (k) => k === 'free' ? 'New and Free to Watch' : `New on ${NAME[k]} UK`, weekly = () => P.weekly.split(',').filter((k) => NAME[k]);
  const newTo = (k) => fresh.filter((x) => x.on === k).map((x) => ({ ...x, t: T.get(x.k) })).filter((x) => okAny(x.t));
  const monday = (d = today()) => plus(-((new Date(d + 'T12:00Z').getUTCDay() + 6) % 7)), named1 = (x) => `${x.t.title}${x.season > 1 ? ` season ${x.season}` : ''}`;
  const eachNew = () => `<section class="shelf nos" data-k="each"><div class="hd"><h2>New on Each Service</h2></div><div class="no-g">${S.map(([k, n]) => { const c = newTo(k).filter((x) => x.date >= monday() && x.date < iso(Date.parse(monday() + 'T12:00Z') + 7 * DAY)).length; return `<a class="no-c" data-k="no-${k}" href="new-on-${k}" ${act('go', '#new/' + k)}>${im(ico(k), 'ico')}<span><b>${n}</b><span class="dim">${c ? `${c} this week` : 'See what’s on'}</span></span></a>`; }).join('')}</div></section>`;
  function newPage(k) {
    const l = byDay(newTo(k), true), mon = monday(), w = (new Date(today() + 'T12:00Z').getUTCDay() + 6) % 7, sun = plus(6 - w), nx = plus(13 - w), big = (v) => [...v].sort((a, b) => (b.t.pop || 0) - (a.t.pop || 0))[0], put1 = l.filter((x) => x.date >= mon && x.date <= sun), put2 = l.filter((x) => x.date > sun && x.date <= nx), past = l.filter((x) => x.date < mon).reverse();
    const had = new Set(l.map((x) => x.k)), late = added.filter((x) => x.on?.includes(k) && !had.has(x.k)).map((x) => ({ ...x, t: T.get(x.k) })).filter((x) => okAny(x.t) && !x.t.soon).sort((a, b) => b.t.pop - a.t.pop);
    const pop1 = ['tv', 'movie'].flatMap((v) => (!s.kind || s.kind === v) ? (ch[k]?.[v] || []).map((x) => T.get(x.k)).filter((t) => t && okAny(t)).slice(0, 10) : []), star = big(l.filter((x) => x.t.bd && x.date <= nx)) || big(l.filter((x) => x.t.bd)), face = star?.t || late.find((x) => x.t.bd)?.t || pop1.find((t) => t.bd);
    const next1 = l.find((x) => x.date >= today()), a = big(put1), b = big(put2), n = put1.length - 1, line = star && star.date < mon && put1.length ? `${named1(star)} is out now, with ${put1.length} more this week${put2.length ? ` and ${put2.length} the week after` : ''}.` : a ? `${named1(a)}${n > 0 ? ` and ${many(n, 'other')}` : ''} this week${put2.length ? `, with ${put2.length} more to come next week` : ''}.` : b ? `${named1(b)}${put2.length > 1 ? ` and ${many(put2.length - 1, 'other')}` : ''} next week.` : next1 ? `Next up: ${named1(next1)}, ${low(next1.date)}.` : l.length ? `${named1(l.at(-1))} is out now.` : late.length ? `${many(late.length, 'title')} added in the last few days.` : `${s.kind || s.genre || locked ? 'Nothing with a date fits those filters' : 'Nothing’s been given a date yet'}${pop1.length ? ', so here’s what everybody’s watching' : ''}.`;
    const g = (name, v, sub) => v.length ? `<section data-k="${esc(name)}"><div class="hd"><h2>${esc(name)}</h2></div><div class="grid">${v.map((x) => cardOf(x.t, { on: k, sub: sub(x) })).join('')}</div></section>` : '', day = (x) => `${sortsOf(x)}, ${new Date(x.date + 'T12:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '')}`;
    const then = Object.values(l.filter((x) => x.date > nx).reduce((o, x) => { (o[x.date.slice(0, 7)] ||= []).push(x); return o; }, {})).map((v) => { const m = new Date(v[0].date + 'T12:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'long' }); return g(v[0].date.slice(0, 7) === nx.slice(0, 7) ? `Later in ${m}` : m, v, day); }).join('');
    const on = weekly().includes(k), kind = (t) => [W[t.type], t.year].filter(Boolean).join(', ');
    return `<main class="home hallp prem newon" data-k="new-${k}"><section class="hero" aria-label="${esc(newOn(k))}"><div class="art" aria-hidden="true">${backdrop(face)}<div class="shade"></div></div><div class="tx">${im(ico(k), 'ico')}<h1${newOn(k).length > 16 ? ' class="long"' : ''}>${esc(newOn(k))}</h1><p class="ln">${esc(line)}</p><div class="acts">${btn('weekly', on ? `${I.tick}Weekly Reminder` : 'Remind Me Weekly', { c: on ? '' : 'pri', v: k, al: on ? 'Weekly Reminder: stop it' : 'Remind Me Weekly: what’s new, every Monday' }).replace(' data-v', ` aria-pressed="${on}" data-v`)}${btn('shareNew', 'Share', { v: k })}</div></div></section>
<div class="page">${g('This Week', put1, day)}${g('Last Week', past, day)}${g('Next Week', put2, day)}${then}${g('Just Added', late, (x) => kind(x.t))}${g(k === 'free' ? 'Popular and Free' : `Popular on ${NAME[k]}`, pop1.map((t) => ({ t })), (x) => kind(x.t))}${pop1.length || l.length || late.length ? '' : noneFit()}${eachNew()}</div></main>`;
  }

  function hallPage(t, n, tools, list, g = s.genre, said = { pop: `Popular in ${g}`, top: `Top Rated in ${g}`, new: `Newest in ${g}`, az: `${g}, A to Z` }) {
    return `<main class="home hallp" data-k="hall-${t.k}"><section class="hero" aria-label="${esc(g)}"><div class="art" aria-hidden="true">${backdrop(t)}</div><div class="tx"><h1${g.length > 16 ? ' class="long"' : ''}>${esc(g)}</h1><p class="ln" role="status">${n}</p></div></section>
<div class="page"><section data-k="all"><div class="hd"><h2>${esc(said[s.sort])}</h2><div class="r">${tools}</div></div>${list}</section></div></main>`;
  }

  // ---------- collections ----------
  const free4 = () => !mine.length && !s.kind && !s.genre && !locked && !P.no18;   // nothing's being left out, so the file's own counts are right
  const titlesIn = (c) => c.k.map((k) => T.get(k)).filter((t) => t && t.s.length && ok(t)), sizes = new Map(), sizeOf = (c) => {   // counted once, till what's showing changes
    if (full < 2) return free4() ? c.k.length : 0; const id = popId(s.genre) + setsAt; if (id !== sizesFor) { sizesFor = id; sizes.clear(); }
    let n = sizes.get(c.id); if (n === undefined) sizes.set(c.id, n = titlesIn(c).length); return n;
  };
  let sizesFor = '', folkWas = [];
  const firstOf = (c) => ({ series: 'In Order', awards: 'Latest Winners' })[c?.in] || 'Popular';   // the order a collection comes in
  // Watch Order. A title keeps its place when it isn't streaming, or its own service is switched off (it's only left out, and said so)
  const isOut = (x) => x.d <= today(), notHere = (t) => !allowed(t) || (s.kind && t.type !== s.kind) || !inGenre(t);
  function steps(c) {   // the eras with what's in each, and what's joined the series since the list was made
    const had = new Set(c.k), late = [...new Set(c.from.flatMap((id) => setOf.get(id)?.k || []))].map((k) => T.get(k)).filter((t) => t && !had.has(t.k) && t.date > window.tnOrders.asof && !t.g.includes('Documentary')).map((t) => ({ k: t.k, n: t.title, d: t.date }));
    let off = 0; const eras = [...c.eras, { name: 'Just Added', line: 'New since this order was made', l: late }].map((e) => ({ ...e, l: e.l.map((x) => ({ ...x, t: T.get(x.k) })).filter((x) => { if (!x.t || notHere(x.t)) return false; if (notOff(x.t)) return true; off++; return false; }) })).filter((e) => e.l.length);
    if (s.ord === 'release') { const l = eras.flatMap((e) => e.l).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0); return { eras: l.length ? [{ name: 'As They Came Out', line: 'The order everybody else saw them in', l }] : [], l, off }; }
    return { eras, l: eras.flatMap((e) => e.l), off };
  }
  function orderPage(c) {
    const { eras, l, off } = steps(c), done = l.filter((x) => seen(x.k)).length, next = l.find((x) => !seen(x.k) && isOut(x)), t = next?.t, w = t && watch(t), more = t && nextUp(t); let n = 0;
    const say = !l.length ? '' : done === l.length ? (off || s.kind || s.genre || locked ? 'You’ve watched everything here.' : 'That’s all of them. Well done, you.') : done ? `${done} of ${l.length} watched.${next ? ` ${next.n} is next.` : ' You’re up to date.'}` : `${many(l.length, 'title')}, starting with ${l[0].n}.`;
    const way = `<p class="ln" role="status">${esc(say)}</p><div class="wo-b" aria-hidden="true"><i style="transform:scaleX(${l.length ? done / l.length : 0})"></i></div><div class="acts">${t ? watchBtn(w && { ...w, label: `${w.label}: ${next.n}`, face: w.face.replace('Watch Free', 'Watch').replace(/Watch$/, `<span class="wo-w">Watch ${esc(next.n)}</span>`) }) || `<a class="btn pri" href="?t=${t.k}" ${act('go', '?t=' + t.k)}>More Info</a>` : ''}${seg('ord', s.ord, [['story', 'Story Order'], ['release', 'Release Order']], 'Which order')}</div>`;
    const step = (x) => { n++; const on = seen(x.k), is = x === next, out = isOut(x), sub = [is && 'Up next', is && more ? `Season ${snOf(t, more[0])}, Episode ${more[1]}` : `${W[x.t.type]}, ${x.d.slice(0, 4)}`, !out ? `out ${low(x.d)}` : full > 1 && !x.t.s.length && 'not streaming'].filter(Boolean).join(', ');
      return `<li class="wo-s${on ? ' done' : ''}${is ? ' next' : ''}" data-k="${x.k}"><span class="wo-l"><button type="button" class="wo-t" ${act('tick', x.k)} aria-pressed="${on}"${out ? '' : ' disabled'} aria-label="${esc(`${n}. Watched ${x.n}`)}" title="${on ? 'Mark as Not Watched' : 'Mark as Watched'}"><b>${n}</b>${I.tick}</button></span>${cardOf(x.t, { name: x.n, sub })}</li>`; };
    const list = eras.map((e, i) => `<section class="wo-e" data-k="era-${s.ord}-${i}"><div class="hd"><h2>${esc(e.name)}</h2></div><p class="dim">${esc(e.line)}</p><ol class="wo">${e.l.map(step).join('')}</ol></section>`).join('') || noneFit(off ? 'All of it’s on services you’ve switched off.' : `Nothing here fits ${inWay()}.`);
    const left = off && l.length ? `<p class="dim wo-o">${off === 1 ? 'One more is' : `${off} more are`} on services you’ve switched off.</p>` : '';
    if (!small.matches && setPic(c)) return `<main class="home hallp wop" data-k="hall-${c.id}"><section class="hero" aria-label="${esc(c.name)}"><div class="art" aria-hidden="true">${backdrop({ k: c.id, bd: setPic(c) })}</div><div class="tx"><h1${c.name.length > 16 ? ' class="long"' : ''}>${esc(c.name)}</h1>${way}</div></section><div class="page">${list}${left}</div></main>`;
    return `<main class="page wop" data-k="${c.id}">${setPic(c) ? `<div class="set big">${im(`${IMG}w780${setPic(c)}`)}<span><h1>${esc(c.name)}</h1></span></div>` : `<h1>${esc(c.name)}</h1>`}<div class="wo-h">${way}</div>${list}${left}</main>`;
  }
  const setsIn = (g) => g.items.filter(sizeOf);
  const setPic = (c) => locked ? c.fam || titlesIn(c).find((t) => t.bd)?.bd || titlesIn(c)[0]?.img : c.bd;   // in Family Mode, from a U or a PG
  const setCard = (c) => { const n = c.in === 'orders' && full > 1 ? steps(c).l.length : sizeOf(c), to = `#collection/${c.id}`; return `<a class="set" data-k="set-${c.id}" href="${to}" ${act('go', to)}>${setPic(c) ? im(`${IMG}${WIDE}${setPic(c)}`) : ''}<span><b>${esc(c.name)}</b>${n ? `<i>${many(n, 'title')}</i>` : ''}</span></a>`; };
  const setWait = (h) => `<section class="shelf sets" aria-hidden="true"><div class="hd">${h}</div><div class="row">${'<span class="set gh"></span>'.repeat(6)}</div></section>`;

  // ---------- the pages ----------
  const tots = (t) => t.type === 'tv' && /Kids|Family/.test(t.g.slice(0, 2).join()) && !/^(12|15|18)/.test(t.c), fitsTime = (t) => t.rt && t.rt <= s.time && (s.who === 'fam' || locked || !tots(t)) && (s.who === 'me' || (s.who === 'two' ? t.r >= 7.5 : ['U', 'PG'].includes(t.c)));
  // ---------- Tonight: a reel of what fits that spins and lands on one, and a deck of cards to throw left or right ----------
  // everything that streams here can turn up, but one of the far ones has to be well liked by plenty of people
  let tonKey = '', tonList = [];
  const liked = (t, r, v) => !t.far || (t.r >= r && t.v >= v);
  const tonights = () => { const l = everything(), id = [allKey, s.time, s.who].join('|'); if (id !== tonKey) { tonKey = id; tonList = l.filter((t) => fitsTime(t) && liked(t, 6.3, 100)); } return tonList.filter((t) => !seen(t.k)); };
  let mixed = false;   // every third card comes from the full catalogue, from the first throw after it's here, so the top card never changes by itself
  function deckOf() {
    const sk = st.swipes.live(), n = Object.keys(sk).length, go = (x) => !savedSet.has(x.k) && !seen(x.k) && !sk[x.k], out = [], from = (l, want) => { const got = []; for (const t of l) if (go(t) && want(t) && got.push(t) === 3) break; return got; };
    const near = from(popular(), (t) => t.ov), wide = full > 1 && (mixed || !near.length) ? from(everything(), (t) => t.far && liked(t, 7, 300)) : [];
    for (let i = 0; i < 3; i++) { const t = ((n + i) % 3 === 2 && wide.length) || !near.length ? wide.shift() : near.shift(); if (t) out.push(t); }
    out.forEach((t) => { if (!t.ov) ask(`/title/${t.k}`); }); return out;
  }
  // Double Bill: two films that go together, with a cup of tea in the middle. The next one or two of a series, or two by the same director or of the same sort,
  // neither watched, both well liked and on your services, and done in the time you've got
  const TEA = 15, SORTED = { 'Based on a True Story': 'Both based on true stories', Whodunnits: 'Two whodunnits. No guessing out loud', Heists: 'Two heists for the price of one', 'Time Travel': 'Both mess about with time', Space: 'Two trips to space', Superheroes: 'Superheroes, twice over', Spies: 'Two lots of spies', 'The End of the World': 'The end of the world, twice', 'Growing Up': 'Two about growing up', 'Robots and AI': 'Robots, then more robots', Zombies: 'Zombies, then more zombies', 'Dinosaurs and Monsters': 'Two with something big in them', 'Martial Arts': 'Two with a lot of kicking', 'Road Trips': 'Two road trips, no service stations', 'In the Courtroom': 'Two days in court', Musicals: 'Two musicals. Singing along optional', 'For the Love of Sport': 'Two for the love of sport', 'Best of British': 'Two of Britain’s best', 'The Fifties and Before': 'Two proper oldies', 'The Sixties': 'Both from the sixties', 'The Seventies': 'Both from the seventies', 'The Eighties': 'Both from the eighties', 'The Nineties': 'Both from the nineties', 'The Noughties': 'Both from the noughties' };
  let bills = [], billFor = '', billPool = [], billsWas = []; const billed = [];   // the pair on show and the one after it (so its pictures are here in time), and the films shown lately
  const billOk = (k) => { const t = T.get(k); return !!t && t.type === 'movie' && t.rt >= 60 && t.s.length > 0 && allowed(t) && inGenre(t) && !seen(k) && (!mine.length || t.s.some((x) => mine.includes(x))) && t.r >= 6.5 && !(t.far && t.v < 300) && jolly(t); };
  const billFits = (a, b) => { const n = a.rt + TEA + b.rt; return n <= s.len && (s.len < 420 || n > 240); }, young = (t) => /^(U|PG)$/.test(t.c);
  // two from one series are watched in its order; any others, the shorter first
  const inTurn = (a, b) => { const c = (setsWith.get(a.k) || []).find((c) => c.in === 'series' && c.k.includes(b.k)); return (c ? c.k.indexOf(a.k) < c.k.indexOf(b.k) : a.rt <= b.rt) ? [a, b] : [b, a]; };
  function pairUp() {
    const from = (id) => groups.find((g) => g.id === id)?.items || [], any = (l) => l[Math.floor(Math.random() * l.length)], old = (t) => billed.includes(t.k);
    for (let i = 0; i < 1600; i++) {
      const n = i < 800 ? Math.random() : i < 1000 ? .5 : 1; if (i === 1300) billed.length = 0;
      if (n > .92) {   // two of the same sort, from everything that fits
        const a = any(billPool), b = a && any(billPool.filter((t) => t !== a && t.g[0] === a.g[0] && young(t) === young(a) && billFits(a, t))), g = a && hallIn.get(a.g[0])?.[0]; if (!b || !g || old(a) || old(b)) continue;
        const [x, y] = inTurn(a, b); return { a: x.k, b: y.k, why: `Two from ${g}` };
      }
      const c = any(from(n < .34 ? 'series' : n < .66 ? 'directors' : 'themes')); if (!c) continue;
      if (n < .34) {   // from the first you haven't watched, and only the two that come next
        const at = c.k.findIndex((k) => !seen(k)), a = T.get(c.k[at]), b = T.get(c.k[at + 1]), name = c.name.replace(/ \(.*\)$/, ''); if (at < 0 || !a || !b || !billOk(a.k) || !billOk(b.k) || old(a) || !billFits(a, b)) continue;
        return { a: a.k, b: b.k, why: `Two ${at ? 'more ' : ''}${name.replace(/^The /, '')} films, in order` };
      }
      const why = n < .66 ? `Both directed by ${c.name.replace(/^The /, 'the ')}` : SORTED[c.name], a = T.get(any(c.k)), b = T.get(any(c.k)); if (!why || !a || !b || a === b || !billOk(a.k) || !billOk(b.k) || (i < 600 && (old(a) || old(b))) || young(a) !== young(b) || !billFits(a, b)) continue;
      if (n >= .66 && !a.g.some((g) => b.g.includes(g))) continue;
      const [x, y] = inTurn(a, b); return { a: x.k, b: y.k, why };
    }
    return null;
  }
  // the two pictures make one, split by a slant (the owner's choice, 1 January 2027): `.db` in tenner.css
  function billOf() {
    const show = (why, line, art) => `<div class="db" data-k="db">${art}</div><div class="db-h" data-k="db-h"><div role="status"><h2>${esc(why)}</h2><p class="dim">${esc(line)}</p></div><div class="seg" role="group" aria-label="How long have you got?">${Object.entries(LENS).map(([v, [n, name, say]]) => `<button type="button" ${act('len', v)} aria-pressed="${s.len === +v}" aria-label="${say}" title="${cap(say)}">${n ? `<b class="db-n" aria-hidden="true">${n}</b>` : cho(CHO.night)}<span class="sl"><span>${name}</span></span></button>`).join('')}</div></div>`;
    loadSets(); if ((setsAt === 1 && !lost.has('collections')) || (full < 2 && (filling() || !data.titles))) return show('Finding Two That Go Together', 'With time for tea in the middle', '<div class="db-f gh" aria-hidden="true"></div><div class="db-f gh" aria-hidden="true"></div>');
    const id = [mine, s.genre, locked, P.no18, s.len, hiddenN, full].join('|'); if (id !== billFor) { billFor = id; billsWas = []; bills = pairWas?.a && pairWas.b ? [pairWas] : []; pairWas = null; billPool = everything().filter((t) => billOk(t.k) && t.r >= 7 && t.rt <= s.len - TEA - 60).slice(0, 900); }
    bills = bills.filter((x) => billOk(x.a) && billOk(x.b)); while (bills.length < 2) { const x = pairUp(); if (!x) break; billed.push(x.a, x.b); if (billed.length > 60) billed.splice(0, 2); bills.push(x); }
    for (const x of bills) for (const k of [x.a, x.b]) if (!T.get(k).bd) ask(`/title/${k}`); else ready(T.get(k));
    const x = bills[0]; if (!x) return `<section class="db-no">${show('Double Bill', 'Two that go together, with tea in the middle', '')}${none('No Pair Fits', s.len < 420 ? 'Give it a bit longer, or switch on another service.' : 'Switch on another service, or clear your filters.', wayOut())}</section>`;
    const a = T.get(x.a), b = T.get(x.b), w = watch(a), at = new Date(), h = +at.toLocaleTimeString('en-GB', { hour: '2-digit', hour12: false }).slice(0, 2), m = h * 60 + at.getMinutes(), late = m >= 1170 || h < 4, start = late ? at : new Date(at.getFullYear(), at.getMonth(), at.getDate(), 19, 30), clock = (n) => new Date(+start + n * 6e4).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), both = savedSet.has(a.k) && savedSet.has(b.k);
    const film = (t, n, from) => { const pic = t.bd ? bigPic(t) : t.img && asked.get(`/title/${t.k}`)?.d !== undefined ? `${IMG}w780${t.img}` : ''; return `<a class="db-f${pic ? '' : ' gh'}" data-k="db-${n}-${t.k}" href="?t=${t.k}" ${act('go', '?t=' + t.k)} aria-label="${esc(`${n ? 'Then' : 'First'}, ${t.title}, at ${from}. ${mins(t.rt)}`)}">${pic ? im(pic) : ''}<span class="db-l" aria-hidden="true"><b>${nameOf(t)}</b><span>${from}, ${mins(t.rt)}</span></span></a>`; };   // (a poster, which has its name on it, only once it's known there's no picture)
    return `${show(x.why, `With ${TEA} minutes for tea, you’re done by ${clock(a.rt + TEA + b.rt)}`, film(a, 0, clock(0)) + film(b, 1, clock(a.rt + TEA)))}
<div class="acts db-a" data-k="db-a">${w?.href ? `<a class="btn pri" href="${esc(w.href)}" target="_blank" rel="noopener" aria-label="${esc(`Watch the First: ${a.title}`)}">${w.face.replace(/Watch( Free)?$/, 'Watch the First')}</a>` : ''}${btn('pair', 'Another Pair')}${btn('both', both ? `${I.tick}Both Saved` : 'Save Both', { al: both ? 'Both Saved: take them off your Watchlist' : 'Save Both to your Watchlist' })}${btn('lastPair', I.prev, { c: 'sq', al: 'Last Pair: back to the one before' }).replace('<button', billsWas.length ? '<button' : '<button disabled')}</div>`;
  }
  const N = 14;   // the reel repeats every 14 posters, four times over, so it can drift and spin without an end showing. Another 14 of the best known 60 each day
  let reel = [], reelFor = '', reelAll = 0;
  function reelOf(f) {
    const same = [s.time, s.who, s.kind, s.genre, mine, locked, P.no18, hiddenN, ''].join('|'), key = same + f.length;
    if (s.pick && (reelAll !== full || (reelFor.startsWith(same) && f.some((t) => t.k === s.pick)))) reelFor = key;   // the full catalogue or the hour's new lists have just arrived: what it landed on stays
    if (key !== reelFor && !s.spin) {
      reelFor = key; s.pick = ''; s.at = 0;
      const mix = (k) => ((+k.slice(1) + +today().slice(8)) * 2654435761) % 4294967296, top = f.slice(0, 60).sort((a, b) => mix(a.k) - mix(b.k)).slice(0, N);
      reel = top.length ? Array.from({ length: N }, (_, i) => top[i % top.length].k) : [];
    }
    if (!s.spin) reelAll = full; return [...reel, ...reel, ...reel, ...reel];
  }
  function spin() {
    if (s.spin) return; const f = tonights(), strip = $('.strip', body); if (!f.length || !strip) return;
    const good = f.slice(0, 2000).filter((t) => t.r >= 6.5), l = (good.length > 5 ? good : f).filter((t, i, z) => t.k !== s.pick || z.length < 2), t = l[Math.floor(Math.random() * l.length)];
    const p = strip.firstElementChild, w = p.offsetWidth, step = p.nextElementSibling ? p.nextElementSibling.offsetLeft - p.offsetLeft : w;
    let cur = s.at || (-new DOMMatrixReadOnly(getComputedStyle(strip).transform).m41 - w / 2) / step; cur = N / 2 + ((cur - N / 2) % N + N) % N;
    const to = Math.round(cur) + N + 5 + Math.floor(Math.random() * 5); reel[to % N] = t.k; if (t.bd) new Image().src = `${IMG}w300${t.bd}`;
    const glide = (f) => { const then = !calm() && flow('.ton>.acts,.ton~*', true); f(); if (then) then(); };   // what's under the words moves over for them
    const land = () => { s.at = to; s.pick = t.k; s.spin = 0; glide(now); };
    if (calm()) { land(); return; }
    glide(() => { const y = body.scrollTop; s.pick = ''; s.spin = to; now(); body.scrollTop = y; });
    const at = (i) => `translateX(${-i * step - w / 2}px)`, a = strip.animate([{ transform: at(cur), easing: 'cubic-bezier(.3,.25,.35,1)' }, { transform: at(to + .16), offset: .86, easing: 'ease-in-out' }, { transform: at(to) }], { duration: 2200 });
    a.finished.then(() => { land(); if (s.pick && s.view === 'tonight' && s.mode === 'time') party($('.reel', body)); }, () => { s.spin = 0; draw(); });
  }
  // a short burst in the colours of the logo when the reel lands or a title is saved from the deck
  function party(el) {
    if (calm() || !el?.isConnected) return; const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, box = document.createElement('div'); box.className = 'party'; app.append(box);
    const all = Array.from({ length: 36 }, (_, i) => {
      const e = document.createElement('i'), g = Math.random() * Math.PI * 2, d = 120 + Math.random() * 220, dx = Math.cos(g) * d, dy = Math.sin(g) * d * .8 - 60; e.style.cssText = `left:${x}px;top:${y}px;background:${RING[i % RING.length]}`; box.append(e);
      return e.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) rotate(${g * 200}deg)`, opacity: 1, offset: .45, easing: 'ease-in' }, { transform: `translate(${dx * 1.15}px,${dy + 190}px) rotate(${g * 420}deg)`, opacity: 0 }], { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'forwards' }).finished;
    });
    Promise.allSettled(all).then(() => box.remove());
  }
  const RING = ['#ff453a', '#ff7a1a', '#ffd60a', '#30d158', '#22cfc3', '#2f9bff', '#7d7aff', '#d05cf5'];
  const deckWant = () => { try { return JSON.parse(sessionStorage.getItem(WANT))?.saves || []; } catch { return []; } };
  let throwing = false, thrown = 0, going = null;
  function toss(k, yes, from = '') {
    if (throwing || Date.now() - thrown < 350) return; thrown = Date.now(); const c = $('.dc.c0', body), done = () => { throwing = false; if (c) c.style.cssText = ''; 
      if (yes && !st.account.token()) { const l = deckWant(); try { sessionStorage.setItem(WANT, JSON.stringify({ saves: [...l.filter((x) => x.k !== k), asSaved(T.get(k))], n: Date.now() })); } catch {} say(l.length ? 'Kept for when you sign in' : 'Kept for you. Sign in to add it to your Watchlist'); }   // (no one's sent off to sign in by a swipe)
      st.swipes.set(k, yes); mixed = full > 1; if (yes && !savedSet.has(k) && st.account.token()) save(k); draw(); };
    if (!c || c.dataset.k !== k || calm()) { done(); return; }
    throwing = true; c.style.transition = 'none'; c.style.setProperty(yes ? '--yes' : '--nope', 1); const d = yes ? 1 : -1; if (yes) party(c);
    going = done; c.animate([{ transform: from || 'none', opacity: 1 }, { transform: `translate(${d * Math.min(innerWidth, 900) * .8}px,40px) rotate(${d * 24}deg)`, opacity: 0 }], { duration: 330, easing: 'cubic-bezier(.4,0,.7,.6)', fill: 'forwards' }).finished.then(() => going === done && done(), () => going === done && done());
  }
  const landNow = () => { const f = going; if (!throwing || !f) return; going = null; $('.dc.c0', body)?.getAnimations().forEach((a) => a.cancel()); f(); now(); thrown = 0; };
  // Home's Top 10s, always The Top 10: switching a service off only hides its titles. The line underneath says where from, and what's been left out
  const naming = (l) => list(l.map((k) => k === 'free' ? 'the free channels' : NAME[k])), left = () => { const g = s.genre && (s.genre === 'Documentary' ? 'documentaries' : s.genre.toLowerCase()); return g ? `, ${g}${locked ? ' rated U or PG' : ' only'}` : locked ? ', rated U or PG' : ''; };
  function whence(k) {
    if (k !== 'mine') return `${k === 'all' ? `In the UK ${asOf()}` : `On ${naming([k])}`}${left()}`;
    const l = order(), full = `On ${naming(l)}${left()}`, short = `On ${l.length} services${left()}`; if (l.length < 4 && full.length <= (winWide() - 120) / 6.8) return full;   // by name when they fit beside the link
    return [short, full];
  }
  const whenceOf = (k) => { const x = whence(k); return `<p class="dim">${Array.isArray(x) ? `<span aria-hidden="true">${esc(x[0])}</span><span class="sr">${esc(x[1])}</span>` : esc(x)}</p>`; };
  const chartShelf = (k) => kinds().map((w) => shelf(`The Top 10 ${W[w]}s`, chart(k, w).map((x) => cardOf(x.t, { n: x.n })), { line: whenceOf(k), all: `#top10/${k === 'mine' ? 'all' : k}/${w === 'tv' ? 'shows' : 'films'}` }));
  // ---------- Top 10: earlier days, how each title got here, today's changes, Pick for Me and the picture to share ----------
  // data/ten.json holds every chart for the last 30 days. It's only asked for here, and a new copy comes with new charts
  let tenAt = 0;
  function tenDays() { if (tenAt === made || !made) return; tenAt = made; fetch('data/ten.json', { signal: AbortSignal.timeout?.(6e4) }).then((r) => r.ok ? r.json() : null).then((d) => { if (!d?.days) throw 0; for (const k in d.days) if (!d.days[k] || typeof d.days[k] !== 'object') delete d.days[k]; data.ten = d; Object.entries(d.x || {}).forEach(([k, [title, year, img]]) => { if (/^[mt]\d+$/.test(k) && !T.has(k)) put(k, { title: clean(title), year, img: file(img) }).far = true; }); draw(); }).catch(() => { data.ten ||= {}; draw(); setTimeout(() => { tenAt = 0; draw(); }, 3e4); }); }
  const dayList = () => Object.keys(data.ten?.days || {}).sort(), onDay = (d, k, w) => (data.ten?.days?.[d]?.[`${k}:${w}`] || []).filter((x, i, l) => x && l.indexOf(x) === i),   /* (Netflix can name two seasons of one show: those under the second move up a place) */ gap = (a, b) => (Date.parse(b) - Date.parse(a)) / DAY;
  const dayBefore = (d, k, w) => { const b = dayList().filter((x) => x < d).pop(), over = (o) => o && b < o && d >= o; return b && gap(b, d) <= 2 && !(k !== 'netflix' && over(data.ten.uk)) && !over(data.ten.from?.[`${k}:${w}`]) ? b : ''; };   // (not across a change in how the charts are ordered, or where one comes from)
  const nowOf = (k, w) => ch[k]?.[w] || [];
  function rawOf(k, w) {
    if (!s.day) { const b = onDay(dayBefore(iso(made), k, w), k, w); return nowOf(k, w).map((x) => x.mv === 'new' && b.includes(x.k) ? { ...x, mv: b.indexOf(x.k) + 1 - x.n } : x); }
    if (s.day === 'week') {   // the week's chart: 10 points for a day at No. 1, down to 1 for No. 10. The newest day first, so it settles a tie
      const pts = new Map(); dayList().filter((d) => gap(d, today()) < 7).reverse().forEach((d) => (d === today() ? nowOf(k, w).map((x) => [x.k, x.n]) : onDay(d, k, w).map((x, i) => [x, i + 1])).forEach(([x, n]) => pts.set(x, (pts.get(x) || 0) + 11 - n)));
      return [...pts].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([x], i) => ({ k: x, n: i + 1 }));
    }
    const was = onDay(dayBefore(s.day, k, w), k, w), l = onDay(s.day, k, w), near = dayList().filter((d) => d !== s.day).sort((a, b) => Math.abs(gap(a, s.day)) - Math.abs(gap(b, s.day))).slice(0, 6);
    const more = l.length ? [...new Set(near.flatMap((d) => onDay(d, k, w)))].filter((x) => !l.includes(x)).slice(0, Math.max(0, 10 - l.length)) : [];   // a day short of ten is made up from the charts nearest to it
    return [...l.map((x, i) => ({ k: x, n: i + 1, mv: !was.length ? 0 : was.includes(x) ? was.indexOf(x) - i : 'new' })), ...more.map((x, i) => ({ k: x, n: l.length + i + 1, mv: 0, own: 1 }))];
  }
  const listOf = (k, w) => rawOf(k, w).map((x) => ({ ...x, t: T.get(x.k) })).filter((x) => may(x.t) && !(s.unseen && seen(x.k)));
  // a title's days on one chart, back to the last break in the records, or to when the chart began coming from where it does now
  function journey(t, k) {
    const as = iso(made), since = [data.ten?.from?.[`${k}:${t.type}`], k !== 'netflix' && data.ten?.uk].filter((d) => d && d <= as).sort().at(-1) || '', days = dayList().filter((d) => d < as && d >= since), l = [[as, numOf(k, t)]];
    while (days.length && gap(days.at(-1), l[0][0]) <= 2) { const d = days.pop(); l.unshift([d, onDay(d, k, t.type).indexOf(t.k) + 1]); }
    const on = l.filter((x) => x[1]); return { l, cut: l[0][0] === since, days: on.length, best: Math.min(...on.map((x) => x[1])) };
  }
  const lately = (j) => j.days === j.l.length ? `Every day for ${many(j.days, 'day')}` : `${j.days} of the last ${many(j.l.length, 'day')}`, best10 = (j) => j.cut && j.days === j.l.length ? `Best No. ${j.best}` : `In the Top 10 ${lately(j).replace('Every', 'every').replace(/^\d/, 'for $&')}, best No. ${j.best}`;
  function trail(t, k) {
    if (!data.ten) return '<div class="trail gh" style="height:119px"></div>';   // its place is kept while the days are on their way, so the words above don't jump
    const j = journey(t, k); if (!j.days || j.l.length < 2) return '';
    const span = gap(j.l[0][0], j.l.at(-1)[0]), at = j.l.map(([d, n]) => [gap(j.l[0][0], d) / span * 100, (n - 1) / 9 * 100, d, n]); let pen = false;
    const line = at.map(([x, y, , n]) => { if (!n) { pen = false; return ''; } const c = `${pen ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; pen = true; return c; }).join('');
    return `<div class="trail"><div class="trail-h"><span class="nm">On the Chart</span><span class="sb">${best10(j)}</span></div><div class="trail-g" role="img" aria-label="${esc(at.map(([, , d, n]) => `${when(d)}: ${n ? `No. ${n}` : 'not in the Top 10'}`).join(', '))}"><span>1</span><span>10</span><div><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${line}"/></svg>${at.map(([x, y, d, n]) => `<i style="left:${x}%;--w:${100 / at.length}%" title="${esc(when(d))}: ${n ? `No. ${n}` : 'Not in the Top 10'}">${n ? `<b style="top:${y}%"></b>` : ''}</i>`).join('')}</div></div><div class="trail-f sb"><span>${esc(when(j.l[0][0]))}</span><span>${esc(when(j.l.at(-1)[0]))}</span></div></div>`;
  }
  // the changes worth knowing: the biggest climber, the highest new entry, and what's gone
  function news(k, w) {
    if (s.day === 'week') return '';
    const l = rawOf(k, w).filter((x) => allowed(T.get(x.k))), up = l.filter((x) => x.mv > 0).sort((a, b) => b.mv - a.mv)[0], day = s.day || iso(made), was = (x) => dayList().filter((d) => d < iso(Date.parse(day) - DAY)).slice(-28).some((d) => onDay(d, k, w).includes(x.k)), fresh1 = l.find((x) => x.mv === 'new' && !was(x)), before = dayBefore(s.day || iso(made), k, w), out = onDay(before, k, w).find((x) => allowed(T.get(x)) && !l.some((y) => y.k === x));
    const it = (h, x, sub) => `<button type="button" data-k="${h}" ${l.some((y) => y.k === x) && !(s.unseen && seen(x)) ? act('pickOut', x) : act('open10', x)}>${im(`${IMG}w154${T.get(x).img}`)}<span class="cp"><span class="sb">${h}</span><span class="nm">${esc(T.get(x).title)}</span></span><span class="sb">${sub}</span></button>`;
    const h = [up && it('Biggest Climber', up.k, move(up.mv)), fresh1 && it('New Entry', fresh1.k, `No. ${fresh1.n}`), out && it('Dropped Out', out, '')].filter(Boolean);
    return `<div class="news" role="group" aria-label="What’s changed">${h.length ? h.join('') : l.length && before && !l.some((x) => x.mv) ? '<p class="dim">No changes since the day before.</p>' : ''}</div>`;
  }
  const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5.5 0 9 6 9 6a16 16 0 0 1-2.7 3.3M6.6 7.7A15.7 15.7 0 0 0 3 12s3.5 6 9 6a9.3 9.3 0 0 0 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>', MIX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c2 0 3.3-1.600 4.4-3.5M13.600 9.500C14.600 8 15.800 7 17.500 7H21M18.500 4.500 21 7l-2.500 2.500M18.500 14.500 21 17l-2.500 2.500"/></svg>';
  const days = () => pop('day', s.day, [['', madeOn() === today() ? 'Today' : 'Latest'], ['week', 'This Week'], ...dayList().filter((d) => d < today() && (d === s.day || onDay(d, tenKey(), s.show || s.kind || 'tv').length) && Object.values(data.ten.days[d]).flat().every((k) => k?.[0] === 'x' || T.has(k))).reverse().map((d) => [d, when(d)])], 'Which day’s chart');
  const tenName = (k, w) => `Top 10 ${k === 'free' ? 'Free ' : ''}${W[w]}s${k === 'all' ? ' in the UK' : k === 'free' ? '' : ` on ${NAME[k]}`}`, onAt = (k) => k === 'all' ? 'in the UK' : k === 'free' ? 'for the free channels' : `on ${NAME[k]}`;
  const which = () => pop('svc', tenKey(), [['all', 'All Services'], ...S], 'Whose chart'), showSeg = () => seg('show', s.show || s.kind || 'tv', [['tv', 'Shows'], ['movie', 'Films']], 'Shows or films');   // the way from one chart to another
  // on computers, Top 10 has a notch in place of the strip along the top: always there, in the middle, with the page moving behind it
  const notch = () => `<div class="tool"><span class="tt" aria-hidden="true"></span><div class="notch" data-k="notch"><div>${which()}${showSeg()}${roomy.matches ? tools() : ''}</div></div></div>`;
  const offToo = (k) => k === 'all' && mine.length ? 'Counts every service, including ones you’ve switched off. ' : '';
  const tools = () => `<div class="tens">${days()}<button type="button" class="btn" ${act('unseen')} aria-pressed="${!!s.unseen}">${EYE}Hide Watched</button>${btn('dice', `${MIX}Pick for Me`)}${btn('chartCard', I.share, { c: 'sq', al: 'Share This Chart' })}</div>`;
  // FlixPatrol's Top 10s are shown with their permission, credited with a link wherever they appear
  const FLIXA = (at) => `<a href="https://flixpatrol.com/top10/${at}/united-kingdom/" target="_blank" rel="noopener">FlixPatrol</a>`, FLIXES = { netflix: 'netflix', disney: 'disney', prime: 'amazon-prime', hbomax: 'hbo-max', paramount: 'paramount-plus' };
  // whose chart it was on the day shown: ten.json's from is the day a service's last went over to FlixPatrol, or back. The UK's order is made with every service's
  const both = (k) => k === 'all', flixed = (k, w) => {
    if (both(k)) return SVCS().some((x) => flixed(x, w)); const is = !!flix[k]?.of.includes(w), since = data.ten?.from?.[`${k}:${w}`];
    return s.day === 'week' ? is || gap(since, today()) < 7 : s.day && s.day < since ? !is : is;
  };
  // This Week, when a service's chart went over to FlixPatrol, or back, part of the way through it: whose the other days were
  const partOf = (k, w) => { const since = data.ten?.from?.[`${k}:${w}`]; if (both(k) || s.day !== 'week' || !since || gap(since, today()) > 5) return ''; const is = flix[k]?.of.includes(w), ours = k === 'netflix' ? 'Netflix’s own weekly one' : 'worked out by Tenner'; return ` ${is ? 'since' : 'until'} ${low(since)}, and ${ours} ${is ? 'before that' : 'since'}`; };
  const oursIn = (k, w) => { const l = rawOf(k, w).filter((x) => x.own).map((x) => `No. ${x.n}`); return l.length ? `. ${l.join(' and ')} ${l.length > 1 ? 'are' : 'is'} Tenner’s own pick, to make ten` : ''; };
  const byFlix = (k, w) => flixed(k, w) ? `. ${both(k) ? 'Services’ Top 10s' : `${NAME[k]}’s Top 10`} from ${FLIXA(FLIXES[k] || 'streaming')}${both(k) || s.day ? '' : `, ${low(flix[k].at?.[w] || flix[k].date)}`}${both(k) ? '' : partOf(k, w) + oursIn(k, w)}` : both(k) ? '' : k === 'netflix' && (s.day || data.trending.services.find((x) => x.key === k)?.official) ? `. Netflix’s own weekly Top 10${oursIn(k, w)}` : `. Worked out by Tenner ${flixed('all', w) ? `with ${FLIXA('streaming')} and` : 'from'} what’s popular in the UK`;   // a service with no Top 10 of its own: a place in another's lifts a title there too (rankUK)
  // the day today's charts are from: today, unless Tenner's been offline, or its hourly job stopped, for more than a day
  const madeOn = () => made && Date.now() - made > DAY ? iso(made) : today(), asOf = () => { const d = low(madeOn()); return /^\d/.test(d) ? `on ${d}` : d; }, dayOn = (d) => d || madeOn() !== today() ? `, ${when(d || madeOn())}` : ' Today';   // (dayOn: the end of a heading)
  const stamp = () => s.day === 'week' ? 'The last seven days together' : s.day ? `The chart from ${low(s.day)}` : `Updated ${ago(made)}`;
  const bare = (k, w) => { const on = onAt(k), l = rawOf(k, w).map((x) => T.get(x.k)).filter(Boolean), nothing = none(`No ${W[w]}s to Show`, `There’s no chart ${on} ${s.day ? /^\d/.test(s.day) ? 'for this day' : 'for this week' : 'right now'}.`); return !l.length ? s.day && !dayList().length ? data.ten ? none('Earlier Days Couldn’t Load', 'Trying again in a moment.') : '' : nothing : s.unseen && l.some(allowed) ? none('You’ve Watched Them All', `Every ${W[w].toLowerCase()} in this chart is marked as watched.`, btn('unseen', 'Show Watched')) : locked ? settledData ? none(`No ${W[w]}s Rated U or PG`, `Family Mode is on, and nothing in the chart ${on} is rated U or PG.`, btn('lock', 'Turn Off')) : '' : P.no18 && !settledData ? '' : nothing; };
  function dice() {
    const { k, w } = tenOf(), l = listOf(k, w), free = l.filter((x) => !seen(x.k) && x.k !== tenIs), x = free[Math.floor(Math.random() * free.length)]; if (!x) { say('Nothing left to pick from'); return; }
    if (small.matches) { go(`?t=${x.k}`); say(`How about ${x.t.title}?`); return; }
    const at = () => [s.view, s.svc, s.show, s.day, s.unseen, s.spot].join(), was = at();   // (anything else pressed while it's choosing wins)
    const bar = $('.ten-on', body), end = l.indexOf(x), hops = calm() || !bar ? [] : Array.from({ length: 6 }, () => Math.floor(Math.random() * l.length)); backdrop(x.t);
    hops.forEach((i, n) => setTimeout(() => { if (at() === was) bar.style.setProperty('--i', i); }, n * 110)); setTimeout(() => { if (at() !== was) return; bar?.style.setProperty('--i', end); s.spot = x.k; now(); }, hops.length * 110);
  }
  // the chart as a picture, drawn here on the device: nothing is sent anywhere until it's shared
  async function chartCard() {
    const { k, w } = tenOf(), l = listOf(k, w); if (!l.length) { say('There’s no chart to share'); return; } const at = () => [s.view, s.svc, s.show, s.day, s.unseen].join(), was = at();
    const c = document.createElement('canvas'), g = c.getContext('2d'), sans = getComputedStyle(app).fontFamily, W1 = c.width = 1080, H1 = c.height = 1350, pic = (src) => new Promise((yes) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => yes(i); i.onerror = () => yes(null); i.src = src; setTimeout(() => yes(null), 6000); });
    const [bg, logo] = await Promise.all([l[0].t.bd ? pic(`${IMG}w1280${l[0].t.bd}?share`) : null, pic('icon-192.png')]);
    g.fillStyle = '#000'; g.fillRect(0, 0, W1, H1);
    if (bg) { const h = 620, z = Math.max(W1 / bg.width, h / bg.height); g.drawImage(bg, (W1 - bg.width * z) / 2, 0, bg.width * z, bg.height * z); const f = g.createLinearGradient(0, 0, 0, h); [[0, .5], [.25, .15], [.55, .55], [1, 1]].forEach(([a, o]) => f.addColorStop(a, `rgba(0,0,0,${o})`)); g.fillStyle = f; g.fillRect(0, 0, W1, h); g.fillStyle = '#000'; g.fillRect(0, h, W1, H1); }
    const text = (str, x, y, font, col = '#fff', max = 0) => { g.font = font; g.fillStyle = col; let v = str; while (max && v.length > 1 && g.measureText(v).width > max) v = v.slice(0, -2).trimEnd() + '…'; g.fillText(v, x, y); };
    if (logo) g.drawImage(logo, 64, 56, 72, 72); text('Tenner', 156, 105, `600 38px ${sans}`);
    text(tenName(k, w), 64, 372, `700 58px ${sans}`, '#fff', 952);
    const sub = `400 30px ${sans}`, day = s.day === 'week' ? 'This week' : dateOf(s.day || iso(made || Date.now()));
    text(day, 64, 424, sub, 'rgba(255,255,255,.8)');
    l.forEach((x, i) => { const y = 520 + i * 76; g.textAlign = 'center'; text(String(x.n), 100, y - 2, `700 42px ${sans}`); g.textAlign = 'left'; text(x.t.title, 172, y - 4, `600 36px ${sans}`, '#fff', 844); });
    text(`tenner.stream${flixed(k, w) ? `. ${both(k) ? 'Services’ Top 10s' : 'Chart'} from ${partOf(k, w) ? `${k === 'netflix' ? 'Netflix' : 'Tenner'} and ` : ''}FlixPatrol${both(k) ? '' : oursIn(k, w).replace(', to make ten', '')}` : k !== 'netflix' && flixed('all', w) ? '. Worked out with FlixPatrol' : ''}`, 64, 1300, `500 ${(oursIn(k, w).match(/No\./g) || []).length > 1 ? 24 : 28}px ${sans}`, 'rgba(255,255,255,.7)');
    const blob = await new Promise((yes) => c.toBlob(yes, 'image/png')), file = new File([blob], 'tenner-top-10.png', { type: 'image/png' }), src = URL.createObjectURL(blob), able = !!navigator.canShare?.({ files: [file] });
    if ($('dialog[open]:not(.bye)') || at() !== was) { URL.revokeObjectURL(src); return; }   // a double click asks twice, and a slow picture can come after you've moved on
    const d = document.createElement('dialog'); d.className = 'film card-out'; d.setAttribute('aria-label', 'Share this chart');
    d.innerHTML = `<img src="${src}" alt="A picture of the Top 10"><div><button type="button" class="btn" data-x="done">Done</button><a class="btn${able ? '' : ' pri'}" href="${src}" download="tenner-top-10.png">Save Picture</a>${able ? '<button type="button" class="btn pri" data-x="share">Share</button>' : ''}</div>`;
    const shut = window.tnFrame.soft(d); d.addEventListener('close', () => URL.revokeObjectURL(src)); d.addEventListener('click', (e) => { const x = e.target.dataset.x; if (x === 'share') navigator.share({ files: [file] }).catch(() => {}); else if (x) shut(); }); popup(d);
  }
  const SVCS = () => S.map(([k]) => k), where = (k) => k === 'all' ? 'In the UK' : k === 'free' ? 'Free to Watch' : `On ${NAME[k]}`;
  // on phones, four things worth knowing, the day's changes first and then what's always true: [heading, title, which chart (not said when they're all from `one`), what to say]
  function moves(w, one = '') {
    const all = one ? [one] : ['all', ...SVCS()], lists = all.map((k) => [k, listOf(k, w)]), flat = lists.flatMap(([k, l]) => l.map((x) => ({ ...x, c: k }))), uk = lists[0][1], got = [], had = new Set();
    const add = (h, x, say) => { if (x && got.length < 4 && !had.has(x.t.k)) { had.add(x.t.k); got.push([h, x.t, one ? '' : x.at || where(x.c || all[0]), say(x)]); return true; } };
    if (s.day !== 'week') {
      const day = s.day || iso(made), was = (x) => dayList().filter((d) => d < iso(Date.parse(day) - DAY)).slice(-28).some((d) => onDay(d, x.c, w).includes(x.k)), news = flat.filter((x) => x.mv === 'new').sort((a, b) => a.n - b.n);
      add('Biggest Climber', flat.filter((x) => x.mv > 0).sort((a, b) => b.mv - a.mv || a.n - b.n)[0], (x) => move(x.mv) || `No. ${x.n}`); add('New Entry', news.find((x) => !was(x)), (x) => `In at No. ${x.n}`); add('Back in the Top 10', news.find(was), (x) => `No. ${x.n}`);
      const gone = all.flatMap((k) => onDay(dayBefore(day, k, w), k, w).map((x, i) => ({ k: x, n: i + 1, c: k, t: T.get(x) }))).filter((x) => allowed(x.t) && lists.find(([k]) => k === x.c)[1].length && !rawOf(x.c, w).some((y) => y.k === x.k)).sort((a, b) => a.n - b.n)[0]; add('Dropped Out', gone, (x) => `Was No. ${x.n}`);
    }
    const changed = got.length;
    if (!s.day && data.ten) {
      const run = flat.map((x) => ({ ...x, j: journey(x.t, x.c) })).filter((x) => x.j.days > 1).sort((a, b) => b.j.days - a.j.days || had.has(a.k) - had.has(b.k) || a.n - b.n); if (run[0] && !(run[0].j.cut && run[0].j.days === run[0].j.l.length)) add('Most Days in the Top 10', run[0], (x) => lately(x.j));
      const top = flat.filter((x) => x.n === 1).map((x) => { const l = journey(x.t, x.c).l; let d = 0; while (d < l.length && l[l.length - 1 - d][1] === 1) d++; return { ...x, d, cut: d === l.length && journey(x.t, x.c).cut }; }).filter((x) => x.d > 1).sort((a, b) => b.d - a.d || had.has(a.k) - had.has(b.k))[0]; if (top && !top.cut) add('Longest at No. 1', top, (x) => many(x.d, 'day'));
    }
    const on = new Map(); lists.slice(1).forEach(([k, l]) => l.forEach((x) => on.set(x.k, [...(on.get(x.k) || []), k]))); const most = [...on].filter(([, l]) => l.length > 1).sort((a, b) => b[1].length - a[1].length || had.has(a[0]) - had.has(b[0]))[0]; if (most) add('In the Most Top 10s', { t: T.get(most[0]), at: `On ${list(most[1].map((k) => k === 'free' ? 'for Free' : NAME[k]))}` }, () => many(most[1].length, 'service'));
    if (P.ratings !== false) add('Highest Rated', uk.filter((x) => x.t.r).sort((a, b) => b.t.r - a.t.r)[0], (x) => `★ ${x.t.r.toFixed(1)}`);
    return { got, changed };
  }
  const wd = (t, z = 'w780') => t.bd ? `${IMG}${z}${t.bd}` : `${IMG}w342${t.img}`, toOf = (t) => `href="?t=${esc(t.k)}" ${act('go', '?t=' + t.k)}`;
  const changes = ({ got, changed }) => got.length ? `<section class="ov-c" data-k="c"><h2>${changed ? 'What’s Changed' : 'On the Charts'}</h2><div>${got.map(([h, t, at, say]) => `<a data-k="${h}" ${toOf(t)}>${im(wd(t))}<span class="cp"><span class="sb">${h}</span><span class="nm">${esc(t.title)}</span>${at ? `<span class="sb">${esc(at)}</span>` : ''}</span><span class="ov-v">${say}</span></a>`).join('')}</div></section>` : '';
  const noOf = (k, n, w) => k === 'free' ? `No. ${n} Free ${W[w]}` : `${k === 'all' ? 'The UK' : NAME[k]}’s No. ${n} ${W[w]}`;
  // the worldwide chart, under the UK's: only what streams here, in TMDB's order
  const wide = (k, w) => k !== 'all' || s.day ? '' : shelf(`Popular ${W[w]}s Worldwide`, nowOf('world', w).map((x) => ({ ...x, t: T.get(x.k) })).filter((x) => allowed(x.t) && !(s.unseen && seen(x.k))).map((x) => cardOf(x.t, { n: x.n }))).replace('class="shelf', 'class="shelf wld');
  function oneChart() {
    tenDays(); const { k, w, l } = tenOf(), a = l[0]?.t.bd ? l[0] : null, day = s.day === 'week' ? ' This Week' : dayOn(s.day);
    const from = (t) => { const [c, ...more] = everyOn(t); return !both(k) || !c ? '' : `${im(ico(c), 'ico')}<span>${c === 'free' ? 'Free' : NAME[c]}${more.length ? ` and ${more.length} more` : ''}</span>`; };
    return `<main class="page one" data-k="one"><div class="hd"><h1>${NAME[s.svc] ? k === 'free' ? 'Free' : NAME[k] : 'Top 10'}</h1></div>
<section data-k="${k}${w}" aria-label="${tenName(k, w)}">${a ? `<a class="topone" href="?t=${a.k}" ${act('go', '?t=' + a.k)}>${im(`${IMG}w780${a.t.bd}`).replace('loading="lazy" ', 'fetchpriority="high" ')}<b>${a.n}</b><span class="cp"><span class="sb">${noOf(k, a.n, w)}${day}</span><span class="nm">${esc(a.t.title)}</span></span></a>` : ''}${l.length ? `<div class="cols"><div>${l.slice(a ? 1 : 0).map((x) => row(x.t, { ...x, sub: from(x.t) })).join('')}</div></div><p class="dim src">${offToo(k)}${stamp()}${byFlix(k, w)}</p>` : bare(k, w)}</section>${changes(moves(w, k === 'all' ? '' : k))}${wide(k, w)}</main>`;
  }
  // Top 10 on a computer: the ten down the left, and whichever one is picked filling the page behind them
  let tenWas = '', tenIs = '';
  function tenOf() {
    const k = tenKey(), w = s.show || s.kind || 'tv';
    const l = listOf(k, w);
    return { k, w, l, at: Math.max(0, l.findIndex((x) => x.t.k === s.spot)) };
  }
  // the pictures and logos of the ten, one at a time from the one you're on, so the next is there when you press it
  let tenNear = 0, tenList = [];
  function tenReady(l, at) {
    tenList = l.map((_, i) => l[(at + i) % l.length].t).filter((t) => t.bd); if (tenNear || navigator.connection?.saveData) return; tenNear = 1;
    const next = () => { const t = s.view === 'top10' && tenList.find((v) => !here.has(bigPic(v)) || (!logos.has(v.k) && (v.lg || settledData))); if (!t) { tenNear = 0; return; } Promise.all([seePic(t), measure(t)]).then(() => setTimeout(next, 60)); }; setTimeout(next, 700);
  }
  function deskChart() {
    tenDays(); const { k, w, l, at } = tenOf(), x = l[at], t = x?.t; if (l.length) tenReady(l, at);
    if (t?.k !== tenIs) { const o = T.get(tenIs); if (!o?.bd || here.has(bigPic(o))) tenWas = tenIs; tenIs = t?.k || ''; }
    const go = t && watch(t, k), more = t && (!t.ov || !t.c) ? ask(`/title/${t.k}`) : null;
    const name = t && nameOf(t), won = t ? [x.own ? [I.top10, 'Tenner’s Pick', `To make ten ${where(k)}`] : [I.top10, `No. ${x.n} ${s.day === 'week' ? 'This Week' : s.day ? 'That Day' : when(madeOn())}`, where(k)], ...wins(t.k)].slice(0, 3) : [];
    const facts = t ? [t.g[0] || W[t.type], t.year, t.type === 'movie' ? (t.rt ? mins(t.rt) : '') : t.sz?.length ? many(outSz(t).length, 'season') : '', t.r && P.ratings !== false ? `★ ${t.r.toFixed(1)}` : ''].filter(Boolean) : [];
    return `<main class="ten${roomy.matches ? ' roomy' : ''}" data-k="ten"><div class="ten-p" aria-hidden="true"><div>${t?.bd ? [tenWas, tenIs].filter((v, i, a) => v && a.indexOf(v) === i).map((v) => backdrop(T.get(v))).join('') : ''}</div></div>
<div class="ten-h"><h1>${NAME[k] ? im(ico(k), 'ico') : ''}<span>${tenName(k, w)}</span></h1>${roomy.matches ? news(k, w) : ''}</div>${roomy.matches ? '' : `<div class="ten-b">${news(k, w)}${tools()}</div>`}
${t ? `<div class="ten-g"><section class="ten-l${P.moves && l.some((x) => x.mv) ? ' mvs' : ''}"${k === 'all' ? '' : ' data-one'} aria-label="${tenName(k, w)}"><i class="ten-on" style="--i:${at}"></i>${l.map(({ t: v, n, mv }, i) => `<button type="button" data-k="n${n}" ${act('spot', v.k)} aria-pressed="${i === at}"><b>${n}</b><span class="ten-i">${v.bd || v.img ? im(v.bd ? `${IMG}w300${v.bd}` : `${IMG}w342${v.img}`) : ''}</span><span class="cp"><span class="nm">${esc(v.title)}</span><span class="sb">${esc([v.g[0], v.year].filter(Boolean).join(', '))}</span></span>${marks(v, 'also', k)}${move(mv)}</button>`).join('')}<p class="dim src">${offToo(k)}${stamp()}${byFlix(k, w)}</p></section>
<section class="ten-d" data-k="d-${t.k}" aria-label="${esc(t.title)}"><h2 aria-label="${esc(t.title)}">${name}</h2><div class="meta">${facts.map((f) => `<span>${esc(f)}</span>`).join('')}${t.c ? `<span class="age">${esc(t.c)}</span>` : ''}</div>
${t.ov ? `<p class="ten-o">${esc(t.ov)}</p>` : more === undefined ? '<div class="gh" style="height:63px"></div>' : ''}<ul>${won.map(([i, a, b]) => `<li>${i}<span class="cp"><span class="nm">${esc(a)}</span><span class="sb"><span>${esc(b)}</span></span></span></li>`).join('')}</ul>${s.day ? '' : trail(t, k)}
<div class="acts">${watchBtn(go)}${btn('save', `${savedSet.has(t.k) ? I.tick : I.plus}Watchlist`, { v: t.k, al: savedSet.has(t.k) ? 'In Watchlist' : 'Add to Watchlist' })}<a class="btn" href="?t=${esc(t.k)}" ${act('go', '?t=' + t.k)} aria-label="More Info: ${esc(t.title)}">More Info</a></div></section></div>` : bare(k, w)}${wide(k, w)}</main>`;
  }
  const yours = (x) => !mine.length || mine.includes(x.on);
  const arrived = () => fresh.filter((x) => x.date <= today() && yours(x)).map((x) => ({ ...x, t: T.get(x.k) })).filter((x) => ok(x.t)).sort((a, b) => a.date < b.date ? 1 : -1);
  const coming = () => fresh.filter((x) => x.date > today() && yours(x)).map((x) => ({ ...x, t: T.get(x.k) })).filter((x) => ok(x.t)).sort((a, b) => a.date < b.date ? -1 : 1);
  const few = (l) => l.length > 3 ? l : [];
  const elsewhere = (t) => mine.length && t.s.length && !t.s.some((k) => mine.includes(k));
  const notOff = (t) => !mine.length || !t.s.length || t.s.some((k) => mine.includes(k));   // nowhere to stream yet counts as not hidden: only what's on services you've switched off is
  const awaited = () => s.genre ? [] : wished.map((x) => { const t = T.get(x.k); return { ...x, t, date: t.soon || x.date }; }).filter((x) => !x.date || x.date > today()).filter((x) => allowed(x.t) && notOff(x.t) && !x.t.here && (!s.kind || x.t.type === s.kind));
  // Home's rows by genre: [Dramas We Think You'll Love, Love Drama? Try These]
  const CALL = { Drama: ['Dramas', 'Drama'], Comedy: ['Comedies', 'Comedy'], 'Action and Adventure': ['Adventures', 'Action'], 'Sci-Fi and Fantasy': ['Sci-Fi and Fantasy', 'Sci-Fi and Fantasy'], Crime: ['Crime Stories', 'Crime'], 'Mystery and Thriller': ['Suspense', 'Suspense'], Animation: ['Animation', 'Animation'], 'Family and Kids': ['Family Picks', 'Family Nights'], Romance: ['Romances', 'Romance'], Horror: ['Horror', 'Horror'], Documentary: ['Documentaries', 'Documentaries'], 'Reality and Talk': ['Reality and Talk', 'Reality and Talk'], 'History and War': ['History', 'History'], Music: ['Music', 'Music'], Soaps: ['Soaps', 'Soaps'], Western: ['Westerns', 'Westerns'] };
  const mainly = (t, g) => !!(hallIn.get(t.g[0])?.includes(g) || hallIn.get(t.g[1])?.includes(g));   // a title's first two genres are the ones that describe it
  // the genres you go for, strongest first: loved counts most, then watched, started and saved. A rare genre says more about you than drama, which nearly everything is
  function tastes(pl) {
    const n = new Map(), add = (k, v) => { const t = T.get(k); if (t) for (const g in CALL) if (mainly(t, g)) n.set(g, (n.get(g) || 0) + v); };
    savedSet.forEach((k) => add(k, 1)); Object.entries(st.stars.map()).forEach(([k, v]) => v?.[0] && add(k, 3)); Object.keys(seenMap).forEach((k) => seen(k) && !st.rates.get(k) && add(k, 1)); Object.keys(prog).forEach((k) => add(k, 1)); Object.entries(st.rates.map()).forEach(([k, v]) => v?.[0] && add(k, [-2, -1, 1, 3, 4][v[0] - 1]));
    return [...n].filter(([, v]) => v >= 3).map(([g, v]) => [g, v * Math.log(1 + pl.length / (1 + pl.filter((t) => mainly(t, g)).length))]).sort((a, b) => b[1] - a[1]);
  }
  // what's doing well beyond the charts already on the page: in several services' charts, climbing or new to one, then whatever's being watched most
  function proving(pl, had) {
    const sc = new Map(); for (const [c] of S) for (const w of ['tv', 'movie']) (ch[c]?.[w] || []).forEach((x, i) => sc.set(x.k, (sc.get(x.k) || 0) + 10 - i + (x.mv === 'new' ? 5 : Math.max(0, +x.mv || 0) * 3)));
    return pl.filter((t) => !had.has(t.k)).sort((a, b) => (sc.get(b.k) || 0) - (sc.get(a.k) || 0) || b.pop - a.pop).slice(0, 18);
  }
  // two rows by genre: yours once Tenner knows enough, or else one genre for everyone that changes each day. Nothing you've loved, saved, watched, started or skipped, and nothing twice
  const jolly = (t) => XMAS() || (!t.xm && !/christmas|grinch|polar express/i.test(t.title));   // (once it's over, nothing Christmassy)
  function byGenre(pl, had) {
    if (s.genre) return [];
    const like = tastes(pl), top = like[0]?.[1] || 1, no = st.swipes.live(), stars = st.stars.map(), less = new Set(lessOf()), left = pl.filter((t) => !had.has(t.k) && !savedSet.has(t.k) && !stars[t.k]?.[0] && !seen(t.k) && !prog[t.k] && !no[t.k] && !less.has(t.k) && t.r >= 6.5 && jolly(t));
    const tired = new Map(); less.forEach((k) => { const g = T.get(k) && sortOf(T.get(k)); if (g) tired.set(g, (tired.get(g) || 0) + 1); });
    const sc = (t) => (sortsIn(t).some((g) => g !== 'Drama' && tired.get(g) > 1) ? .2 : 1) * t.r * Math.log(10 + t.pop) * (1 + like.reduce((n, [g, v]) => n + (mainly(t, g) ? v / top : 0), 0)), of = (g) => left.filter((t) => mainly(t, g) && !had.has(t.k) && (g !== 'History and War' || /History|War(?! and)/.test(t.g.slice(0, 2).join()))), enough = (g) => of(g).length >= 8, out = [];
    const put = (g, name) => { const l = of(g).map((t) => [sc(t), t]).sort((a, b) => b[0] - a[0]).slice(0, 14).map((x) => x[1]); l.forEach((t) => had.add(t.k)); out.push(shelf(name, l.map((t) => cardOf(t, { sub: [W[t.type], t.year].filter(Boolean).join(', ') })), { all: '#browse/' + slug(g) })); };
    const [a, b] = like.map(([g]) => g).filter(enough); if (a && !(tired.get(a) > 1)) put(a, `${CALL[a][0]} We Think You’ll Love`);
    const turn = Object.keys(CALL).filter((g) => g !== 'Drama' && g !== a && enough(g)), g = b && enough(b) ? b : turn[Math.floor(Date.parse(today()) / DAY) % turn.length]; if (g) put(g, `Love ${CALL[g][1]}? Try These`);
    return a ? out : ['', ...out];
  }
  // ---------- Picked for You: signed in, one title put forward each evening and a row of more, each saying which of yours it's there because of ----------
  // Yours, best first: what you've loved, then what you're watching or have watched, then what you've saved. What TMDB's members liked as well as the
  // first four is asked for once a week and kept on the device. Less Like This is a list of titles in your settings (less): one like them still shows, no more
  const LESS = { Drama: 'Fewer dramas', Comedy: 'Fewer comedies', 'Action and Adventure': 'Less action', 'Sci-Fi and Fantasy': 'Less sci-fi and fantasy', Crime: 'Less crime', 'Mystery and Thriller': 'Fewer thrillers', Animation: 'Less animation', 'Family and Kids': 'Less for the family', Romance: 'Less romance', Horror: 'Less horror', Documentary: 'Fewer documentaries', 'Reality and Talk': 'Less reality', 'History and War': 'Less history', Music: 'Less music', Soaps: 'Fewer soaps', Western: 'Fewer Westerns' };
  const sortsIn = (t) => Object.keys(LESS).filter((g) => t.g.some((x) => hallIn.get(x)?.includes(g))), sortOf = (t) => { const l = Object.keys(LESS).filter((g) => mainly(t, g)); return l.find((g) => g !== 'Drama') || l[0] || ''; }, lessOf = () => P.less.split(',').filter(Boolean), setLess = (l) => st.prefs.set('less', l.slice(-22).join());
  let pkKey = '', pks = [], noted = new Set();   // noted: turned down on this visit to Home. They stay where they are, saying so, till you leave
  // what everyone's ratings say together (rated.js in the accounts service), asked for once a day: { avg: { k: 4.2 }, like: { k: [titles the same people rated highly] } }
  let othersIn = 0;
  function others() {
    const o = st.look('tenner-others'); if (settledData && !othersIn && !(Date.now() - o.at < DAY)) { othersIn = 1; const who = st.account.token(); st.account.call('GET', '/me/rated').then((d) => { if (st.account.token() === who) st.put('tenner-others', JSON.stringify({ at: Date.now(), avg: d.avg || {}, like: d.like || {} })); }).catch(() => {}); }
    return { avg: o.avg || {}, like: o.like || {} };
  }
  function reasons() {
    const mark = (n) => Object.fromEntries(Object.entries(st.rates.map()).filter(([, v]) => v?.[0] === n).map(([k, v]) => [k, v[1]])), poor = (k) => [1, 2].includes(st.rates.get(k)), l = new Map(), pat = st.obj('tenner-sync').pat || {}, add = (o, w) => Object.entries(o).sort((a, b) => b[1] - a[1]).forEach(([k]) => { const t = T.get(k); if (!l.has(k) && t?.title && !poor(k) && allowed(t) && (t.g || []).length) l.set(k, [t, w]); });
    add(mark(5), 'gave five stars to'); add(Object.fromEntries(Object.entries(st.stars.map()).filter(([, v]) => v?.[0]).map(([k, v]) => [k, v[1]])), 'loved'); add(mark(4), 'gave four stars to'); add(Object.fromEntries(Object.keys(prog).filter((k) => !seen(k)).map((k) => [k, pat[k] || 0])), 'are watching'); add(Object.fromEntries(Object.entries(seenMap).filter(([, v]) => v?.[0]).map(([k, v]) => [k, v[1]])), 'watched'); add(Object.fromEntries(st.saved.all().map((x) => [x.k, x.at || 0])), 'saved');
    return [...l.values()].slice(0, 10);
  }
  const why = (p) => `Because you${p.w === 'are watching' ? '’re watching' : ` ${p.w}`} ${p.of}`;
  function forYou(pl, had) {
    if (!st.account.token()) return [];
    const lost1 = !settledData ? [] : loved6 ||= Object.entries(st.stars.map()).filter(([k, v]) => v?.[0] && !T.get(k)?.g?.length).sort((a, b) => b[1][1] - a[1][1]).slice(0, 6).map(([k]) => k); lost1.forEach((k) => ask(`/title/${k}`));   // (what you've loved that isn't in the hourly lists is looked up)
    const id = [popId(s.genre), settledData, lost1.length, had.size, ...['watchlist', 'stars', 'rates', 'others', 'seen', 'progress', 'swipes', 'alike', 'session'].map((n) => st.get('tenner-' + n))].join('|'); if (id === pkKey) return pks; pkKey = id;
    const from = reasons(), asks = from.slice(0, 4).map(([t]) => t), was = st.obj('tenner-alike'), old = (k) => !(Date.now() - was[k]?.[0] < 7 * DAY);
    if (settledData && asks.some((t) => old(t.k))) { const now = {}; for (const t of asks) { const d = old(t.k) ? ask(`/more/${t.k}`) : 0; now[t.k] = d ? [Date.now(), each(d.like, (x) => x.k).filter((k) => /^[mt]\d+$/.test(k)).slice(0, 40)] : was[t.k]; if (!now[t.k]) delete now[t.k]; } if (JSON.stringify(now) !== JSON.stringify(was)) st.put('tenner-alike', JSON.stringify(now)); }
    const kept = st.obj('tenner-alike'), stars = st.stars.map(), no = st.swipes.live(), all = others(), said = (k) => all.avg[k] ? (all.avg[k] - 3) * 4 : 0, less = lessOf(), off = new Set(less.filter((k) => !noted.has(k))), fewer = new Map(); off.forEach((k) => { const g = T.get(k) && sortOf(T.get(k)); if (g && g !== s.genre) fewer.set(g, fewer.has(g) ? 1 : 0); });   // one like it still shows; turned down twice, none do
    { const sum = new Map(); for (const [k, v] of Object.entries(st.rates.map())) { const g = v?.[0] && T.get(k) && sortOf(T.get(k)); if (g) sum.set(g, [...(sum.get(g) || []), v[0]]); } for (const [g, l] of sum) if (g !== s.genre && l.filter((n) => n < 3).length > 2 && !l.some((n) => n > 3)) fewer.set(g, 0); }   // three of a sort rated 1 or 2, and none of it highly: fewer of those
    const left = pl.filter((t) => !had.has(t.k) && !savedSet.has(t.k) && !stars[t.k]?.[0] && !seen(t.k) && !prog[t.k] && (!no[t.k] || noted.has(t.k)) && !off.has(t.k) && jolly(t)), lists = from.map(([t, w]) => [t, w, window.tnFrame.alike(t, left, [...new Set([...(all.like[t.k] || []), ...(Array.isArray(kept[t.k]?.[1]) ? kept[t.k][1] : [])])], said)]), got = new Map();
    const over = (y) => sortsIn(y).filter((g) => fewer.has(g) && (g !== 'Drama' || sortOf(y) === g));   // (a crime drama that's filed under mystery first is still crime)
    for (let turn = 0; turn < 8 && got.size < 15; turn++) for (const [t, w, l] of lists) {   // a turn each, so one favourite doesn't have the row to itself
      const x = l.find((y) => !got.has(y.k) && !over(y).some((g) => fewer.get(g) > 0)); if (!x || got.size > 14) continue; const f = over(x); got.set(x.k, { t: x, w, of: t.title, few: f.length > 0 }); f.forEach((g) => fewer.set(g, 1));
    }
    return pks = got.size < 7 ? [] : [...got.values()];
  }
  // the one for this evening: the same all day, and not one from the last fortnight. (kept as { day, k, was })
  function pickTonight(l) {
    const o = st.obj('tenner-tonight'), good = l.filter((p) => p.t.bd && !noted.has(p.t.k)).sort((a, b) => a.few - b.few), was = Array.isArray(o.was) ? o.was : [], today1 = o.day === today(), stay = today1 && good.find((p) => p.t.k === o.k); if (stay) return stay;
    const p = good.find((x) => !was.includes(x.t.k)) || good[0]; if (p && settledData && !s.kind && !s.genre && !(today1 && T.get(o.k) && elsewhere(T.get(o.k)))) st.put('tenner-tonight', JSON.stringify({ day: today(), k: p.t.k, was: [p.t.k, ...was.filter((k) => k !== p.t.k)].slice(0, 14) })); return p;
  }
  function pickShelf(l) {
    if (!l.length) return !settledData && st.account.token() && st.get('tenner-tonight') ? '<section class="shelf tall" data-k="picked" aria-hidden="true"><div class="hd"><h2>Picked for You</h2></div><div class="band tp gh"></div></section>' : '';
    const p = wideIn ? pickTonight(l) : null, t = p?.t, w = t && watch(t), src = t && T.get(reasonOf(p)), rest = l.filter((x) => x !== p);
    const big = t ? `<section class="band tp" data-k="tp-${t.k}" aria-label="Tonight’s Pick: ${esc(t.title)}">${im(bigPic(t))}<div class="tx"><p class="on">Tonight’s Pick</p><h2><a href="?t=${t.k}" ${act('go', '?t=' + t.k)} aria-label="${esc(t.title)}">${nameOf(t)}</a></h2><p class="tp-y">${src?.img ? im(`${IMG}w92${src.img}`) : ''}${p.w === 'loved' ? I.loved : ''}<span>${esc(why(p))}</span></p><div class="acts">${watchBtn(w)}<a class="btn" href="?t=${t.k}" ${act('go', '?t=' + t.k)}>More Info</a>${btn('less', 'Less Like This', { v: t.k })}</div></div></section>` : wideIn ? '' : '<div class="band tp gh" data-k="tp-gh" aria-hidden="true"></div>';
    const face = (x) => { const k = x.t.k, no = noted.has(k), g = LESS[sortOf(x.t)] || 'Less like this'; return `<div class="tpc${no ? ' no' : ''}" data-k="p-${k}">${cardOf(x.t, { sub: why(x) })}<div class="tpo">${no ? `<div class="tpn"><strong>Noted</strong><span>${g} from now on.</span>${btn('less', 'Undo', { v: k, al: 'Undo', say: `Undo: ${x.t.title}` })}</div>` : btn('less', I.down, { c: 'sq', v: k, al: 'Less Like This', say: `Less like ${x.t.title}` })}</div></div>`; };
    return shelf('Picked for You', rest.map(face), { id: 'picked', c: 'tall', line: '<p class="dim">From what you’ve loved, watched and saved</p>' }).replace('<div class="row', () => `${big}<div class="row`);
  }
  const reasonOf = (p) => reasons().find(([t]) => t.title === p.of)?.[0].k;

  // ---------- Catch Up: a new season with a date, of a show you're partway through, and how many a week gets you there ----------
  // The plan's made the first time it's seen and kept in your settings (plan), so it's the same on every device: show:season:day it began:episodes watched by then. A begun of x is Not This One
  const DAY0 = (d) => Math.round(Date.parse(d) / DAY), plans = () => new Map(P.plan.split(',').filter(Boolean).map((x) => { const [k, n, d, at] = x.split(':'); return [`${k}:${n}`, { d: d === 'x' ? 0 : +d, at: +at || 0, off: d === 'x' }]; }));
  let noRoom = false; const setPlans = (m, worked) => { let l = [...m].sort((a, b) => b[1].off - a[1].off).map(([k, v]) => `${k}:${v.off ? 'x' : v.d}:${v.at}`); while (l.join().length > 198) l = l.slice(0, -1); if (l.join() === P.plan) return; noRoom = true; st.prefs.set('plan', l.join(), worked); noRoom = st.prefs.get().plan !== l.join(); };   // (nowhere to keep it: not tried again at every draw)
  const inWords1 = (n) => (n > 0 && n < 11 ? inWords(n) : num(n)), cap = (x) => x[0].toUpperCase() + x.slice(1);
  let planning = 0;
  function catching() {
    if (!st.account.token() || !settledData || !data.new) return []; const day = DAY0(today()), had = plans(), next = new Map([...had].filter(([id]) => fresh.some((x) => x.date > today() && `${x.k}:${x.season}` === id))), out = [];
    for (const x of fresh.filter((x) => x.date > today() && yours(x)).map((x) => ({ ...x, t: T.get(x.k) })).filter((x) => allowed(x.t)).sort((a, b) => a.date < b.date ? -1 : 1)) {
      const t = x.t, sz = t.sz || [], p = x.season > 1 && prog[t.k] && fit(sz, prog[t.k]), id = `${t.k}:${x.season}`; if (!p) continue;
      const need = sz.filter((_, i) => snOf(t, i + 1) < x.season).reduce((a, b) => a + b, 0), done = Math.min(need, sz.slice(0, p[0] - 1).reduce((a, b) => a + b, 0) + p[1]), left = need - done, days = DAY0(x.date) - day; let o = had.get(id);
      if (o?.off) { next.set(id, o); continue; } if (!need || (!left && !o)) continue;
      const sum = (o1) => { const total = need - o1.at, weeks = Math.max(1, Math.floor((DAY0(x.date) - o1.d) / 7)), per = Math.ceil(total / weeks), i = Math.min(weeks - 1, Math.floor((day - o1.d) / 7)), since = done - o1.at; return { total, weeks, per, i, since, behind: Math.min(total, per * i) - since }; };
      let v = o && sum(o); if (!o || v.since < 0 || v.behind > v.per * 2) { o = { d: day, at: done, off: false }; v = sum(o); }   // (a long way behind, it starts again from here: no nagging)
      next.set(id, o); out.push({ ...x, ...v, ...o, left, days });
    }
    if (`${[...next.keys()]}|${[...next.values()].map((v) => [v.d, v.at, v.off])}` !== `${[...had.keys()]}|${[...had.values()].map((v) => [v.d, v.at, v.off])}`) { clearTimeout(planning); if (!noRoom) planning = setTimeout(() => setPlans(next, true), 50); }
    return out;
  }
  const catchLine = (c) => {
    if (!c.left) return `You’re all caught up. Nothing to do but wait.`; const eps = `${inWords1(c.left)} episode${c.left === 1 ? '' : 's'}`;
    if (c.behind > 0 && c.days >= 7) { const n = Math.min(c.left, c.behind + c.per); return `You’re ${inWords1(c.behind)} behind. ${cap(inWords1(n))} this week and you’re back on track.`; }
    if (c.days === 1 && c.left > 1) return `You’ve ${eps} left. Big night in?`;
    if (c.days < 14) { const n = Math.ceil(c.left / c.days); return `You’ve ${eps} left, so ${n === 1 ? 'one a day will do it' : `${inWords1(n)} a day gets you there`}.`; }
    const n = Math.ceil(c.left / Math.floor(c.days / 7)); return `You’ve ${eps} left, so ${n === 1 ? 'one a week will do it' : `${inWords1(n)} a week gets you there`}.`;
  };
  function catchUps() {
    let l = catching(); tellBehind(l); l = l.filter((c) => ok(c.t)); if (!l.length) return '';   // (the three soonest, so your list isn't pushed off the screen)
    return `<section class="cus" data-k="catch"><div class="hd"><div class="ttl"><h2>Catch Up</h2><p class="dim">New seasons coming, and what’s left to watch first</p></div></div>${l.slice(0, 3).map((c) => {
      const t = c.t, n = c.left && nextUp(t), cols = Array.from({ length: Math.ceil(c.total / c.per) }, (_, i) => Math.min(c.per, c.total - i * c.per)), label = (i) => i === c.i ? 'This week' : i === c.i - 1 ? 'Last week' : DATE_S.format(new Date((c.d + i * 7) * DAY));
      const bar = cols.map((q, i) => { const f = Math.max(0, Math.min(q, c.since - i * c.per)); return `<div class="${i === c.i ? 'nw' : ''}"><i>${q > 7 ? `<u style="--f:${Math.round(f / q * 100)}%"></u>` : Array.from({ length: q }, (_, j) => `<u style="--f:${j < f ? 100 : 0}%"></u>`).join('')}</i><span>${label(i)}</span></div>`; }).join('');
      return `<article class="cu1" data-k="c-${t.k}"><a class="cu-p" href="?t=${t.k}" ${act('go', '?t=' + t.k)} tabindex="-1" aria-hidden="true">${ps(t, 'w342')}</a><div class="cu-t"><h3><a href="?t=${t.k}" ${act('go', '?t=' + t.k)}>${esc(t.title)}</a></h3><p><b>Season ${c.season} lands ${c.days === 1 ? 'tomorrow' : `on ${DATE.format(new Date(`${c.date}T12:00Z`))}`}.</b> ${catchLine(c)}</p></div><div class="cu-b"><div class="cu-w" role="img" aria-label="${c.since} of ${c.total} episodes watched since you started catching up">${bar}<div class="cu-e"><i><u></u></i><span>Season ${c.season}</span></div></div><div class="acts">${n ? btn('nextEp', `Tick Off S${snOf(t, n[0])} E${n[1]}`, { c: 'pri', v: `${t.k}-${n[0]}-${n[1]}`, al: 'Tick Off', say: `Tick Off S${snOf(t, n[0])} E${n[1]}: ${t.title}` }) : `<button type="button" class="btn" aria-disabled="true" aria-label="${esc(`All caught up: ${t.title}`)}">${I.tick}All Watched</button>`}${btn('noPlan', 'Not This One', { v: `${t.k}:${c.season}`, al: 'Not This One', say: `Not this one: ${t.title}` })}</div></div></article>`; }).join('')}</section>`;
  }
  // Remind Me Weekly, from a service's New page: every Monday the bell says what that service has that week
  const weeklies = () => { const mon = monday(), sun = iso(Date.parse(mon + 'T12:00Z') + 6 * DAY); return !data.new || !st.account.token() ? [] : weekly().flatMap((k) => {
    const those = (v) => v.map((x) => ({ ...x, t: T.get(x.k) })).filter((x) => x.t && allowed(x.t)).sort((a, b) => (b.t.pop || 0) - (a.t.pop || 0));
    let l = those(fresh.filter((x) => x.on === k && x.date >= mon && x.date <= sun)); if (!l.length) l = those(added.filter((x) => x.on?.includes(k) && !T.get(x.k)?.soon)).slice(0, 12);   // (some services never say when things are coming, so it's what's turned up)
    const t = l[0]?.t, id = `c-new-${k}-${mon}`; if (!t) return [];
    return [{ id, k: t.k, to: `#new/${k}`, go: 'See What’s New', title: `${newOn(k)} This Week`, line: `${named1(l[0])}${l.length > 1 ? `, ${named1(l[1])}` : ''}${l.length > 2 ? ` and ${l.length - 2} more` : ''}.`, poster: poster(t), at: Math.min(st.obj('tenner-behind').list?.find?.((x) => x?.id === id)?.at || Date.now(), Date.parse(mon + 'T09:00Z')) }]; }); };
  // falling behind: the bell says so, once a week for each (bell.js shows what's kept here)
  function tellBehind(l) {
    if (!settledData || !data.new) return;
    const since = (id) => st.obj('tenner-behind').list?.find?.((x) => x?.id === id)?.at || Date.now(), list = l.filter((c) => c.behind > 0 && c.left).map((c) => ({ id: `c-${c.t.k}-${c.season}-${c.d}-${c.i}`, k: c.t.k, title: c.t.title, line: catchLine(c), poster: poster(c.t), at: Math.min(since(`c-${c.t.k}-${c.season}-${c.d}-${c.i}`), (c.d + c.i * 7) * DAY + 9 * 36e5) })).concat(weeklies()), now = JSON.stringify({ list });
    if (now !== (st.get('tenner-behind') || '{"list":[]}')) { st.put('tenner-behind', list.length ? now : null); setTimeout(() => dispatchEvent(new Event('tn:behind'))); }
  }
  // Home is drawn often and these rows take some working out, so they're kept until the charts, the filters or something of yours changes
  let pickKey = '', pickRows = [], pickHad = [];
  function picked(pl, had) {   // had: what's in the rows above. Theirs are added to it
    const id = [popId(s.genre), settledData, today(), ...had, ...['watchlist', 'stars', 'rates', 'others', 'seen', 'progress', 'swipes', 'settings', 'alike', 'session'].map((n) => st.get('tenner-' + n))].join('|'); if (id === pickKey) { pickHad.forEach((k) => had.add(k)); return pickRows; }
    const rise = proving(pl, had); rise.forEach((t) => had.add(t.k));
    const [love = '', more = ''] = byGenre(pl, had); pickKey = id; pickHad = [...had];
    return pickRows = [shelf('Also Popular Now', rise.map((t) => cardOf(t))), love, more];
  }
  // the pictures on the advent calendar's doors
  const MOTIF = ['<path d="M24 5l10 13h-6l9 11h-7l9 11H9l9-11h-7l9-11h-6z"/><path d="M21 40h6v5h-6z"/>', '<path d="M24 5v38M7.500 14.5l33 19M40.500 14.5l-33 19M18 8l6 5 6-5M18 40l6-5 6 5M8 21l7-2-2-7M40 27l-7 2 2 7M40 21l-7-2 2-7M8 27l7 2-2 7" class="ln"/>', '<circle cx="24" cy="28" r="15"/><path d="M20 9h8v6h-8z"/><path d="M24 9V4" class="ln"/><path d="M10 26q7 6 14 0t14 0" class="cut"/>', '<path d="M24 4l5.800 12.700 13.900 1.600-10.300 9.400 2.800 13.700L24 34.5l-12.200 6.900 2.800-13.700L4.300 18.300l13.900-1.600z"/>', '<path d="M6 19h36v7H6zM9 28h30v15H9z"/><path d="M24 19v24" class="cut"/><path d="M24 18C14 18 12 7 18 7s6 11 6 11 0-11 6-11 4 11-6 11z" class="ln"/>', '<path d="M24 6c9 0 12 7 12 16 0 8 4 9 4 13H8c0-4 4-5 4-13 0-9 3-16 12-16z"/><circle cx="24" cy="40" r="4"/>', '<path d="M17 5h16v21c0 3 9 5 9 11 0 5-5 6-9 6H23c-4 0-6-3-6-6z"/><path d="M15 5h20v8H15z" class="cuff"/>'].map((x) => `<svg viewBox="0 0 48 48" aria-hidden="true">${x}</svg>`);
  const chartWall = () => [...new Set([ch.all, ...Object.values(ch)].flatMap((c) => [...(c?.tv || []), ...(c?.movie || [])]).map((x) => T.get(x.k)))].filter(allowed).slice(0, 20).map((x) => x.img);   // the posters that drift behind Settings, and a locked Watchlist: the UK's charts, then every service's (Family Mode leaves few of the UK's)
  const SCORES = [['0', 'Any Score'], ['6', '6 and Up'], ['7', '7 and Up'], ['8', '8 and Up']], SORTS = () => [['pop', s.view === 'collection' ? firstOf(setOf.get(s.set)) : s.q.trim() ? 'Best Match' : 'Popular'], ['top', 'Top Rated'], ['new', 'Newest'], ['az', 'A to Z']];
  // Home's still on its way (a splash to come, so the bar above is clear), or it couldn't be fetched. Family Mode's ratings come with the second lot of data
  const homeLost = () => !data.trending && !data.browse && lost.has('trending') && lost.has('browse'), homeWaits = () => !homeLost() && ((!data.trending && !data.browse) || ((locked || P.no18) && !settledData && !popular().length));
  // a file that changes what's on the page is worth a moment's wait as the site opens, but never more than four seconds
  const soonHere = (n) => { if (data[n] || lost.has(n) || performance.now() > 4e3) return false; waited ||= setTimeout(draw, 4050 - performance.now()); return true; };
  const V = {
    home(h) {
      if (homeLost()) return `<main class="page">${none('Tenner Couldn’t Load', 'Check your connection, then try again.', btn('reload', 'Try Again'), 1)}</main>`;
      if (homeWaits()) return splashWait;
      const pl = popular(); if (!pl.length) return noMatch();
      const pat = st.obj('tenner-sync').pat || {}, up = Object.keys(prog).sort((a, b) => (pat[b] || 0) - (pat[a] || 0)).filter((k) => !hiddenMap[k]?.[0]).map((k) => T.get(k)).filter((t) => t && t.img && fits(t) && (!seen(t.k) || keptSet.has(t.k)) && nextUp(t) && !waits(t) && notOff(t)).slice(0, 14);
      const recent = arrived().filter((x) => !small.matches || x.t.bd).slice(0, 18), next = coming().slice(0, 18), gone = leaving.filter(yours).map((x) => ({ ...x, t: T.get(x.k) })).filter((x) => ok(x.t)), series = leads() && PIN.with.length ? few([PIN.k, ...PIN.with].map((k) => T.get(k)).filter((t) => t && ok(t))) : [];
      const had = new Set([up, ...kinds().map((w) => chart(lead(), w)), recent, next, gone, series].flat().map((x) => x.k)), now = each(today3[today()], (x) => (x.id !== 'christmas' || XMAS()) && { ...x, l: pickOf(x.id, had) }).filter((x) => x.l.length), xmas = XMAS() && !now.length ? pl.filter((t) => t.xm && !had.has(t.k)).sort((a, b) => b.pop - a.pop).slice(0, 18) : []; xmas.forEach((t) => had.add(t.k));   // had: what's on the page so far, so nothing suggested is there already
      const mineTo = forYou(pl, new Set([...had, ...heroes.map((t) => t.k)])); mineTo.forEach((p) => had.add(p.t.k));
      tellBehind(catching());   // (so the bell knows before you've been to the Watchlist)
      const [rise, love, more] = picked(pl, had), gems = pickOf('gems', had), short = pickOf('short', had);
      return `<main class="home" data-k="home">${h ? hero(h) : '<h1 class="sr">Home</h1>'}<div class="page">${midway([
        pickShelf(mineTo),
        s.kind === 'movie' ? '' : shelf('Your Watchlist', up.map((t) => { const [a, b] = nextUp(t); return cardOf(t, { sub: `Season ${snOf(t, a)}, Episode ${b}` }); }), { all: '#watchlist' }),
        ...chartShelf(lead()),
        shelf('Just Landed', recent.map((x) => small.matches ? landed(x) : cardOf(x.t, { on: x.on, ...x.season > 1 && { sub: `Season ${x.season}` } })), { all: '#new' }),
        shelf('Coming Soon', next.map((x) => small.matches ? dated(x) : cardOf(x.t, { on: x.on, sub: [x.season > 1 && `Season ${x.season}`, when(x.date)].filter(Boolean).join(', ') })), { all: '#new' }),
        shelf('Leaving Soon', gone.map((x) => cardOf(x.t, { on: x.on, sub: [x.season && `Season ${x.season}`, when(x.date)].filter(Boolean).join(', ') })), { all: '#new' }),
        P.trailers !== 'youtube' && settledData ? shelf('Trailer Reel', few(reels('hot')).slice(0, 12).map(trailerOf), { c: 'out-now', all: '#trailers', see: 'Play All' }) : '',
        ...now.map((x) => shelf(x.name, x.l.map((t) => cardOf(t)), { id: `on-${x.id}`, all: x.id === 'christmas' ? '#christmas' : '' })),
        shelf('Christmas Favourites', xmas.map((t) => cardOf(t)), { all: '#christmas' }),
        shelf(`${T.get(PIN.k)?.title}, From the Start`, series.map((t) => cardOf(t, { sub: t.year }))),
        rise, love, more,
        shelf('Hidden Gems', gems.map((t) => cardOf(t))),
        shelf('Under 90 Minutes', short.map((t) => cardOf(t, { sub: mins(t.rt) })), { all: '#tonight', do: 'short' }),
        shelf('Classic Films', pickOf('classics', had).map((t) => cardOf(t, { sub: t.year }))),
      ]).join('')}<p class="dim credit">${made ? `Charts updated <span data-k="ago">${ago(made)}</span>. ` : ''}Data from TMDB, JustWatch and Wikipedia${Object.keys(flix).length ? `, services’ Top 10s from ${FLIXA('streaming')}` : ''}.</p></div></main>`;
    },
    new() {
      if (!data.new) return wait('New', 'new', splashWait);
      const d = today(), w = (new Date(d + 'T12:00Z').getUTCDay() + 6) % 7, sun = plus(6 - w), nx = plus(13 - w), c = coming();
      const g = (name, l, date) => l.length ? `<section data-k="${name}"><div class="hd"><h2>${name}</h2></div><div class="grid">${l.map((x) => cardOf(x.t, { on: x.on, ...date && { sub: when(x.date) } })).join('')}</div></section>` : '';
      const cin = s.genre || s.kind === 'tv' ? [] : ['now', 'soon'].map((k) => [...cinema.now, ...cinema.soon].map((x) => T.get(x)).filter((t) => t && t.img && allowed(t) && notOff(t) && (t.cin > d) === (k === 'soon')));   // (by the date, as one can open before the list is made again)
      const gone = leaving.filter(yours).map((x) => ({ ...x, gone: true, t: T.get(x.k) })).filter((x) => ok(x.t));
      const films = cin[0] ? shelf('In Cinemas Now', cin[0].map((t) => cardOf(t, { sub: t.c ? `Rated ${t.c}` : 'In cinemas' }))) + shelf('Coming to Cinemas', cin[1].map((t) => cardOf(t, { sub: t.cin ? when(t.cin) : '' }))) : '';
      const just = new Set(arrived().map((x) => x.k)), also = few(added.filter((x) => !just.has(x.k) && (!x.on || !mine.length || x.on.some((k) => mine.includes(k)))).map((x) => ({ ...x, t: T.get(x.k) })).filter((x) => ok(x.t) && !x.t.soon).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.t.pop - a.t.pop)); also.forEach((x) => just.add(x.k));
      const more = opens('came', 'Just Added', also, (x) => cardOf(x.t, { sub: [W[x.t.type], x.t.year].filter(Boolean).join(', ') })) + opens('recent', 'Recently Released', pickOf('recent', just).filter((t) => !(cameOut(t) > d)), (t) => cardOf(t, { sub: t.info?.us ? '' : when(cameOut(t)) }));
      const next = opens('wanted', 'Most Anticipated', few(awaited()), (x) => cardOf(x.t, { sub: x.date ? when(x.date) : 'Date to be announced' })), said = next ? '<p class="dim credit">Most Anticipated is from Trakt’s members around the world.</p>' : '';
      if (premiere()) return bigNew(more + next + opens('leaving', 'Leaving Soon', gone, dated) + films + said);
      const out = [g('Just Landed', arrived()), more, g('This Week', c.filter((x) => x.date <= sun), 1), g('Next Week', c.filter((x) => x.date > sun && x.date <= nx), 1), ...Object.values(c.filter((x) => x.date > nx).reduce((o, x) => { (o[x.date.slice(0, 7)] ||= []).push(x); return o; }, {})).map((l) => { const m = new Date(l[0].date + 'T12:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'long' }); return g(l[0].date.slice(0, 7) === nx.slice(0, 7) ? `Later in ${m}` : m, l, 1); }), next, g('Leaving Soon', gone, 1), films, said].join('');
      return out ? `<main class="page" data-k="new"><div class="hd"><h1>New</h1><div class="r">${toCal()}</div></div>${out}${eachNew()}</main>` : noMatch();
    },
    calendar() { return data.new || !lost.has('new') ? calPage() : wait('Calendar', 'new'); },
    newon() { return data.new && data.trending ? newPage(s.on) : wait(newOn(s.on), data.new ? 'trending' : 'new', splashWait); },
    top10() {
      if (!data.trending || ((locked || P.no18) && settledData && !data.titles)) return wait('Top 10', data.trending ? 'titles' : 'trending', small.matches ? `<main class="page one" data-k="wait"><div class="hd"><h1>Top 10</h1></div><section aria-hidden="true"><div class="gh" style="height:min(52vw,300px)"></div><div class="cols"><div>${'<span class="li"><span class="no"></span><span class="ps gh"></span></span>'.repeat(9)}</div></div></section></main>` : `<main class="ten${roomy.matches ? ' roomy' : ''}" data-k="wait"><div class="ten-h"><h1><span>${tenName(tenKey(), s.show || s.kind || 'tv')}</span></h1></div><div class="ten-g"><section class="ten-l" aria-hidden="true">${'<button type="button" disabled><b></b><span class="ten-i gh"></span><span class="gh" style="flex:0 1 180px;height:14px"></span></button>'.repeat(10)}</section></div></main>`);
      return small.matches ? oneChart() : deskChart();
    },
    tonight() {
      const early = !data.titles; if (early && lost.has('titles')) return wait('Tonight', 'titles'); if (!early) loadFull();
      const head = `<div class="hd"><h1>Tonight</h1><div class="r">${seg('mode', s.mode, [['time', 'By Time'], ['deck', 'Discover'], ['bill', 'Double Bill']], 'How to choose')}</div></div>`;
      if (s.mode === 'bill') return `<main class="page" data-k="bill">${head}${billOf()}${band()}</main>`;
      if (s.mode === 'time') {
        const f = tonights(), rl = reelOf(f), won = s.pick && !s.spin ? T.get(s.pick) : null, w = won && watch(won), glow = won || f.find((t) => t.bd), at = s.spin || s.at; if (won && !won.bd) ask(`/title/${won.k}`);
        return `<main class="page" data-k="ton">${head}<section class="ton${won ? ' won' : ''}${s.spin ? ' go' : ''}">${glow?.bd ? `<div class="aura" data-k="au-${glow.k}" style="background-image:url(${IMG}w300${glow.bd})"></div>` : ''}
<div class="time" data-k="time"><p class="big">I’ve got <b>${mins(s.time)}</b></p><input class="rng" type="range" min="20" max="200" step="10" value="${s.time}" data-i="time" aria-label="How long have you got?" aria-valuetext="${mins(s.time)}" style="--v:${(s.time - 20) / 1.8}%">${seg('who', s.who, [['me', 'Just Me'], ['two', 'Two of Us'], ['fam', 'Family']], 'Who is watching')}</div>
${f.length ? `<div class="reel" data-k="reel" aria-hidden="true"><div class="strip${at ? ' on' : ''}" style="--i:${at || 0}">${rl.map((k, i) => `<span class="rp${won && i === at ? ' win' : ''}" data-k="r${i}" ${act('open10', k)}><img src="${IMG}w342${T.get(k).img}" alt="" draggable="false"></span>`).join('')}</div></div>
<div class="res" data-k="res" role="status">${won ? `<h2 data-k="w-${won.k}">${esc(won.title)}</h2><p class="sb" data-k="s-${won.k}">${marks(won)}${esc([mins(won.rt) + (won.type === 'tv' ? ' an\u00a0episode' : ''), won.g[0], won.r && P.ratings !== false ? `★ ${won.r.toFixed(1)}` : ''].filter(Boolean).join(', '))}</p><p class="dim">Start now and finish at ${new Date(Date.now() + won.rt * 6e4).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p>` : `<h2 data-k="ask">${s.spin ? 'Here We Go…' : 'Can’t Decide?'}</h2><p class="dim">${s.spin ? 'Finding tonight’s pick' : filling() ? '\u00a0' : `${many(f.length, 'title')} ${f.length === 1 ? 'fits' : 'fit'}${{ me: '', two: ', scoring 7.5 or higher', fam: ', rated U or PG' }[s.who]}. Let Tenner choose.`}</p>`}</div>
<div class="acts" data-k="acts">${won && w?.href ? `<a class="btn pri" data-k="watch" href="${esc(w.href)}" target="_blank" rel="noopener" aria-label="${esc(w.label)}" title="${esc(w.label)}">${w.face}</a><a class="btn" data-k="info" href="?t=${won.k}" ${act('go', '?t=' + won.k)}>More Info</a>` : won ? `<a class="btn pri" data-k="info" href="?t=${won.k}" ${act('go', '?t=' + won.k)}>More Info</a>` : ''}<button type="button" class="btn${won ? '' : ' pri'}" data-k="spin" ${act('spin')} aria-disabled="${!!s.spin}">${won ? 'Spin Again' : 'Pick for Me'}</button></div></section>
${band()}<section data-k="fits"><div class="hd"><h2${small.matches ? ' data-s="What Fits"' : ''}>Everything That Fits</h2></div><div class="grid">${f.slice(0, s.max).map((t) => cardOf(t, { sub: small.matches ? mins(t.rt).replace(' hr ', 'h\u00a0').replace(' hr', 'h').replace(' min', 'm') : `${mins(t.rt).replaceAll(' ', '\u00a0')}${t.type === 'tv' ? ' an\u00a0episode' : ''}` })).join('')}</div>${f.length > s.max ? '<div class="end-mark" aria-hidden="true"></div>' : ''}</section>` : `${early || filling() ? `<div class="reel" data-k="reel" aria-hidden="true"><div class="strip">${'<span class="rp gh"></span>'.repeat(14)}</div></div><div class="res" data-k="res"><h2 data-k="ask">Can’t Decide?</h2><p class="dim">\u00a0</p></div><div class="acts" data-k="acts"><button type="button" class="btn pri" data-k="spin" aria-disabled="true">Pick for Me</button></div></section><section data-k="fits"><div class="hd"><h2>Everything That Fits</h2></div>${ghosts()}</section>` : `${none('Nothing Fits', 'Try a little longer, or change who’s watching.', wayOut())}</section>`}${band()}`}</main>`;
      }
      const l = deckOf(), t = l[0]; if (!t && (early || filling())) return `<main class="page" data-k="deck">${head}${ghosts()}</main>`;
      return `<main class="page" data-k="deck">${head}<section class="ton">${t ? `${t.bd ? `<div class="aura" data-k="au-${t.k}" style="background-image:url(${IMG}w300${t.bd})"></div>` : ''}<div class="deck" data-k="cards">${l.map((x, i) => `<a class="dc c${i}" data-k="${x.k}" href="?t=${x.k}" ${act('go', '?t=' + x.k)} draggable="false"${i ? ' tabindex="-1" aria-hidden="true"' : ` aria-label="${esc(x.title)}"`}><img src="${IMG}w500${x.img}" alt="" draggable="false"><i class="yes" aria-hidden="true">Watchlist</i><i class="no" aria-hidden="true">Skip</i></a>`).reverse().join('')}</div>
<div class="res" data-k="res" role="status"><h2 data-k="n-${t.k}">${esc(t.title)}</h2><p class="sb" data-k="m-${t.k}">${marks(t)}${esc([W[t.type], t.g[0], t.year, t.r && P.ratings !== false ? `★ ${t.r.toFixed(1)}` : ''].filter(Boolean).join(', '))}</p><p class="blurb">${esc(t.ov)}</p></div>
<div class="acts" data-k="acts">${btn('skip', 'Skip', { v: t.k })}${btn('want', `${I.plus}Watchlist`, { c: 'pri', v: t.k, al: 'Add to Watchlist' })}</div>${small.matches ? '<p class="dim how">Swipe right to save it, or left to skip</p>' : ''}` : !everything().some((x) => x.far ? liked(x, 7, 300) : x.ov) ? noneFit() : none('You’ve Seen Them All', 'Change the services on Home, or go round again.', Object.values(st.swipes.live()).some((v) => !v[0]) ? btn('again', 'Start Again') : '')}</section></main>`;
    },
    collections() {
      const grey = `<main class="page sets" data-k="wait"><div class="hd"><h1>Collections</h1></div>${setWait('<span class="gh" style="width:130px;height:18px"></span>').repeat(5)}</main>`;
      loadSets(); loadFull(); if (setsAt < 2) return wait('Collections', 'collections', grey); if (full < 2 && !free4()) return wait('Collections', lost.has('browse') ? 'browse' : 'all', grey);
      const out = groups.map((g) => opens(`sets-${g.id}`, esc(g.name), setsIn(g), setCard)).join(''); if (!out) return noMatch();
      return `<main class="page sets" data-k="sets"><div class="hd"><h1>Collections</h1></div>${out}</main>`;
    },
    collection() {
      const from = `<a class="btn" href="#collections" ${act('go', '#collections')}>${I.prev}Collections</a>`; loadSets(); loadFull();
      if (setsAt < 2) return wait('Collection', 'collections', small.matches ? `<main class="page" data-k="wait"><div class="set big gh" aria-hidden="true"></div><p class="dim count-l">\u00a0</p>${ghosts()}</main>` : `<main class="home hallp" data-k="wait"><section class="hero gh"></section><div class="page"><section data-k="all"><div class="hd" aria-hidden="true"><span class="gh" style="width:130px;height:18px"></span></div>${ghosts()}</section></div></main>`);   // (its name comes with its picture, so there's no heading till then)
      const c = setOf.get(s.set); if (!c && /-in-order$/.test(s.set) && lost.has('orders')) return wait('Watch Order', 'orders');
      if (!c) return `<main class="page" data-k="set-none">${none('Collection Not Found', 'It may have changed since that link was made.', from, 1)}</main>`;
      if (c.in === 'orders' && full < 2 && free4()) return orderPage(c);   // (its own file has all of it but where each one's on)
      if (full < 2 && (lost.has('all') || lost.has('browse'))) return wait('Collection', lost.has('all') ? 'all' : 'browse'); const here = full > 1, all = titlesIn(c); let l = +s.min ? all.filter((t) => (t.r || 0) >= +s.min) : all; if (s.sort !== 'pop') l = bySort(l);
      if (c.in === 'orders' && here) return orderPage(c);
      const dated = c.in === 'series' || c.in === 'awards';
      const tools = `${pop('min', s.min, SCORES, 'Score')}${pop('sort', s.sort, SORTS(), 'Sort by')}${seg('as', s.as, [['posters', 'Posters'], ['list', 'List']], 'View as')}`;
      const got = !here ? ghosts(Math.min(12, c.k.length)) : l.length ? (s.as === 'list' ? `<div class="box">${l.slice(0, s.max).map((t) => row(t)).join('')}</div>` : `<div class="grid">${l.slice(0, s.max).map((t) => cardOf(t, dated ? { sub: t.year } : {})).join('')}</div>`) + (l.length > s.max ? '<div class="end-mark" aria-hidden="true"></div>' : '') : noneFit(`Nothing here fits ${inWay()}.`);
      const n = !here ? '\u00a0' : c.of && l.length === c.k.length ? `${l.length} of ${c.of} films are streaming` : many(l.length, 'title');
      if (!small.matches && setPic(c)) return hallPage({ k: `set-${c.id}`, bd: setPic(c) }, n, tools, got, c.name, { pop: firstOf(c), top: 'Top Rated', new: 'Newest', az: 'A to Z' });
      return `<main class="page" data-k="set-${c.id}">${setPic(c) ? `<div class="set big">${im(`${IMG}w780${setPic(c)}`)}<span><h1>${esc(c.name)}</h1></span></div>` : `<h1>${esc(c.name)}</h1>`}<p class="dim count-l" role="status">${n}</p>${got}</main>`;
    },
    browse() {
      if (!data.browse || (s.genre && !s.q && soonHere('titles'))) return wait('Browse', 'browse', `<main class="page" data-k="br"><div class="hd"><div class="hall-n${s.genre.length > 12 && !s.q ? ' lg' : ''}"><h1>${s.q ? 'Results' : esc(s.genre || 'Browse')}</h1><p class="dim">\u00a0</p></div></div>${!s.q && bandDue() ? bandGap : ''}<div class="fb" aria-hidden="true"><span class="gh"></span></div><section data-k="all">${ghosts(small.matches ? 12 : 24)}</section></main>`);
      loadFull(); let words = aka(s.q.trim()), q = fold(words) || words.toLowerCase(); let l = everything(), people = [], busy = false, failed = false;
      if (q) {
        const id = `${popId(s.genre)}|${full}|${q}`;
        if (id !== nearKey) {   // kept: the same words are drawn again as the search service answers
          nearKey = id; nearAs = words; near = sift(T.values(), q).filter(okAny);
          if (!near.length && core(words) !== words) { nearAs = core(words); near = sift(T.values(), fold(nearAs) || nearAs.toLowerCase()).filter(okAny); }
        }
        if (nearAs !== words) { words = nearAs; q = fold(words) || words.toLowerCase(); }
        if (q.length > 1) {   // (the search service is asked once you pause)
          const r = typing ? undefined : ask(`/search?q=${encodeURIComponent(words)}`), p = typing ? null : ask(`/people?q=${encodeURIComponent(words)}`); busy = r === undefined; failed = r === null || p === null;
          const more = (r?.results || []).map((x) => T.get(x.k)).filter(okAny); l = merge(near, more, q); if (!busy) l = [...new Set([...slips(T.values(), stock, q, l).filter(okAny), ...l])];
          people = typing || p === undefined ? folkWas : (folkWas = (p?.results || []).filter((x) => x.photo && (x.pop > 1 || foldName(x.name) === q)).slice(0, 8));
          l = series(l, [...setOf.values()], (k) => { const t = T.get(k); return okAny(t) ? t : null; }, q);
        } else { l = near; folkWas = []; }
        const g = /^sports?$/.test(q) ? everything().filter(sporty) : [...hallIn.keys(), ...Object.values(genres)].some((x) => foldName(x) === q) ? everything().filter((t) => t.g.some((x) => foldName(x) === q)) : []; if (g.length) l = [...new Set([...l, ...g])];
      }
      if (!q) l = sorted(l); else { if (+s.min) l = l.filter((t) => (t.r || 0) >= +s.min); l = cutBy(l); if (s.sort !== 'pop') l = bySort(l); }
      // opened by its link, a search waits up to four seconds for what goes above it (the banner, people and collections), not to be pushed down by them
      whole ||= !q || (loadedAt && Date.now() - loadedAt > 4e3) || (((settledData && setsAt > 1) || lost.has('collections')) && (q.length < 2 || asked.get(`/people?q=${encodeURIComponent(words)}`)?.d !== undefined)); if (!whole) { loadSets(); l = []; clearTimeout(wholeAt); wholeAt = setTimeout(draw, 4100); }
      const cut = l.slice(0, s.max);
      const got = cut.length ? `<div class="grid">${cut.map((t) => cardOf(t, { sub: q ? [W[t.type], t.year, elsewhere(t) && 'not on your services'].filter(Boolean).join(', ') : t.year || undefined })).join('')}</div>` + (l.length > s.max ? '<div class="end-mark" aria-hidden="true"></div>' : '') : !whole ? ghosts() : busy ? '' : filling() ? ghosts() : q && hidHit(q) ? none('You’ve Hidden This', `${esc(curl(hidHit(q).title))} is marked as Not Interested, so it’s left out of your searches.`, btn('hide', 'Show Again', { v: hidHit(q).k, c: 'pri' })) : failed ? none('Search Couldn’t Load', 'Check your connection, then try again.', btn('reload', 'Try Again')) : noneFit(q ? `${P.no18 ? 'Titles rated 18 are hidden in Settings. Otherwise, check' : 'Check'} the spelling${narrowed() ? ', or clear the filters' : ', or try fewer words'}.` : undefined);
      const n = busy && !l.length ? 'Searching…' : (!q && filling()) || ((!whole || failed || filling()) && !l.length) ? '\u00a0' : `${many(l.length, 'title')}${mine.length && !q && !small.matches ? ` on ${list(order().map((k) => NAME[k]))}` : ''}`;
      if (!q || (!hush && !busy)) counted = n; const count = `<span aria-hidden="true">${n}</span><span class="sr" role="status">${counted}</span>`;   // (screen readers hear it once you pause, not at every letter)
      const find = `<label class="find wide-f" data-k="find">${I.find}<input type="search" data-i="q" value="${esc(s.q)}" maxlength="80" placeholder=" " aria-label="Search shows, films and people" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false">${window.tnFrame.hint}</label>`, folk = people.length ? `<section data-k="people"><div class="hd"><h2>People</h2></div><div class="row ppl">${people.map(person).join('')}</div></section>` : '';
      const named = q.length > (typing ? 2 : 1) ? (loadSets(), shelf('Collections', [...setOf.values()].filter((c) => hit(c.name, q) > 1 && sizeOf(c)).slice(0, 12).map(setCard), { id: 'found', c: 'sets' })) : '';
      // every filter in one line under the heading, then the posters (the owner: "nice and simple"). A filter wears its own name until it's set. On phones the line slides, Shows or
      // Films is in it, and searching is the header's magnifying glass: the box is only here for what it found
      const one = (k, name, arr) => pop(k, s[k], [[arr[0][0], s[k] === arr[0][0] ? name : arr[0][1]], ...arr.slice(1)], name, s[k] === arr[0][0] ? '' : ' on');
      const line = `${small.matches ? one('kind', 'Shows and Films', [['', 'Shows and Films'], ['tv', 'Shows'], ['movie', 'Films']]) : find}${one('genre', 'Genre', [['', 'All Genres'], ...allGenres().map((g) => [g, g])])}${one('rt', 'Length', LENGTHS)}${one('era', 'Decade', ERAS)}${one('age', 'Age', AGED)}${tongues.length || (full < 2 && !lost.has('all')) ? one('lang', 'Language', LANGS()) : ''}${one('min', 'Score', SCORES)}${pop('sort', s.sort, SORTS(), 'Sort by')}`;
      const box = small.matches && (q || document.activeElement?.dataset?.i === 'q') ? find : '';
      // (a promotion goes above the line: the owner's choice)
      return `<main class="page" data-k="br"><div class="hd"><div class="hall-n${s.genre.length > 12 && !q ? ' lg' : ''}"><h1>${s.genre && !q ? esc(s.genre) : q ? 'Results' : 'Browse'}</h1><p class="dim">${count}</p></div><div class="r">${narrowed() ? btn('clear', 'Clear Filters') : q ? '' : `<a class="link" href="#collections" ${act('go', '#collections')}>Collections</a>`}</div></div>${q ? '' : band()}${box}<div class="fb" data-k="fb">${line}</div>${q ? folk + named : ''}<section data-k="all">${got}</section></main>`;
    },
    watchlist() {
      if (st.account.token() && s.wl === 'todo' && soonHere('titles') && st.saved.due().length) return `<main class="page" data-k="wl">${listHead()}${ghosts()}</main>`;   // (the lengths and services come with that file: a page that moves under your finger is worse than a moment's wait. On a slow connection it stops waiting)
      if (!st.account.token()) return `<main class="page" data-k="wl">${wallOf(chartWall())}<div class="hd"><h1>Watchlist</h1></div>${none('Start Your Watchlist', 'Save shows and films to watch later. It’s free, and only you can see it unless you share it.', '<a class="btn pri" href="account.html?in&amp;to=watchlist">Sign In</a>')}</main>`;
      const all = s.wl === 'seen' ? st.seen.list() : s.wl === 'rated' ? rated() : st.saved.due();
      const every = all.map((x) => T.get(x.k) ? { t: T.get(x.k), x } : { t: put(x.k, { title: curl(x.title || ''), year: x.year, img: file(x.poster) }), x }), l = every.filter(({ t }) => fits(t) && (!s.kind || t.type === s.kind) && inGenre(t)); wlHid = every.filter(({ t }) => fits(t)).length - l.length;
      const cut = s.wl === 'todo' ? l : l.slice(0, s.max), ends = l.length > cut.length ? '<div class="end-mark" aria-hidden="true"></div>' : '', far1 = (locked ? every : cut).filter(({ t }) => (!t.info || (t.out && t.info.by)) && !t.s.length); if (!whole1(far1.length)) far1.slice(0, 24).forEach(({ t }) => ask(`/title/${t.k}`)); if (settledData && s.wl === 'todo') cut.filter(({ t }) => t.type === 'tv' && !t.info && t.s.length && !asked.has(`/title/${t.k}`)).sort((a, b) => !!prog[b.t.k] - !!prog[a.t.k]).slice(0, Math.max(0, sums)).forEach(({ t }) => { sums--; ask(`/title/${t.k}`); });   // (and a show's seasons, which the full catalogue hasn't got)   // not in the hourly lists: where it's streaming is looked up
      const day = (d) => when(d).replace(/^(\d+ \w{3})\w*/, '$1').replace(/^(\d+) (\w+)$/, '$1\u00a0$2').replace(small.matches ? /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*$/ : /$^/, '$1');   // short enough for a phone's three posters
      const sub = (t) => { if (s.wl !== 'todo') return t.year || 'Watched'; const n = waits(t) ? null : nextUp(t), nx = t.info?.nx; return n ? (small.matches ? `S${snOf(t, n[0])}\u00a0E${n[1]}${t.sz?.length ? `, ${((m) => m < 60 ? mins(m) : `${Math.round(m / 60).toLocaleString('en-GB')} hr`)(toGo(t).m).replace(/ /g, '\u00a0')}\u00a0left` : ''}` : `Season ${snOf(t, n[0])}, Episode ${n[1]}`) : nx && nextOn(t.info) >= today() ? `${small.matches && t.info.us ? '' : 'New '}${day(nextOn(t.info))}${t.info.us ? ' (US)' : ''}` : t.soon ? day(t.soon) : rests(t) ? 'Watched' : undefined; };
      if (l.length && s.wl === 'todo' && !small.matches) return queue(l.map(({ t }) => t), sub);
      const grid = (v) => `<div class="grid">${v.map(({ t }) => cardOf(t, { sub: sub(t), mine: s.wl !== 'todo' ? st.rates.get(t.k) : 0 })).join('')}</div>`, of = s.wl !== 'todo' ? [] : [['Up Next', (t) => !waits(t) && !rests(t)], ['Coming Soon', (t) => waits(t) && !rests(t)], [SEEN, rests]].map(([h, f]) => [h, l.filter(({ t }) => f(t))]).filter((x) => x[1].length); of.find(([h]) => h === 'Coming Soon')?.[1].sort((a, b) => waits(a.t).localeCompare(waits(b.t)));   // (on phones: the same three as on computers, in posters)
      return `<main class="page" data-k="wl">${listHead()}${s.wl === 'todo' ? catchUps() + togo(l.filter(({ t }) => !waits(t) && !rests(t)).map(({ t }) => t), l.filter(({ t }) => waits(t) && !rests(t)).length) : ''}${of.length ? of.map(([h, v]) => `<section data-k="w-${h[0]}"><div class="hd"><h2>${h}</h2></div>${grid(v)}</section>`).join('') : l.length ? grid(cut) + ends : all.length ? noneFit(`Nothing here fits ${inWay()}.`) : st.account.stale && st.get('tenner-owed') !== '0' ? none('Your Watchlist Hasn’t Loaded', 'We couldn’t reach your account just now. Check your connection, and we’ll keep trying.', btn('resync', 'Try Again'), 1) : none(s.wl === 'rated' ? 'Nothing Rated Yet' : 'No Titles', s.wl === 'rated' ? 'Mark a title as watched, give it up to five stars, and it’s kept here.' : s.wl === 'seen' ? 'Mark a title as watched and it moves here.' : 'Add a title and it waits for you here.', `<a class="btn pri" href="#browse" ${act('go', '#browse')}>Browse</a>`)}</main>`;
    },
    christmas() {
      const y = today().slice(0, 4), d = dayN(), doors = st.obj(`tenner-advent-${y}`).doors || {};
      const xm = [...T.values()].filter((x) => x.xm && ok(x) && (!s.kind || x.type === s.kind) && inGenre(x)).sort((a, b) => b.pop - a.pop).slice(0, 60);
      const left = Math.max(0, Date.parse(`${y}-12-26T23:59Z`) - UKNOW()), missed = Array.from({ length: Math.min(d, 25) }, (_, i) => i + 1).filter((n) => !doors[n]);
      const one = (n) => {
        const x = doors[n], hid = x && !fits(T.get(x.k) || {}), can = n <= d, big = n === d ? ' now' : '', pic = x && !hid && file(x.poster);
        return `<button type="button" class="door c${n * 3 % 5} p${n % 4}${big}${n === 25 ? ' last' : ''}${x ? ' open' : ''}" data-k="d${n}" ${act('door', n)} ${can ? '' : 'disabled'} aria-label="${x ? `Door ${n}: ${hid ? 'hidden by Family Mode' : esc(x.title)}` : can ? `Door ${n}${big ? ' Open Me' : ', open it'}` : `Door ${n}, not yet`}"><span class="pic">${pic ? `<img src="${IMG}w342${pic}" alt="">` : ''}</span><span class="leaf">${MOTIF[n % MOTIF.length]}<b>${n}</b>${big && !x ? ' <em>Open Me</em>' : ''}<i></i></span>${x ? `<span class="tag">${n}</span>` : ''}</button>`;
      };
      const spare = 32 - (d === 25 ? 32 : d < 25 ? 31 : 28);
      return `<main class="page" data-k="xm"><div class="hd"><h1>Christmas</h1></div>
<section class="advent" data-k="advent"><div class="snow" aria-hidden="true"></div><div class="lights" aria-hidden="true">${'<i></i>'.repeat(36)}</div>
<div class="count"><div><h2>Christmas Is Here!</h2><p>Make the most of this page, because it leaves in</p></div><div class="clock" role="timer" aria-label="${untilOf(left).map(([v, u]) => many(v, u.toLowerCase())).join(', ')}">${untilOf(left).map(([v, u]) => `<span><b>${v}</b>${u}${v === 1 ? '' : 's'}</span>`).join('')}</div></div>
<div class="doors${d === 25 ? ' day' : ''}">${Array.from({ length: 25 }, (_, i) => one(i + 1)).join('')}${`<span class="door spare" aria-hidden="true">${MOTIF[0]}</span>`.repeat(spare)}</div>
${missed.length > 1 ? `<div class="acts">${btn('allDoors', 'Open All', { al: `Open all ${missed.length} doors` })}</div>` : ''}</section>
${xm.length ? `<section><div class="hd"><h2>Christmas Favourites</h2></div><div class="grid">${xm.map((x) => cardOf(x)).join('')}</div></section>` : ''}</main>`;
    },
    settings() {
      const p = parts(), open = st.account.token(), card = (h, x) => `<section class="box"><h2>${h}</h2>${x}</section>`, pic = dearPic();
      return `<main class="page glc" data-k="set">${splashOf(pic)}
<section class="glh"><div><h1>Settings</h1></div><div class="meta"><span>${open ? 'Changes save as you make them, on every device' : 'Changes save as you make them, on this device'}</span>${open ? '' : `<span>${p.why}</span>`}</div><div class="acts">${open ? `<a class="btn pri" href="account.html">My Account</a>${btn('import', 'Import')}${btn('export', 'Back Up')}${p.staff ? '<a class="btn" href="staff.html">Staff Portal</a>' : ''}` : '<a class="btn pri" href="account.html?in">Sign In</a>'}</div></section>
${open ? `<div class="fcs" role="group" aria-label="Your services. Tenner only shows what’s on these"${pic ? ` style="--wash:url(${IMG}w300${esc(pic)})"` : ''}>${p.svcs}</div>` : ''}
<div class="bento">${open ? `<div>${card('Alerts', p.alerts)}${card('Your Data', p.data || '')}</div><div>${card('Titles', p.titles)}${card('Appearance', p.look)}</div>` : `<div>${card('Titles', p.titles)}</div><div>${card('Appearance', p.look)}</div>`}</div>${p.foot}</main>`;
    },
    title() {
      const k = s.id, d = ask(`/title/${k}`), x = ask(`/more/${k}`), cr = ask(`/credits/${k}`), t = T.get(k); loadSets();
      if (t?.title ? !t.bd && !settledData && d === undefined : d === undefined) return deskWait(`t-${k}`);   // (its picture comes with the rest: without it the page would be drawn twice)
      if (!t?.title) return `<main class="page" data-k="t-${k}">${lostLink(`/title/${k}`, 'Title')}</main>`;
      if (!fits(t)) return !t.c && (d === undefined || !settledData) ? deskWait(`t-${k}`) : !t.c && !t.info ? `<main class="page" data-k="t-${k}">${lostLink(`/title/${k}`, 'Title')}</main>` : `<main class="page" data-k="t-${k}">${none('Hidden by Family Mode', t.c ? `It’s rated ${esc(t.c)}, and Family Mode only shows titles rated U or PG.` : 'It has no UK age rating, and Family Mode only shows titles rated U or PG.', btn('lock', 'Turn Off'), 1)}</main>`;
      const i = t.info || {}, w = watch(t), names = (ids) => { const m = new Map(), ch = /channel$/i; for (const id of ids || []) { const p = prov[id]; if (!p) continue; const b = brand(p[0]), was = m.get(b); if (!was || (ch.test(was[0]) && !ch.test(p[0]))) m.set(b, p); } return [...m.values()]; };   // (the service itself before its channel on Amazon)
      const wh = ([n, logo], how, on, bare) => { const b = brand(n), sv = S.find((v) => v[1] === b), h = !bare && link(t, n);   // bare: free, but nobody's said which channel
         return `<div class="li${on ? ' here' : ''}" data-k="${esc(b + how)}">${sv ? im(ico(sv[0]), 'ico') : file(logo) ? im(`${IMG}w92${file(logo)}`, 'ico') : ''}<span class="cp">${on ? `<b>${esc(b)}</b>` : esc(b)}<span class="dim nt">${on ? `<b>${how}</b>` : how}</span></span>${h ? `<a class="btn${on ? ' pri' : ''}" href="${esc(h)}" target="_blank" rel="noopener" aria-label="Open ${esc(b)}">Open</a>` : ''}</div>`; };
      const cost = (n, type) => { const b = { 'Prime Video Store': 'Amazon', 'Prime Video': 'Amazon', 'Apple TV': 'AppleTV' }[brand(n)] || brand(n); return Math.min(...(prices[k]?.o || []).filter((p) => p[0] === b && p[1] === type).map((p) => p[2])); };
      const free = [...new Map(freeOn(t).map((p) => [p[0], p])).values()], known = (l, [n]) => l.some(([m]) => brand(m) === brand(n)), lit = (!mine.length || mine.includes('free') || !nowAt(t).some((v) => mine.includes(v))) && !t.soon;   // lit: Free to Watch is switched on, so the free ones come first and stand out
      const f = names(i.f).filter((p) => !known(free, p)), fr = names(i.fr).filter((p) => !known(f, p) && !known(free, p)), pay = names([...(i.re || []), ...(i.bu || [])]);
      const payL = pay.map((p) => { const r = cost(p[0], 'rent'), b = cost(p[0], 'buy'); return { p, v: Math.min(r, b), how: [Number.isFinite(r) ? `Rent from £${r.toFixed(2)}` : '', Number.isFinite(b) ? `${Number.isFinite(r) ? 'buy' : 'Buy'} from £${b.toFixed(2)}` : ''].filter(Boolean).join(', ') || 'Rent or buy' }; }).sort((a, b) => a.v - b.v || 0), either = (p, how) => { const at = payL.findIndex((x) => brand(x.p[0]) === brand(p[0])); if (at < 0) return how; const o = payL.splice(at, 1)[0].how.replace(/^./, (c) => c.toLowerCase()); return o === 'rent or buy' ? `${how}, rent or buy` : `${how}, or ${o}`; };   // either: a service that has it both ways is one line
      const plain = !f.length && !fr.length && !free.length ? t.s.map((v) => wh([NAME[v], ''], either([NAME[v]], t.soon ? `From ${low(t.soon)}` : v === 'free' ? 'Free' : 'Subscription'), false, v === 'free')) : [];
      const own = free.map((p) => wh(p, either(p, t.soon ? `Free, from ${low(t.soon)}` : 'Free'), lit));
      const wat = [...(lit ? own : []), ...plain, ...f.map((p) => wh(p, either(p, t.soon ? `From ${low(t.soon)}` : 'Subscription'))), ...(lit ? [] : own), ...fr.map((p) => wh(p, either(p, /free/i.test(p[0]) || !S.some((v) => v[1] === brand(p[0])) ? 'Free' : 'Subscription'))), ...payL.slice(0, 5).map((p) => wh(p.p, p.how))].join('');
      const chs = ['all', ...S.map((v) => v[0])].map((c) => { const n = numOf(c, t); return !n ? '' : `<div class="li">${c === 'all' ? '<img class="ico" src="icon-96.png" alt="">' : im(ico(c), 'ico')}<span class="cp">${c === 'all' ? 'All UK services' : NAME[c]}</span><span class="rt">No. ${n}</span></div>`; }).join('');
      const meta = [W[t.type], t.g.slice(0, small.matches && t.g.join(', ').length > winWide() / 9 ? 2 : 4).join(', '),   // (three long ones leave Show alone on a phone's first line)
        t.year, t.type === 'movie' ? (t.rt ? mins(t.rt) : '') : t.sz?.length ? many(outSz(t).length, 'season') : '', t.r && P.ratings !== false ? `${t.r.toFixed(1)} on TMDB` : '', mine.length && t.s.length && !t.s.some((v) => mine.includes(v)) ? 'Not on your services' : ''].filter(Boolean);
      const all = (x?.like || []).map((v) => T.get(v.k)).filter((v) => allowed(v)), on = mine.length ? all.filter((v) => v.s.some((y) => mine.includes(y))) : all, like = on.length > 3 ? on : all, more = like.length ? like : x === undefined ? [] : [...T.values()].filter((v) => allowed(v) && v.s.length && v.k !== k && v.type === t.type && v.g[0] && v.g[0] === t.g[0]).sort((a, b) => b.pop - a.pop).slice(0, 14);
      const cast = castOf(cr);
      const inf = x?.info || {}, rel = x && t.type === 'movie' && cameOut(t, inf.released), out = rel && rel > today() && t.soon || rel, first = inf.first > today() && t.soon || (t.info?.us ? inf.first : ukDay(inf.first, t.info));   // the UK's day, as it says everywhere else
      const facts = [['Language', inf.lang], ['Made in', inf.countries?.map(landOf).filter((c, _, l) => c !== 'Northern Ireland' || !l.includes('United Kingdom')).join(', ')], ['Studio', [...new Set((inf.networks || inf.studios || []).map((n) => n.trim()))].slice(0, 2).join(', ')], [out > today() ? 'Out' : 'Released', out && when(out)], [first > today() ? 'Starts' : 'First shown', first && `${when(first)}${first > today() && first !== t.soon && t.info?.us ? ' in the US' : ''}`], ['Series', x?.col?.name]].filter((v) => v[1]);
      const due = fresh.find((v) => v.k === k && v.season > 1 && v.date > today()), nx = t.soon ? '' : i.nx && nextOn(i) >= today() ? `New episode ${low(nextOn(i))}${i.us ? ' in the US' : ''}` : due ? `Season ${due.season} ${low(due.date)}` : '';
      return titlePage({ t, k, d, x, w, wat, chs, meta, more, cast, facts, nx, cr });
    },
  };
  // ---------- a title, and a person on computers: everything at a glance ----------
  // The picture melts into the page as Home's does, the facts sit across its foot, and the rest is in cards.
  // Remind Me only where it's true: with alerts on for this device. Otherwise it goes on the Watchlist, and says so
  const reminds = (t) => !!t.soon && s.alerts === 'on', saveFace = (t) => savedSet.has(t.k) ? `${I.tick}Watchlist` : reminds(t) ? 'Remind Me' : `${I.plus}Watchlist`, keepFor = (t) => savedSet.has(t.k) ? 'In Watchlist' : reminds(t) ? `Remind me about ${t.title}` : 'Add to Watchlist';
  const endsOf = (k) => `<button type="button" class="btn sq${st.stars.has(k) ? ' on-h' : ''}" ${act('star', k)} aria-pressed="${st.stars.has(k)}" aria-label="Love" title="Love">${I.heart}</button>${btn('share', I.share, { v: k, c: 'sq', al: 'Share' })}`;
  const deskTop = (r = '') => `<div class="ends">${r}</div>`;
  const deskWait = (k) => `<main class="home deep" data-k="${esc(k)}"><section class="hero gh">${deskTop()}</section></main>`;
  const deskHero = (pic, top, tx) => `<section class="hero${pic?.bd ? '' : ' bare'}">${pic?.bd ? `<div class="art" aria-hidden="true">${backdrop(pic)}<div class="shade"></div></div>` : ''}${top}<div class="tx">${tx}</div></section>`;
  // the facts across the foot of the picture, side by side on a strip of the sidebar's glass, coloured by the picture p.
  // Each is { name, big, say, ic: a service's icon, stars: out of ten, svcs: services, k: a title it opens }
  const stars = (r) => `<span class="str" style="--r:${Math.max(0, Math.min(10, r)) * 10}%" aria-hidden="true">★★★★★</span>`;
  const tiles = (l, p) => l.length ? `<div class="fcs"${p ? ` style="--wash:url(${IMG}w300${esc(p)})"` : ''}>${l.map((f, i) => { const g = f.k && T.get(f.k), n = g ? 'a' : 'div'; return `<${n} class="fc" style="--i:${i}" data-k="f-${f.name}"${g ? ` href="?t=${esc(f.k)}" ${act('go', '?t=' + f.k)}` : ''}><span class="dim">${f.name}</span><b>${f.ic ? im(f.ic === 'all' ? 'icon-96.png' : ico(f.ic), 'ico') : ''}${esc(f.big)}</b><span class="dim">${f.stars ? stars(f.stars) : f.svcs ? f.svcs.slice(0, 5).map((k) => im(ico(k), 'ico')).join('') : `<span>${esc(f.say)}</span>`}</span></${n}>`; }).join('')}</div>` : '';
  const cardBox = (id, name, html, c = '') => html ? `<section class="box ${c}" data-k="${id}"><h2>${name}</h2>${html}</section>` : '';
  const factRows = (l) => l.map(([a, b]) => `<div class="li"><span class="dim">${a}</span><span class="fv">${String(b).split(', ').map((x, i, l) => `<i>${esc(x)}${l[i + 1] ? ',' : ''}</i>`).join(' ')}</span></div>`).join('');
  const face = (p) => `<a class="li mate" data-k="p${esc(p.id)}" href="?p=${esc(p.id)}" ${act('go', '?p=' + p.id)}>${headOf(p, 'w185')}<span class="cp"><span class="nm">${esc(p.name)}</span><span class="sb">${esc(p.role || '')}</span></span></a>`;
  const showAll = (id, n) => btn('full', s.full.includes(id) ? 'Show Less' : 'Show All', { v: id, al: s.full.includes(id) ? `Show less of the ${n}` : `Show all ${n}` });
  // what it has won, and how long it has been No. 1 (data/honours.json, made by the hourly job; only what's on record)
  // Each: [icon, what, more about it, and how its badge puts it: name, when]
  function wins(k) {
    const h = { ...data.honours?.items?.[k] }, l = (h.aw || []).map(([name, cat, year]) => [I.cup, `Won ${name}`, [cat, year || ''].filter(Boolean).join(', '), name.replace(/^(an?|the) | Award$/g, '').replace('Screen Actors Guild', 'SAG'), year || 'Winner']);
    if (h.n) l.push([I.top10, `${many(h.n, 'Week')} at No. 1`, 'On Netflix in the UK', 'No. 1', many(h.n, 'week')]);
    if (h.w > 1) l.push([I.top10, `${many(h.w, 'Week')} in the Top 10`, 'On Netflix in the UK', 'Top 10', many(h.w, 'week')]);
    { const c = ch.all?.[k[0] === 'm' ? 'movie' : 'tv']?.[0]; if (c?.k === k && c.top > 1 && (!h.o || h.o[1] !== 'all' || c.top > h.o[0])) h.o = [c.top, 'all']; }
    if (h.o && !(h.n && h.o[1] === 'netflix')) l.push([I.top10, `${many(h.o[0], 'Day')} at No. 1`, h.o[1] === 'all' ? 'Across UK streaming' : where(h.o[1]), 'No. 1', many(h.o[0], 'day')]);
    return l;
  }
  // its achievements, pinned on its picture between laurels, as on a film's poster. A tap says the rest
  const LAUREL = '<svg class="lau" viewBox="0 0 32 52" aria-hidden="true"><path d="M20.8 48.7q.4 -6 -6.2 -7.9q.2 6.8 6.2 7.9zM20.8 48.7q-4.4 -2.5 -8.3 1.8q5.3 2.4 8.3 -1.8zM13.6 44.2q2.3 -5.2 -2.9 -9q-2 6.1 2.9 9zM13.6 44.2q-3.1 -3.7 -8 -1.1q3.9 3.8 8 1.1zM8.4 37.5q3.7 -3.9 .3 -9q-3.8 4.8 -.3 9zM8.4 37.5q-1.6 -4.3 -6.8 -3.6q2.3 4.7 6.8 3.6zM5.7 29.4q4.6 -2.3 3.2 -7.9q-4.9 3.1 -3.2 7.9zM5.7 29.4q0 -4.3 -4.8 -5.4q.5 4.9 4.8 5.4zM6 20.9q4.8 -.5 5.4 -5.9q-5.3 1.1 -5.4 5.9zM6 20.9q1.4 -3.9 -2.5 -6.3q-1.1 4.5 2.5 6.3zM9.2 13q4.4 1.1 6.6 -3.5q-5.1 -.7 -6.6 3.5zM9.2 13q2.4 -3 -.2 -6.4q-2.4 3.6 .2 6.4zM14.9 6.7q3.5 2.3 6.9 -1q-4.2 -2.2 -6.9 1z"/></svg>';
  const pins = (l) => l.length ? `<div class="pins" data-k="pins" role="group" aria-label="Achievements">${l.map(([, a, b, big, sub]) => `<button type="button" class="pin" ${act('pin', [a, b].filter(Boolean).join(': '))} title="${esc(b || a)}" aria-label="${esc([`${big} ${sub}`, a, b].filter(Boolean).join('. '))}">${LAUREL}<span><b${/[a-z]{6}/i.test(big) || big.length > 7 ? ' class="sm2"' : ''}>${esc(big)}</b><i>${esc(sub)}</i></span>${LAUREL}</button>`).join('')}</div>` : '';
  // each season folds away, and all of them start closed
  // when a season came out: New's own UK date if it's there, else its first episode's. Only the year, if that's all there is
  function outOn(t, no, n) {
    const uk = fresh.find((v) => v.k === t.k && v.season === no)?.date, began = no === 1 && asked.get(`/more/${t.k}`)?.d?.info?.first, near = began && Math.abs(Date.parse(began) - Date.parse(n.date)) < 30 * DAY;   // near: TMDB can be a day or two out between the show's first day and its first season's
    const first = near ? began : 'date' in n ? n.date : ask(`/season/${t.k}/${no}`)?.eps?.[0]?.date, us = !uk && t.info?.us, d = uk || (us ? first : ukDay(first, t.info)); if (!d) return n.year; if (loose(d)) return `Released ${d.slice(0, 4)}`;
    return `${d > today() ? 'Coming' : d === today() ? 'Out' : 'Released'} ${new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: small.matches ? 'short' : 'long', year: 'numeric' }).replace(/ /g, '\u00a0')}${us ? ' in the US' : ''}`;
  }
  function seasons(t, named) {
    const p = prog[t.k] && fit(t.sz, prog[t.k]), nx = nextUp(t), day = today(), at = nx?.[0] || p?.[0] || 1, open = s.season || 0, len = t.sz.length;
    const from = Math.max(0, Math.min(at - 2, len - 6)), list = t.sz.map((n, i) => [i + 1, n]).filter(([sn], i) => s.full.includes('seasons') || len <= 7 || (i >= from && i < from + 6) || sn === open);
    return `<section class="box" data-k="eps"><div class="hd"><h2>Episodes</h2>${len > 7 ? `<div class="r">${showAll('seasons', many(len, 'season'))}</div>` : ''}</div>${list.map(([sn, n]) => {
      const done = (e) => !!p && (sn < p[0] || (sn === p[0] && e <= p[1])), got = !p || sn > p[0] ? 0 : sn < p[0] ? n : Math.min(n, p[1]), on = sn === open, no = snOf(t, sn), d = on ? ask(`/season/${t.k}/${no}`) : null;
      const eps = d?.eps?.length ? d.eps : Array.from({ length: n }, (_, i) => ({ n: i + 1 })), e1 = eps[0]?.n, off = e1 > n || (e1 > 1 && e1 - 1 === t.sz.slice(0, sn - 1).reduce((a, b) => a + b, 0)) ? e1 - 1 : e1 === 0 ? -1 : 0;   // off: how many came before, in a show numbered right through (or a season that starts at 0)
      const veil = (e) => P.spoil && (p || !seen(t.k)) && !done(e) && !(p ? nx && nx[0] === sn && nx[1] === e : sn === 1 && e === 1);
      return `<div class="fold-s" data-k="s${sn}"><button type="button" class="li" ${act('fold', sn)} aria-expanded="${on}"><span class="tw">${I.next}</span><span class="cp">Season ${no}${((n) => n ? ` <span class="dim">${esc([/^((Season|Series) \d+|(19|20)\d\d)$/.test(n.name || '') ? '' : n.name, outOn(t, no, n)].filter(Boolean).join(', '))}</span>` : '')(named?.find((v) => v.n === no))}</span><span class="dim">${got === n ? 'Watched' : got ? `${got} of ${n} watched` : n === 1 && named?.find((v) => v.n === no)?.date > day ? '' : many(n, 'episode')}</span></button>${on ? `<div class="eps-l">${eps.map((e) => { const us = t.info?.us, later = e.date && ukDay(e.date, t.info) > day; e = { ...e, date: us ? e.date : ukDay(e.date, t.info) }; return `<button type="button" class="li" data-k="e${sn}-${e.n}" ${act('ep', `${sn}-${e.n - off}`)} aria-pressed="${done(e.n - off)}" ${later ? 'disabled' : ''}><span class="no">${e.n}</span><span class="cp"><span class="nm${veil(e.n - off) ? ' blur" role="img" aria-label="Name hidden by Spoiler shield' : ''}">${esc(e.name || `Episode ${e.n}`)}</span>${e.date ? `<span class="sb">${later ? 'Out ' : ''}${esc(when(e.date))}${later && us ? ' in the US' : ''}${e.rt ? `, ${mins(e.rt)}` : ''}</span>` : ''}</span><span class="ck">${done(e.n - off) ? I.tick : ''}</span></button>`; }).join('')}</div>` : ''}</div>`; }).join('')}</section>`;
  }
  // ---------- Peek: rest the mouse on a title anywhere and its main facts appear beside it ----------
  addEventListener('click', (e) => {   // no hover on a phone: a tap on the logos brings them out, and the next anywhere else puts them back
    if (matchMedia('(hover:hover)').matches) return; const m = e.target.closest?.('.svs.many'), was = m?.classList.contains('out');
    document.querySelectorAll('.svs.out').forEach((x) => x.classList.remove('out')); if (m) { e.preventDefault(); e.stopPropagation(); m.classList.toggle('out', !was); }
  }, true);
  const peekEl = document.createElement('div'); peekEl.className = 'peek'; let peekAt = null, peekFor = null, peekIn = 0, peekOut = 0, peekPre = 0;   // the title shown, the link being rested on
  // as the pointer settles on a poster, before its card opens: its picture is sent for, and its story if that isn't here
  const preparePeek = (k) => { const t = T.get(k); if (!t) return; if (!t.ov || !t.bd) ask(`/title/${k}`); if (t.bd || t.img) new Image().src = `${IMG}${t.bd ? 'w780' : 'w342'}${t.bd || t.img}`; };
  function peekOf(k) {
    const t = T.get(k), needs = !t.ov || !t.bd, more = needs ? ask(`/title/${k}`) : null, w = watch(t), won = wins(k)[0], pic = t.bd || t.img;
    const facts = [t.g[0] || W[t.type], t.year, t.type === 'movie' ? (t.rt ? mins(t.rt) : '') : t.sz?.length ? many(outSz(t).length, 'season') : ''].filter(Boolean);
    const place = topPlace(t);
    const news = t.soon ? [I.new, `${when(t.soon)} ${onIt(best(t))}`] : place ? [I.top10, `No. ${place[0]} ${place[1] === 'all' ? 'in the UK' : onIt(place[1])} ${asOf()}`] : null;
    return `<div class="pk-a">${pic ? im(`${IMG}${t.bd ? 'w780' : 'w342'}${pic}`) : ''}</div><div class="pk-b"><h3>${esc(t.title)}</h3><p class="dim">${facts.map((f) => `<span>${esc(f)}</span>`).join('')}${t.c ? `<span class="age">${esc(t.c)}</span>` : ''}${t.r && P.ratings !== false ? `<span>★ ${t.r.toFixed(1)}</span>` : ''}</p>
${t.ov ? `<p class="pk-o">${esc(t.ov)}</p>` : more === undefined ? '<div class="gh"></div>' : ''}${news || won ? `<ul>${news ? `<li>${news[0]}${esc(news[1])}</li>` : ''}${won ? `<li>${won[0]}${esc(won[1])}${won[2] ? `<span class="dim">${esc(won[2])}</span>` : ''}</li>` : ''}</ul>` : ''}
<div class="acts">${w?.href ? `<a class="btn pri" tabindex="-1" href="${esc(w.href)}" target="_blank" rel="noopener" aria-label="${esc(w.label)}">${w.face}</a>` : ''}${btn('save', saveFace(t), { v: k })}</div></div>`;
  }
  function peekShow(a, k) {
    if (!a.isConnected || !T.get(k)?.title || [...document.querySelectorAll('dialog[open]')].some((d) => !d.contains(a))) { peekHide(); return; }
    const hop = peekAt && !calm(); peekAt = { a, k }; paint(peekEl, peekOf(k)); peekEl.scrollTop = 0;
    // beside the poster: on its right if there's room, else its left, and always whole on the screen
    const r = ((a.matches('.card, .qt') && a.querySelector('.ps, .qp')) || a).getBoundingClientRect(), w = 320, h = peekEl.offsetHeight, right = r.right + 12 + w < innerWidth - 12, x = right ? r.right + 12 : r.left - 12 - w >= 12 ? r.left - 12 - w : Math.max(12, Math.min(innerWidth - w - 12, r.left + 48));
    const beside = right || r.left - 12 - w >= 12, y = beside ? r.top + r.height / 2 - h / 2 : r.bottom + h + 8 < innerHeight - 12 ? r.bottom + 8 : r.top - h - 8, top = Math.max(12, Math.min(innerHeight - h - 12, y));
    peekEl.style.left = `${Math.round(x)}px`; peekEl.style.top = `${Math.round(top)}px`; peekEl.style.transformOrigin = `${beside ? (right ? '0' : '100%') : '40%'} ${Math.round(r.top + r.height / 2 - top)}px`; peekEl.classList.add('on');
    if (hop) peekEl.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' });   // from one poster to the next: it arrives there, rather than jumping across
  }
  const keep = () => { const top = innerHeight - peekEl.offsetHeight - 12; if (parseFloat(peekEl.style.top) > top) peekEl.style.top = `${Math.max(12, top)}px`; };   // its description can arrive after it's up, and make it taller
  function peekHide() { clearTimeout(peekPre); clearTimeout(peekIn); clearTimeout(peekOut); peekIn = peekOut = 0; peekFor = null; if (peekAt) { peekAt = null; peekEl.classList.remove('on'); } }
  function peekMove(e) {
    if (e.pointerType !== 'mouse' || e.buttons || s.cine) return;
    const inside = e.target.closest('.peek'), a = inside || e.target.closest('.svs.many') ? null : e.target.closest('a[href^="?t="]:not(.qt,.btn), .qp')?.closest('a'), k = a && new URLSearchParams(a.getAttribute('href')).get('t');
    if (inside || (a && a === peekAt?.a)) { clearTimeout(peekOut); clearTimeout(peekIn); peekOut = peekIn = 0; peekFor = null; return; }
    if (a !== peekFor) { clearTimeout(peekPre); clearTimeout(peekIn); peekIn = 0; peekFor = a; if (a) peekPre = setTimeout(preparePeek, 70, k); if (a) peekIn = setTimeout(() => { peekIn = 0; peekFor = null; clearTimeout(peekOut); peekOut = 0; peekShow(a, k); }, peekAt ? 140 : 320); }
    if (a) { clearTimeout(peekOut); peekOut = 0; } else if (peekAt && !peekOut) peekOut = setTimeout(peekHide, 240);
  }
  const topPlace = (t) => ['all', ...S.map((v) => v[0])].map((c) => [numOf(c, t), c]).filter(([n]) => n).sort((a, b) => a[0] - b[0])[0];   // its highest place in any chart: [3, 'netflix']
  // which column each box goes in, or underneath them, so the two end up about the same length: near enough for the boxes to stretch level, if
  // any order does it (most: how much the shorter one can take, as the cast's rows and Information's share it out). From what's in them, never by measuring, so nothing jumps
  function sides({ cast, eps, vids, long, wat, chs, about, out, note }) {
    if (innerWidth <= 1100) return { info: 0, clips: 1, gap: 0, most: 0 };   // one column: always the same order
    const w = body.clientWidth - 64, l = w - 16 - Math.max(328, Math.min(400, (w - 32) / 3)) - 40, cols = Math.max(2, Math.floor((l + 24) / 224)), box = (n, each, x = 0) => n ? 66 + n * each + x : 0, across = innerWidth > 1300 ? 4 : 2, end = out ? 48 : 0;
    const rows = Math.ceil((cast - (cast === 16 && cols % 2)) / cols), people = box(rows, 68), clips = (n) => box(vids > 1 ? Math.ceil(Math.min(vids, n) / across) : 0, (l - 16 * (across - 1)) / across * 9 / 16 + 64), left = box(eps > 7 ? 6 : eps, 49), right = box(wat, 54.5) + box(chs, 48) + (note ? 170 : 0);
    const info = [[0, box(about, 48, end)], [box(Math.ceil(about / 2), 48, end), 0], [0, 0]], reel = [clips(8), 0, clips(4)], all = [];   // info: on the right, on the left or underneath. reel: up to eight trailers on the left, all underneath, or four on the left
    for (const i of about ? [0, 1, 2] : [0]) for (const v of vids > 4 ? [0, 1, 2] : vids > 1 ? [0, 1] : [1]) for (const c of cast && (eps || i === 1 || (vids > 1 && v !== 1)) ? [0, 1] : [0]) {
      const more = right + info[i][1] - left - (c ? 0 : people) - reel[v] - info[i][0], gap = Math.abs(more), most = (more > 0 ? !c && rows > 3 : !i && about > 4) ? 220 : 120; all.push({ info: i, clips: v, cast: c, gap, most, cost: gap + (gap > most ? 100 : 0) + (!!i + (vids > 1 && v !== (long ? 1 : 0)) + c * (eps ? 1 : 2)) * 60 });
    }
    return all.sort((a, b) => a.cost - b.cost)[0];
  }
  // a review as it was typed: the service takes off its marks, can leave half an &#39; or an <em> behind, and stops at 600 letters, whatever word that's in
  const TYPED = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };
  const plainText = (s) => (s.length < 599 ? s : s.replace(/[\s.,;:(-]+\S*$/, '') + '…').replace(/\\(?=[^\w\s]|$)/g, '').replace(/<\/?(blockquote|strong|em|br|[ibup])\/?>?/gi, '').replace(/&(?:amp;)?(?:#?(\d{2,5})|#?x([\da-f]{2,4})|(\w{2,6}));/gi, (all, n, x, name) => n || x ? String.fromCharCode(n || parseInt(x, 16)) : TYPED[name] || all);
  function titlePage({ t, k, d, x, w, wat, chs, meta, more, cast, facts, nx, cr }) {
    const ahead = (t.soon && t.year >= +t.soon.slice(0, 4)) || t.year > +today().slice(0, 4) || (t.year === +today().slice(0, 4) && (t.cin || x?.info?.released || x?.info?.first) > today()), clip = small.matches && !s.long && (t.ov || '').length > 170, long = t.type === 'tv' && t.sz?.length && !t.soon;
    const note = !st.account.token() ? '' : `<section class="box" data-k="note"><h2>Notes</h2><textarea class="note" data-i="note" data-v="${k}" maxlength="280" placeholder="Only you can see this" aria-label="Your note">${esc(st.notes.get(k)?.[0] || '')}</textarea><p class="dim nl" role="status">${roomIn(st.notes.get(k)?.[0] || '')}</p></section>`;
    const place = topPlace(t);
    const hm = (n) => n < 60 ? `${n} min` : `${Math.floor(n / 60)}h${n % 60 ? ` ${n % 60}m` : ''}`, dm = (v) => new Date(v + 'T12:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' }), nxd = t.info?.nx && nextOn(t.info), ways = [...new Set([...(t.info?.f || []), ...(t.info?.fr || []), ...(t.info?.re || []), ...(t.info?.bu || [])].map((id) => S.find((v) => v[1] === brand(prov[id]?.[0]))?.[0]))].filter(Boolean);
    // enough of these to fill the row, most useful first (six on a wide window, four on a small one)
    const four = [t.soon ? { name: 'Premieres', big: dm(t.soon), say: OnIt(best(t)), ic: best(t) } : nxd >= today() && { name: 'Next Episode', big: dm(nxd), say: t.info.us ? 'In the US' : Date.parse(nxd) - Date.parse(today()) < 6048e5 ? when(nxd) : `Season ${snOf(t, t.info.nx[1])}, Episode ${t.info.nx[2]}` },
      t.soon && t.soon > today() && ((n) => ({ name: 'Countdown', big: n, say: n === 1 ? 'Day to go' : 'Days to go' }))(Math.round((Date.parse(t.soon) - Date.parse(today())) / DAY)),
      place && { name: 'Chart', big: `No. ${place[0]}`, say: place[1] === 'all' ? `In the UK ${asOf()}` : `${OnIt(place[1])} ${asOf()}`, ic: place[1] },
      t.c ? { name: 'Age', big: t.c, say: 'UK rating' } : x?.info && !t.soon && { name: 'Age', big: '–', say: 'No UK rating' }, t.r && P.ratings !== false && { name: 'Rating', big: t.r.toFixed(1), stars: t.r },
      t.type === 'tv' ? t.sz?.length && ((sz) => ({ name: sz.length === 1 ? 'Season' : 'Seasons', big: sz.length, say: ((n) => t.soon && n === 1 ? 'The first' : many(n, 'episode'))(sz.reduce((a, b) => a + b, 0)) }))(outSz(t)) : t.rt && { name: 'Length', big: hm(t.rt), say: !w?.href ? (t.rt < 60 ? 'Under an hour' : `${t.rt} minutes`) : `Now until ${new Date(Math.ceil(Date.now() / 3e5) * 3e5 + t.rt * 6e4).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` },
      t.type === 'tv' && t.rt && { name: 'Length', big: hm(t.rt), say: 'An episode' },
      ways.length > 1 && { name: 'Where to Watch', big: (wat.match(/class="li/g) || []).length, svcs: ways }, t.year && { name: ahead ? 'Year' : t.type === 'tv' ? 'First Shown' : 'Released', big: t.year, say: ahead ? ((n) => n > 1 ? `In ${n} years` : n > 0 ? 'New next year' : 'New this year')(t.year - today().slice(0, 4)) : ((n, d) => n < 1 ? 'This year' : n < 2 ? 'Last year' : many(n - (d?.slice(0, 4) === `${t.year}` && d.slice(5) > today().slice(5)), 'year') + ' ago')(today().slice(0, 4) - t.year, (t.type === 'tv' ? x?.info?.first : x?.info?.released) || t.date) }].filter(Boolean).slice(0, 6);
    // the rest of what TMDB knows about it, asked for afresh each time a page opens
    const inf = x?.info || {}, by = (re) => [...new Set((cr?.crew || []).filter((c) => re.test(c.role)).map((c) => c.name))].slice(0, 2).join(', ');
    const going = t.info?.nx || [inf.last, ...(x?.seasons || []).map((v) => v.date)].some((d) => Date.now() - Date.parse(d) < 3 * 365 * DAY);   // TMDB can leave a show open for decades: it's only said of one that's been on in the last three years
    const about = [['Created by', inf.creators?.slice(0, 2).join(', ')], ['Directed by', t.type === 'movie' && by(/^Director\b/)], ['Written by', ((w) => w.split(', ').every((n) => inf.creators?.slice(0, 2).includes(n)) ? '' : w)(by(/Screenplay|Writer/))], ['Music', by(/Composer/)], ...facts,
      ['Last shown', inf.last && inf.last !== inf.first && ((d) => d <= today() && when(d))(t.info?.us ? inf.last : ukDay(inf.last, t.info))], ['Status', { Ended: 'Ended', Canceled: 'Cancelled', 'Returning Series': t.soon || !going ? '' : 'More to come' }[inf.status]], ['Budget', inf.budget >= 1e6 && `$${Math.round(inf.budget / 1e6)} million`]].filter((v) => v[1]);
    const out = [[/^tt\d+$/.test(x?.imdb || '') && `https://www.imdb.com/title/${x.imdb}/`, 'IMDb'], [url(x?.home), 'Website']].filter((v) => v[0]);
    const vids = (x?.vids || []).filter((v) => /^[\w-]{11}$/.test(v.key)), wait = !small.matches && (cr === undefined || x === undefined), put = small.matches || wait ? {} : sides({ cast: cast.length, eps: long ? t.sz.length : 0, vids: vids.length, long, wat: (wat.match(/class="li/g) || []).length || 1, chs: (chs.match(/class="li/g) || []).length, about: about.length, out: out.length, note: !!st.account.token() }), under = put.clips === 1,   // wait: where the boxes go hangs on both answers, so what could move isn't shown till they're here
      called = (v) => clean(v.name).split(/\s*\|\s*/).filter((n) => !Object.values(NAME).includes(n) && n !== t.title).join(', ') || v.type;
    const row = under ? 6 : put.clips ? 4 : 8, extras = !wait && vids.length > 1 ? `<section class="box" data-k="vids"><div class="hd"><h2>Trailers and Extras</h2>${vids.length > row ? `<div class="r">${showAll('vids', many(vids.length, 'video'))}</div>` : ''}</div><div class="vids${under ? ' full-w' : ''}">${(s.full.includes('vids') ? vids : vids.slice(0, row)).map((v) => `<button type="button" data-k="v${v.key}" ${act('trailer', v.key)} aria-label="Play ${esc(called(v))}"><span class="vp"${stills.has(v.key) ? '' : ` data-still="${v.key}"`} style="background-image:${[stills.has(v.key) && `url(still/${v.key}.jpg)`, t.bd && `url(${IMG}w300${t.bd})`].filter(Boolean).join() || 'none'}"><i>${I.play}</i></span><span class="nm">${esc(called(v))}</span><span class="sb">${esc(v.type)}</span></button>`).join('')}</div></section>` : '';
    const menu = [['seen', seen(k) ? 'Mark as Not Watched' : 'Mark as Watched'], ...(!seen(k) && savedSet.has(k) && P.seenoff !== false && !P.seenask ? [['seenKeep', 'Watched, Keep on Watchlist']] : []), ['hide', st.hidden.has(k) ? 'Show Again' : 'Not Interested']];
    const eps = long ? seasons(t, x?.seasons) : '', people = `${cast.length && !(wait && long) ? `<section class="box" data-k="cast"><h2>Cast and Crew</h2>${small.matches ? `<div class="row ppl">${cast.map(person).join('')}</div>` : `<div class="mates">${cast.map(face).join('')}</div>`}</section>` : cr === undefined || (wait && cast.length) ? '<section class="box" data-k="cast"><h2>Cast and Crew</h2><div class="gh" style="height:264px"></div></section>' : ''}`, where = `${cardBox('where', 'Where to Watch', wat || (d === undefined ? '' : d === null && !t.info && !asked.get(`/title/${k}`)?.gone && !(t.cin <= today()) ? `<div class="li dim"><span class="cp">This Didn’t Load</span>${btn('retry', 'Try Again')}</div>` : `<div class="li dim">${t.cin && t.cin <= today() ? 'In cinemas now' : 'Not on a UK streaming service at the moment'}</div>`))}`, charts = cardBox('ch', `In the Charts${dayOn('')}`, chs), info = `${about.length && !wait ? cardBox('facts', 'Information', `<div class="abt">${factRows(about)}</div>` + (out.length ? `<div class="acts">${out.map(([h, n]) => `<a class="btn" href="${esc(h)}" target="_blank" rel="noopener">${n}</a>`).join('')}</div>` : '')) : ''}`;
    const mine = st.account.token() && (seen(k) || prog[k] || st.rates.get(k)) ? st.rates.get(k) : -1, rate = mine < 0 ? '' : `<div class="rate" data-k="rate" role="group" aria-label="Your rating"><span>Your Rating</span><div>${[1, 2, 3, 4, 5].map((n) => `<button type="button" ${act('rate', `${k}-${n}`)} style="--i:${n}" class="${n <= mine ? 'on' : ''}" aria-pressed="${n === mine}" aria-label="${many(n, 'star')}">${I.star}</button>`).join('')}</div></div>`;
    const cards = small.matches ? `<div class="stack">${where}${eps}${people}${extras}${charts}${info}${note}</div>` : `<div class="bento${put.gap > put.most || wait || (long && s.season && !s.held) ? '' : long && s.season ? ` level held" style="--hl:${s.held[0]}px;--hr:${s.held[1]}px` : ' level'}"><div>${eps}${put.cast ? '' : people}${under ? '' : extras}${put.info === 1 ? info : ''}</div>
<div>${where}${charts}${put.info ? '' : info}${note}</div></div>${put.cast ? people : ''}${under ? extras : ''}${put.info === 2 ? info : ''}`;
    return `<main class="home deep" data-k="t-${k}">${deskHero(t, deskTop(endsOf(k)) + (!t.bd && t.img ? `<div class="alone" aria-hidden="true">${ps(t, 'w500')}</div>` : ''),   // a title with no wide picture shows its poster
`<h1 aria-label="${esc(t.title)}">${t.bd ? nameOf(t) : esc(t.title)}</h1><div class="meta">${meta.filter((m) => !/on TMDB$/.test(m)).map((m) => `<span>${esc(m)}</span>`).join('')}${nx ? `<span class="nx">${esc(nx)}</span>` : ''}</div>${t.tl || x === undefined ? `<p class="tline">${esc(t.tl || '\u00a0')}</p>` : ''}${t.ov ? `<p class="blurb${clip ? ' clip' : ''}">${esc(t.ov)}</p>${clip ? `<button type="button" class="link" ${act('long')}>Read More</button>` : ''}` : ''}
<div class="acts">${watchBtn(w)}${btn('save', saveFace(t), { v: k, al: keepFor(t), c: !w?.href ? 'pri' : '' })}${t.tr ? btn('trailer', `${I.play}Trailer`, { v: t.tr, al: 'Trailer' }) : x === undefined ? btn('trailer', `${I.play}Trailer`, { al: 'Trailer' }).replace('<button', '<button disabled') : ''}<div class="rel"><button type="button" class="btn sq" ${act('menu')} aria-expanded="${!!s.menu}" aria-label="More" title="More">${I.more}</button>${s.menu ? `<button type="button" class="veil" ${act('menu')} aria-label="Close menu" tabindex="-1"></button><div class="menu ${s.menu}">${menu.map(([a, n]) => `<button type="button" ${act(a, k)}>${n}</button>`).join('')}</div>` : ''}</div></div>${rate}${pins(wins(k))}`)}
<div class="page">${tiles(four, t.bd)}
${cards}
${shelf('Collections', (setsWith.get(k) || []).filter((c) => free4() || sizeOf(c)).slice(0, 12).map(setCard), { id: `sets-${k}`, c: 'sets' })}
${shelf('More Like This', more.map((v) => cardOf(v, { sub: [W[v.type], v.year].filter(Boolean).join(', ') })), { id: `like-${k}` })}
${x?.reviews?.length ? `<section data-k="rev"><div class="hd"><h2>Reviews</h2></div><div class="revs">${x.reviews.map((r) => ({ ...r, by: String(r.by || '').replace(/(\S)@\S+\.\w+$/, '$1') })).map((r) => `<article class="box"><div class="hd"><h3>${esc(r.by)}</h3>${r.stars ? `<span class="r dim">★ ${esc(r.stars)}</span>` : ''}</div><p>${esc(curl(plainText(String(r.text))))}</p>${url(r.url) ? `<a class="link" href="${esc(r.url)}" target="_blank" rel="noopener" aria-label="${esc(`Read on TMDB: ${r.by}`)}">Read on TMDB</a>` : ''}</article>`).join('')}</div></section>` : ''}</div></main>`;
  }
  // a person: a popup over the page you're on, and on phones a sheet you can pull down. Their best-known title's picture melts into it
  const castOf = (cr) => [...(cr?.crew || []).filter((c) => /Director|Creator/.test(c.role)).slice(0, 2), ...(cr?.cast || [])].filter((c, n, l) => l.findIndex((v) => v.id === c.id) === n).slice(0, 16);
  const headOf = (p, size) => `<span class="ph">${file(p.photo) ? im(`${IMG}${size}${file(p.photo)}`) : `<b>${esc(String(p.name || '?').split(/\s+/).filter((w, i, a) => !i || i === a.length - 1).map((w) => [...w][0]).join(''))}</b>`}</span>`;
  function personOf() {
    const d = ask(`/person/${s.face}`);
    if (!d?.name) return `<div class="page">${d !== undefined ? `<div class="oops">${lostLink(`/person/${s.face}`, 'Person', 'Page')}</div>` : '<section class="whoh"><div class="art"></div><div class="tx"><span class="ph gh"></span><div class="i"><span class="gh nm"></span></div></div></section>'}</div>`;
    const l = (a) => (a || []).map((x) => ({ t: T.get(x.k), x })).filter(({ t }) => t?.img), bio = String(d.bio || '').replace(/\u00a0/g, ' ').replace(/^From Wikipedia, the free encyclopedia\.?\s*/i, ''), long = small.matches ? 420 : 620, cut = bio.length > long && !s.more;
    for (const k of ['born', 'died']) if (d[k] && isNaN(Date.parse(`${d[k]}T12:00Z`))) d[k] = '';   // half a date isn't one
    const home = d.place.replace(/^(UK|USA?|United (Kingdom|States).*|Netherlands|Philippines)$/, 'the $1');
    if (d.died && d.acting && !d.laid) { d.laid = 1; for (const a of [d.acting, d.crew || []]) a.sort((x, y) => !x.year - !y.year); }   // what has no date is still to come, but not for them
    const born = d.born ? dateOf(d.born) : '';
    const every = new Map(); for (const v of [...l(d.known), ...l(d.acting), ...l(d.crew)]) if (!every.has(v.t.k) && inWork(v.t)) every.set(v.t.k, v);
    const job = { Acting: 'Actor', Directing: 'Director', Writing: 'Writer', Production: 'Producer', Camera: 'Cinematographer', Editing: 'Editor', Art: 'Art and Design', 'Costume & Make-Up': 'Costume and Make-Up', Sound: (d.crew || []).filter((x) => /Compos|^Music\b|Songs/.test(x.role)).length * 2 > (d.crew || []).length ? 'Composer' : 'Sound' }[d.dept] || d.dept, end = new Date((d.died || today()) + 'T12:00Z'), b = d.born ? new Date(d.born + 'T12:00Z') : null;
    const old = b ? end.getUTCFullYear() - b.getUTCFullYear() - (end.toISOString().slice(5, 10) < d.born.slice(5, 10) ? 1 : 0) : 0, age = d.died || old < 111 ? old : 0;   // (nobody that old is still alive: their last day just isn't known)
    const info = [['Known for', job], ['Born', born], ['Died', d.died && `${dateOf(d.died)}${age ? `, aged ${age}` : ''}`], ['From', d.place]].filter((v) => v[1]);
    const acts = new Map((d.acting || []).map((x) => [x.k, x.role])), shown = ({ t, x }) => t.year && +t.year <= +today().slice(0, 4) && !t.soon && !bit(x),
       self = (x) => /^(Self|Himself|Herself)\b/.test(x.role || ''), as = (t, x) => !x.role ? String(t.year || '') : acts.get(t.k) === x.role && !self(x) ? `Plays ${x.role}` : x.role;
    const wide = ({ t, x }) => `<a class="lnd" data-k="${esc(t.k)}" href="?t=${esc(t.k)}" ${act('go', '?t=' + t.k)}>${im(`${IMG}w780${t.bd || t.img}`)}<span class="cp"><b>${esc(t.title)}</b><span>${marks(t)}<span>${esc(as(t, x))}</span></span></span></a>`;
    const pic = [...every.values()].map(({ t }) => t).find((t) => t.bd && allowed(t)), about = `<p class="bio">${esc(cut ? bio.slice(0, long - 20).replace(/[\s.,;:]+\S*$/, '') + '…' : bio)}</p>${bio.length > long ? btn('more', cut ? 'Read More' : 'Show Less') : ''}`;
    const best = (l(d.known).length ? l(d.known) : [...every.values()]).filter(({ t }) => allowed(t)).slice(0, 4);
    const all = [['Acting', d.acting], ['Behind the Camera', d.crew]].map(([n, a]) => { const v = l(a).filter(({ t }) => inWork(t)).slice(0, 60); return v.length && (!small.matches || v.some(({ t }) => !best.some((x) => x.t === t))) ? `<section data-k="${n}"><div class="hd"><h2>${n}</h2></div><div class="grid">${v.map(({ t, x }) => cardOf(t, { sub: [x.year, x.role].filter(Boolean).join(', ') })).join('')}</div></section>` : ''; }).join('');
    const head = `<section class="whoh${pic ? '' : ' bare'}">${pic ? `<div class="art" aria-hidden="true">${im(bigPic(pic))}</div>` : ''}<div class="tx">${headOf(d, 'h632')}<div class="i"><h1>${esc(d.name)}</h1><p class="dim">${esc([job, age && !d.died && age, home && `from ${home}`].filter(Boolean).join(', '))}</p></div></div></section>`;
    const nobody = !best.length && !all && !bio && info.length < 2 ? '<p class="dim">Nothing more is known about them yet.</p>' : '';
    if (!small.matches) loadFull();   // what's streaming is counted, so it takes the whole catalogue: more than a phone should fetch for one number
    const now = [...every.values()].filter(({ t, x }) => allowed(t) && !t.soon && !self(x) && !bit(x) && watch(t)?.href), done = [...every.values()].filter(shown), of = (type) => done.filter(({ t }) => t.type === type).length;
    const films = of('movie'), shows = of('tv'), roles = l(d.known).filter(({ t, x }) => x.role && inWork(t)).slice(0, 8), years = done.filter(({ t, x }) => t.type === 'movie' && !self(x)).map(({ t }) => +t.year).filter(Boolean), first = years.length ? Math.min(...years) : 0;
    const best1 = l(d.known).map(({ t }) => t).filter((t) => t.r && allowed(t)).sort((a, b) => b.r - a.r)[0], early = done.filter(({ x }) => !self(x)).map(({ t }) => t).find((t) => t.type === 'movie' && +t.year === first && t.img), turns = b && !d.died ? DATE.format(b) : '';
    const four = [!small.matches && now.length && { name: 'Streaming Now', big: now.length, say: now.length === 1 ? 'Title to watch' : 'Titles to watch' }, films && { name: 'Films', big: films.toLocaleString('en-GB'), say: d.died ? 'In all' : 'So far' }, shows && { name: 'Shows', big: shows, say: d.died ? 'In all' : 'So far' },
      age && !d.died && { name: 'Age', big: age, say: d.born.slice(5) === today().slice(5) ? 'Birthday today' : `Birthday ${turns}` }, best1 && P.ratings !== false && { name: 'Best Rated', big: best1.r.toFixed(1), say: best1.title, k: best1.k }, first && { name: 'First Film', big: first, say: early?.title || 'On screen', k: early?.k }].filter(Boolean).slice(0, 6);
    if (small.matches) return `<div class="page">${head}${nobody}${tiles(four.length > 1 ? four : [], pic?.bd)}${bio ? `<section data-k="bio">${about}</section>` : ''}${best.length ? `<section data-k="best"><div class="hd"><h2>Known For</h2></div><div class="wides">${best.map(wide).join('')}</div></section>` : ''}${all}${info.length > 1 ? cardBox('info', 'Details', factRows(info)) : ''}</div>`;
    return `<div class="page">${head}${nobody}${tiles(four.length > 1 ? four : [], pic?.bd)}
${shelf('Ready to Watch', now.slice(0, 20).map(wide), { id: `ready-${s.face}` })}
<div class="bento"><div>${cardBox('roles', `Best-Known ${d.dept === 'Acting' ? 'Roles' : 'Work'}`, roles.map(({ t, x }) => `<a class="li" data-k="r${esc(t.k)}" href="?t=${esc(t.k)}" ${act('go', '?t=' + t.k)}><span class="cp"><span class="nm">${esc(x.role)}</span></span><span class="fv dim">${esc([t.title, t.year].filter(Boolean).join(', '))}</span></a>`).join(''))}${bio ? cardBox('bio', 'About', about) : ''}</div><div>${info.length > 1 ? cardBox('info', 'Details', factRows(info)) : ''}</div></div>
${all}</div>`;
  }
  // the rest of the title's cast, along the foot of the popup: one tap and it's about them instead
  function castBar() {
    const l = s.view === 'title' ? castOf(asked.get(`/credits/${s.id}`)?.d) : []; if (l.length < 2 || !l.some((p) => String(p.id) === s.face)) return '';
    return `<nav class="cbar" aria-label="${esc(`The cast and crew of ${T.get(s.id)?.title || 'this title'}`)}"><div>${l.map((p) => `<a data-k="c${esc(p.id)}" href="?p=${esc(p.id)}" ${act('mate', p.id)}${String(p.id) === s.face ? ' aria-current="true"' : ''} aria-label="${esc([p.name, p.role].filter(Boolean).join(', '))}" title="${esc(p.name)}">${headOf(p, 'w185')}<span>${esc(String(p.name || '').split(' ')[0])}</span></a>`).join('')}</div></nav>`;
  }
  let mateWas = '';
  function mateSeen() {   // whoever it's about stays in view
    const a = s.face && $('.cbar [aria-current]'), now = a ? s.id + s.face : ''; if (now === mateWas) return; const first = !mateWas; mateWas = now;
    if (a) a.parentNode.scrollTo({ left: a.offsetLeft - (a.parentNode.clientWidth - a.offsetWidth) / 2, behavior: first || calm() ? 'auto' : 'smooth' });
  }
  // what you've watched, in numbers. Watched counts most towards your favourites, then loved, then saved
  function myTenner() {
    const mine = new Set(st.services.get()); let eps = 0, m = 0; const films = st.seen.list().filter((x) => x.k[0] === 'm'), wait = settledData && !small.matches && whole1(films.filter((x) => !T.get(x.k)?.rt).length), genres = {}, on = {};
    const add = (k, w, saved) => { const t = T.get(k); for (const g of t?.g || []) genres[g] = (genres[g] || 0) + w; if (!saved) { const l = t?.s || [], own = l.filter((v) => mine.has(v)), at = own.length ? own : l; for (const v of at) on[v] = (on[v] || 0) + long(k, t) / at.length; } }, long = (k, t) => { if (k[0] === 'm') return t?.rt || 110; const sz = t?.sz || [], at = prog[k] && fit(sz, prog[k]); return (at ? sz.slice(0, at[0] - 1).reduce((a, b) => a + b, 0) + at[1] : sz.reduce((a, b) => a + b, 0) || 1) * (t?.rt || 45); };   // where you watch most is by time. On several: your own first, and shared between them
    for (const [k, p] of Object.entries(prog)) { if (!Array.isArray(p)) continue; if (settledData && !wait && !T.get(k)?.sz?.length && (asked.get(`/title/${k}`)?.old ?? 1) && sums-- > 0) ask(`/title/${k}`); const t = T.get(k), at = fit(t?.sz || [], p), n = (t?.sz || []).slice(0, at[0] - 1).reduce((a, b) => a + b, 0) + at[1]; eps += n; m += n * (t?.rt || 45); if (!seen(k)) add(k, 3); }
    for (const x of films) { if (settledData && !wait && !T.get(x.k)?.rt && (asked.get(`/title/${x.k}`)?.old ?? 1) && sums-- > 0) ask(`/title/${x.k}`); m += T.get(x.k)?.rt || 110; }
    st.seen.list().forEach((x) => add(x.k, 3)); Object.entries(st.stars.map()).forEach(([k, v]) => v?.[0] && add(k, 2, 1)); st.saved.all().forEach((x) => add(x.k, 1, 1));
    const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return { films: films.length, eps, hours: Math.round(m / 60), saved: st.saved.due().length, genres: top(genres), on: top(on) };
  }
  const tally = () => tallyOf(myTenner(), (k) => `${im(ico(k), 'ico')}<span class="cp">${NAME[k]}</span>`);
  // the picture at the top of Settings: the newest title you love that has one, or whatever's first in the chart. Nothing while it's being asked for
  function dearPic() {
    for (const k of st.account.token() ? dear().slice(0, 3) : []) { if (T.has(k) && !allowed(T.get(k))) continue; if (!T.get(k)?.bd && settledData && ask(`/title/${k}`) === undefined) return ''; if (T.get(k)?.bd && allowed(T.get(k))) return T.get(k).bd; }
    return chart('all', 'tv').concat(chart('all', 'movie')).find((x) => x.t.bd && allowed(x.t))?.t.bd || '';
  }
  // ---------- Settings: a page on computers, a sheet on phones, both made of these ----------
  function parts() {
    const u = st.account.user(), a = s.alerts, hid = st.hidden.list().length;
    const note = { on: 'On for this device', off: 'When something you’ve saved arrives or returns', out: 'Sign in to be told when something you’ve saved arrives or returns', install: 'Add Tenner to your Home Screen (Share, then Add to Home Screen), then turn them on there', unsupported: 'This browser can’t show notifications from websites', blocked: 'Blocked in this browser’s settings' }[a === 'off' && !u ? 'out' : a] || '';
    const line = (n, d, b) => `<div class="li"><span class="cp">${n}<span class="dim nt">${d}</span></span>${window.tnFrame.named(n, b)}</div>`;
    return {
      face: u ? (url(u.picture) ? `<img class="av big" src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer">` : `<span class="av big" aria-hidden="true" style="--h:${+(u.hue ?? 210) || 0}">${esc([...(u.name || '?').trim()][0]?.toUpperCase() || '?')}</span>`) : `<span class="av big">${I.user}</span>`,
      name: u ? esc(u.name || 'Your Account') : 'Settings',
      why: u ? 'Your Watchlist is on every device you sign in on.' : 'Sign in to keep your Watchlist on every device. Free.',
      go: `<a class="btn ${u ? '' : 'pri'}" href="account.html${u ? '' : '?in'}">${u ? 'Manage' : 'Sign In'}</a>`,
      staff: st.account.staff(),   // the Staff Portal (staff.html), for one account only
      tally: tally(),
      svcs: `<div class="apps">${S.map(([k, n]) => `<button type="button" role="switch" aria-checked="${!mine.length || mine.includes(k)}" ${act('mine', k)}><span>${im(ico(k), 'ico')}<i>${I.tick}</i></span>${n}</button>`).join('')}</div>`,
      look: `${sw('motion', '', 'Animations', st.get('tenner-motion') !== '0')}${sw('pref', 'moves', 'Chart movement', P.moves, 'Arrows for how far each title has moved')}${sw('pref', 'ratings', 'Star ratings', P.ratings)}`,
      titles: `${sw('lock', '', 'Family Mode', locked, 'U and PG only, on this device. Turning it off asks a sum first')}${sw('trailers', '', 'Play trailers in Tenner', P.trailers !== 'youtube', 'Off opens them on YouTube')}${sw('pref', 'spoil', 'Spoiler shield', P.spoil, 'Blurs episodes you haven’t reached')}${sw('pref', 'no18', 'Hide titles rated 18', P.no18, 'Some new titles haven’t been rated yet')}<div class="li"><span class="cp">After I’ve watched it<span class="dim nt">What happens on your Watchlist</span></span>${pop('watched', P.seenoff === false ? 'keep' : P.seenask ? 'ask' : 'off', [['ask', 'Ask me'], ['off', 'Take it off'], ['keep', 'Keep it']], 'What happens on your Watchlist after you’ve watched something')}</div>`,
      alerts: `<button type="button" class="li" role="switch" aria-checked="${a === 'on'}" ${act('alerts')} ${['install', 'unsupported', 'blocked', ''].includes(a) || (a === 'off' && !u) ? 'disabled' : ''}><span class="cp">Watchlist alerts<span class="dim nt">${note}</span></span><span class="sw"></span></button>${u ? `${sw('pref', 'digest', 'Sunday email', P.digest, 'New episodes, arrivals and what’s leaving. Sent to your account’s email')}${sw('pref', 'alarr', 'Arrivals and new seasons', P.alarr)}${sw('pref', 'alep', 'New episodes', P.alep)}${sw('pref', 'alleave', 'Leaving soon', P.alleave)}${sw('pref', 'alprice', 'Cheaper to rent or buy', P.alprice)}<div class="li"><span class="cp">Quiet hours</span>${pop('quiet', P.quiet || 'off', [['off', 'Off'], ['21-9', '9pm to 9am'], ['22-7', '10pm to 7am'], ['23-8', '11pm to 8am']], 'Quiet hours')}</div>` : ''}`,
      data: u && `${hid ? line('Not Interested', `${many(hid, 'title')} hidden`, btn('unhide', 'Show Again')) : ''}${lessOf().length ? line('Less Like This', many(lessOf().length, 'title'), btn('moreAgain', 'Forget')) : ''}${line('Move to another device', 'With a code or a link', btn('move', 'Move…'))}${line('Import', 'From Tenner, Letterboxd, IMDb, Trakt or Netflix', btn('import', 'Choose…'))}${line('Backup', 'Your Watchlist, progress, notes and settings', btn('export', 'Save File'))}`,
      leave: `${line('Sign out', 'Your account keeps your Watchlist. This device won’t', '<button type="button" class="btn" data-out>Sign Out</button>')}${line('Delete account', 'Removes everything for good', btn('part', 'Delete…', { c: 'red' }))}`,   // (on computers these two are on My Account)
      foot: `<p class="dim foot-note">${small.matches ? '' : '<a href="contact.html">Contact</a>'}<a href="legal.html">Privacy and Terms</a><span>Tenner ${VER}</span></p>`,
    };
  }
  const TABS = [['you', 'Account', 'user'], ['svcs', 'Services', 'tv'], ['look', 'Appearance', 'eye'], ['titles', 'Titles', 'film'], ['alerts', 'Alerts', 'bell'], ['data', 'Data', 'data']];
  function sheetOf() {
    const p = parts(), open = st.account.token(), own = TABS.filter(([k]) => open ? k !== 'data' || p.data : ['you', 'look', 'titles'].includes(k)), t = own.some(([k]) => k === s.tab) ? s.tab : 'you';   // signed out, only Appearance and Titles are there to change
    return `<div class="sh-t"><h2>Settings</h2>${btn('back', I.x, { c: 'sq', al: 'Close' })}</div>
<div class="sh-n" role="group" aria-label="Settings">${own.map(([k, n, i]) => `<button type="button" ${act('tab', k)} aria-pressed="${t === k}">${I[i]}${n}</button>`).join('')}</div>
<div class="sh-b" data-k="${t}">${t === 'you' ? `<div class="you">${p.face}<div><h3>${st.account.user() ? p.name : 'Tenner Account'}</h3><p>${p.why}</p></div>${p.go}</div>${open ? `<h2>What You’ve Watched</h2>${p.tally}` : ''}<div class="box">${p.staff ? `<a class="li" href="staff.html"><span class="cp">Staff Portal</span>${I.next}</a>` : ''}<a class="li" href="about.html"><span class="cp">About Tenner</span>${I.next}</a><a class="li" href="contact.html"><span class="cp">Contact Us</span>${I.next}</a></div>${p.foot}` : t === 'svcs' ? `<p class="dim">Choose the ones you have. Tenner only shows what’s on them.</p>${p.svcs}` : `<div class="box">${p[t]}${t === 'data' ? p.leave : ''}</div>`}</div>`;
  }
  const person = (p) => `<a class="card per" data-k="p${esc(p.id)}" href="?p=${esc(p.id)}" ${act('go', '?p=' + p.id)}>${headOf(p, 'w185')}<span class="nm">${esc(p.name)}</span><span class="sb">${esc(p.role || (locked || P.no18 ? p.dept : p.known?.[0]) || '')}</span></a>`;
  // nothing to show for what's chosen. With only Family Mode in the way there are no filters to clear, so it offers to turn that off
  // Clear Filters never touches your services: with only those in the way, it offers to show them all
  const narrowed = () => !!(s.kind || s.genre || (/^(browse|collection)$/.test(s.view) && choices().slice(1).some((x) => x !== '0'))), byService = () => mine.length > 0 && s.view !== 'watchlist', inWay = () => { const f = narrowed(); return byService() && !s.q ? mine.length > 1 ? `those services${f ? ' and filters' : ''}` : `that service${f ? ' and those filters' : ''}` : f ? 'those filters' : ''; }, wayOut = () => narrowed() ? btn('clear', 'Clear Filters') : s.q ? btn('clear', 'Clear Search') : byService() ? btn('allSvc', 'Show All Services') : locked ? btn('lock', 'Turn Off') : '';
  const noneFit = (p = inWay() ? `Nothing fits ${inWay()}.` : 'Nothing to show right now.', top = 0) => none('No Matches', locked ? `Family Mode only shows titles rated U or PG${s.q || !inWay() ? '' : `, and none fit ${inWay()}`}.` : p, `${locked && !s.genre && !choices().slice(1).some((x) => x !== '0') ? `<a class="btn pri" href="#browse/family-and-kids" ${act('go', '#browse/family-and-kids')}>Family and Kids</a>` : ''}${wayOut()}`, top);
  const hidHit = (q) => q.length > 2 && st.hidden.list().find((x) => foldName(x.title).includes(q));   // a title you've hidden, when it's what you've searched for
  const noMatch = () => `<main class="page" data-k="none">${noneFit(undefined, 1)}</main>`;
  const ghosts = (n = 12) => `<div class="grid" aria-hidden="true">${'<span class="card"><span class="ps gh"></span></span>'.repeat(n)}</div>`;
  const wait = (h, n, as) => lost.has(n) ? `<main class="page" data-k="wait">${none('Tenner Couldn’t Load', 'Check your connection, then try again.', btn('reload', 'Try Again'), 1)}</main>` : as || `<main class="page" data-k="wait"><div class="hd"><h1>${h}</h1></div>${ghosts()}</main>`;   // (as: the shape of what's coming, where it isn't a page of posters)
  const ago = (ms) => { const m = Math.max(0, Math.round((Date.now() - ms) / 6e4)); return m < 2 ? 'just now' : m < 60 ? `${m} minutes ago` : m < 1440 ? `${many(Math.round(m / 60), 'hour')} ago` : many(Math.round(m / 1440), 'day') + ' ago'; };

  // ---------- drawing: put new HTML on screen by changing only what's different ----------
  const kOf = (n) => n.nodeType === 1 ? n.dataset.k || '' : '';
  function patch(a, b) {
    if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return; }
    if (a.matches('.svs.out') && b.matches('.many')) b.classList.add('out');   // logos you've brought out stay out
    for (const { name } of [...a.attributes]) if (name !== 'data-ok' && !b.hasAttribute(name)) a.removeAttribute(name);
    for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) { if (name === 'src' && a.nodeName === 'IMG') { a.removeAttribute('data-ok'); a.was = ''; } a.setAttribute(name, value); if (name === 'd' && kept1 && a.closest('[data-a=save]')?.dataset.v === kept1) turned(a); }
    if (a.nodeName === 'INPUT' || a.nodeName === 'TEXTAREA') { if (a !== document.activeElement && a.value !== b.value) a.value = b.value; return; }
    const v = b.value; kids(a, b); if (a.nodeName === 'SELECT' && a.value !== v) a.value = v;   // (read first: new choices move out of b)
  }
  function turned(p) {   // a tick is drawn, a plus turns in
    if (calm()) return; const tick = savedSet.has(kept1), L = tick && Math.ceil(p.getTotalLength());
    if (tick) p.animate([{ strokeDasharray: `0 ${L}` }, { strokeDasharray: `${L} ${L}` }], { duration: 280, easing: 'cubic-bezier(.3,.7,.3,1)' }); else p.parentNode.animate([{ transform: 'rotate(-90deg) scale(.6)', opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  function kids(a, b) {
    const by = new Map(); for (const c of a.children) if (c.dataset.k && !by.has(c.dataset.k)) by.set(c.dataset.k, c);
    const want = new Set([...b.children].map(kOf)); for (const [k, c] of by) if (!want.has(k) && !c.inert) c.remove();   // (inert: on its way out, see fadeOff)
    let x = a.firstChild;
    for (let y = b.firstChild, nx; y; y = nx) {
      nx = y.nextSibling; const k = kOf(y), m = k && by.get(k);
      if (m && m.nodeName === y.nodeName) { by.delete(k); if (m === x) x = x.nextSibling; else a.insertBefore(m, x); patch(m, y); }
      else if (!k && x && x.nodeType === y.nodeType && x.nodeName === y.nodeName && !kOf(x)) { const n = x.nextSibling; patch(x, y); x = n; }
      else a.insertBefore(y, x);
    }
    while (x) { const n = x.nextSibling; if (!x.inert) x.remove(); x = n; }
  }
  // what's just been taken off the page fades where it was, out of reach, while what replaced it comes in
  const fadeOff = (el, to, from = 1) => { el.inert = true; el.dataset.k = 'bye'; to.append(el); el.animate([{ opacity: from }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' }).finished.then(() => el.remove(), () => el.remove()); };
  // when a list changes, what's gone fades where it was and what's new fades in. On the Watchlist (glide) the rest move up to fill the gap
  function flow(sel, glide) {
    const main = body.firstElementChild, near = (r) => r.top < innerHeight && r.bottom > 0, all = () => new Map([...body.querySelectorAll(sel)].map((el) => [el.dataset.k || el.firstElementChild?.dataset.k, { el, r: el.getBoundingClientRect() }])), was = all();
    for (const v of was.values()) if (near(v.r)) { v.o = getComputedStyle(v.el).opacity; v.x = v.el.lastElementChild?.scrollLeft; if (!glide && !v.el.matches('.shelf')) v.as = v.el.cloneNode(true); }   // as: how it looked, for one that's kept but goes somewhere else
    return () => {
      const page = main?.isConnected && (main.matches('.page') ? main : $('.page', main)); if (!page || !was.size) return; const is = all();
      for (const [k, { el, r }] of is) {
        const v = was.get(k), x = v && v.r.left - r.left, y = v && v.r.top - r.top, still = v && v.el === el && !x && !y && (!v.as || v.as.className === el.className); if (still) v.o = 0; if (still || !(near(r) || (glide && v && near(v.r)))) continue;
        if (glide && v) el.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); else el.animate([{ opacity: 0 }, {}], { duration: 300, easing: 'ease-out' });
      }
      const off = []; for (const { el, r, x, o, as } of was.values()) { const old = el.isConnected ? as : el; if (!old || !+o) continue;
        old.style.cssText = `position:absolute;margin:0;left:0;top:0;width:${r.width}px;height:${r.height}px`; fadeOff(old, page, o); off.push([old, r, x]); }
      const at = off.map(([old]) => old.getBoundingClientRect());   // (all put in, then all measured, then all moved: one at a time laid the page out again for each)
      off.forEach(([old, r, x], i) => { old.style.left = `${r.left - at[i].left}px`; old.style.top = `${r.top - at[i].top}px`; if (x) old.lastElementChild.scrollLeft = x; });
    };
  }
  const soften = (f, on = true) => { const then = on && !calm() && s.view !== 'watchlist' && flow('.page>.shelf,.page .grid>.card,.page .box>.li[data-k]'); f(); if (then) then(); };
  const tpl = document.createElement('template');
  function paint(el, html) {
    if (el._h === html) return;
    // Browse with more titles at its end: only the new ones are made
    const E = '</div><div class="end-mark"', was = el._h || '', a = was.lastIndexOf(E), z = html.lastIndexOf(E);
    if (a > 0 && z > a && was.slice(a) === html.slice(z) && html.startsWith(was.slice(0, a))) { el._h = html; $('.end-mark', el).previousElementSibling.insertAdjacentHTML('beforeend', html.slice(a, z)); return; }
    // Home's splash turning: only the splash is made, not the whole page under it
    const P = '</section><div class="page">', p = was.indexOf(P), y = html.indexOf(P), top = p > 0 && y > 0 && was.startsWith('<main class="home" data-k="home"><section class="hero"') && html.startsWith('<main class="home" data-k="home"><section class="hero"') && was.slice(p) === html.slice(y) && !rest && $('.home>.hero', el);
    el._h = html; tpl.innerHTML = top ? html.slice(html.indexOf('<section'), y) : html; const late = el === body && opening ? below(tpl.content) : null; if (el === body) rest = late;
    if (top) patch(top, tpl.content.firstChild); else kids(el, tpl.content); hereNow(el);
    if (late) requestAnimationFrame(() => setTimeout(() => { if (rest !== late) return; rest = null; for (const [at, f] of late) at(el)?.append(f); hereNow(el); bulFit(); tuck(); setTimeout(watchEnd, 500); }));
  }
  const stills = new Set();   // the trailers' pictures already asked for, so drawing again keeps them
  const hereNow = (el) => { el.querySelectorAll('img:not([data-ok])').forEach((i) => { if (i.complete && i.naturalWidth) i.dataset.ok = ''; }); el.querySelectorAll('[data-still]').forEach((x) => comes.observe(x)); };
  // a page you've just opened, or picked other services for, shows its first screens at once, and the rows further down go on in the next frame. If it's drawn again before then, that puts them on
  let opening = false, rest = null;
  const below = (c) => {
    const out = [], cut = (x, at) => { if (!x?.nextSibling) return; const f = tpl.content.ownerDocument.createDocumentFragment(); while (x.nextSibling) f.append(x.nextSibling); out.push([at, f]); };
    cut(c.querySelectorAll('.page > .shelf')[1], (el) => $('.page', el));
    if (small.matches && s.view === 'browse') { const g = $('.page>.grid', c); cut(g?.children[11], (el) => $('.page>.grid', el)); cut(g, (el) => $('.page', el)); }   // (a phone shows about nine of Browse's posters at first)
    else if (s.view === 'browse') cut($('[data-k=all]>.grid', c)?.children[29], (el) => $('[data-k=all]>.grid', el));
    return out.length ? out : null;
  };
  const app = $('#app'), side = $('.side'), topEl = $('.top'), body = $('.body'), tabs = $('.tabs'), glows = $('.glows'), live = $('.live');
  // a trailer's own picture is asked for as you come to it (each is one of the day's requests): the title's is there till then
  const comes = new IntersectionObserver((es) => { for (const { isIntersecting, target: x } of es) { if (!isIntersecting) continue; comes.unobserve(x); const k = x.dataset.still; if (!k) continue; stills.add(k); x.removeAttribute('data-still'); x.style.backgroundImage = `url(still/${k}.jpg)${x.style.backgroundImage.startsWith('url') ? `,${x.style.backgroundImage}` : ''}`; } }, { root: body, rootMargin: '200px' });
  let queued = 0, drawnFor = '', picUp = false;
  const draw = () => { if (!queued) { queued = 1; const run = () => { if (queued) { queued = 0; paintAll(); } }; if (document.hidden) setTimeout(run); else { requestAnimationFrame(run); } } };
  const now = () => { queued = 0; paintAll(); };
  // from one of a phone's charts to the next, moving as the search area does: titles in both charts glide to
  // their new places, the rest rise in one after another, and the new No. 1 comes across over the old one. way: 1 for a chart further right, -1 left
  function pour(f, way) {
    const rows = () => [...body.querySelectorAll('.one .cols .li')]; if (calm() || !small.matches) { f(); return; }
    const was = new Map(rows().map((x) => [x.dataset.k, x.offsetTop])), old = $('.topone>img[data-ok]', body); f();
    const top = $('.topone', body), spring = window.tnFrame.SPRING, ease = 'cubic-bezier(.2,.8,.2,1)';
    let n = 0; for (const x of rows()) { const y = was.get(x.dataset.k); if (y === undefined) x.animate([{ transform: `translate(${way * 28}px,18px) scale(.96)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: 30 * n++, easing: spring, fill: 'backwards' }); else if (y !== x.offsetTop) x.animate([{ transform: `translateY(${y - x.offsetTop}px)` }, { transform: 'none' }], { duration: 560, easing: spring }); }
    if (!top) return; for (const x of top.querySelectorAll('b,.cp')) x.animate([{ transform: `translate(${way * 28}px,14px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: x.matches('b') ? 60 : 110, easing: spring, fill: 'backwards' });
    const pic = $('img', top); if (!old || !pic || old.src === pic.src) return;
    old.dataset.k = 'was'; top.prepend(old);   // the old picture waits underneath until the new one's here
    const over = () => { if (!old.isConnected) return; const o = { duration: 460, easing: ease }; old.animate([{ transform: 'none' }, { transform: `translateX(${-way * 30}%)` }], o); pic.animate([{ transform: `translateX(${way * 100}%)` }, { transform: 'none' }], o).finished.catch(() => {}).then(() => old.remove()); };
    pic.decode().then(over, () => old.remove());
  }
  const famOn = () => locked && small.matches ? btn('lock', I.family, { c: 'sq fam', al: 'Family Mode is on. Turn off' }) : '';   // on phones the switch is in Settings, under Titles, and this button shows wherever there are titles while it's on. Computers have it in the sidebar
  // a page that can't be drawn says so, and the rest of Tenner carries on
  const sound = (f, box = (x) => `<main class="page" data-k="oops">${x}</main>`) => { try { return f(); } catch (e) { console.error(e); return box(none('This Page Couldn’t Load', 'Something unexpected came back. Try again in a moment.', btn('reload', 'Try Again'), 1)); } };
  // the menu's gone from the page the moment it's done with: what fades away is a picture of it, in the same place
  function menuOff() {
    const m = !calm() && $('.menu', body); if (!m) return; const r = m.getBoundingClientRect(), c = m.cloneNode(true), at = getComputedStyle(m); c.inert = true; app.append(c);
    c.style.cssText = `position:fixed;inset:auto;left:${r.left}px;top:${r.top}px;width:${r.width}px;color:${at.color};transform-origin:${at.transformOrigin};pointer-events:none;animation:none`;
    c.animate([{ opacity: at.opacity }, { opacity: 0, transform: 'scale(.96)' }], { duration: 140, easing: 'ease-out' }).finished.finally(() => c.remove());
  }
  function toChart(v) {   // from one chart to another, on the same page
    if (!s.svc) { pour(() => { go(`#top10/${v}`); now(); }, 1); history.replaceState({ ...history.state, top: 1 }, ''); return; }
    if (v === 'all' && history.state?.top) { history.back(); return; }   // back where it started, not another copy of it
    const l = ['all', ...SVCS()], way = l.indexOf(v) < l.indexOf(tenKey()) ? -1 : 1; pour(() => { s.svc = v; s.spot = ''; history.replaceState(history.state, '', addr(`#top10/${v}`)); shown = urlOf(); now(); toTop(); }, way);
  }
  // A page's headline glides up into the strip as you scroll, shrinking as it goes, and back down to its place. The words you see are
  // the strip's own (.tt), put in their place at every scroll (Safari's scroll timelines lose their place as a page grows, and left them
  // hanging out of the strip); the page's heading keeps its place beneath them, unseen. Home and New open on a title and have the services there instead
  const glider = () => /^(browse|tonight|watchlist|collections?|newon|top10)$/.test(s.view) ? !(s.view === 'browse' && small.matches) : s.view === 'calendar' && small.matches;   // (a computer's Calendar has the services there, and a phone's Browse keeps its whole heading in view)
  let tucked = '', tuckOf = null, tuckAt = null, heads = null;
  // then each heading down the page (Popular, Coming Soon…) takes its place as it reaches the strip, pushing the one before up and out. Never beside the service logos: those have the strip to themselves
  function headsUp() {
    const two = [...topEl.querySelectorAll('.tt.se')].filter((x) => x.offsetParent), list = two.length ? [...body.querySelectorAll('.page .hd h2,.page>[data-h]')].filter((h) => h.offsetParent) : []; heads = null; if (!list.length) { for (const e of two) e.style.opacity = 0; return; }   // (data-h: what a part without a heading of its own is called up there)
    const mob = small.matches && $('.mob', topEl), bk = mob && $('.bk span', mob), brand = mob && !bk && $('.brand', mob), z = topEl.offsetParent.getBoundingClientRect().top, mid = z + (mob ? mob.offsetHeight - 26 : 32);
    const end = mob ? [...mob.querySelectorAll('.btn:not(.bk,[href*=instagram])')].find((b) => b.offsetWidth)?.offsetLeft ?? mob.offsetWidth : $('.end', topEl).offsetLeft, left = bk ? bk.getBoundingClientRect().left - mob.getBoundingClientRect().left : mob ? 16 : parseFloat(getComputedStyle(body).getPropertyValue('--m')) || 32;
    heads = { two, list, mid, left, room: end - left - (mob ? 8 : 20), name: brand || bk };
  }
  const headsY = () => heads && heads.list.map((h) => { const q = h.getBoundingClientRect(); return h.dataset.h ? q.top + 12 - heads.mid : (q.top + q.bottom) / 2 - heads.mid; });
  function headsAt(at = headsY()) {   // how far the page's own name has been pushed out, 0 to 1. at: where the headings are, measured before anything's moved
    if (!heads) return 0; const { two, list, left, room, name } = heads, H = 32;
    let n = -1; at.forEach((y, i) => { if (y < H) n = i; }); const p = n < 0 ? 0 : Math.min(1, 1 - at[n] / H), still = calm();
    [[n, p, 1 - p], [n - 1, 1 - p, -p]].forEach(([i, o, y]) => {   // each heading keeps the same one of the two all the way through
      const e = two[Math.abs((i + 2) % 2)], h = list[i]; if (!h) { e.style.opacity = 0; return; } const said = h.dataset.h || h.dataset.s || h.textContent, fit = `${left} ${room}`;
      if (e.textContent !== said || !e.style.fontSize || e._fit !== fit) { e._fit = fit; e.textContent = said; Object.assign(e.style, { left: `${left}px`, maxWidth: '', fontSize: small.matches ? '21px' : '24px' }); const w = e.offsetWidth, k = Math.max(small.matches ? 13 / 21 : .625, Math.min(1, room / w)); e.style.scale = k; if (w * k > room + 1) e.style.maxWidth = `${room / k}px`; }
      e.style.opacity = o; e.style.translate = still ? '' : `0 ${y * H}px`;
    });
    if (name && (n >= 0 || !tuckAt)) name.style.opacity = n > 0 ? 0 : 1 - p;
    return n > 0 ? 1 : p;
  }
  function tuck() {
    headsUp();
    const h = glider() ? $('h1', body) : null, w = h && [...topEl.querySelectorAll('.tt:not(.se)')].find((x) => x.offsetParent), words = h?.textContent, ten = s.view === 'top10' && !small.matches, id = w ? [innerWidth, words, calm(), h.offsetTop, h.offsetParent?.offsetTop, ten && topEl.style.getPropertyValue('--notch')].join() : '';
    if (id === tucked && w === tuckOf?.w && h === tuckOf?.h && (!w || (w.style.fontSize && w.textContent === words))) { tuckAt ? tuckAt() : headsAt(); return; }   // (a redraw can wash its size and its words off)
    tuckAt = null; tucked = id; tuckOf = w ? { w, h } : null; const f = w && getComputedStyle(h), size = w && parseFloat(f.fontSize); let plain1 = w && (calm() || h.offsetHeight > size * 1.8); app.classList.toggle('glides', !!w && !plain1); if (!w) { headsAt(); return; }   // (a long name goes under as it is, and a small one comes up)
    const cut = ten ? words.indexOf(' ', 4) : -1; w.innerHTML = cut > 0 ? `<b>${esc(words.slice(0, cut))}</b><i>${esc(words.slice(cut))}</i>` : esc(words); w.classList.toggle('capt', ten);   // Top 10: only those words go up, beside the notch, on glass of their own
    Object.assign(w.style, { fontSize: f.fontSize, fontFamily: f.fontFamily, fontWeight: f.fontWeight, letterSpacing: f.letterSpacing, left: '', maxWidth: '' });
    const at = (e) => { let x = 0, y = 0; for (; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return [x, y]; }, a = at(h), z = at(topEl), x = a[0] - z[0], y = a[1] - z[1];   // (where it belongs, whatever's still fading in)
    const mob = small.matches && $('.mob', topEl), ig = mob && $('[href*=instagram]', mob), bk = mob && $('.bk', mob), word = bk && $('span', bk), tail = $('i', w), wide = tail ? $('b', w).offsetWidth : w.offsetWidth;
    const end = mob ? [...mob.querySelectorAll('.btn:not(.bk,[href*=instagram])')].find((b) => b.offsetWidth)?.offsetLeft ?? mob.offsetWidth : ten ? (topEl.offsetWidth - parseFloat(topEl.style.getPropertyValue('--notch') || 0) - 48) / 2 - 12 : $('.end', topEl).offsetLeft;
    if (word) w.style.left = `${word.getBoundingClientRect().left - mob.getBoundingClientRect().left}px`;   // a collection's name takes the word Back's place, beside its arrow
    let room = end - w.offsetLeft - 8; const tight = mob && !bk && size * room / wide < 17; if (tight) { w.style.left = '16px'; room = end - 24; }   // no room beside the logo: in its place
    const k = Math.max(13, Math.min(mob ? 21 : 24, size, size * room / wide)) / size, far = Math.max(24, y + h.offsetHeight / 2 - w.offsetTop - w.offsetHeight / 2), dx = x - w.offsetLeft, dy = y + h.offsetHeight / 2 - w.offsetTop - w.offsetHeight / 2;
    if (!tail && wide * k > room + 1) { w.style.maxWidth = `${room / k}px`; plain1 = true; app.classList.remove('glides'); }   // the longest ones end in … up there, and whole on the page
    const name = word || (mob && $('.brand', mob)), part = (y, from, to) => Math.max(0, Math.min(1, (y - from) / (to - from)));   // (how far through a stretch of the scroll, 0 to 1)
    tuckAt = (at = headsY(), y = body.scrollTop) => {
      const left = 1 - part(y, 0, far), up = part(y, far - 30, far), gone = part(y, far * .35, far * .8);
      if (plain1) { w.style.opacity = up; w.style.scale = k; w.style.translate = calm() ? '' : `0 ${16 * (1 - up)}px`; }
      else { w.style.opacity = ''; w.style.scale = 1 + (k - 1) * part(y, Math.max(0, far - 140), far); w.style.translate = `${dx * left}px ${dy * left}px`; }
      if (tail) { tail.style.opacity = plain1 ? 0 : 1 - gone; w.style.setProperty('--in', up); }
      if (name) name.style = !gone ? '' : tight || word ? `opacity:${1 - gone}` : `color:color-mix(in srgb,var(--ink) ${100 - gone * 100}%,transparent)`;
      if (ig) ig.style = gone ? `opacity:${1 - gone}${gone === 1 ? ';visibility:hidden' : ''}` : '';   // (Instagram makes way for the name)
      const off = headsAt(at); if (name && (tight || word)) name.style.opacity = off ? 0 : 1 - gone;   // (the logo doesn't come back while a heading takes the name's place)
      if (off) { w.style.opacity = (plain1 ? up : 1) * (1 - off); if (!calm()) w.style.translate = `${dx * left}px ${dy * left - 32 * off}px`; }
    };
    tuckAt();
  }
  // turned on its side, or a window made wider: columns and heights change, so it's the first title on the screen that's kept, not how far down it was
  { let spot = null, ours = 0, wide = innerWidth, rest = 0, turned = 0; const placeOf = () => [...body.querySelectorAll('.page a[href*="?t="]')].filter((a) => rowOf(a).offsetWidth), rowOf = (a) => a.closest('.qr') || a;   // (a row off the screen is skipped, so it's the row that's measured)
  body.addEventListener('scroll', () => { clearTimeout(rest); rest = setTimeout(() => {
    if (innerWidth !== wide || performance.now() < ours) return; const l = body.scrollTop > 200 ? placeOf() : [], i = l.findIndex((x) => rowOf(x).getBoundingClientRect().top >= 64), h = l[i]?.getAttribute('href');
    spot = h ? { h, on: location.href, n: l.slice(0, i).filter((x) => x.getAttribute('href') === h).length, y: rowOf(l[i]).getBoundingClientRect().top } : null;   // (n: a title can be there twice)
  }, 160); }, { passive: true });
  addEventListener('resize', () => {
    if (innerWidth === wide) return; wide = innerWidth; if (spot?.on !== location.href) return; ours = performance.now() + 600;
    clearTimeout(turned); turned = setTimeout(() => { const l = placeOf().filter((x) => x.getAttribute('href') === spot?.h), a = l[spot?.n] || l[0]; if (a && spot.on === location.href) body.scrollTop += rowOf(a).getBoundingClientRect().top - spot.y; }, 60);
  }); }
  addEventListener('resize', () => { window.tnFrame.fit(topEl); if (tuckOf || heads) tuck(); bulFit(); }); document.fonts?.ready.then(() => { window.tnFrame.fit(topEl); tucked = ''; tuck(); });
  let notchIn = null; const notchFits = new ResizeObserver(([e]) => { if (e.target.isConnected) { topEl.style.setProperty('--notch', `${Math.ceil(e.contentRect.width)}px`); tuck(); } });   // (its width can only flow from one number to another)
  function paintAll() {
    window.tnFind.fresh(); if (lift) return;   // a row's being moved: settle() draws once it's down
    if (!s.menu) menuOff(); remember(); const h = pickHeroes(), home = s.view === 'home' && !!h, one = s.view === 'top10' && !!s.svc && (s.svc !== 'all' || !!history.state?.n),   /* one chart, with Back */ deep = s.view === 'title', tab = ((v) => v.startsWith('collection') ? 'browse' : UNDER.test(v) ? 'new' : v)(deep ? history.state?.tab || 'home' : s.view);
    app.classList.toggle('still', calm()); document.documentElement.classList.toggle('still', calm());
    if (small.matches) {   // what shows through a phone's bars
      const lit = home ? layers(h.k) : []; glows.classList.toggle('on', !!lit.length); if (lit.length) paint(glows, lit.map(({ k, id }) => `<div class="glow" data-k="${id}" style="background-image:url(${IMG}w300${T.get(k).bd})"></div>`).join(''));
    }
    else { const on = glows.style.getPropertyValue('--wash'); const p = home ? h : !on && heroes[hi]; if (p && settledData) window.tnFrame.wash(p.bd); glows.classList.toggle('on', !!glows.style.getPropertyValue('--wash')); }
    paint(side, sideOf(tab, deep || one || /^(collections?|watchlist)$/.test(s.view) || UNDER.test(s.view) || (s.view === 'browse' && s.genre && !s.q.trim())));
    const it = deep && T.get(s.id), lead = deep && small.matches && (it?.title ? !!it.bd || (!settledData && asked.get(`/title/${s.id}`)?.d === undefined) : asked.get(`/title/${s.id}`)?.d === undefined);   // a phone's title page runs under the header too
    topEl.classList.toggle('over', home || lead || (s.view === 'top10' && !small.matches && (data.trending && !((locked || P.no18) && settledData && !data.titles) || !(lost.has('trending') || lost.has('titles')))) || (s.view === 'new' && (data.new ? !!premiere() : !lost.has('new'))) || (s.view === 'newon' && !!data.new) || (s.view === 'collection' && !small.matches && (setsAt < 2 ? !lost.has('collections') : setOf.has(s.set) && !!setPic(setOf.get(s.set)))) || (s.view === 'home' && homeWaits()));
    const bar = !(s.view === 'settings' || deep), slim = !/^(home|new|top10|calendar)$/.test(s.view); topEl.classList.toggle('slim', slim); app.classList.toggle('slimmed', slim); app.classList.toggle('tools', bar); app.classList.toggle('notched', !small.matches && s.view === 'top10');   // (said on the page itself: a rule that looks inside the page for them is worked out again at every change to it)
    app.classList.toggle('browsing', s.view === 'browse'); app.classList.toggle('decked', s.view === 'tonight' && s.mode === 'deck');
    const ttl = '<span class="tt" aria-hidden="true"></span>', titled = `${glider() ? ttl : ''}${glider() && !/^(top10|calendar)$/.test(s.view) ? ttl.replace('tt', 'tt se').repeat(2) : ''}`;
    paint(topEl, `<div class="mob">${deep || one || s.view === 'collection' || UNDER.test(s.view) ? backOf : ''}${brandOf}${titled}${deep ? (it?.title ? endsOf(s.id) : '') : `${window.tnFrame.insta}${(/^(home|new|calendar|settings)$/.test(s.view) ? '' : famOn()) + (/^(browse|settings)$/.test(s.view) ? '' : small.matches || !bar || slim ? filtBtn() : '')}${XMAS() ? `<a class="btn sq" href="#christmas" ${act('go', '#christmas')} aria-label="Christmas">${I.christmas}</a>` : ''}<button type="button" class="btn sq" data-find aria-label="Search" title="Search">${I.find}</button><a class="btn sq" href="#settings" ${act('go', '#settings')} aria-label="Settings">${I.gear}</a>`}${meOf(1)}</div>${!bar ? '' : !small.matches && s.view === 'top10' ? notch() : `<div class="tool">${s.view === 'top10' ? `${which()}${showSeg()}` : !LOGOS() ? `${titled}<div class="end">${kindSeg()}</div>` : `<div class="svx" data-k="svx">${svcBar()}</div>`}${LOGOS() ? `<div class="end">${kindSeg()}</div>${famOn()}${small.matches ? '' : filtBtn()}` : ''}</div>`}`);
    const inside = $('.notch>div', topEl); if (inside && inside !== notchIn) { notchIn = inside; notchFits.disconnect(); notchFits.observe(notchIn); }
    const f = body.contains(document.activeElement) && document.activeElement !== body && document.activeElement;
    const tx = !calm() && drawnFor !== 'title' && layOn === s.view && $('.hero .tx:not(.bye)', body), off = tx && tx.dataset.k !== `tx-${h?.k}` && getComputedStyle(tx).opacity, main = body.firstElementChild;
    const moved = s.view === 'watchlist' && drawnFor === s.view && !calm() ? flow('.qr,.grid>.card,.due', true) : null;
    paint(body, sound(() => V[s.view](h))); opening = false; if (small.matches) window.tnFrame.fit(topEl);   // (after the page: measuring it first laid the old one out again just before it went)
    if (s.view === 'home' && homeWaits()) window.tnEarly?.();   // (index.html: the big picture, if that's here before the charts)
    const firstUp = !picUp && (picUp = !!$('.hero .bg', body)) && s.view === 'home';
    if (body.firstElementChild !== main || firstUp) [...body.querySelectorAll('.hero .bg,.hero .tx,.hero .lg,.hero .tx:not(:has(.wait)) .on,.page>.shelf')].flatMap((x) => x.getAnimations()).forEach((a) => a.finish());   // a new page fades in whole: what's on it already doesn't fade again by itself. Nor does a visit's first big picture: it's up as soon as it's here
    if (f && !f.isConnected) ((f.dataset.a && $(`[data-a="${f.dataset.a}"][data-v="${CSS.escape(f.dataset.v || '')}"]`, body)) || body).focus({ preventScroll: true, ...(touch.matches && { focusVisible: false }) });   // what you were on was drawn again
    moved?.();
    if (off && !tx.isConnected && main.isConnected && $('.hero', main)) {   // the splash's old words fade as the new ones come
      tx.classList.add('bye'); fadeOff(tx, $('.hero', main), off);
    }
    paint(tabs, tabsOf(tab)); tuck(); bulFit();
    toastIt();
    if (peekAt) { if (peekAt.a.isConnected && T.get(peekAt.k)) { paint(peekEl, sound(() => peekOf(peekAt.k), () => '')); keep(); } else peekHide(); }
    sheet.paint(); whos.paint(); mateSeen(); filt.paint(); if (s.cine) theReel().then((r) => { if (s.cine) r.show(); }, () => {}); else cine?.hide(); const t = s.cine ? 'Trailer Reel' : s.sheet ? 'Settings' : s.face ? asked.get(`/person/${s.face}`)?.d?.name : s.view === 'title' ? fits(T.get(s.id) || {}) && T.get(s.id)?.title : s.view === 'home' ? '' : s.view === 'settings' ? 'Settings' : s.hall && s.genre ? s.genre : s.view === 'collections' ? 'Collections' : s.view === 'calendar' ? 'Release Calendar' : s.view === 'newon' ? newOn(s.on) : s.view === 'collection' ? setOf.get(s.set)?.name : s.q.trim() ? `Results for ${s.q.trim()}` : s.view === 'top10' ? `${tenName(tenKey(), s.show || s.kind || 'tv')}${tenKey() === 'all' ? '' : ' in the UK'}` : pages().find(([k]) => k === s.view)?.[1];
    const name = t || (/^(title|collection)$/.test(s.view) && $('.none h2', body)?.textContent);   // (a link to something that's gone says so)
    document.title = name ? `${name} · Tenner` : 'Tenner: The UK’s Top 10 Shows and Films';
    { const k = s.view === 'title' && s.id, l = document.querySelector('link[rel=canonical]'); if (l) l.href = `https://tenner.stream/${k ? data.titles?.items?.[k] ? `t/${k}/` : `?t=${k}` : location.pathname.slice(1) + location.search + location.hash}`; }   // (what a phone’s own Share button sends)
    if (!rest) watchEnd();
    if (body.scrollTop > 24 || app.classList.contains('down')) clear();
    const on = s.sheet ? 'settings' : s.view; if (on === 'settings' && drawnFor !== on) heed();
    if (on === 'home' && drawnFor && drawnFor !== on && settledData) warm();   // (the splash's next pictures are only fetched on Home)
    drawnFor = on; wasN = history.state?.n || 0;
    if (rowsGoal) { reslide(rowsGoal); if (settledData) rowsGoal = null; }   // (a reload: the rows go back where they were as they come)
    if (goal) { body.scrollTop = goal; if (settledData && !(s.view === 'browse' && full < 2 && !lost.has('all')) && Math.abs(body.scrollTop - goal) < 2) goal = 0; }
  }
  // Settings on phones, and a person anywhere, open over the page: real dialogs, so what's beneath can't be reached.
  // Escape, a click outside, going Back or (on phones) pulling down by the top closes them. `box` is the part that moves
  const toPage = () => body.focus({ preventScroll: true, ...(touch.matches && { focusVisible: false }) });   // the keyboard's place, when what it was on has gone
  function layer(name, on, html, inner) {
    let left = 0; const leave = () => { if (late1 && el.contains(late1.g)) follow1(); if (Date.now() - left > 400) { left = Date.now(); back(); } };   // a double click, or Escape twice, is still one step back
    const el = document.createElement('dialog'); el.className = name; el.tabIndex = -1; el.innerHTML = '<div class="sh"></div>'; app.append(el);
    const pane = el.firstChild, box = inner ? pane : el; let shutting = 0, pull = null, want = 0; for (const n of ['wheel', 'touchstart', 'keydown', 'pointerdown']) el.addEventListener(n, () => { want = 0; }, { passive: true });
    const done = () => { shutting = 0; app.append(peekEl); el.close(); if (el.contains(document.activeElement)) toPage(); el.classList.remove('bye'); box.style.transform = ''; };
    el.addEventListener('cancel', (e) => { if (e.target === el) { e.preventDefault(); leave(); } });
    el.addEventListener('close', (e) => { if (e.target !== el) return; if (live.parentNode === el) { liveTo(liveAt); app.append(peekEl); } if (on()) leave(); });
    el.addEventListener('click', (e) => { if (e.target.closest('[data-a=back]')) { e.preventDefault(); e.stopPropagation(); leave(); } else if (e.target === el && Date.now() - dragged > 250) leave(); });
    el.addEventListener('pointerdown', (e) => { if (e.isPrimary && !shutting && small.matches && e.target.closest('.sh-t') && !e.target.closest('button')) { const d = Math.max(0, new DOMMatrix(getComputedStyle(box).transform).m42); pull = { id: e.pointerId, y: e.clientY - d, t: e.timeStamp, d, from: d }; box.style.animation = box.style.transition = 'none'; box.style.transform = `translateY(${d}px)`; try { el.setPointerCapture(e.pointerId); } catch {} } });
    el.addEventListener('pointermove', (e) => { if (pull?.id === e.pointerId) { pull.d = Math.max(0, e.clientY - pull.y); box.style.transform = `translateY(${pull.d}px)`; } });
    const letGo = (e) => { const g = pull; if (g?.id !== e.pointerId) return; pull = null; box.style.transition = ''; dragged = Date.now(); if (e.type === 'pointerup' && (g.d - g.from > 30 ? g.d > 110 || (g.d - g.from) / Math.max(1, e.timeStamp - g.t) > .5 : g.d > 110 && g.d - g.from > 10)) leave(); else box.style.transform = ''; };
    el.addEventListener('pointerup', letGo); el.addEventListener('pointercancel', letGo);
    return { el, paint() {
      if (on()) {
        const [label, h] = html(); el.setAttribute('aria-label', label); const mid = pane.contains(document.activeElement); paint(pane, h); if (want && el.open) { const b = $('.sh-b', pane); if (b) { b.scrollTop = want; if (Math.abs(b.scrollTop - want) < 2) want = 0; } } if (el.open && !shutting) { if (mid && !pane.contains(document.activeElement)) el.focus(); return; }
        clearTimeout(shutting); shutting = 0; el.classList.remove('bye'); box.style.transform = ''; liveTo(el); el.append(peekEl); if (!el.open) { box.style.animation = ''; el.showModal(); el.focus(); }
        const b = $('.sh-b', pane); if (inner && b) { want = history.state?.py || 0; b.scrollTop = want; if (Math.abs(b.scrollTop - want) < 2) want = 0; }
      } else if (el.open && !shutting) { peekHide(); liveTo(liveAt); window.tnFrame.bye(el, box); shutting = setTimeout(done, calm() ? 0 : 240); }
    } };
  }
  const liveAt = live.parentNode, liveTo = (el) => { if (s.toast) live.classList.add('kept'); el.append(live); }, sheet = layer('sheet', () => s.sheet, () => ['Settings', sheetOf()]);
  const whos = layer('whos', () => !!s.face, () => [asked.get(`/person/${s.face}`)?.d?.name || 'Cast and Crew', `<div class="sh-t"><h2>Cast and Crew</h2>${btn('back', I.x, { c: 'sq', al: 'Close' })}</div>${whoOf()}${castBar()}`], true);
  // on to the next of the cast: the last one stays until they're here (or half a second's gone), so the popup never blinks empty
  let whoWas = { k: '', html: '' }, whoWait = 0;
  function whoOf() {
    const k = s.face, now = `<div class="sh-b" data-k="p-${k}">${sound(personOf, (x) => x)}</div>`; if (k !== whoWas.next) { clearTimeout(whoWait); whoWait = 0; whoWas.next = k; }
    if (whos.el.open && !whos.el.classList.contains('bye') && whoWas.k && whoWas.k !== k && asked.get(`/person/${k}`)?.d === undefined && whoWait !== -1) { whoWait ||= setTimeout(() => { whoWait = -1; draw(); }, 500); return whoWas.html; }
    whoWas = { k, html: now, next: k }; return now;
  }
  // ---------- Filter, on phones: what computers keep in the toolbar, and Browse's own choices too ----------
  const inOrder = () => setOf.get(s.set)?.in === 'orders';   // (a Watch Order has its own order and layout)
  const filtered = () => s.view === 'top10' ? !!(s.day || s.unseen) : !!(s.kind || s.genre || (s.view === 'collection' && !inOrder() && (s.min !== '0' || s.sort !== 'pop')));
  const filt = layer('sheet fil', () => s.filt, () => s.view === 'top10' ? ['Chart Options', `<div class="sh-t"><h2>Chart Options</h2>${btn('back', I.x, { c: 'sq', al: 'Close' })}</div>
<div class="sh-b"><div class="box"><div class="li"><span class="cp">Chart from</span>${days()}</div>${sw('unseen', '', 'Hide Watched', s.unseen)}</div><div class="box"><button type="button" class="li" ${act('shutThen', 'dice')}><span class="cp">Pick for Me</span>${MIX}</button><button type="button" class="li" ${act('shutThen', 'chartCard')}><span class="cp">Share This Chart</span>${I.share}</button></div></div>
<div class="sh-f">${btn('unfilter', 'Reset', { al: 'Reset the chart' })}${btn('back', 'Done', { c: 'pri' })}</div>`] : ['Filter', `<div class="sh-t"><h2>Filter</h2>${btn('back', I.x, { c: 'sq', al: 'Close' })}</div>
<div class="sh-b">${seg('kind', s.kind, [['', 'All'], ['tv', 'Shows'], ['movie', 'Films']], 'Shows or films')}
${s.view === 'collection' && !inOrder() ? `<div class="box"><div class="li"><span class="cp">Sort by</span>${pop('sort', s.sort, SORTS(), 'Sort by')}</div><div class="li"><span class="cp">Score</span>${pop('min', s.min, SCORES, 'Score')}</div><div class="li"><span class="cp">View as</span>${seg('as', s.as, [['posters', 'Posters'], ['list', 'List']], 'View as')}</div></div>` : ''}
<h3>Genre</h3><div class="gens" role="group" aria-label="Genre">${allGenres().map((g) => `<button type="button" ${act('genre', g)} aria-pressed="${s.genre === g}">${esc(g)}</button>`).join('')}</div></div>
<div class="sh-f">${btn('unfilter', 'Reset', { al: 'Reset the filters' })}${btn('back', 'Done', { c: 'pri' })}</div>`]);
  small.addEventListener('change', () => { if (s.filt) back(); });
  let gl = [], glN = '';
  function allGenres() {
    const id = `${T.size}|${!!data.titles}`;
    if (glN !== id && gl.length < Object.keys(HALLS).length - 1) {   // (once they're all there, more titles can't add one)
      glN = id; const n = {}; for (const t of T.values()) for (const g of hallsIn(t.g)) n[g] = (n[g] || 0) + 1; gl = Object.keys(n).filter((g) => n[g] > 3).sort(); }
    return gl.length ? [...new Set([...gl, 'Sport', ...(s.genre ? [s.genre] : [])])].sort() : s.genre ? [s.genre] : gl;
  }
  // more titles go on while the page is still, so a flick never waits for them; mid-scroll only if you're about to run out
  const seenEnd = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) more(); }, { root: body, rootMargin: '5200px' });
  const watchEnd = () => { const m = !rest && $('.end-mark', body); if (m) seenEnd.observe(m); };
  let moreT = 0; function more() {
    clearTimeout(moreT); const m = $('.end-mark', body); if (!m) return;
    if (performance.now() - scrolledAt < 180 && m.getBoundingClientRect().top - body.clientHeight > 1200) { moreT = setTimeout(more, 120); return; }
    seenEnd.disconnect(); s.max += STEP; draw();
  }

  // ---------- doing things ----------
  let tt = 0;
  const heed = () => st.alerts.state().then((a) => { if (a !== s.alerts) { s.alerts = a; draw(); } });   // whether this device's alerts are on: Remind Me and what saving says depend on it
  // just marked as watched: what would you rate it, and if it's on your Watchlist, does it stay? One card for both (the owner's). Rating is for members, and only
  // asked if it has none; the other is a choice in Settings (seenask). It's kept until you say otherwise, so closing the card loses nothing
  const sureOf = (h, p, no, yes, then) => { const [d, shut] = window.tnFrame.note(`<h2 id="noteH">${esc(h)}</h2><p class="dim" id="noteP">${esc(p)}</p><div class="both"><button type="button" class="btn">${no}</button><button type="button" class="btn pri">${yes}</button></div>`); d.setAttribute('aria-describedby', 'noteP'); let go1 = false; d.addEventListener('click', (e) => { const b = e.target.closest('.btn'); if (b) { go1 = b.matches('.pri'); shut(); } }); d.addEventListener('close', () => { if (go1) then(); }); };
  const ended = (t, stay, done, tick) => {   // (tick: ticked off in a Watch Order, often several in a row, so no stars)
    const was = st.rates.get(t.k) || 0, stars = !tick && !was && !!st.account.token(), name = esc(t.title); if (!stars && !stay) { say(done); return; }
    const more = `Keep it if you’${t.type === 'tv' ? 're waiting for more' : 'll watch it again'} or just want to keep an eye on it, or remove it.`;
    const [d, shut] = window.tnFrame.note(`<h2 id="noteH">${stars ? `Now That You’ve Watched ${name}, What Would You Rate It?` : 'Keep It on Your Watchlist?'}</h2>${stars ? `<div class="rate rest" role="group" aria-label="Your rating"><div>${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" style="--i:${n}" aria-pressed="false" aria-label="${many(n, 'star')}">${I.star}</button>`).join('')}</div></div>` : ''}<p class="dim" id="noteP">${stay ? stars ? `It’s on your Watchlist. ${more}` : `You’ve watched ${name}. ${more}` : 'It helps us suggest what’s next.'}</p><div class="acts">${stay ? '<button type="button" class="btn pri" data-p="stay">Keep</button><button type="button" class="btn" data-p="go">Remove</button>' : '<button type="button" class="btn" data-p="later">Not Now</button>'}</div>`);
    d.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) d.querySelector('.rate')?.classList.remove('rest'); });   // (no stars light up for a pointer that was already resting there)
    d.className = 'ask'; d.setAttribute('aria-describedby', 'noteP'); let gone = false, n = 0;
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || d.classList.contains('bye')) return; if (b.dataset.p) { gone = b.dataset.p === 'go'; shut(); return; }
      n = +b.dataset.n; d.querySelectorAll('[data-n]').forEach((x) => { x.classList.toggle('on', +x.dataset.n <= n); x.setAttribute('aria-pressed', +x.dataset.n === n); }); if (!stay) setTimeout(shut, 650);   /* (long enough to see them light up) */
    });
    d.addEventListener('close', () => {
      const full = n && !st.rates.set(t.k, n), on = st.saved.has(t.k);
      if (gone && on) { st.saved.toggle(asSaved(t)); st.seen.set(asSaved(t), 1); }   /* (marked again, so that taking the mark off straight after puts it back: see took) */
      say(full ? FULL : n ? `You gave it ${many(n, 'star')}${!stay ? '' : gone ? ', and it’s off your Watchlist' : ', and it’s still on your Watchlist'}` : !stay ? done : `Marked as watched, and ${gone ? 'off' : 'still on'} your Watchlist`);
    });
  };
  // the last episode out ticked off: that's a show watched, as if you'd said so yourself, and asked about the same way. Not week by week, while more are on their way
  const finishes = (k, to) => { const t = T.get(k), e = t && lastOut(t), nx = t?.info?.nx && nextOn(t.info); return !!to && !!e && `${to}` === `${e}` && !seen(k) && !(nx && Date.parse(nx) - Date.now() < 45 * DAY); }, finished = (k, to) => { if (finishes(k, to)) A.seen(k); };
  const toMenu = () => { if (s.view !== 'title') return; now(); $('[data-a=menu]', body)?.focus({ preventScroll: true }); };   // the choice you made has gone with its menu
  let high = false;   // the toast, at the top of a phone: it would be over what it's about
  const toastIt = () => { const had = live.contains(document.activeElement); if (!s.toast) live.classList.remove('kept'); paint(live, s.toast ? `<div class="toast${s.bye ? ' bye' : ''}${high ? ' high' : ''}">${esc(s.toast)}${s.undo ? `<button type="button" class="und" ${act('undo')}>Undo</button>` : ''}</div>` : ''); if (had && !live.contains(document.activeElement)) toPage(); };   // (going again, it's drawn by itself: the page under it may be scrolling)
  const say = (m, undo = null) => { tell(m, undo); draw(); }, tell = (m, undo = null) => { clearTimeout(tt); s.toast = m; s.undo = undo; s.bye = false; toastIt(); tt = setTimeout(() => { s.bye = true; toastIt(); tt = setTimeout(() => { s.toast = ''; s.undo = null; s.bye = false; high = false; toastIt(); }, 240); }, undo ? 8000 : 2600); };
  const toTop = () => { body.scrollTop = 0; }, unslide = (not = '') => slid.forEach((r) => { if (body.contains(r) && !(not && r.matches(not))) r.scrollLeft = 0; });
  // Changing the services or a filter leaves you where you were: the row you're looking at stays put while its titles change, and when it goes, the next one down takes its place. A long list goes back to its own first line, never up past it
  const spot = () => { const y = body.scrollTop; if (y < 24) return () => { body.scrollTop = 0; };
    const from = barH(), at = (e) => e.getBoundingClientRect().top - body.getBoundingClientRect().top, name = (e) => $('h2', e)?.textContent.replace(/^(The|Your) /, '') || '';
    // every row by its name. -all is a row on New opened out by See All, and '' the page's own list: both long
    const rows = () => new Map([...body.querySelectorAll('.page>.bul,.page>.shelf:not([data-k=bye]),.page>[data-k$="-all"],.page :is(.grid,.box):not(.shelf *,[data-k$="-all"] *)')].map((e) => [e.matches('.shelf,.bul,[data-k$="-all"]') ? name(e) : '', e]).reverse());
    const all = [...rows()].reverse(), seenBul = all.findIndex(([, e]) => e.matches('.bul') && Math.min(at(e) + e.offsetHeight, body.clientHeight) - Math.max(at(e), from) > e.offsetHeight * .6), i = seenBul >= 0 ? seenBul : all.findIndex(([, e]) => at(e) + e.offsetHeight > from + 120);
    const top = all[i] ? at(all[i][1]) : 1 / 0, was = top > (all[i]?.[0] ? body.clientHeight : from + 120) ? [] : [...all.slice(i), ...all.slice(0, i).reverse()].map(([n]) => n);   // the row you're on, then the ones after and before it: if it goes, the first of those still there takes its place
    return () => { const now = rows(), n = was.find((x) => now.has(x)), e = now.get(n); body.scrollTop = e ? body.scrollTop + at(e) - (e.matches('.shelf,.bul') ? top : Math.max(top, from + 16)) : y; }; };
  const refilter = () => { const stay = spot(); soften(() => { s.hero = 0; heroes = []; s.max = STEP; arm(); opening = body.scrollTop < 24; now(); stay(); unslide('.fb'); }, body.scrollTop < 300); unspin(); };
  // the services at the top: one button that opens a list (Only is just that one, its switch adds it or takes it away), and beside it the logos, tucked behind one another like cards: the ones that are on in front, the ones that are off grey behind them.
  // They're for looking at (the owner: the list is the only way to change what's on), and fan out under the pointer, or at a tap (s.fan)
  const svcBar = () => {
    const on = mine.length ? mine : SVCS(), off = SVCS().filter((k) => !on.includes(k)), all = !mine.length, one = on.length === 1;
    return `<button type="button" class="pop svb" data-k="svb" popovertarget="svm" aria-label="${all ? 'All Services' : `${on.length > 1 ? `${on.length} Services: ` : ''}${list(on.map((k) => NAME[k]))}`}. Choose services">${all ? 'All Services' : one ? NAME[on[0]] : `${on.length} Services`}</button>
<div class="menu svm" id="svm" popover data-k="svm" role="group" aria-label="Your streaming services"><button type="button" class="svn" data-k="all" ${act('allSvc')} aria-pressed="${all}"><img src="icon-96.png" alt="">All Services<i>${I.tick}</i></button>${S.map(([k, n], i) => `<div class="svr" data-k="${k}" style="--i:${i + 1}"><span class="svn" ${act('svc', k)}><img src="${ico(k)}" alt="">${n}</span><button type="button" class="svo" ${act('only', k)} aria-label="Only ${n}"${one && on[0] === k ? ' disabled' : ''}><span>Only</span></button><button type="button" class="svw" role="switch" aria-checked="${on.includes(k)}" ${act('svc', k)} aria-label="${n}"><span class="sw"></span></button></div>`).join('')}</div>
<div class="svcs${s.fan ? ' spread' : ''}" data-k="svcs" ${act('spread')} role="img" aria-label="${all ? 'Every service is on' : `On: ${list(on.map((k) => NAME[k]))}. Off: ${list(off.map((k) => NAME[k]))}`}" style="--n:${S.length}">${[...on, ...off].map((k, i) => `<span class="svc${on.includes(k) ? '' : ' off'}" data-k="${k}" style="--i:${i}" title="${NAME[k]} is ${on.includes(k) ? 'on' : 'off'}"><img src="${ico(k)}" alt=""></span>`).join('')}</div>`;
  };
  // a change of services shows in the button, the list and the logos at once, and on the page once you've stopped pressing: drawing it all takes long enough to make the switch you've just pressed stick
  let later = 0; const soon = () => {
    const x = $('.svx', topEl); if (!x || s.sheet) { anew(); return; } x._h = ''; paint(x, svcBar()); const at = s.view; clearTimeout(later);
    later = setTimeout(() => { later = 0; if (s.view === at) anew(); else draw(); }, svmOpen(x) ? 450 : 260);
  };
  const anew = () => { if (/^(top10|title|settings)$/.test(s.view)) draw(); else refilter(); };   // Family Mode and Settings can be used on any page: these three aren't lists to keep a place in
  const share = async (o, done = 'Link copied') => { if (navigator.share) { try { await navigator.share(o); return; } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(o.url || o.text); say(done); } catch { say('Couldn’t copy the link'); } };
  const roomIn = (v) => v.length < 240 ? '' : v.length < 280 ? `${many(280 - v.length, 'letter')} left` : 'That’s as long as a note can be';
  const keepNote = (t, v) => { if (!st.notes.set(asSaved(t), v.slice(0, 280))) say(fullOf(st.notes)); };
  let own = false; const setMine = (l) => { const to = l.length === S.length ? [] : SVCS().filter((k) => l.includes(k)), kept = () => `${st.services.get()}` === `${to}`; own = true; st.services.set(to); own = false; remember(); if (!kept()) say(FULL); return kept(); };
  // the services at the top are on or off for the whole of Tenner: off hides its titles, unless another one that's on has them too
  let tapped = ['', 0];
  function flip(k) {
    if (tapped[0] === k && Date.now() - tapped[1] < 500) return; tapped = [k, Date.now()];   // (a double tap is one)
    const was = mine, l = was.length ? was : SVCS(), off = l.includes(k); if (off && l.length === 1) { tapped = ['', 0]; A.allSvc(); return; }   // (the last one off brings them all back)
    const kept = setMine(off ? l.filter((x) => x !== k) : [...l, k]); if (kept) tell(`${NAME[k]} titles ${off ? 'hidden' : 'added'}`, was); soon();
  }
  // what needs your account waits while you sign in, then happens when you're back
  const WANT = 'tenner-want', signIn = (want) => { try { sessionStorage.setItem(WANT, JSON.stringify({ ...want, n: Date.now() })); } catch {} location.href = 'account.html?in'; };
  function wanted() {
    if (!st.account.token()) { try { sessionStorage.removeItem(WANT); } catch {} return; }   // back without signing in: it was given up, so it's not the next person's
    let w = null; try { w = JSON.parse(sessionStorage.getItem(WANT)); } catch {} if (!w) return; sessionStorage.removeItem(WANT); if (w.n && String(w.n) === st.get('tenner-had')) return;   // (done already, where the link in the email opened)
   
    if (w.take) transfer((x) => x.take(w.take)); else if (Array.isArray(w.saves)) keepAll(w.saves.filter((x) => x?.k), true); else if (NAME[w.weekly]) { if (!weekly().includes(w.weekly)) A.weekly(w.weekly); } else if (w.save?.k) say(keepOf(st.saved.has(w.save.k) || st.saved.toggle(w.save))); if (w.n) st.put('tenner-had', String(w.n));
  }
  const keepAll = (l, on) => { let ok = true; for (const x of l) if (st.saved.has(x.k) !== on) ok = !!st.saved.toggle(x) === on && ok; const all = l.length === 2 ? 'Both' : l.length === 1 ? '' : `All ${l.length}`; say(!ok ? FULL : on ? `${all} added to Watchlist`.trim().replace(/^a/, 'A') : `${all} taken off your Watchlist`.trim().replace(/^t/, 'T')); };
  let kept1 = '';   // the title just kept or taken off: its plus and tick turn into each other (see patch)
  // where a title was on your Watchlist, so changing your mind puts it back there and not at the top
  const spots = new Map(), noteSpot = (k) => { const l = st.saved.due().map((x) => x.k), i = l.indexOf(k); if (i > 0) spots.set(k, l.slice(0, i).reverse()); else spots.delete(k); }, backTo = (k) => { const l = st.saved.due().map((x) => x.k), p = l.includes(k) && spots.get(k)?.find((x) => l.includes(x)); spots.delete(k); if (p) st.saved.move(k, p); };
  const save = (k) => { const t = T.get(k); if (!t) return; kept1 = k; if (!st.account.token()) { signIn({ save: asSaved(t) }); return; } if (st.saved.has(k)) noteSpot(k); const r = st.saved.toggle(asSaved(t)); if (r) backTo(k); if (r && seen(k)) catchUp(t); say(r && seen(k) ? 'Added to Watchlist. It’s still marked as watched' : r && t.soon && /^(off|install)$/.test(s.alerts) ? 'Added to Watchlist. Turn on alerts in Settings to be told' : keepOf(r), r === false ? () => save(k) : null); };
  const FULL = 'That wasn’t saved. This browser’s storage is full or switched off', fullOf = (m) => m.count() >= m.MAX ? `That’s as many as Tenner can keep (${m.MAX.toLocaleString('en-GB')})` : FULL;
  const keepOf = (r) => r ? 'Added to Watchlist' : r === false ? 'Removed from Watchlist' : st.saved.all().length >= st.saved.MAX ? `Your Watchlist is full (${st.saved.MAX} titles). Take one off first` : FULL;
  // ---------- Trailer Reel (reel.js), at #trailers: over the page, like the phone's Settings ----------
  let cine = null, reeling = null;
  const reels = (kind) => {
    const by = kind === 'soon' ? [...coming(), ...awaited()].map((x) => x.t) : [...Array(10).keys()].flatMap((n) => kinds().map((w) => chart(lead(), w)[n]?.t)).concat(popular());
    return [...new Set(by)].filter((t) => t && t.bd && /^[\w-]{6,20}$/.test(t.tr || '') && ok(t) && (kind === 'soon' || !t.soon)).slice(0, 40);
  };
  const dueOf = (t) => { const x = coming().find((v) => v.k === t.k) || awaited().find((v) => v.k === t.k); return x?.on ? `${x.season > 1 ? `Season ${x.season}, ${low(x.date)}` : when(x.date)} ${onIt(x.on)}` : x?.date ? when(x.date) : 'Date to Be Announced'; };
  const theReel = () => reeling ||= new Promise((yes, no) => {
    const e = document.createElement('script'); e.src = `reel.js?v=${VER}`; e.onerror = () => { reeling = null; e.remove(); say('That didn’t load. Check your connection'); if (s.cine) back(); no(); };
    // a page left open since before an update would get the new reel, which its own pieces may not fit (its x-version says so): it's opened afresh first, once
    const stale = (r) => { try { if ((r.headers.get('x-version') || VER) === VER || sessionStorage.getItem('tenner-old') === VER) return false; sessionStorage.setItem('tenner-old', VER); location.reload(); return true; } catch { return false; } };
    fetch(e.src, { signal: AbortSignal.timeout?.(2e4) }).then((r) => { if (!r.ok) throw 0; if (!stale(r)) document.head.append(e); }).catch(e.onerror);
    e.onload = () => yes(cine = window.tnReel({ app, s, IMG, I, esc, im, btn, act, seg, badge: (t) => badge(t, (s.cine.endsWith('soon') && coming().find((v) => v.k === t.k)?.on) || placed(t)[1]), claim: (t) => s.cine.endsWith('soon') && !t.soon ? dueOf(t) : claim(t), watch: (t) => watch(t, placed(t)[1]), live, back, list: reels, calm, face: saveFace, keepFor, get: st.get, put: st.put, home: () => liveTo(liveAt),
      kind: () => s.cine.endsWith('soon') ? 'soon' : 'hot', from: () => history.state?.reel || '', at: (k) => { if (s.cine) try { history.replaceState({ ...history.state, reel: k, genre: s.genre }, ''); } catch {} }, stamp: () => [loadedAt, settledData, !data.titles, !data.new, mine, locked, s.kind, s.genre].join('|'),
      empty: () => settledData && (!data.titles || (s.cine.endsWith('soon') && !data.new)) ? none('Tenner Couldn’t Load', 'Check your connection, then try again.', btn('reload', 'Try Again')) : settledData ? none('No Trailers Here', locked ? 'Family Mode only shows titles rated U or PG, and none here has a trailer yet.' : inWay() ? `Nothing with a trailer fits ${inWay()}.` : 'Nothing here has a trailer yet.', wayOut()) : '<div class="gh"></div>' }));
  });
  const trailerOf = (t) => `<a class="lnd trl" data-k="${esc(t.k)}" href="#trailers" ${act('reel', t.k)} aria-label="Play the trailer for ${esc(t.title)}">${im(`${IMG}${WIDE}${t.bd}`)}<i class="pl">${I.play}</i><span class="cp"><b>${esc(t.title)}</b><span>${marks(t, '', placed(t)[1])}<span>${esc(claim(t))}</span></span></span></a>`;
  const A = {
    reel(k) { go('#trailers'); history.replaceState({ ...history.state, reel: k }, ''); }, reelOf(v) { history.replaceState({ ...history.state, reel: '' }, '', `${base()}#trailers${v === 'soon' ? '/soon' : ''}`); route(); draw(); },
    pin: (v) => say(v), short(v) { s.time = 90; s.mode = 'time'; s.who = 'me'; go(v); }, go: (v) => go(v), back, mate(id) { if (id === s.face) return; history.replaceState({ ...history.state, py: 0 }, '', `${base()}?p=${id}`); route(); draw(); },   // in place, so closing still closes
    spot(k) { if (tenIs === k) go(`?t=${k}`); else { s.spot = k; now(); $('.ten-l [aria-pressed=true]', body)?.focus({ preventScroll: true, focusVisible: false }); } },
    show(v) { pour(() => { s.show = v; s.spot = ''; now(); toTop(); place(); }, v === 'movie' ? 1 : -1); },
    resync: () => st.account.sync(), async lock() { const own = document.activeElement?.matches('.fam'), to = !locked; if (!to && !await window.tnFrame.grown()) return; st.put('tenner-lock', to ? '1' : null); if ((st.get('tenner-lock') === '1') !== to) { say(FULL); return; } locked = to; pics.clear(); anew(); if (own) body.focus({ preventScroll: true }); say(locked ? 'Family Mode is on. Showing U and PG only' : `Family Mode is off. ${P.no18 ? 'Titles rated 18 are still hidden' : 'Showing every rating'}`); },
    unseen() { s.unseen = !s.unseen; st.put('tenner-top-unseen', s.unseen ? '1' : null); draw(); }, dice, chartCard, pickOut(k) { s.spot = k; now(); }, open10: (k) => go(`?t=${k}`),
    undo() { const l = s.undo; if (!l) return; if (typeof l === 'function') { l(); return; } setMine(l); tell('Put back'); soon(); },
    filter() { place(); history.pushState({ ...history.state, n: layerN = (history.state?.n || 0) + 1, over: 1 }, ''); s.filt = true; draw(); },
    genre(v) { s.genre = s.genre === v ? '' : v; s.hall = false; plain(); refilter(); place(); }, shutThen(v) { if (!s.filt || A.off) return; A.off = 1; addEventListener('popstate', () => { A.off = 0; setTimeout(v === 'dice' ? dice : chartCard); }, { once: true }); back(); },   // once the sheet has gone
    unfilter() { if (s.view === 'top10') { s.day = ''; s.unseen = false; st.put('tenner-top-unseen', null); draw(); return; } s.kind = ''; if (!s.q) st.put('tenner-kind', 'both'); s.genre = ''; s.hall = false; setPicked(PLAIN); refilter(); },
    allSvc() { $('#svm', topEl)?.hidePopover?.(); const was = mine; if (!was.length) return; if (setMine([])) { tell('Showing every service', was); soon(); } },
    svc: flip,
    only(k) { $('#svm', topEl)?.hidePopover?.(); s.fan = false; const was = mine; if (was.length === 1 && was[0] === k) { draw(); return; } if (setMine([k])) tell(`Only ${NAME[k]} titles`, was); soon(); },
    spread() { if (touched || small.matches) { s.fan = !s.fan; draw(); } },
    mine: flip, tab(v) { s.tab = v; draw(); $('.sh-b', sheet.el).scrollTop = 0; },
    kind(v) { s.kind = v; if (!s.q) st.put('tenner-kind', v || 'both'); refilter(); if (s.q) place(); }, clear() { const was = narrowed(); s.kind = ''; if (!s.q) st.put('tenner-kind', 'both'); s.genre = ''; setPicked([s.sort]); if (s.hall || !was) go('#browse'); refilter(); place(); },
    noBand(v, el) { const t = leads(), key = el.matches(':focus-visible'); if (!t) return; s.noBand = t.k; st.put('tenner-band-off', bandId(t)); const then = !calm() && flow('.page>[data-k]', true); now(); if (then) then(); if (key) $('.page :is(a,button,input)', body)?.focus(); },
    whole(v) { s.whole = s.whole.includes(v) ? s.whole.replace(v, '') : s.whole + v; now(); $(`[data-a=whole][data-v="${v}"]`, body)?.focus({ preventScroll: true }); },
    bul(v, el) { if (+v === s.bul) go(el.getAttribute('href')); else bulTo(+v, 0, 1); }, blt: (v) => bulTo(+v, Math.sign(+v - s.bul), 1), flick: (v) => flick(+v), dot: (v) => show(+v), pause() { if (calm()) { st.put('tenner-motion', null); s.still = false; } else s.still = !s.still; arm(); draw(); },
    day1(v) { s.cal = v; draw(); place(); if (small.matches) setTimeout(() => { const l = $('.cl-l', body)?.getBoundingClientRect(), c = $('.cl-d[aria-pressed=true]', body)?.getBoundingClientRect(), by = l && c ? Math.min(l.bottom - innerHeight + 136, c.top - barH() - 8) : 0; if (by > 0) body.scrollBy({ top: by, behavior: calm() ? 'auto' : 'smooth' }); }, 30); /* (never so far that the day you tapped goes) */ },
    epCal(v) {   // one episode, for the device's own calendar (a whole season's comes from site-worker/index.js, laid out the same way)
      const [k, date, what] = v.split('~'), t = T.get(k), d = date.replaceAll('-', ''), next = iso(Date.parse(`${date}T12:00Z`) + DAY).replaceAll('-', ''), say1 = (x) => x.replace(/[\\;,]/g, '\\$&').replace(/\s+/g, ' '), a = document.createElement('a');
      const blob = new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tenner//Release Calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${k}-${d}@tenner.stream`, `DTSTAMP:${d}T000000Z`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`, `SUMMARY:${say1(`${t.title}, ${what}`)}`, `URL:https://tenner.stream/?t=${k}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${say1(`${t.title} is out`)}`, 'TRIGGER:PT18H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n'], { type: 'text/calendar' });
      a.download = `${t.title.replace(/[^\w ]+/g, '').trim() || 'episode'}.ics`; if (navigator.standalone) { const files = [new File([blob], a.download, { type: 'text/calendar' })]; if (navigator.canShare?.({ files })) { navigator.share({ files }).catch(() => {}); return; } }   // (on an iPhone's Home Screen a download can leave no way back)
      a.href = URL.createObjectURL(blob); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); },
    month(v, e) { if (e?.getAttribute?.('aria-disabled')) return; const m = $('.cl-g', body)?.dataset.k.slice(2); if (!m) return; s.cal = +v ? iso(Date.parse(`${m}-15T12:00Z`) + v * 30 * DAY).slice(0, 7) : today(); if (+v) s.cal = due().map((x) => x.date).sort().find((d) => d.startsWith(s.cal) && (d >= today() || v < 0)) || s.cal; draw(); place(); },
    len(v) { s.len = +v; draw(); }, pair() { if (bills[0]) billsWas = [...billsWas, bills[0]].slice(-30); bills.shift(); draw(); }, lastPair() { const x = billsWas.pop(); if (x) bills.unshift(x); draw(); if (!billsWas.length) $('[data-a=pair]', body)?.focus({ preventScroll: true }); },
    both() { const x = bills[0]; if (!x) return; const l = [x.b, x.a]; /* the last one added goes on top, so the first film does */ if (!st.account.token()) { signIn({ saves: l.map((k) => asSaved(T.get(k))) }); return; } keepAll(l.map((k) => asSaved(T.get(k))), !l.every((k) => st.saved.has(k))); },
    weekly(k) { if (!st.account.token()) { signIn({ weekly: k }); return; } const l = weekly(), on = !l.includes(k); st.prefs.set('weekly', (on ? [...l, k] : l.filter((x) => x !== k)).join()); if (String(st.prefs.get().weekly).split(',').includes(k) !== on) { say(FULL); return; } remember(); tellBehind(catching()); draw(); say(on && locked ? 'You’ll see it in the bell when Family Mode is off' : on ? `Every Monday, the bell will tell you what’s ${k === 'free' ? 'new and free' : `new on ${NAME[k]}`}` : 'Weekly reminder off'); },
    shareNew(k) { share({ title: newOn(k), url: `https://tenner.stream/new-on-${k}` }); },
    ord(v) { soften(() => { s.ord = v; now(); place(); }); }, tick(k) { const at = () => $(`.wo-s[data-k="${k}"]`, body)?.getBoundingClientRect().top, y = at(); A.seen(k, null, 2); now(); const z = at(); if (z !== undefined && y !== undefined && z !== y) body.scrollTop += z - y; },
    save, mode(v) { s.mode = v; draw(); toTop(); }, who(v) { s.who = v; draw(); unspin(); }, wl(v) { s.wl = v; s.max = STEP; draw(); place(); }, as(v) { s.as = v; st.put('tenner-browse-view', v); soften(now); },
    left: (_, e) => slide(e, -1), right: (_, e) => slide(e, 1),
    spin, allDoors, skip: (k) => toss(k, false), want: (k) => toss(k, true), again() { st.swipes.clear(); draw(); },
    menu(_, e) { s.menu = s.menu ? '' : e.getBoundingClientRect().bottom + (small.matches ? 264 : 200) > innerHeight ? 'up' : 'down'; draw(); }, long() { s.long = !s.long; draw(); }, more() { s.more = !s.more; draw(); }, full(id) { s.full = s.full.includes(id) ? s.full.replace(id, '') : s.full + id; draw(); }, fold(n) { const b = $(`[data-k="s${n}"] [aria-expanded]`, body); const l = $('.level:not(.held)', body); if (l) s.held = [$('[data-k=cast]', l) || l.firstElementChild.lastElementChild, l.lastElementChild.lastElementChild].map((e) => e?.offsetHeight || 0);   // the boxes beside and under it keep the size they were stretched to
      s.season = b?.getAttribute('aria-expanded') === 'true' ? 0 : +n; window.tnFrame.fold(b?.closest('.fold-s'), () => { now(); return $('.eps-l', body); }); },
    seenKeep: (k) => A.seen(k, null, 1),
    seen(k, _, keep) { const t = T.get(k), had = prog[k], y = !seen(k), took = !y && Math.abs((st.obj('tenner-sync').removed?.[k] || 0) - (seenMap[k]?.[1] || 0)) < 2000; if (y && savedSet.has(k)) noteSpot(k); if (!st.seen.set(asSaved(t), y ? 1 : 0)) { s.menu = ''; say(fullOf(st.seen)); return; } const asks = y && keep !== 1 && P.seenask && P.seenoff !== false && savedSet.has(k); const tick = keep === 2; if (asks) keep = 1; const stays = savedSet.has(k) && (keep === 1 || P.seenoff === false), off = y && savedSet.has(k) && !stays;
      const r = off || (took && !savedSet.has(k)) ? st.saved.toggle(asSaved(t)) : 0; if (!y) backTo(k); if (y && stays && keep === 1) st.saved.keep(k); if (y) catchUp(t);
      if (!y && t.type === 'tv') { const b = before(), end = lastOut(t); if (had && end && `${had}` === `${end}`) st.progress.set(k, b[k] || null); if (k in b) setBefore(k); }   // not watched after all: back to how far you were
      s.menu = ''; const did = r === null ? keepOf(r) : off ? 'Marked as watched, and off your Watchlist' : y && stays ? 'Marked as watched, and still on your Watchlist' : y ? 'Marked as watched' : took ? 'Back on your Watchlist' : 'Marked as not watched'; if (y && r !== null && (asks || !tick)) { draw(); toMenu(); ended(t, asks, did, tick); } else { say(did); toMenu(); } },
    rate(v) { const [k, n] = v.split('-'), was = st.rates.get(k), to = +n === was ? 0 : +n; if (!st.rates.set(k, to)) { say(FULL); return; } high = small.matches && $('.rate', body)?.getBoundingClientRect().bottom > innerHeight - 190; say(to ? `You gave it ${many(to, 'star')}. ${to > 3 ? 'We’ll suggest more like this' : to < 3 ? 'We’ll suggest less like this' : 'Thanks, that helps your suggestions'}` : 'Rating removed'); },
    star(k) { const y = st.stars.toggle(k); s.menu = ''; say(y === null ? fullOf(st.stars) : y ? 'We’ll suggest more like this' : 'Removed'); },
    hide(k) { const loved = st.stars.has(k), y = !st.hidden.has(k), done = st.hidden.set(asSaved(T.get(k)), y ? 1 : 0); if (y && done && st.stars.has(k)) st.stars.toggle(k); s.menu = ''; say(!done ? fullOf(st.hidden) : y ? savedSet.has(k) ? 'Hidden, but still on your Watchlist' : 'Hidden everywhere on Tenner' : 'Showing again', done && y ? () => { A.hide(k); if (loved && !st.stars.has(k)) st.stars.toggle(k); } : null); toMenu(); },
    share(k) { const t = T.get(k); s.menu = ''; draw(); share({ title: t.title, url: `https://tenner.stream/${data.titles?.items?.[k] ? `t/${k}/` : `?t=${k}`}` }); },
    async shareList(_, sure) {
      if (!st.account.token()) { say('Sign in to share your Watchlist as a link'); return; }
      const kept = locked && sure !== true ? st.saved.due().filter((x) => !allowed(T.get(x.k))).length : 0; if (kept) { sureOf('Share the Whole Watchlist?', `Family Mode is hiding ${many(kept, 'title')} on it. Whoever opens the link will see ${kept === 1 ? 'that one' : 'those'} too.`, 'Not Now', 'Share', () => A.shareList(null, true)); return; }
      try { const { share_id: id } = await st.account.call('POST', '/me/share', { on: true }); await share({ title: 'My Watchlist on Tenner', url: `https://tenner.stream/list.html?u=${id}` }, 'Link copied. Anyone with it can see your Watchlist'); } catch { say('Couldn’t make a link. Try again in a moment'); }
    },
    trailer(v) { if (P.trailers === 'youtube') window.open(`https://www.youtube.com/watch?v=${encodeURIComponent(v)}`, '_blank', 'noopener'); else film(v); },
    ep(v, sure) { const [a, b] = v.split('-').map(Number), p = prog[s.id] && fit(T.get(s.id).sz || [], prog[s.id]); const same = p && p[0] === a && p[1] === b; const k = s.id, t = T.get(k), to = same ? (b > 1 ? [a, b - 1] : a > 1 ? [a - 1, t.sz[a - 2] || 1] : null) : [a, b]; const old = st.progress.get(k), count = (x) => x ? (t.sz || []).slice(0, x[0] - 1).reduce((m, n) => m + n, 0) + x[1] : 0, n = count(to) - count(p), was = seen(k) && n < 0 && seenMap[k];
      if (n < -2 && sure !== true) { sureOf(`Go Back to Season ${snOf(t, to[0])}, Episode ${to[1]}?`, `The ${many(-n, 'episode')} you’ve ticked after it will be unticked.`, 'Keep Them', 'Go Back', () => A.ep(v, true)); return; }
      const stay = keptSet.has(k), place0 = before()[k]; st.progress.set(k, to); s.season = a; if (`${st.progress.get(k)}` !== `${to}`) { say(FULL); return; } if (was) { st.seen.set(asSaved(t), 0); setBefore(k); }   // (part way through again, so it isn't watched)
      if (n > 0 && finishes(k, to)) { draw(); A.seen(k); return; }
      if (Math.abs(n) > 1 || was) say(`${was ? 'No longer marked as watched' : to ? `Watched up to Season ${snOf(t, to[0])}, Episode ${to[1]}` : 'Nothing ticked'}`, () => { st.progress.set(k, old); if (was) { st.seen.set(asSaved(t), 1); if (stay) st.saved.keep(k); if (place0 !== undefined) setBefore(k, place0); } tell('Put back'); draw(); }); else draw(); },
    door: (n) => door(+n), retry() { for (const p of [...asked.keys()]) if (p.includes(`/${s.face || s.id}`)) asked.delete(p); draw(); }, reload: () => { if (setsAt < 2 || lost.has('orders')) setsAt = 0; lost.clear(); asked.clear(); if (full < 2) full = 0; draw(); loadAll(); },
    motion() { const off = st.get('tenner-motion') === '0'; st.put('tenner-motion', off ? null : '0'); if ((st.get('tenner-motion') === '0') === off) say(FULL); draw(); },
    pref(k) { const to = !P[k]; st.prefs.set(k, to); if (st.prefs.get()[k] !== to) say(FULL); else draw(); }, trailers() { st.prefs.set('trailers', P.trailers === 'youtube' ? 'here' : 'youtube'); draw(); },
    async alerts() { if (A.alerts.on) return; A.alerts.on = 1; const was = s.alerts; s.alerts = was === 'on' ? 'off' : 'on'; draw(); try { s.alerts = await (was === 'on' ? st.alerts.disable() : st.alerts.enable()); say(s.alerts === 'on' ? 'Alerts on' : 'Alerts off'); } catch { s.alerts = was; say('Alerts aren’t available right now. Try again later'); } finally { A.alerts.on = 0; } },
    less(k) { const l = lessOf(), on = l.includes(k), big = !on && st.obj('tenner-tonight').k === k, was = l.filter((x) => x !== k); if (!big) noted[on ? 'delete' : 'add'](k); if (big) pkKey = ''; setLess(on ? was : [...was, k]); if (big) say(`Noted. ${LESS[sortOf(T.get(k))] || 'Less like this'} from now on`, () => { setLess(lessOf().filter((x) => x !== k)); st.put('tenner-tonight', JSON.stringify({ ...st.obj('tenner-tonight'), day: today(), k })); pkKey = ''; tell('Put back'); draw(); }); else { const c = on && !calm() && $(`.tpc[data-k="p-${k}"] .tpn`, body)?.cloneNode(true); now(); const at = c && $(`.tpc[data-k="p-${k}"] .tpo`, body); if (at) { c.style.animation = 'none'; fadeOff(c, at); } $(`.tpc [data-a=less][data-v="${k}"]`, body)?.focus({ preventScroll: true }); } },
    moreAgain() { const n = lessOf().length; noted.clear(); pkKey = ''; setLess([]); say(`${many(n, 'title')} forgotten`); },
    nextEp(v) { const [k, a, b] = v.split('-'); st.progress.set(k, [+a, +b]); if (`${st.progress.get(k)}` !== `${[+a, +b]}`) { say(FULL); return; } finished(k, [+a, +b]); }, noPlan(id) { const m = plans(), was = m.get(id); m.set(id, { d: 0, at: 0, off: true }); setPlans(m); say('No more about that one', () => { const n = plans(); if (was) n.set(id, was); else n.delete(id); setPlans(n); tell('Put back'); draw(); }); },
    unhide() { const n = st.hidden.list(); n.forEach((x) => st.hidden.set(x, 0)); say(`${many(n.length, 'title')} showing again`); },
    export: () => transfer((t) => t.save()), import() { const f = document.createElement('input'); f.type = 'file'; f.hidden = true; f.className = 'pick-f'; document.querySelector('.pick-f')?.remove(); document.body.append(f); f.accept = '.json,.csv,application/json,text/csv'; f.onchange = () => f.files[0] && transfer((t) => t.file(f.files[0])); f.click(); },
    move: () => transfer((t) => t.move()),
    part: () => window.tnFrame.part(),
  };
  // backups, other apps' lists and moving to another device: fetched only when they're wanted
  let moving = null;
  const transfer = (f) => (moving ||= new Promise((yes, no) => { const e = document.createElement('script'); e.src = `transfer.js?v=${VER}`; e.onload = () => yes(window.tnTransfer(say)); e.onerror = no; document.head.append(e); })).then(f).catch(() => { moving = null; say('That didn’t load. Check your connection'); });
  const dayN = () => today().slice(5, 7) === '12' ? +today().slice(8) : 0;   // Christmas starts a minute before December does
  function door(n, quiet) {
    const K = `tenner-advent-${today().slice(0, 4)}`, o = st.obj(K), doors = o.doors || {};
    if (doors[n]) { if (!quiet) go(`?t=${doors[n].k}`); return; }
    if (n > dayN()) return;
    const used = new Set(Object.values(doors).map((x) => x.k)), l = [...T.values()].filter((t) => t.xm && t.img && t.s.length && !used.has(t.k) && !seen(t.k) && allowed(t)).sort((a, b) => b.pop - a.pop).slice(0, 40), t = l[Math.floor(Math.random() * l.length)];
    if (!t) return; st.put(K, JSON.stringify({ ...o, doors: { ...doors, [n]: { ...asSaved(t), on: t.s, why: 'xmas' } } })); if (!st.obj(K).doors?.[n]) { if (!quiet) say(FULL); return; }
    const p = new Image(); p.src = `${IMG}w342${t.img}`;
    Promise.race([p.decode().catch(() => {}), new Promise((y) => setTimeout(y, 700))]).then(() => { if (quiet) draw(); else { say(`Door ${n}: ${t.title}`); party($(`[data-k="d${n}"]`, body)); } });
  }
  function allDoors() { const d = Math.min(25, dayN()), o = st.obj(`tenner-advent-${today().slice(0, 4)}`).doors || {}; Array.from({ length: d }, (_, i) => i + 1).filter((n) => !o[n]).forEach((n, i) => setTimeout(() => door(n, true), calm() ? 0 : i * 110)); }
  function film(v) {
    if (!/^[\w-]{6,20}$/.test(v)) return; const d = document.createElement('dialog'); d.className = 'film'; d.setAttribute('aria-label', 'Trailer');
    d.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${v}?autoplay=1&rel=0&playsinline=1" title="Trailer" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe><button type="button" class="btn">Done</button>`;
    const shut = window.tnFrame.soft(d); d.addEventListener('click', (e) => { if (e.target.closest('.btn')) shut(); }); popup(d);
  }
  let hitOne = ['', 0], late1 = null; const follow1 = () => { const l = late1; late1 = null; if (l) { clearTimeout(l.t); l.does(); } };   // late1: a switch that's gliding, and what the page does once it has
  addEventListener('popstate', () => { clearTimeout(late1?.t); late1 = null; }, true);
  const slide = (e, d) => { const r = $('.row', e.closest('.shelf')); r.scrollBy({ left: d * r.clientWidth * .8, behavior: calm() ? 'auto' : 'smooth' }); };
  app.addEventListener('click', (e) => {
    if (late1 && !late1.g.contains(e.target)) follow1();
    if (e.detail > 1 && Date.now() - routed < 450) { e.preventDefault(); return; }
    { const x = e.target.closest('[data-a=save],[data-a=star],[target=_blank]'), id = x && (x.href || x.dataset.a + x.dataset.v), twice = id && id === hitOne[0] && Date.now() - hitOne[1] < 450; if (id) hitOne = [id, Date.now()]; if (twice) { e.preventDefault(); return; } }   // a second tap straight after the first isn't a change of mind
    if (Date.now() - dragged < 250 && e.target.closest('.dc,.hero,.bul')) { e.preventDefault(); return; }   // the end of a throw or a swipe, or the splash has just turned: not a tap on what's there now
    if (e.target.closest('.skip')) { e.preventDefault(); body.focus(); return; }
    const b = e.target.closest('[data-a]'); if (!b || b.disabled || (b.href && (e.metaKey || e.ctrlKey || e.shiftKey))) return;
    e.preventDefault(); navigator.vibrate?.(4); const g = b.closest('.seg'), does = () => A[b.dataset.a]?.(b.dataset.v, b); if (!g || calm() || (b.matches('[aria-pressed=true]') && !late1)) { does(); return; }
    // a switch glides first, and the page follows as it settles: redrawing both at once left the glide only two or three steps to be seen in. Flick through quickly and only the last is drawn
    clearTimeout(late1?.t); for (const x of g.children) if (x.matches('button')) x.setAttribute('aria-pressed', x === b); late1 = { g, does, t: setTimeout(follow1, 320) };
  });
  app.addEventListener('change', (e) => { const k = e.target.dataset?.s, v = e.target.value; if (!k) return; if (k === 'svc') { toChart(v); return; } if (k === 'kind') { A.kind(v); place(); return; } if (k === 'genre' && s.view === 'browse' && !s.q && !small.matches) { go(v ? `#browse/${slug(v)}` : '#browse'); $('.fb [data-s=genre]', body)?.focus({ preventScroll: true }); return; }   /* (before anything's changed, so Back finds the page as it was) */ if (k === 'quiet') st.prefs.set('quiet', v); else if (k === 'watched') { st.prefs.set('seenask', v === 'ask'); st.prefs.set('seenoff', v !== 'keep'); } else { s[k] = v; if (k === 'genre') { if (s.view === 'browse') { s.hall = false; plain(); } refilter(); place(); return; } s.max = STEP; if (/^(sort|min|rt|era|age|lang)$/.test(k)) { place(); soften(now); if (small.matches) toTop(); return; } } draw(); });
  const unspin = () => { if (s.spin) $('.strip', body)?.getAnimations().forEach((a) => { if (!a.animationName) a.cancel(); }); };   // Tonight's reel stops at once when what it's choosing from changes
  let typing = 0, hush = 0, noting = 0, timing = 0;
  app.addEventListener('input', (e) => {
    const k = e.target.dataset?.i, v = e.target.value;
    if (k === 'time') {   // the slider and its time keep up with your finger; the reel and the titles follow when it rests
      const t = mins(s.time = +v); e.target.setAttribute('aria-valuetext', t); e.target.style.setProperty('--v', `${(s.time - 20) / 1.8}%`); $('.time .big b', body).textContent = t; clearTimeout(timing); timing = setTimeout(() => { draw(); unspin(); }, 110);
    }
    if (k === 'q') {   // Browse's own box: what it finds goes on the page under it
      if (!s.q || !v) { s.genre = ''; s.hall = false; } if (s.q && !v) s.kind = ({ tv: 'tv', movie: 'movie' })[st.get('tenner-kind') || st.prefs.get().kind] || '';   // a search looks through everything (and a cleared one goes back to Browse, not to a genre's own page, which has no box)
      history.replaceState({ ...history.state, genre: s.genre, max: 0, y: 0 }, '', base() + (v ? `#q=${encodeURIComponent(cut80(v))}` : '#browse'));
      const turn = !v !== !s.q && s.view === 'browse', y = turn && body.scrollTop > 0 && e.target.getBoundingClientRect().top, then = turn && !calm() && flow('.page>:is(.band,.find),.fb', true);   // the banner shrinks for a search, and the box glides up with it
      s.q = v; s.max = STEP; clearTimeout(typing); typing = setTimeout(() => { typing = 0; draw(); }, 260); clearTimeout(hush); hush = setTimeout(() => { hush = 0; draw(); }, 700); if (turn) { now(); if (y !== false && e.target.isConnected) body.scrollTop += e.target.getBoundingClientRect().top - y; if (then) { then(); body.querySelectorAll('.page>:is(section:not(.band),.grid,.box,.none):not([inert])').forEach((x) => x.animate([{ opacity: 0 }, { opacity: 0, offset: .45 }, {}], { duration: 420 })); } } else draw();   // (part-way down, the box stays under your eyes)
    }
    if (k === 'note') { const m = e.target.nextElementSibling; if (m) m.textContent = roomIn(v); const t = T.get(e.target.dataset.v); clearTimeout(noting); noting = setTimeout(() => { noting = 0; if (t && st.account.token()) keepNote(t, v.trim()); }, 500); }
  });
  body.addEventListener('focusout', (e) => { if (s.menu && e.relatedTarget && e.target.closest('.rel') && !e.relatedTarget.closest('.rel')) { s.menu = ''; draw(); } });   // Tab past the end of the menu puts it away: it covers what's under it
  app.addEventListener('focusout', (e) => { if (e.target.dataset?.i === 'note') { if (!noting) { setTimeout(() => { body._h = ''; draw(); }); return; } clearTimeout(noting); noting = 0; const t = T.get(e.target.dataset.v), v = e.target.value.trim().slice(0, 280); if (t && st.account.token() && v !== (st.notes.get(t.k)?.[0] || '')) keepNote(t, v); } });
  addEventListener('pagehide', () => { if (noting) document.activeElement?.blur(); });   // the last words of a note, typed as you leave
  // pictures ease in as they arrive
  app.addEventListener('load', (e) => { if (e.target.nodeName === 'IMG') e.target.dataset.ok = ''; }, true);
  app.addEventListener('error', (e) => { const i = e.target; if (i.nodeName === 'IMG' && !i.closest('.ps') && !i.src.startsWith('data:')) { i.was = i.src; i.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA='; } }, true);
  // the pictures that didn't come, asked for again once there's a connection
  const mend = () => app.querySelectorAll('img').forEach((i) => { const u = i.was || (i.complete && !i.naturalWidth && i.src); if (u) { i.was = ''; i.src = u; } });
  // throwing the top card: it follows your finger, and goes once it's far or fast enough
  let drag = null, dragged = 0;
  app.addEventListener('pointerdown', (e) => { if (throwing && e.isPrimary && e.target.closest('.deck')) landNow(); const c = e.target.closest('.deck') && $('.dc.c0', body); if (c && !throwing && e.isPrimary && !e.button) drag = { c, x: e.clientX, t: e.timeStamp, d: 0 }; });
  addEventListener('pointermove', (e) => {
    if (!drag || !e.isPrimary) return; drag.d = e.clientX - drag.x; if (Math.abs(drag.d) < 6 && !drag.on) return;
    if (!drag.on) { drag.on = true; drag.c.style.transition = 'none'; try { drag.c.setPointerCapture(e.pointerId); } catch {} }
    const d = drag.d; drag.c.style.transform = drag.at = `translateX(${d}px) rotate(${d / 18}deg)`; drag.c.style.setProperty('--yes', Math.min(1, Math.max(0, d / 90))); drag.c.style.setProperty('--nope', Math.min(1, Math.max(0, -d / 90)));
  });
  const drop = (e) => {
    if (!e.isPrimary) return;   // another finger lifting isn't a throw
    const g = drag; drag = null; if (!g?.on) return; dragged = Date.now(); const v = g.d / Math.max(1, e.timeStamp - g.t);
    if (e.type === 'pointerup' && (Math.abs(g.d) > 90 || (Math.abs(v) > .5 && Math.abs(g.d) > 30))) toss(g.c.dataset.k, g.d > 0, g.at); else g.c.style.cssText = '';
  };
  // the Watchlist's rows, by their handles. Near the top or bottom edge the page scrolls to meet you
  const carry = () => {
    if (!lift?.id) return; const b = body.getBoundingClientRect(), up = b.top + 64 + 56 - lift.y, dn = lift.y - (b.bottom - 56), was = body.scrollTop;
    if ((up > 0 && lift.to > 0) || (dn > 0 && lift.to < lift.l.length - 1)) body.scrollTop += up > 0 ? -Math.min(14, up / 4) : Math.min(14, dn / 4);
    const d = Math.max(-lift.i * lift.h, Math.min((lift.l.length - 1 - lift.i) * lift.h, lift.y - lift.y0 + body.scrollTop - lift.s0)), to = lift.i + Math.round(d / lift.h);
    lift.r.style.transform = `translateY(${d}px)`; if (to !== lift.to) shift(to);
    lift.af = was !== body.scrollTop ? requestAnimationFrame(carry) : 0;
  };
  body.addEventListener('pointerdown', (e) => { const h = e.target.closest('.grip'); if (!h || !e.isPrimary || e.button) return; e.preventDefault(); hold(h.closest('.qr')); Object.assign(lift, { id: e.pointerId + 1, y: e.clientY, y0: e.clientY, s0: body.scrollTop }); try { h.setPointerCapture(e.pointerId); } catch {} });
  addEventListener('pointermove', (e) => { if (lift?.id !== e.pointerId + 1) return; lift.y = e.clientY; if (!lift.af) lift.af = requestAnimationFrame(carry); });
  const letDown = (back) => { cancelAnimationFrame(lift.af); lift.id = 0; if (back) shift(lift.i); setDown(); };
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (lift?.id === e.pointerId + 1) letDown(n === 'pointercancel'); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && lift?.id) letDown(true); });
  body.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.dataset?.i === 'q' && touch.matches && !e.isComposing) e.target.blur();   // the keyboard's Search: out of the way of what it found
    const h = e.target.closest('.grip'), d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!h) return;
    if (!d || lift?.id) return; e.preventDefault(); const r = h.closest('.qr'); hold(r); const to = lift.i + d; if (to < 0 || to >= lift.l.length) { settle(); return; }
    shift(to); setDown(); r.scrollIntoView({ block: 'nearest' });
  });
  // flick the Chart Bulletin to the next one, or back: the words follow the finger
  let fl = null; const flEnd = (e) => {
    const g = fl; if (!g || e.pointerId !== g.id) return; fl = null; if (!g.on) return; dragged = Date.now(); const x = g.li.style.transform; g.li.style.transform = g.li.style.opacity = '';
    if (e.type === 'pointerup' && Math.abs(g.d) > 36) flick(g.d < 0 ? 1 : -1); else if (!calm()) g.li.animate([{ transform: x || 'none' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
  };
  body.addEventListener('pointerdown', (e) => { if (fl?.on) return; const el = e.pointerType === 'touch' && e.isPrimary && e.target.closest('.bul'); fl = el ? { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0, li: $('.on', el) } : null; });
  body.addEventListener('pointermove', (e) => {
    const g = fl; if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.on) { if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return; if (Math.abs(dy) > Math.abs(dx)) { fl = null; return; } g.on = true; }
    g.d = dx; if (!calm()) { g.li.style.transform = `translateX(${dx * .6}px)`; g.li.style.opacity = Math.max(.25, 1 - Math.abs(dx) / 260); }
  });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, flEnd);
  // on a phone: swipe the splash to the next title
  let swipe = null, lastUp = 0;
  app.addEventListener('pointerdown', (e) => { if (swipe) return; swipe = e.pointerType === 'touch' && e.isPrimary && heroes.length > 1 && e.target.closest('.hero') ? { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0, l: [] } : null; });
  // the words go with your finger and the next title's picture comes up under them as you go. The picture itself stays put, so it never leaves an edge
  addEventListener('pointermove', (e) => {
    const g = swipe; if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.on) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return; if (Math.abs(dy) > Math.abs(dx)) { swipe = null; return; }
      g.on = 1; g.x += Math.sign(dx) * 8; want = null; [1, -1].forEach((i) => fetchPic(heroes[(hi + i + heroes.length) % heroes.length]));
    }
    g.d = e.clientX - g.x; g.l = [...g.l.slice(-4), [e.timeStamp, e.clientX]]; if (!calm() && s.view === 'home' && !g.af) g.af = requestAnimationFrame(() => { g.af = 0; if (swipe === g) follow(g); });
  });
  const far1 = (d) => Math.min(1, Math.abs(d) / (body.clientWidth * .7));
  function follow(g) {
    const tx = $('.home .hero .tx:not(.bye)', body), art = $('.home .hero .art', body); if (!tx || !art) return;
    const t = heroes[(hi + (g.d < 0 ? 1 : -1) + heroes.length) % heroes.length], p = far1(g.d); tx.getAnimations().forEach((a) => a.finish());
    tx.style.transform = `translateX(${g.d}px)`; tx.style.opacity = Math.max(0, 1 - p * 1.3);
    let n = $('[data-k=next]', art); if (n && n._k !== t.k) { n.remove(); n = null; }
    if (!n && fetchPic(t).ok === 1) { n = document.createElement('div'); n.className = 'bg next'; n.dataset.k = 'next'; n._k = t.k; n.style.backgroundImage = `url(${bigPic(t)})`; $('.shade', art).before(n); }
    if (n) n.style.opacity = p * .85;
  }
  addEventListener('pointerup', (e) => letGo(e)); addEventListener('pointercancel', (e) => letGo(e, true));
  function letGo(e, off) {
    const g = swipe; if (!g || e.pointerId !== g.id) return; swipe = null; if (!g.on) return; cancelAnimationFrame(g.af); dragged = Date.now(); arm();
    const [t0, x0] = g.l[0] || [e.timeStamp, e.clientX], v = (e.clientX - x0) / Math.max(1, e.timeStamp - t0), way = g.d < 0 ? 1 : -1, i = (hi + way + heroes.length) % heroes.length;
    const go = !off && Math.abs(g.d) > 16 && (Math.abs(v) > .35 ? v * g.d > 0 : Math.abs(g.d) > 60), tx = $('.home .hero .tx:not(.bye)', body), n = $('.home .hero .art [data-k=next]', body);
    if (calm() || !tx) { if (go) show(i); return; }
    if (go && n && n._k === heroes[i].k) {   // on to the next: its picture carries on from as far as it had come, and its words arrive from the side they were on their way from
      const p = +n.style.opacity || 0; g.d = way * -1 * Math.max(1, Math.abs(g.d)); s.hero = i; now(); warm();
      const hero = $('.home .hero', body), bg = [...hero.querySelectorAll('.art .bg')].at(-1), to = $('.tx:not(.bye)', hero);
      bg?.getAnimations().forEach((a) => a.cancel()); bg?.animate([{ opacity: p }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
      if (to && to !== tx) { to.getAnimations().forEach((a) => a.cancel()); to.animate([{ opacity: 0, transform: `translateX(${way * 56}px)` }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
      return;
    }
    const from = { transform: tx.style.transform || 'none', opacity: tx.style.opacity || 1 }; tx.style.transform = tx.style.opacity = ''; tx.animate([from, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
    if (n) n.animate([{ opacity: n.style.opacity }, { opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' }).finished.then(() => n.remove(), () => n.remove());
    if (go) show(i);   // its picture isn't here yet
  }
  // the header is clear over a big picture, whose words fade line by line as they reach it (--cut), and shaded only over what's below them
  const barH = () => { const fb = small.matches && s.view === 'browse' && $('.fb', body); return fb ? $('.hd', body).offsetHeight + fb.offsetHeight - 28 : small.matches ? $('.mob', topEl)?.offsetHeight || 52 : topEl.offsetHeight; };   // (a phone's services go with the page: only the bar stays, and Browse's heading and buttons)
  function clear(y = body.scrollTop) {
    const tx = topEl.classList.contains('over') && $('.hero .tx', body), cut = tx ? y + barH() - tx.offsetTop : 0;
    app.classList.toggle('down', tx ? cut > tx.offsetHeight : y > 24);
    if (tx) for (const [el, at] of [...tx.children].map((c) => [c, Math.min(Math.round(cut - c.offsetTop), c.offsetHeight)])) if (at > -28 && y > 24) el.style.setProperty('--cut', `${at}px`); else if (el.style.length) el.style.removeProperty('--cut');
  }
  for (const n of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(n, () => { goal = 0; rowsGoal = null; }, { capture: true, passive: true });
  body.addEventListener('scroll', () => { clearTimeout(kept); kept = setTimeout(place, 250); scrolledAt = performance.now(); const at = headsY(), top = body.scrollTop, y = Math.max(0, Math.min(top, body.scrollHeight - body.clientHeight)), up = Math.min(y, 68); clear(y); tuckAt ? tuckAt(at, top) : headsAt(at);   /* (all the measuring first) */ if (up !== lastUp) { lastUp = up; topEl.style.setProperty('--up', `${-up}px`); topEl.style.setProperty('--seen', Math.min(1, Math.max(0, (40 - up) / 28))); app.classList.toggle('fold', up > 40); } }, { passive: true });
  // the services on phones are either there or gone: a page that comes to rest part-way through their fade goes on to one or the other
  let fingers = 0, cameFrom = 0, wentUp = false, restAt = 0;
  const eitherWay = () => {
    clearTimeout(restAt); const y = body.scrollTop; if (!small.matches || fingers || y <= 0 || y >= 48 || goal || lift || document.querySelector('dialog[open]') || document.activeElement?.matches('input,textarea') || !$('.tool', topEl)?.offsetHeight) return;
    body.scrollTo({ top: !wentUp && y > 20 && body.scrollHeight - body.clientHeight > 48 ? 48 : 0, behavior: calm() ? 'auto' : 'smooth' });
  };
  body.addEventListener('scroll', () => { const y = body.scrollTop; if (y !== cameFrom) wentUp = y < cameFrom; cameFrom = y; clearTimeout(restAt); if (y > 0 && y < 48) restAt = setTimeout(eitherWay, 140); }, { passive: true });
  for (const n of ['touchstart', 'touchend', 'touchcancel']) addEventListener(n, (e) => { fingers = e.touches.length; clearTimeout(restAt); if (!fingers) restAt = setTimeout(eitherWay, 140); }, { capture: true, passive: true });
  body.addEventListener('scroll', (e) => { if (e.target !== body && e.target.matches('.row')) slid.add(e.target); }, { capture: true, passive: true });
  let touched = false; addEventListener('pointerdown', (e) => { touched = e.pointerType !== 'mouse'; if (s.fan && !e.target.closest?.('.svcs')) { s.fan = false; draw(); } }, true);   // a tap anywhere else folds the logos away
  topEl.addEventListener('beforetoggle', (e) => { if (e.target.id !== 'svm' || e.newState !== 'open') return; const b = $('.svb', topEl).getBoundingClientRect(); topEl.style.setProperty('--mx', `${b.left}px`); topEl.style.setProperty('--my', `${b.bottom + (small.matches ? 2 : 8)}px`); }, true);
  let across = innerWidth; addEventListener('resize', () => { if (innerWidth !== across) { across = innerWidth; const m = svmOpen(topEl); if (m) m.hidePopover(); } });   // (its button has moved)
  let shutBy = 0; document.addEventListener('pointerdown', (e) => { const m = svmOpen(topEl); shutBy = 0; if (m && !m.contains(e.target) && !e.target.closest('.svb')) { m.hidePopover(); if (e.pointerType === 'touch') shutBy = e.timeStamp; } }, true);
  addEventListener('click', (e) => { if (shutBy && e.detail && e.timeStamp - shutBy < 900) { e.preventDefault(); e.stopPropagation(); } shutBy = 0; }, true);   // a tap beside it only shuts it   // (iPhones before iOS 18.3 leave it open)
  for (const n of ['wheel', 'touchmove']) body.addEventListener(n, () => { const m = svmOpen(topEl); if (m) m.hidePopover(); }, { passive: true });
  topEl.addEventListener('wheel', (e) => { if (!small.matches && !e.ctrlKey && !e.shiftKey && !e.target.closest('.svm')) body.scrollTop += e.deltaY; }, { passive: true });   // the page moves with the pointer over the bar too
  // the keyboard's way to the row that scrolls away on phones: it's there to be tabbed to, and the page goes back up to it. (Never a finger's: that would move the header out from under its own tap)
  topEl.addEventListener('focusin', (e) => { if (!small.matches || !e.target.matches(':focus-visible')) return; app.classList.remove('fold'); if (e.target.closest('.tool')) body.scrollTop = 0; });
  topEl.addEventListener('focusout', (e) => { if (!topEl.contains(e.relatedTarget)) app.classList.toggle('fold', lastUp > 40); });
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  app.addEventListener('dragstart', (e) => { if (e.target.closest('.dc')) e.preventDefault(); });
  app.append(peekEl); app.addEventListener('pointermove', peekMove, { passive: true }); app.addEventListener('scroll', (e) => { if (!peekEl.contains(e.target)) peekHide(); }, { capture: true, passive: true });
  app.addEventListener('pointerdown', (e) => { if (!e.target.closest('.peek')) peekHide(); }); document.documentElement.addEventListener('pointerleave', peekHide); addEventListener('keydown', (e) => { const on = peekAt; peekHide(); if (on && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); } }); addEventListener('resize', peekHide);
  app.addEventListener('pointerover', (e) => { const f = e.target.closest('.shelf'), w = f?.querySelector('.row'); if (w) f.querySelector('.arr')?.classList.toggle('fits', w.scrollWidth <= w.clientWidth + 1);   // (a row that's all on show needs no arrows)
    const r = e.target.closest('.ten-l button'); if (r) backdrop(T.get(r.dataset.v)); if (e.pointerType === 'mouse') held = !!e.target.closest('.hero .tx, .dots'); });
  document.documentElement.addEventListener('pointerleave', () => { held = false; });
  addEventListener('keydown', (e) => {
    const typed = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (e.key === 'Escape') { if (s.menu) { s.menu = ''; toMenu(); draw(); } else if (!typed && !$('dialog[open]') && !openOne() && s.view === 'title') back(); return; }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (s.menu && step && e.target.closest?.('.rel')) { e.preventDefault(); const l = [...body.querySelectorAll('.menu button')], i = l.indexOf(e.target); l.at(i < 0 && step < 0 ? -1 : (i + step) % l.length)?.focus(); return; }
    const sv = e.target.closest?.('#svm button'); if (!sv && step && svmOpen(topEl)) { e.preventDefault(); [...$('#svm').querySelectorAll('.svn:is(button),.svw')].at(step > 0 ? 0 : -1).focus(); return; } if (sv && step) { e.preventDefault(); const c = ['svo', 'svw'].find((x) => sv.classList.contains(x)) || 'svw', l = [...$('#svm').children], r = l[(l.findIndex((x) => x.contains(sv)) + step + l.length) % l.length]; (r.matches('button') ? r : r.querySelector(`.${c}:not(:disabled)`) || r.querySelector('.svw')).focus(); return; }
    const rung = e.target.closest?.('.ten-l button'); if (rung && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); const n = rung[e.key === 'ArrowUp' ? 'previousElementSibling' : 'nextElementSibling']; if (n?.matches('button')) { n.focus(); A.pickOut(n.dataset.v); } return; }
    if (!typed && !$('dialog[open]') && !openOne() && s.view === 'tonight' && s.mode === 'deck' && (e.target === document.body || e.target === body || e.target.closest?.('.ton')) && !e.repeat && !e.metaKey && !e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { const t = deckOf()[0]; if (t) { e.preventDefault(); toss(t.k, e.key === 'ArrowRight'); } return; }
  });
  ['tn:saved', 'tn:mine', 'tn:prefs', 'tn:marks', 'tn:swiped', 'tn:account', 'tn:late'].forEach((n) => addEventListener(n, () => { if (!own) draw(); }));   // (own: the services, chosen here, are drawn by soon())

  addEventListener('tn:account', wanted); wanted(); addEventListener('tn:outed', () => say('You’ve been signed out on this device. Sign in to carry on'));   // from another of yours, or with a new password
  heed(); addEventListener('tn:account', () => setTimeout(heed, 500));   // signing out turns this device's alerts off
  document.addEventListener('visibilitychange', () => { if (!document.hidden) heed(); });   // and so can another window, or the browser's own settings
  // a new hour's charts, picked up when you come back to the window
  const since = (t) => Math.abs(Date.now() - t);   // (either way: a clock that ran fast and then put itself right mustn't stop the updates)
  document.addEventListener('visibilitychange', () => { if (!document.hidden && since(loadedAt) > 12e5) loadAll(); });
  const APART = ['collections', 'all', 'orders'], missed = () => [...lost].some((n) => !APART.includes(n)) || (made && Date.now() - made > 72e5 && since(loadedAt) > 3e5);   // (those three are asked for by the pages that use them)
  addEventListener('online', () => { for (const [p, e] of asked) if (e.d === null && !e.gone) asked.delete(p); for (const [k, p] of pics) if (p.ok < 0) pics.delete(k); mend(); draw(); if (missed() || Date.now() - made > 36e5 || since(loadedAt) > 12e5) loadAll(); st.account.sync(); });
  // something missing, or charts that are late: only that is asked for again, not every file
  let checkedAt = 0; const recheck = async () => {
    checkedAt = Date.now(); const l = [...lost].filter((n) => !APART.includes(n)), t = {};
    if (l.length) { await Promise.all(l.map((n) => load(n))); if (Object.keys(inbox).length) { sure(build); sure(readPicks); draw(); } return; }
    await load('trending', t); if (Date.parse(t.trending?.generatedAt) > made) loadAll();
  };
  setTimeout(() => { if (made && Date.now() - made > 72e5) recheck(); }, 1e4);   // (a slow connection was given the last visit's charts: today's have usually come by now)
  setInterval(() => { if (document.hidden) return; if (since(loadedAt) > 36e5) loadAll(); else if (missed() && since(checkedAt) > (lost.size ? 3e4 : 3e5)) recheck(); }, 6e4);

  // a link shared to the installed app (from IMDb, TMDB or Tenner itself) opens that title
  async function shared() {
    const p = new URLSearchParams(location.search), text = [p.get('url'), p.get('text'), p.get('title')].filter(Boolean).join(' '); if (!text || p.get('t')) return;
    history.replaceState(null, '', base()); const was = routed;
    const own = text.match(/tenner\.stream\S*(?:[?&]t=|\/t\/)([mt]\d{1,9})/), tm = text.match(/themoviedb\.org\/(movie|tv)\/(\d{1,9})/), tt = text.match(/imdb\.com\/(?:[a-z]{2}\/)?title\/(tt\d{1,10})/);
    let k = own ? own[1] : tm ? tm[1][0] + tm[2] : ''; if (!k && tt) k = (await fetch(`${API}/find/${tt[1]}`).then((r) => r.ok ? r.json() : null).catch(() => null))?.k || '';
    if (routed !== was) return;   // (you've gone somewhere else since)
    if (k) go(`?t=${k}`); else { const q = cut80(String(p.get('title') || p.get('text') || '').replace(/https?:\/\/\S+/g, '').trim()); if (q) go(`#q=${encodeURIComponent(q)}`); else say('Tenner couldn’t find that title'); }
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  setInterval(() => { if (built && built !== today()) { if (s.cal === built) s.cal = ''; sure(build); draw(); } }, 1e4);   // midnight: what arrives today has arrived
  let xmas = XMAS();   // a page left open puts Christmas away (or up) by itself. Anyone on its page goes Home
  setInterval(() => { if (xmas === XMAS()) return; xmas = !xmas; if (s.view === 'christmas' && !xmas) { history.replaceState(history.state, '', base()); route(); toTop(); } draw(); }, 1e4);
  setInterval(() => { if (document.hidden) return; if (s.view === 'christmas' || s.view === 'new' || (s.view === 'tonight' && ((s.pick && !s.spin) || s.mode === 'bill'))) draw(); const e = $('[data-k=ago]', body); if (e) e.textContent = ago(made); }, 2e4);   // the countdowns, Tonight's "finish at", and how long ago the charts were updated
  addEventListener('pageshow', (e) => { if (!e.persisted) return; wanted(); if (locked !== (st.get('tenner-lock') === '1')) { locked = !locked; pics.clear(); } draw(); });   // back here from a page of its own
  // what the search panel (search.js) looks through: every title here, whatever services and filters are on
  window.tnFind.source = {
    size: () => T.size, titles: () => T.values(), get: (k) => T.get(k), ok: allowed, start() { loadSets(); }, again: () => A.reload(), more: loadFull, ready: () => settledData, busy: () => full === 1,
    take: (d) => { got('/search', tidy(d)); return d.results.map((x) => T.get(x?.k)).filter(Boolean); },
    sets: () => [...setOf.values()].map((c) => ({ id: c.id, in: c.in, of: c.of, k: c.k, name: c.name, get pic() { return setPic(c); }, get n() { return full > 1 ? c.k.filter((k) => T.get(k)?.s.length && allowed(T.get(k)) && (!mine.length || T.get(k).s.some((x) => mine.includes(x)))).length : locked || P.no18 ? 0 : c.k.length; } })),   // (one with nothing you'd be shown stays off)
    tabs: () => [['hot', 'Trending', [...Array(10).keys()].flatMap((i) => ['tv', 'movie'].map((w) => T.get(ch.all?.[w]?.[i]?.k)))], ['new', 'Just Landed', fresh.filter((x) => x.date <= today()).sort((a, b) => a.date < b.date ? 1 : -1).map((x) => T.get(x.k))], ['gone', 'Leaving Soon', leaving.map((x) => T.get(x.k))]],
    all(q, kind) { s.kind = W[kind] ? kind : ''; go(`#q=${encodeURIComponent(cut80(q))}`); if (choices().some((x, i) => x !== PLAIN[i])) { setPicked(PLAIN); place(); draw(); } },   // (all of what the search found: a filter or an order picked on Browse earlier would hide some)
  };
  route(); asLeft(); s.whole = history.state?.whole || ''; rowsGoal = history.state?.rows; if (s.view === 'home' && !goal && !document.referrer.startsWith(location.origin)) draw(); else now(); arm();   // (Home's shape is up already: its first drawing waits a moment, so a slower computer isn't held up twice over)
  if (history.state?.over) history.back();
  shared(); loadAll();
})();
