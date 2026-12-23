const S = [['netflix', 'Netflix'], ['disney', 'Disney+'], ['prime', 'Prime Video'], ['hbomax', 'HBO Max'], ['paramount', 'Paramount+'], ['appletv', 'Apple TV'], ['free', 'Free to Watch']];
const nameOf = (k) => S.find((s) => s[0] === k)[1], BY = {}; T.forEach((t) => { BY[t.id] = t; });
const TODAY = '2026-12-23', DAY = 864e5, when = (d) => Date.parse(d + 'T00:00:00Z');
const nice = (m) => { const h = Math.floor(m / 60), r = m % 60; return (h ? h + ' hr' : '') + (h && r ? ' ' : '') + (r ? r + ' min' : ''); };
const join = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const dayName = (d) => { const n = Math.round((when(d) - when(TODAY)) / DAY); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : new Date(when(d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }); };
const mix = (a, b) => { const r = []; for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i]) r.push(a[i]); if (b[i]) r.push(b[i]); } return r; };
const STILL = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const Z = 1.012, spot = (i) => (i * Z + (Z - 1) / 2) / (8 * Z - 1) * 100;   // each poster a hair larger than its slot, so its neighbour never shows at the edge
const NAV = ['Home', 'New', 'Top 10', 'Tonight', 'Browse', 'Watchlist'];
class Component extends DCLogic {
  state = { view: 'Home', back: null, svc: [], kind: '', genre: '', hero: 0, id: null, menu: false, saved: { t95480: 1, m27205: 1, t63770: 1, m693134: 1 }, seen: { m238: 1 }, loved: {}, hid: {}, eps: { t95480: 3 }, memo: {}, rem: {}, time: 120, who: 'Just Me', mode: 'By Time', skip: {}, q: '', min: '0', sort: 'pop', as: 'Posters', wl: 'To Watch', theme: 'Dark', toast: '', opt: { move: true, tr: true, spoil: true } };
  bodyRef = (el) => { this.bd = el; };
  componentDidMount() {
    this.arm(); addEventListener('keydown', this.onKey);
    // once the page has settled: the splashes you're likely to see next, so a change never waits for its picture
    this.warm = setTimeout(() => { if (navigator.connection && navigator.connection.saveData) return; [...(this.hs || []), ...S.map(([k]) => FEAT.find((id) => BY[id] && BY[id].s.includes(k) && BACK[id]))].forEach((id) => id && this.pic(id)); }, 1500);
  }
  pics = {};
  pic(id) { if (!this.pics[id]) { const p = this.pics[id] = { ok: 0 }, im = new Image(); im.src = BACK[id]; p.wait = im.decode().then(() => { p.ok = 1; }, () => { p.ok = -1; }); } return this.pics[id]; }
  arm() { clearInterval(this.iv); this.iv = setInterval(() => this.turn(), 7000); }
  turn() {
    const s = this.state; if (s.view !== 'Home' || s.still || !s.opt.move || this.held || document.hidden || STILL() || !this.nh || (this.bd && this.bd.scrollTop > 300)) return;
    for (let i = 1; i < this.nh; i++) { const n = (this.hi + i) % this.nh, p = this.pic(this.hs[n]); if (p.ok === 1) return this.setState({ hero: n }); if (!p.ok) return; }   // not here yet: try again next time; missing: pass over it
  }
  show(i) { this.arm(); const n = this.want = this.hs[i]; Promise.race([this.pic(n).wait, new Promise((r) => setTimeout(r, 500))]).then(() => { if (this.want === n && this.hs[i] === n) this.setState({ hero: i }); }); }
  onKey = (e) => {
    const s = this.state, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (e.key === 'Escape') { if (s.menu) this.setState({ menu: false }); else if (!typing && s.back) this.goBack(); return; }
    if ((e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { const f = document.querySelector('.side .find input'); if (f && f.offsetWidth) { e.preventDefault(); f.focus(); f.select(); } }
  };
  componentWillUnmount() { clearTimeout(this.tt); clearTimeout(this.warm); clearInterval(this.iv); removeEventListener('keydown', this.onKey); }
  say(toast) { clearTimeout(this.tt); this.setState({ toast, bye: false }); this.tt = setTimeout(() => { this.setState({ bye: true }); this.tt = setTimeout(() => this.setState({ toast: '', bye: false }), 240); }, 2400); }
  top(y) { const b = this.bd; requestAnimationFrame(() => { if (b) b.scrollTop = y || 0; }); }
  go(view, more) { this.hp = null; this.arm(); this.setState({ view, back: null, menu: false, q: '', ...more }); this.top(); }
  flip(key, id, yes, no) { const on = !this.state[key][id]; this.setState({ [key]: { ...this.state[key], [id]: on }, menu: false }); this.say(on ? yes : no); }
  openT(id) { const s = this.state; this.hp = null; this.setState({ id, view: 'Title', menu: false, back: { view: s.view, id: s.id, y: this.bd ? this.bd.scrollTop : 0, back: s.back } }); this.top(); }
  goBack() { const b = this.state.back; this.hp = null; this.arm(); if (!b) return this.go('Home'); this.setState({ view: b.view, id: b.id, back: b.back, menu: false }); this.top(b.y); }
  tile(t, n) {
    const s = this.state, on = (s.svc.length ? t.s.filter((k) => s.svc.includes(k)) : t.s), best = on[0] || t.s[0], fut = t.d && t.d > TODAY, ep = s.eps[t.id] || 0, g = t.g[0] || t.k;
    return { ...t, no: n || '', ranked: !!n, sh: SHEET[t.p[0]], bp: `${spot(t.p[1])}% ${spot(t.p[2])}%`, bg: t.b ? BACK[t.id] : '', ic: ICON[best || 'free'], sub: fut ? dayName(t.d) : g, long: [t.k, g, t.y].filter((x, i, a) => a.indexOf(x) === i).join(', '),
      row: n ? [g, t.y].join(', ') : [t.k, g, t.y].join(', '), stars: t.r ? '★ ' + t.r.toFixed(1) : '', open: () => this.openT(t.id), fut, notFut: !fut,
      watchL: best === 'free' ? 'Watch Free' : best ? 'Watch on ' + nameOf(best) : 'Where to Watch', watch: () => this.say(best === 'free' ? 'Opens the free player' : 'Opens ' + nameOf(best)),
      saved: !!s.saved[t.id], unsaved: !s.saved[t.id], saveL: s.saved[t.id] ? 'In Watchlist' : 'Add to Watchlist', save: () => this.flip('saved', t.id, 'Added to Watchlist', 'Removed from Watchlist'),
      remL: s.rem[t.id] ? 'Reminder Set' : 'Remind Me', remind: () => this.flip('rem', t.id, `We’ll remind you: ${t.d ? dayName(t.d) : ''}`, 'Reminder removed'),
      prog: s.seen[t.id] ? 'Watched' : ep ? `${ep} watched` : g, len: t.k === 'Film' ? (t.rt ? nice(t.rt) : '') : t.sz.length ? t.sz.length + (t.sz.length > 1 ? ' seasons' : ' season') : '' };
  }
  renderVals() {
    const s = this.state, set = (o) => this.setState(o), tl = (t) => this.tile(t);
    const okSvc = (t) => !s.svc.length || t.s.some((k) => s.svc.includes(k));
    const ok = (t) => t && !s.hid[t.id] && okSvc(t) && (!s.kind || t.k === s.kind) && (!s.genre || t.g.includes(s.genre)) && !(s.opt.adult && t.c === '18');
    const chart = (k, kind) => CH[k][kind].map((id) => BY[id]).filter(ok), ranked = (l) => l.map((t, i) => this.tile(t, i + 1));
    const kinds = s.kind ? [s.kind] : ['Show', 'Film'], picks = S.filter((x) => s.svc.includes(x[0])), names = picks.length ? join(picks.map((x) => x[1])) : '';
    const out = T.filter((t) => ok(t) && !(t.d && t.d > TODAY)), soon = T.filter((t) => ok(t) && t.d > TODAY).sort((a, b) => a.d < b.d ? -1 : 1), fresh = T.filter((t) => ok(t) && t.d && t.d <= TODAY).sort((a, b) => a.d > b.d ? -1 : 1);
    const score = (t) => { let b = 99; for (const k of (s.svc.length ? s.svc : ['all', ...S.map((x) => x[0])])) { const i = CH[k][t.k].indexOf(t.id); if (i >= 0) b = Math.min(b, i + (k === 'all' || s.svc.length ? 0 : 10)); } return b; };
    const pop = out.slice().sort((a, b) => score(a) - score(b));
    const inPop = new Set(pop.map((t) => t.id)), heroes = [...new Set([...FEAT.filter((id) => inPop.has(id)), ...pop.map((t) => t.id)])].map((id) => BY[id]).filter((t) => t.b && t.o).slice(0, 8), hi = Math.min(s.hero, Math.max(0, heroes.length - 1)), h = heroes[hi]; this.nh = heroes.length; this.hs = heroes.map((t) => t.id); this.hi = hi;
    if (h && this.hc !== h.id) { this.hp = this.hc; this.hc = h.id; }
    const layers = h ? [this.hp, h.id].filter((x, i, a) => x && a.indexOf(x) === i && heroes.some((t) => t.id === x)).map((id) => ({ key: id, src: BACK[id] })) : [];
    const lgo = h && LG[h.id], K = .8;
    const heroOn = (t) => { const ks = s.svc.length ? s.svc : ['all', ...S.map((x) => x[0])]; for (const k of ks) { const i = CH[k][t.k].indexOf(t.id); if (i >= 0) return `No. ${i + 1} ${t.k} ${k === 'all' ? 'in the UK' : 'on ' + nameOf(k)}`; } return s.svc.length ? 'Trending on ' + nameOf(t.s.find((k) => s.svc.includes(k))) : 'Trending in the UK'; };
    const fit = (t) => t.rt && t.rt <= s.time && (s.who === 'Just Me' || (s.who === 'Two of Us' ? t.r >= 7.5 : ['U', 'PG'].includes(t.c)));
    const like = new Set(T.filter((t) => s.saved[t.id] || s.loved[t.id]).flatMap((t) => t.g.slice(0, 1)));
    const forYou = pop.filter((t) => like.has(t.g[0]) && !s.saved[t.id] && !s.seen[t.id]);
    const see = (view, more) => () => this.go(view, more);
    const mk = (name, items, all, ic) => ({ name, items, all, ic: ic || '', hasIc: !!ic, hasAll: !!all, l: (e) => this.slide(e, -1), r: (e) => this.slide(e, 1) });
    const chartsFor = (k) => kinds.map((kd) => mk(`Top ${kd}s${k === 'all' ? '' : ' on ' + nameOf(k)}`, ranked(chart(k, kd)), see('Top 10'), k === 'all' ? '' : ICON[k]));
    const shelves = [...(s.svc.length ? s.svc.slice().sort((a, b) => S.findIndex((x) => x[0] === a) - S.findIndex((x) => x[0] === b)).flatMap(chartsFor) : chartsFor('all')),
      mk('New This Week', fresh.slice(0, 14).map(tl), see('New')), mk(`Under ${nice(s.time)}`, pop.filter(fit).slice(0, 14).map(tl), see('Tonight', { mode: 'By Time' })), mk('For You', forYou.slice(0, 14).map(tl)), mk('Coming Soon', soon.slice(0, 14).map(tl), see('New'))].filter((x) => x.items.length);
    const cols = (s.svc.length ? picks : S).flatMap(([k]) => (s.svc.length === 1 || s.kind ? kinds : ['Show', 'Film']).map((kd) => ({ name: `${kd}s on ${nameOf(k)}`, ic: ICON[k], rows: ranked(chart(k, kd)) }))).filter((c) => c.rows.length);
    const grp = (name, l) => ({ name, items: l.map(tl) });
    const groups = [grp('Just Added', fresh), grp('This Week', soon.filter((t) => t.d <= '2026-12-27')), grp('Next Week', soon.filter((t) => t.d > '2026-12-27' && t.d <= '2027-01-03')), grp('Later in January', soon.filter((t) => t.d > '2027-01-03'))].filter((g) => g.items.length);
    const q = s.q.trim().toLowerCase();
    let br = (q ? [...pop, ...soon] : pop).filter((t) => t.r >= +s.min && (!q || t.n.toLowerCase().includes(q) || t.g.join(' ').toLowerCase().includes(q)));
    if (s.sort === 'top') br = br.slice().sort((a, b) => b.r - a.r); if (s.sort === 'new') br = br.slice().sort((a, b) => b.y - a.y); if (s.sort === 'az') br = br.slice().sort((a, b) => a.n < b.n ? -1 : 1);
    const wlAll = T.filter((t) => s.wl === 'Watched' ? s.seen[t.id] : s.saved[t.id] && !s.seen[t.id]), wl = wlAll.filter(ok);
    const deck = pop.filter((t) => !s.saved[t.id] && !s.seen[t.id] && !s.skip[t.id] && t.o);
    const c = s.view === 'Title' ? BY[s.id] : null, seg = (arr, key) => arr.map((name) => ({ name, on: s[key] === name, go: () => set({ [key]: name }) }));
    const sw = (key, name) => ({ name, on: !!s.opt[key], go: () => set({ opt: { ...s.opt, [key]: !s.opt[key] } }) });
    const base = s.view === 'Title' ? (() => { let b = s.back; while (b && b.view === 'Title') b = b.back; return b ? b.view : 'Home'; })() : s.view;
    const nav = NAV.map((name) => ({ name, cur: base === name ? 'page' : 'false', go: () => this.go(name, { q: '' }), n: name === 'Watchlist' ? String(T.filter((t) => s.saved[t.id] && !s.seen[t.id]).length) : '', ...Object.fromEntries(NAV.map((x) => ['i' + x.replace(' ', ''), x === name])) }));
    const light = s.theme === 'Light' || (s.theme === 'Auto' && typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: light)').matches);
    const pick = (k) => { const n = s.svc.includes(k) ? s.svc.filter((x) => x !== k) : [...s.svc, k]; set({ svc: n.length === S.length ? [] : n, hero: 0 }); this.arm(); this.top(); };
    const v = (name) => s.view === name, on = names ? ' on ' + names : '';
    return { theme: light ? 'light' : 'dark', bodyRef: this.bodyRef, 
      nav, tabs: nav.filter((x) => x.name !== 'Tonight'), goHome: see('Home'), goSet: see('Settings'), setCur: v('Settings') ? 'page' : 'false',
      q: s.q, setQ: (e) => { set({ q: e.target.value, view: 'Browse', back: null }); this.top(); }, goFind: see('Browse'),
      svcs: S.map(([k, name]) => ({ name, ic: ICON[k], on: s.svc.includes(k), pick: () => pick(k) })), mine: S.map(([k, name]) => ({ name, ic: ICON[k], on: !s.svc.length || s.svc.includes(k), pick: () => { if (s.svc.length) return pick(k); set({ svc: S.map((x) => x[0]).filter((x) => x !== k), hero: 0 }); } })), svcCls: s.svc.length ? 'svcs some' : 'svcs', isAll: !s.svc.length, allSvc: () => { set({ svc: [], hero: 0 }); this.arm(); this.top(); },
      kinds: [['', 'All'], ['Show', 'Shows'], ['Film', 'Films']].map(([k, name]) => ({ name, on: s.kind === k, go: () => { set({ kind: k, hero: 0 }); this.arm(); this.top(); } })), genre: s.genre, setGenre: (e) => set({ genre: e.target.value, hero: 0 }),
      canBack: !!s.back, back: () => this.goBack(), vTool: !v('Settings'),
      vHome: v('Home') && out.length > 0, hero: h ? [{ ...tl(h), onl: heroOn(h), layers, hasLg: !!lgo, noLg: !lgo, lgs: lgo ? `width: ${lgo[2] * K}px; height: ${lgo[3] * K}px; background-image: url(${LGS[0]}); background-size: ${2000 * K}px ${LGS[1] * 200 * K}px; background-position: ${-lgo[0] * 500 * K}px ${-(lgo[1] * 200 + 200 - lgo[3]) * K}px` : '' }] : [], dots: heroes.map((t, i) => ({ l: t.n, on: i === hi, go: () => this.show(i) })), glowCls: v('Home') && h ? 'glows on' : 'glows', glow: layers, appCls: s.opt.move ? 'app' : 'app still', toastCls: s.bye ? 'toast bye' : 'toast', topCls: v('Home') && h ? 'top over' : 'top', shelves, hold: () => { this.held = true; }, free: () => { this.held = false; }, paused: !!s.still || !s.opt.move, playing: !s.still && s.opt.move, pauseL: s.still || !s.opt.move ? 'Play' : 'Pause', pause: () => set(s.still || !s.opt.move ? { still: false, opt: { ...s.opt, move: true } } : { still: true }),
      vNone: ['Home', 'New', 'Top 10', 'Tonight'].includes(s.view) && !out.length, clear: () => set({ svc: [], kind: '', genre: '', q: '', min: '0' }),
      vNew: v('New') && out.length > 0, groups, vTop: v('Top 10') && out.length > 0, cols, onLine: names ? 'Showing ' + names : 'Showing all services',
      vTon: v('Tonight') && out.length > 0, modes: seg(['By Time', 'Discover'], 'mode'), byTime: s.mode === 'By Time', byDeck: s.mode === 'Discover', time: s.time, pct: `${(s.time - 20) / 1.8}%`, timeL: nice(s.time), setTime: (e) => set({ time: +e.target.value }), whos: seg(['Just Me', 'Two of Us', 'Family'], 'who'),
      fits: pop.filter(fit).slice(0, 24).map(tl), noFit: !pop.filter(fit).length, fitL: s.who === 'Family' ? 'Rated U or PG' : s.who === 'Two of Us' ? 'Scoring 7.5 or higher' : 'Everything that fits',
      deck: deck.slice(0, 1).map((t) => ({ ...tl(t), skip: () => set({ skip: { ...s.skip, [t.id]: 1 } }) })), noDeck: !deck.length, again: () => set({ skip: {} }),
      vBr: v('Browse'), brT: q ? 'Search Results' : 'Browse', brL: `${br.length} ${br.length === 1 ? 'title' : 'titles'}${on}`, br: br.slice(0, 120).map(tl), asGrid: s.as === 'Posters' && br.length > 0, asList: s.as === 'List' && br.length > 0, brNone: !br.length, views: seg(['Posters', 'List'], 'as'), min: s.min, setMin: (e) => set({ min: e.target.value }), sort: s.sort, setSort: (e) => set({ sort: e.target.value }), lucky: () => { const t = br[Math.floor(Math.random() * br.length)]; if (t) this.openT(t.id); },
      vWl: v('Watchlist'), wls: seg(['To Watch', 'Watched'], 'wl'), wl: wl.map((t) => { const x = tl(t); return { ...x, sub: x.prog }; }), wlNone: !wl.length, wlLine: wlAll.length ? 'Nothing here matches the services or filters above.' : s.wl === 'Watched' ? 'Mark a title as watched and it moves here.' : 'Add a title and it waits for you here.', share: () => this.say('Watchlist link copied'),
      vSet: v('Settings'), sign: () => this.say('Sign in opens here'), themes: seg(['Light', 'Dark', 'Auto'], 'theme'), sws: [sw('move', 'Animations'), sw('tr', 'Play trailers in Tenner'), sw('adult', 'Hide titles rated 18'), sw('spoil', 'Hide spoilers')], sws2: [sw('wa', 'New on my Watchlist'), sw('top', 'New number ones')],
      cur: c ? [this.detail(c, pop, set)] : [], toast: s.toast, hasToast: !!s.toast };
  }
  detail(c, pop, set) {
    const s = this.state, x = this.tile(c), n = c.sz[c.sz.length - 1] || 0, ep = s.eps[c.id] || 0, i = CH.all[c.k].indexOf(c.id);
    const charts = [...(i >= 0 ? [{ name: 'All UK services', val: 'No. ' + (i + 1), ic: LOGO }] : []), ...S.filter(([k]) => CH[k][c.k].includes(c.id)).map(([k, name]) => ({ name, ic: ICON[k], val: 'No. ' + (CH[k][c.k].indexOf(c.id) + 1) }))];
    const more = pop.filter((t) => t.id !== c.id && t.g[0] === c.g[0]).slice(0, 12).map((t) => this.tile(t));
    return { ...x, meta: [x.k, c.g.join(', '), c.y, x.len, c.r ? c.r.toFixed(1) + ' on TMDB' : ''].filter(Boolean).map((m) => ({ m: String(m) })), hasC: !!c.c, hasO: !!c.o,
      on: c.s.map((k) => ({ name: nameOf(k), ic: ICON[k], how: x.fut ? 'From ' + dayName(c.d) : k === 'free' ? 'Free' : 'Subscription', go: () => this.say('Opens ' + (k === 'free' ? 'the free player' : nameOf(k))) })), hasOn: c.s.length > 0,
      charts, hasCh: charts.length > 0, eps: n && !x.fut ? Array.from({ length: Math.min(n, 30) }, (_, j) => ({ e: String(j + 1), l: `Episode ${j + 1}`, on: j < ep, go: () => set({ eps: { ...s.eps, [c.id]: j + 1 === ep ? j : j + 1 } }) })) : [], hasEp: !!n && !x.fut, epL: `Season ${c.sz.length} Progress`, epN: `${Math.min(ep, n)} of ${n} watched`,
      memo: s.memo[c.id] || '', setMemo: (e) => set({ memo: { ...s.memo, [c.id]: e.target.value } }), more, hasMore: more.length > 0, trailer: () => this.say('The trailer plays here'),
      menu: s.menu, menuPos: s.up ? 'top: auto; bottom: 36px' : '', toggle: (e) => set({ menu: !s.menu, up: e.currentTarget.getBoundingClientRect().bottom + 200 > window.innerHeight }), close: () => set({ menu: false }),
      acts: [[s.seen[c.id] ? 'Mark as Not Watched' : 'Mark as Watched', 'seen', 'Marked as watched', 'Marked as not watched'], [s.loved[c.id] ? 'Undo Love' : 'Love', 'loved', 'We’ll suggest more like this', 'Removed'], [s.hid[c.id] ? 'Show Again' : 'Not Interested', 'hid', 'Hidden from your suggestions', 'Showing again']].map(([name, k, a, b]) => ({ name, go: () => this.flip(k, c.id, a, b) })).concat([{ name: 'Share…', go: () => { set({ menu: false }); this.say('Link copied'); } }]) };
  }
  slide(e, d) { const r = e.currentTarget.closest('.shelf').querySelector('.row'); r.scrollBy({ left: d * r.clientWidth * .8, behavior: STILL() || !this.state.opt.move ? 'auto' : 'smooth' }); }
}
