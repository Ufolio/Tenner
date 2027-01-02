// Search: a frosted panel that pours down from the top of any page. It opens from every search box and button (data-find),
// with / or Command K. The main site gives it its own titles (tnFind.source, in tenner.js); the pages of their own read the
// same hourly files here. Its glass is one shape, drawn from a few springs: see pour()
(() => {
  const st = window.tnStore, { API } = st, { esc, curl, unshout, I, still } = window.tnFrame, IMG = 'https://image.tmdb.org/t/p/', app = document.querySelector('.app');
  const ODD = { æ: 'ae', Æ: 'ae', ø: 'o', Ø: 'o', ı: 'i' }, plainly = (s) => /^[ -~]*$/.test(s) ? s : s.replace(/[¼-¾⅐-⅞]/g, ' $&').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[æÆøØı]/g, (c) => ODD[c]);   // (most names have no accents to take off. Alien³ is alien3)
  const fold = (s) => plainly(String(s || '')).toLowerCase().replace(/&/g, ' and ').replace(/['’‘]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  // the short names people use, when that's all that's typed
  const AKA = { __proto__: null, lotr: 'the lord of the rings', got: 'game of thrones', hotd: 'house of the dragon', himym: 'how i met your mother', tbbt: 'the big bang theory', gbbo: 'the great british bake off', b99: 'brooklyn nine nine', bcs: 'better call saul', ofah: 'only fools and horses', tlou: 'the last of us', potc: 'pirates of the caribbean', hp: 'harry potter', ahs: 'american horror story', oitnb: 'orange is the new black', satc: 'sex and the city', twd: 'the walking dead', tvd: 'the vampire diaries', hsm: 'high school musical', iasip: 'it’s always sunny in philadelphia', atla: 'avatar the last airbender', corrie: 'coronation street', dbz: 'dragon ball z', tng: 'star trek the next generation', ds9: 'star trek deep space nine' }, aka = (w) => { const m = /^(\w+)( \d+)?$/.exec(fold(w)); return AKA[m?.[1]] ? AKA[m[1]] + (m[2] || '') : w; };   // (lotr 2 too)
  const folded = new Map(), foldName = (s) => { let f = folded.get(s); if (f === undefined) folded.set(s, f = fold(s)); return f; };   // every title's name is compared as you type
  // the same name however it's written: Rocky IV and rocky 4, Spider-Man and spiderman, Se7en and seven, Dr. and Doctor, with or without its little words
  const SAME = { __proto__: null, the: '', a: '', an: '', and: '', part: '', vol: '', volume: '', chapter: '', dr: 'doctor', mr: 'mister', mrs: 'missus', i: 1, one: 1, two: 2, too: 2, ii: 2, three: 3, iii: 3, four: 4, iv: 4, five: 5, v: 5, six: 6, vi: 6, seven: 7, vii: 7, eight: 8, viii: 8, nine: 9, ix: 9, ten: 10, x: 10, eleven: 11, twelve: 12, thirteen: 13, twenty: 20, thirty: 30, forty: 40, fifty: 50 }, LOOKS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 7: 'v' };
  const initials = (n) => /^([a-z] )+[a-z]\b/.exec(n)?.[0].replace(/ /g, '') || '';
  const same = (n) => (n[1] === ' ' ? n.replace(/^([a-z] )+[a-z]\b/, initials) : n).split(' ').map((w, i) => { const x = w.replace(/([a-z])([01347])(?=[a-z])/g, (_, a, c) => a + LOOKS[c]); return i || !/^[ivx]$/.test(x) ? SAME[x] ?? x : x; }).join(' ').replace(/\b([2-5])0 (?=[1-9]\b)/g, '$1').replace(/ /g, '');
  const alike = new Map(), sameName = (s) => { let f = alike.get(s); if (f === undefined) alike.set(s, f = same(foldName(s))); return f; };
  const askedFor = new Map(), sameAs = (q) => { let f = askedFor.get(q); if (f === undefined) askedFor.set(q, f = same(q)); return f; };
  // how well a name answers what's typed: 4 the same (The Crown is crown), 3.5 the same written another way, 3 it starts with it (after any The), 2.5 it does written another way, 2 a word does, 1 it's in there somewhere
  const hit = (name, q) => {
    const n = foldName(name), k = sameName(name), j = sameAs(q), i = n.indexOf(q), first = !i || (i < 5 && /^(the|an?) $/.test(n.slice(0, i))); if (first && i >= 0 && n.length === i + q.length) return 4;
    if (j && (k === j || (n[1] === ' ' && initials(n) === j))) return 3.5;   // (and E.T. is et)
    return first && i >= 0 ? 3 : j.length > 1 && k.startsWith(j) ? 2.5 : i < 0 ? 0 : n[i - 1] === ' ' ? 2 : ` ${n}`.includes(` ${q}`) ? 2 : 1;
  };
  // a name with a number after it: dune 2021 is the year, stranger things season 5 (or just 5) the season, harry potter 2 the film in its series
  let endFor = '', tail = {}; const ending = (q) => { if (q !== endFor) { endFor = q; const m = /^(.+?)(?: (season|series|part|film|movie|episode|chapter))? (\w+)$/.exec(q), n = m ? +(SAME[m[3]] || m[3]) : 0; tail = !n ? {} : n > 1900 && n < 2100 ? { name: m[1], year: n } : n <= 40 ? { name: m[1], n, season: /^se/.test(m[2]) } : {}; } return tail; };
  const answers = (t, q) => { const h = hit(t.title, q), e = !h || (h < 3.5 && h > 2 && t.type === 'movie') ? ending(q) : {}; if (h) return e.n && !e.season && !/\d/.test(sameName(t.title)[sameAs(q).length]) ? 3.3 : h;   // (star trek 2 is Star Trek II: The Wrath of Khan before it's a second season)
    return !e.name || !(e.year ? Math.abs(t.year - e.year) < 2 : t.type === 'tv' && known(t)) || hit(t.title, e.name) < 3.5 ? h : 3.2; };
  // the titles that answer it, best first; the most popular of each kind first
  const core = (q) => q.replace(/^(les?|la|los|las|el|il|der|die|das)\s+(?=\S{4})/i, '').replace(/\s+(the\s+)?(tv\s+)?(films?|movies?|shows?|series|programmes?)$/i, '');   // 'christmas films' is a search for Christmas, when nothing's called that
  const famous = (t, q) => t.v > 5000 && t.r >= 7.5 && foldName(t.title).startsWith(`${q} `);   // leon is Léon: The Professional before it's Leonard and Hungry Paul
  const sift = (from, q) => {
    const l = [], sort = () => l.sort((a, b) => b[1] - a[1] || famous(b[0], q) - famous(a[0], q) || (b[0].pop || 0) - (a[0].pop || 0)); for (const t of from) { const h = answers(t, q); if (h) l.push([t, h]); } sort();
    // one that isn't letter for letter leads only if it's better known than all that start with what's typed: half way through Con Air, The Con would
    let one = 0; const n = (x) => x[0].v || 0, most = l.reduce((m, x) => x[1] === 3.5 ? Math.max(m, n(x)) : m, 0), top = l.reduce((m, x) => x[1] < 3.5 && x[1] > 2.5 ? Math.max(m, n(x)) : m, 0); if (l.some((x) => x[1] === 4 && n(x) * 10 < most)) { for (const x of l) if (x[1] === 4 && n(x) * 10 < most) x[1] = 3.5; sort(); }   // (nor does a little-known Ocean's 11 come before Ocean's Eleven)
    for (const x of l) { if (x[1] < 3.5) break; if (foldName(x[0].title) !== q && (one++ || n(x) < top)) { x[1] = 3; one = 2; } }
    return (one > 1 ? sort() : l).map((x) => x[0]);
  };
  const known = (t) => t.s.length > 0 || t.pop > 0;   // it streams here, or it's in the hourly files: not one only the search service has heard of
  // near: what sift found. said: the search service's answer, best first (none until it comes). The names here that are what's typed, or start with it, then the rest of its answer.
  // Its first leads when nothing here is called that, or only something few have heard of is (endgame, no way home)
  function merge(near, said, q) {
    const got = new Map(), h = (t) => { let v = got.get(t); if (v === undefined) got.set(t, v = answers(t, q)); return v; }; if (ending(q).year) said = [...said].sort((a, b) => (h(b) > 3) - (h(a) > 3));   // (dune 1984: the one from that year)
    const on = []; for (const t of near) { if (!(h(t) > 2)) break; if (known(t)) on.push(t); }   // (they come best first)
    const named = on.filter((t) => h(t) > 3), t = said[0], n = t ? h(t) : 0, sure = (x) => known(x) || h(x) > 2 || x.r > 0;   // (the service only gives a score with twenty votes behind it)
    const lead = !known(t || { s: [] }) ? n > 3 && named.every((x) => !(x.pop > .9) && h(x) <= n) : n > 1 && (!named.length || (n === 2 && q.length > 3 && t.pop > 1 && named.every((x) => !(x.pop > 1))));
    return [...new Set([...lead ? [t] : [], ...on, ...said.filter(sure), ...said, ...near])];
  }
  // a film series asked for by name (lord of the rings, james bond, bond): its films lead, in order, unless something else called that is nearly as well known. By number (harry potter 2): that film does
  function series(l, sets, get, q) {
    const n = (t) => t.v || 0, to = (first) => [...new Set([...first, ...l])], e = ending(q), called = (c, name) => c.in === 'series' && sameName(c.name) === same(name);
    if (e.n && !e.season && !l.some((t) => n(t) > 100 && hit(t.title, q) >= 3.5)) { const c = sets.find((x) => !x.of && called(x, e.name)), i = e.n + (c?.id !== 's10' || e.n > 6 ? -1 : e.n > 3 ? -4 : 2); if (c && e.n <= c.k.length) return to([get(c.k[i])].filter(Boolean)); }   // (of: some of its films aren't here, so they can't be counted. Star Wars goes by its episodes: 4, 5, 6, 1, 2, 3, 7, 8, 9)
    const c = sets.find((x) => called(x, q)) || (q.length > 3 && sets.find((x) => x.in === 'series' && foldName(x.name).endsWith(` ${q}`))), films = c ? c.k.map(get).filter(Boolean) : [], most = Math.max(0, ...films.map(n));
    return films.length < 2 || l.some((t) => answers(t, q) >= (films.includes(t) ? 3.5 : 2) && n(t) > most / 5) ? l : to(films);
  }
  // someone comes before the titles when their name answers it better than any well-known title's: tom hank, tarantino, leo dicaprio
  function star(p, l, q) {
    if (!p) return false; const h = hit(p.name, q); if (!(p.pop > 5) && l.some((t) => famous(t, q) || (h < 4 && hit(t.title, q) === 4 && t.r >= 6.5))) return false; const of = l.filter((t) => known(t) && (t.v >= 100 || t.pop > 1)), best = Math.max(0, ...of.map((t) => answers(t, q)));
    return h === 4 ? q.includes(' ') || best < 4 : h >= 2 ? h > best || (best === 2 && !of.some((t) => t.v > 1000)) : q.includes(' ') && !of.length;
  }
  // nothing here answers it: names a slip or two away (wensday, succesion), the closest first
  let slipFor = '', slipped = [];
  function slips(titles, n, q, l) {   // l: what's been found
    const id = `${n}|${q}`; if (l.some((t) => t.r > 0 && !(known(t) && hit(t.title, q) === 2.5))) return []; if (id === slipFor) return slipped; slipFor = id; slipped = []; const a = sameAs(q), most = a.length > 6 ? 2 : a.length > 4 ? 1 : 0; if (!most) return slipped; l = [];
    for (const t of titles) { const b = sameName(t.title); if (b[0] !== a[0] || b.length < a.length - most || !known(t)) continue;
      let was = [], row = Array.from({ length: Math.min(b.length, a.length + most) + 1 }, (_, i) => i);   // letters wrong, missing, extra or swapped, against the start of the name
      for (let i = 1; i <= a.length && row; i++) { const now = [i]; let low = i; for (let j = 1; j < row.length; j++) { now[j] = Math.min(row[j] + 1, now[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]), i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? was[j - 2] + 1 : 99); low = Math.min(low, now[j]); } was = row; row = low > most ? null : now; }
      if (row) { const d = Math.min(...row), whole = row[b.length] === d; if (d <= most) l.push([t, d - (whole ? 1.5 : 0)]); } }
    return slipped = l.sort((x, y) => x[1] - y[1] || (y[0].pop || 0) - (x[0].pop || 0)).filter((x) => x[1] < l[0][1] + 2).slice(0, 6).map((x) => x[0]);
  }
  const W = { tv: 'Show', movie: 'Film' }, file = (u) => { const m = /\/([\w.-]+\.(?:jpg|jpeg|png|webp))$/i.exec(u || ''); return m ? '/' + m[1] : ''; }, small = matchMedia('(max-width:760px)');
  // 502: TMDB was too busy for it. That passes in a moment, so it's asked twice more before anyone's told
  const reach = (path, waits = [700, 1500]) => fetch(API + path, { signal: AbortSignal.timeout?.(15e3) }).then((r) => r.ok ? r.json()
    : r.status === 502 && waits.length ? new Promise((y) => { setTimeout(y, waits[0]); }).then(() => reach(path, waits.slice(1))) : Promise.reject(r.status));
  const find = window.tnFind = { aka, core, fold, foldName, sameName, hit, sift, merge, series, slips, reach, source: null, open, shut: () => el?.open && leave(), get on() { return !!el?.open; }, fresh: () => { if (el?.open && !due) due = requestAnimationFrame(() => { due = 0; show(); }); } };

  // Kept light: one blur, on the glass alone; the page behind stops moving while it's open; every title (a big file) is only fetched once
  // you type; each letter looks through what the last one found; and posters off the edge wait until they're near

  // ---------- titles for the pages of their own ----------
  function files() {
    const T = new Map(), get = (n) => fetch(`data/${n}.json`, { signal: AbortSignal.timeout?.(n === 'all' ? 18e4 : 6e4) }).then((r) => r.ok ? r.json() : null).catch(() => null), day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }), today = day.format(new Date()), l = (x) => Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : [];
    const put = (k, x) => { const t = T.get(k); if (x.title) x.title = window.tnFrame.NAMES[k] || x.title; if (!t) T.set(k, { k, type: k[0] === 'm' ? 'movie' : 'tv', s: [], ...x }); else for (const f in x) if (x[f] && !(Array.isArray(x[f]) ? t[f]?.length : t[f])) t[f] = x[f]; return T.get(k); };
    const card = (x) => put(`${x.type === 'tv' ? 't' : 'm'}${x.id}`, { title: unshout(curl(String(x.title || ''))), year: +x.year || +String(x.date || '').slice(0, 4) || null, img: file(x.poster), s: x.service ? [x.service] : [] });
    let sets = [], hot = [], fresh = [], began = 0, ready = false, full = false, asOf = 0, lock, no18, hid, rated = null;   // rated: the titles whose UK rating has been looked for (when it matters)
    const rules = () => { if (Date.now() - asOf > 300) { asOf = Date.now(); lock = st.get('tenner-lock') === '1'; no18 = st.prefs.get().no18; hid = st.hidden.map(); } };   // (read again now and then, not for every title)
    const rate = async () => { asOf = 0; rules(); if (rated || !(lock || no18)) return; const all = Object.entries((await get('titles'))?.items || {}); if (!all.length) return; rated = new Set(all.map(([k]) => k)); for (const [k, x] of all) if (T.has(k)) T.get(k).c ||= x?.c; };
    const self = {
      size: () => T.size, titles: () => T.values(), get: (k) => T.get(k), sets: () => sets, ready: () => ready, busy: () => began === 2 && !full,   // busy: every title is still on its way
      ok: (t) => { rules(); return !!t?.img && !hid[t.k]?.[0] && !(no18 && (t.c ? /^R?18$/.test(t.c) : !rated?.has(t.k))) && (!lock || t.c === 'U' || t.c === 'PG'); },
      take: (d) => l(d.results).filter((x) => /^[mt]\d+$/.test(x.k)).map((x) => put(x.k, { title: unshout(curl(String(x.title || ''))), year: +x.year || null, r: +x.rating || 0, img: file(x.poster) })),
      tabs: () => [['hot', 'Trending', hot], ['new', 'Just Landed', fresh]],
      start() {
        if (began) { if (ready) rate().then(find.fresh, () => {}); return; } began = 1;   // (Family Mode may have been turned on since)
        const top = get('trending').then((d) => { const o = d?.overall || {}; for (const s of l(d?.services)) for (const w of ['tv', 'movie']) for (const x of l(s[w])) if (x.id) { const t = card({ ...x, type: w }); if (!t.s.includes(s.key)) t.s = [...t.s, s.key]; } hot = [...Array(10).keys()].flatMap((i) => [['tv', l(o.tv)[i]], ['movie', l(o.movie)[i]]]).filter(([, x]) => x?.id).map(([type, x]) => card({ ...x, type })); find.fresh(); });
        const out = get('new').then((d) => { const had = new Set(); fresh = l(d?.items).filter((x) => !x.un && !x.gu && x.id && x.date <= today).sort((a, b) => a.date < b.date ? 1 : -1).map(card).filter((t) => !had.has(t.k) && had.add(t.k)); find.fresh(); });
        Promise.all([top, out]).then(rate).catch(() => {}).then(() => { ready = true; find.fresh(); });   // (those two lists come without ratings)
        get('collections').then((d) => { sets = l(d?.groups).flatMap((g) => l(g.items).filter((c) => /^[a-z0-9-]{1,40}$/.test(c.id) && Array.isArray(c.k)).map((c) => ({ id: c.id, in: g.id, of: c.of, k: c.k, name: String(c.name || ''), get pic() { return file(`/${lock ? c.f || '' : c.b}.jpg`); }, get n() { rules(); return full ? ((m) => c.k.filter((k) => self.ok(T.get(k)) && (!m.length || T.get(k).s.some((x) => m.includes(x)))).length)(st.services.get()) : lock || no18 ? 0 : c.k.length; } }))); find.fresh(); });
      },
      again() { began = 0; ready = false; self.start(); if (full) began = 2; },
      more() {
        if (began > 1) return; began = 2; get('all').then(async (d) => { const n = d?.t?.length; if (!n || !['n', 'd', 'i', 's', 'c'].every((f) => d[f]?.length === n) || !Array.isArray(d.ck) || !Array.isArray(d.sk)) { began = 3; setTimeout(() => { began = 1; }, 15e3); find.fresh(); return; }   // (asked for again in a while)
          const on = new Map(); let at = performance.now();
          for (let i = 0; i < n; i++) { if (i % 64 === 63 && performance.now() - at > 8) { await new Promise((r) => setTimeout(r)); at = performance.now(); }   // a little at a time, so typing never sticks
            const id = d.t[i], b = d.s[i], t = put((id < 0 ? 't' : 'm') + Math.abs(id), { title: unshout(curl(String(d.n[i] || ''))), year: +String(d.d[i] || '').slice(0, 4) || null, img: `/${d.i[i]}${String(d.i[i]).includes('.') ? '' : '.jpg'}` }); t.c = d.ck[d.c[i]] || ''; if (!on.has(b)) on.set(b, d.sk.filter((x, j) => b & 1 << j)); t.s = on.get(b); t.pop = 1 - i / n; t.v = +d.v?.[i] || 0; t.r ||= (+d.r?.[i] || 0) / 10; sameName(t.title); } full = true; find.fresh(); });
      },
      all: (q, k) => { try { sessionStorage.setItem('tenner-found', k === 'tv' || k === 'movie' ? k : ''); } catch { /* storage off */ } location.href = `./#q=${encodeURIComponent(q)}`; },
    };
    return self;
  }

  // ---------- the search service ----------
  const asked = new Map();
  function ask(path) {   // undefined: on its way. null: it couldn't answer, and it's asked again in a while
    if (asked.has(path)) return asked.get(path).d; const e = { d: undefined }; asked.set(path, e);
    reach(path).then((d) => { if (!Array.isArray(d?.results)) throw 0; d.results = d.results.filter((x) => x && typeof x === 'object'); e.d = d; if (path.startsWith('/search')) e.l = src.take(d); }).catch(() => { e.d = null; setTimeout(() => asked.delete(path), 15e3); }).then(find.fresh);
  }

  // ---------- what's in it ----------
  let el, pane, box, row, rim, src, tab = '', q = '', settled = '', typing = 0, told = '', telling = 0, due = 0, drawn = '', nearFor = ['', 0], near = [], size = 0, came = null;
  const MOST = 24, art = (p, w = 'w342') => p ? `<img src="${IMG}${w}${esc(p)}" alt="" decoding="async" loading="lazy">` : '';
  const tile = (key, to, pic, name, sub, ico = '', more = '') => [key, `<a class="sk" href="./${esc(to)}" data-a="go" data-v="${esc(to)}"><span class="ps">${pic || `<b>${esc(name)}</b>`}</span><span class="nm">${esc(name)}</span><span class="sb">${ico}<span>${esc(sub)}</span>${more && `<span class="sr">, ${more}</span>`}</span></a>`];
  const title = (t) => { const mine = st.services.get(), k = t.s.find((x) => mine.includes(x)) || t.s[0], off = mine.length && k && !mine.includes(k) ? 'not on your services' : ''; return tile(t.k, `?t=${t.k}`, art(t.img), t.title, [W[t.type], (!small.matches && off) || t.year].filter(Boolean).join(', '), k ? `<img class="ico" src="svc/${esc(k)}.${k === 'free' ? 'svg' : 'webp'}" alt="">` : '', small.matches ? off : ''); };   // (there's no room for those words on a phone: its logo says where it is)
  const face = (p) => tile(`p${p.id}`, `?p=${p.id}`, art(file(p.photo), 'w185'), p.name, st.get('tenner-lock') === '1' || st.prefs.get().no18 ? p.dept : p.known?.[0] || p.dept || '');
  const set = (c) => tile(`set-${c.id}`, `#collection/${c.id}`, art(c.pic, 'w780'), c.name, `${c.n} title${c.n === 1 ? '' : 's'}`);
  const found = new Map();   // what each word found, so deleting a letter doesn't go through every title again
  function look() {   // [the buttons, the tiles for the one that's on, a note when there are none]
    let words = aka(q.trim()), now = fold(words) || words.toLowerCase();
    if (!now) {
      const saved = st.saved.due().map((x) => src.get(x.k) || { k: x.k, type: x.type, title: x.title, year: x.year, img: file(x.poster), s: [] });
      const l = [...src.tabs(), ['saved', 'Watchlist', saved]].map(([id, n, x]) => [id, n, x.filter(src.ok)]).filter((x) => x[2].length), on = l.find((x) => x[0] === tab) || l[0];
      return { tabs: l.map(([id, n, x]) => [id, n, x.length]), on: on?.[0], tiles: (on?.[2] || []).slice(0, MOST).map(title), wait: !on && !src.ready(), failed: !on && !src.tabs().some((x) => x[2].some(Boolean)) };   // (with Family Mode on, there may be plenty and none of it shown)
    }
    src.more(); const n = src.size(), [was, had] = nearFor;   // (a word that carries on from the last can only be in what that found, unless more titles have come, or it now means something else: seve, seven, 7)
    if (was !== now || had !== n) { const wasSame = same(was); nearFor = [now, n, words]; if (had !== n || found.size > 40) found.clear(); let l = found.get(now); if (!l) { l = sift(was && had === n && !ending(now).name && now.startsWith(was) && wasSame.length > 1 && sameAs(now).startsWith(wasSame) ? near : src.titles(), now); found.set(now, l); } near = l; }
    if (!near.length && core(words) !== words) { nearFor[2] = core(words); near = sift(src.titles(), fold(nearFor[2]) || nearFor[2].toLowerCase()); }
    if (nearFor[2] !== words && core(words) === nearFor[2]) { words = nearFor[2]; now = fold(words) || words.toLowerCase(); }
    let l = near.filter(src.ok), people = [], busy = now.length > 1, failed = false;
    if (busy && settled === q) {
      const path = `/search?q=${encodeURIComponent(words)}`, r = ask(path), p = ask(`/people?q=${encodeURIComponent(words)}`); busy = r === undefined || p === undefined; failed = r === null || p === null;
      const said = (asked.get(path)?.l || []).filter(src.ok); l = merge(l, said, now); if (!busy) l = [...new Set([...slips(src.titles(), n, now, l).filter(src.ok), ...l])];
      people = (p?.results || []).filter((x) => file(x.photo) && (x.pop > 1 || fold(x.name) === now)).slice(0, 12);
    }
    if (now.length > 1) l = series(l, src.sets(), (k) => { const t = src.get(k); return src.ok(t) ? t : null; }, now); const sets = now.length > 1 ? src.sets().filter((c) => hit(c.name, now) > 1 && c.n).slice(0, 12) : [], tv = l.filter((t) => t.type === 'tv'), films = l.filter((t) => t.type === 'movie');
    const lead = l.slice(0, star(people[0], l, now) || (people[0]?.pop > 5 && !l.some((t) => hit(t.title, now) >= 3)) ? 0 : 6), top = l.some((t) => known(t) && hit(t.title, now) >= 3.5) ? [] : sets.filter((c) => c.in !== 'series' && hit(c.name, now) >= 3.5).slice(0, 1), by = { all: () => [...(lead.length ? top : []).map(set), ...lead.map(title), ...people.slice(0, 6).map(face), ...sets.slice(0, 3).filter((c) => !lead.length || !top.includes(c)).map(set), ...l.slice(lead.length, MOST).map(title)], tv: () => tv.slice(0, MOST).map(title), movie: () => films.slice(0, MOST).map(title), people: () => people.map(face), sets: () => sets.map(set) };
    const tabs = [['all', 'All', l.length + people.length + sets.length], ['tv', 'Shows', tv.length], ['movie', 'Films', films.length], ['people', 'People', people.length], ['sets', 'Collections', sets.length]].filter((x) => x[2]), on = tabs.some((x) => x[0] === tab) ? tab : 'all';
    return { tabs, on, tiles: tabs.length ? by[on]() : [], wait: (busy || src.busy()) && !tabs.length, failed };
  }

  // ---------- drawing it ----------
  const { SPRING } = window.tnFrame;
  const slide = (x, dx, dy, o = {}) => x.animate([{ transform: `translate(${dx}px,${dy}px)`, ...o }, { transform: 'none', opacity: 1 }], { duration: 560, easing: SPRING });
  function show() {
    const d = look(), h = d.tabs.map((t) => t.join()).join('|') + d.on, now = d.tiles.map((t) => t[1]).join('') || (d.wait ? 'wait' : `none${d.failed}`), calm = still();
    if (row._h !== h) {   // the lit button's white pill flows to the one you pick
      row._h = h; const was = row.querySelector('[aria-pressed=true]'), a = was && [was.dataset.t, was.offsetLeft, was.offsetWidth], at = document.activeElement?.closest?.('.fi-t button')?.dataset.t;
      row.innerHTML = `<i class="lit" aria-hidden="true"></i>${d.tabs.map(([id, n, c]) => `<button type="button" data-t="${id}" aria-pressed="${id === d.on}">${n}<span>${c.toLocaleString('en-GB')}</span></button>`).join('')}`;
      const b = row.querySelector('[aria-pressed=true]'), lit = row.firstChild; if (at) row.querySelector(`[data-t="${at}"]`)?.focus({ preventScroll: true });
      if (b) { Object.assign(lit.style, { left: `${b.offsetLeft}px`, width: `${b.offsetWidth}px` });
        if (a && !calm && (a[1] !== b.offsetLeft || a[2] !== b.offsetWidth)) {   // it reaches for its new place before it lets go of the old one
          const l = Math.min(a[1], b.offsetLeft), r = Math.max(a[1] + a[2], b.offsetLeft + b.offsetWidth); lit.animate([{ left: `${a[1]}px`, width: `${a[2]}px`, easing: 'cubic-bezier(.3,0,.4,1)' }, { left: `${l}px`, width: `${r - l}px`, offset: .38, easing: SPRING }, { left: lit.style.left, width: lit.style.width }], { duration: a[0] === b.dataset.t ? 0 : 520 });
        }
        if (a?.[0] !== b.dataset.t && row.scrollWidth > row.clientWidth) row.scrollTo({ left: b.offsetLeft - 60, behavior: calm ? 'auto' : 'smooth' }); }
    }
    if (drawn !== now) {
      drawn = now; const old = new Map([...box.children].filter((x) => x.dataset.k).map((x) => [x.dataset.k, x])), at = calm ? null : new Map([...old].map(([k, x]) => [k, [x.offsetLeft - box.scrollLeft, x.offsetTop - box.scrollTop]])), used = document.activeElement?.dataset?.k, kept = d.tiles.some(([k]) => old.has(k));
      if (d.tiles.length) {
        const put = d.tiles.map(([k, html]) => { let x = old.get(k); if (x?._h !== html) { const t = document.createElement('template'); t.innerHTML = html; x = t.content.firstChild; x._h = html; x.dataset.k = k; } return x; });
        box.className = 'fi-r'; box.replaceChildren(...put); if (!kept || box._q !== q + d.on) box.scrollTo(0, 0); box._q = q + d.on; if (used) box.querySelector(`[data-k="${CSS.escape(used)}"]`)?.focus({ preventScroll: true });
        box.querySelectorAll('img:not([data-ok])').forEach((i) => { if (i.complete && i.naturalWidth) i.dataset.ok = ''; });
        if (at) { let n = 0; for (const x of put.slice(0, 15)) { const a = at.get(x.dataset.k); if (a && x.isConnected && old.get(x.dataset.k) === x) { const dx = a[0] - x.offsetLeft + box.scrollLeft, dy = a[1] - x.offsetTop + box.scrollTop; if (dx || dy) slide(x, dx, dy); } else if (!a) x.animate([{ transform: 'translateY(18px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: Math.min(n++, 9) * 28 + (opening ? 130 : 0), easing: SPRING, fill: 'backwards' }); } }
      } else if (d.wait) { box.className = 'fi-r'; box.innerHTML = '<span class="sk" aria-hidden="true"><span class="ps gh"></span></span>'.repeat(small.matches ? 6 : 8); }
      else { box.className = 'fi-r off'; box.innerHTML = `<div class="none"><h2>${d.failed ? 'Search Couldn’t Load' : 'No Matches'}</h2><p class="dim">${d.failed ? 'Check your connection, then try again.' : st.get('tenner-lock') === '1' ? 'Family Mode only shows titles rated U or PG.' : `${st.prefs.get().no18 ? 'Titles rated 18 are hidden in Settings. Otherwise, check' : 'Check'} the spelling, or try fewer words.`}</p>${d.failed ? '<button type="button" class="btn">Try Again</button>' : ''}</div>`; }
      if (!opening && !calm && old.size) glass.b.v += 150;   // the glass feels it land
    }
    const n = d.tabs[0]?.[2] || 0, words = !q.trim() ? '' : d.wait ? 'Searching…' : d.failed && !n ? 'Search couldn’t load' : `${n || 'No'} result${n === 1 ? '' : 's'}`, tell = q + words; if (tell !== told) { told = tell; clearTimeout(telling); telling = setTimeout(() => { pane.querySelector('[role=status]').textContent = words; }, 700); }   // (said once you pause, not at every letter)
    pane.classList.toggle('typed', !!q.trim() && !!n); arrows(); fit();
  }
  const arrows = () => { const [a, b] = pane.querySelectorAll('.arr button'); if (!a) return; const more = box.scrollWidth - box.clientWidth; a.parentElement.hidden = more < 8; a.disabled = box.scrollLeft < 4; b.disabled = box.scrollLeft > more - 4; };

  // ---------- the glass ----------
  // It's one outline: how wide and how far down it is, and how much its lower edge bows. Each is a spring, so it pours out of the
  // top edge as a drop, spreads, runs a little past its size and settles. Only the outline is redrawn; nothing inside is laid out again
  const spring = (x, k, c) => ({ x, v: 0, to: x, k, c }), glass = { w: spring(0, 190, 21), h: spring(0, 210, 21), b: spring(0, 260, 15) }; let opening = false, going = false, went = false, closing = 0, tick = 0, last = 0;
  function outline() {
    const f = small.matches ? 0 : 44, W0 = pane.offsetWidth, cx = W0 / 2, h = Math.max(0, glass.h.x), full = W0 - 2 * f, w = Math.max(40, Math.min(glass.w.x, 1.02) * full), r = Math.min(44, h / 2), c = Math.min(small.matches ? 32 : 44, h / 2, w / 2), l = cx - w / 2, e = cx + w / 2, K = .45, b = Math.max(-w * .035, Math.min(w * .075, glass.b.x * Math.min(1, h / 120))), n = (x) => x.toFixed(1), y = h - c, g = (w / 2 - c) * .55;
    const d = `M${n(l - r)} 0C${n(l - r * K)} 0 ${n(l)} ${n(r * K)} ${n(l)} ${n(r)}L${n(l)} ${n(y)}C${n(l)} ${n(y + c * (1 - K))} ${n(l + c * K)} ${n(h)} ${n(l + c)} ${n(h)}C${n(l + c + g)} ${n(h)} ${n(cx - g)} ${n(h + b)} ${n(cx)} ${n(h + b)}C${n(cx + g)} ${n(h + b)} ${n(e - c - g)} ${n(h)} ${n(e - c)} ${n(h)}C${n(e - c * K)} ${n(h)} ${n(e)} ${n(y + c * (1 - K))} ${n(e)} ${n(y)}L${n(e)} ${n(r)}C${n(e)} ${n(r * K)} ${n(e + r * K)} 0 ${n(e + r)} 0Z`; pane.style.clipPath = `path("${d}")`; rim.setAttribute('d', d);   // (the hairline round it is the same line, so half of it shows)
  }
  function pour(t) {
    tick = 0; const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; const { w, h, b } = glass;
    for (let left = dt; left > 0; left -= .004) { const s = Math.min(.004, left); b.to = Math.max(-30, Math.min(46, h.v * .034)); for (const p of [w, h, b]) { p.v += ((p.to - p.x) * p.k - p.v * p.c) * s; p.x += p.v * s; } }
    if (going && h.x < 6) { end(); return; }
    const rest = Math.abs(h.to - h.x) < .4 && Math.abs(h.v) < 6 && Math.abs(w.to - w.x) < .002 && Math.abs(b.x) < .3 && Math.abs(b.v) < 6; if (rest) { h.x = h.to; w.x = w.to; b.x = h.v = w.v = b.v = 0; opening = false; }
    outline(); if (!rest) tick = requestAnimationFrame(pour);
  }
  const flow = () => { if (!tick) { last = performance.now(); tick = requestAnimationFrame(pour); } };
  function fit() {   // as tall as what's in it. On a phone, never under the keyboard
    if (going) return; if (small.matches) { const v = window.visualViewport, room = Math.round((v ? v.height * v.scale : innerHeight) - 20); if (room !== size) { size = room; pane.style.setProperty('--room', `${room}px`); } }
    glass.h.to = pane.firstElementChild.offsetHeight; glass.w.to = 1; if (still()) { glass.h.x = glass.h.to; glass.w.x = 1; glass.b.x = 0; opening = false; outline(); } else flow();
  }

  // ---------- opening and closing ----------
  // On a phone it's a step of its own, so Back closes it and leaves you on the page. The step remembers what you'd looked for (find), so coming back to it, or a reload, brings it back
  let held = ''; const hold = () => { if ((small.matches || !find.source) && !history.state?.find) history.pushState({ ...history.state, n: (history.state?.n || 0) + 1, find: {} }, ''); held = history.state?.find ? location.href : ''; };
  const from = (f) => ({ q: '', tab: '', x: 0, y: 0, ...f, n: history.state.n, at: location.href }), back = () => { const f = history.state?.find; if (f && !el?.open) { came = from(f); again(); } };
  const mark = () => { if (held) history.replaceState({ ...history.state, find: { q, tab, y: box.scrollTop, x: box.scrollLeft } }, ''); }, keep = () => { came = { n: history.state?.n || 0, at: location.href, q, tab, y: box.scrollTop, x: box.scrollLeft }; mark(); held = ''; };
  addEventListener('popstate', (e) => { const f = history.state?.find, at = held; held = ''; if (f) { came = from(f); if (!el) setTimeout(back); } else if (at === location.href) { e.stopImmediatePropagation(); find.shut(); } });   // (first to hear of it: the page under it hasn't changed)
  addEventListener('pageshow', () => setTimeout(back));
  function make() {
    el = document.createElement('dialog'); el.className = 'seek'; el.setAttribute('aria-label', 'Search');
    el.innerHTML = `<div class="fi"><div class="fi-in"><div class="fi-q">${I.find}<input type="search" placeholder=" " aria-label="Search shows, films and people" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="80">${window.tnFrame.hint}<button type="button" class="every">Return for all results</button><button type="button" class="esc"><span>Esc to close</span><span>Cancel</span></button></div><div class="fi-b"><div class="fi-t" role="group" aria-label="Show"></div><div class="arr"><button type="button" class="btn sq" aria-label="Scroll back">${I.prev}</button><button type="button" class="btn sq" aria-label="Scroll forward">${I.next}</button></div></div><div class="fi-r"></div><p role="status"></p></div><svg class="rim" aria-hidden="true"><path/></svg></div>`;
    app.append(el); pane = el.firstChild; box = pane.querySelector('.fi-r'); row = pane.querySelector('.fi-t'); rim = pane.querySelector('.rim path'); const inp = pane.querySelector('input'), all = () => { if (q.trim()) { const k = row.querySelector('[aria-pressed=true]')?.dataset.t; went = true; if (held) keep(); src.all([...q.trim()].slice(0, 80).join(''), k); done(); } };
    inp.addEventListener('input', () => { q = inp.value; clearTimeout(typing); typing = setTimeout(() => { settled = q; mark(); show(); }, 220); show(); });
    inp.addEventListener('keydown', (e) => { if (e.isComposing || e.keyCode === 229) return;   // still choosing characters (Safari only says so with 229)
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); leave(); return; }   // (the browser's own would only empty the box)
      if (e.key === 'Enter') { e.preventDefault(); all(); } else if (e.key === 'ArrowDown') { e.preventDefault(); box.querySelector('a')?.focus(); } });
    box.addEventListener('keydown', (e) => { const a = e.target.closest('.sk'), by = small.matches ? 3 : 1, l = [...box.querySelectorAll('a')], i = l.indexOf(a), to = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: small.matches ? i + by : i, ArrowUp: small.matches ? i - by : -1 }[e.key]; if (i < 0 || to === undefined) return; e.preventDefault(); if (to < 0) inp.focus(); else l[to]?.focus(); });
    box.addEventListener('click', (e) => { if (e.target.closest('.none .btn')) { asked.clear(); src.again(); inp.focus(); show(); } });
    row.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; mark(); show(); } });
    pane.querySelector('.esc').addEventListener('click', (e) => { e.preventDefault(); leave(); }); pane.querySelector('.every').addEventListener('click', (e) => { e.preventDefault(); all(); });
    pane.querySelectorAll('.arr button').forEach((b, i) => b.addEventListener('click', () => box.scrollBy({ left: (i ? 1 : -1) * box.clientWidth * .8, behavior: still() ? 'auto' : 'smooth' })));
    box.addEventListener('scroll', arrows, { passive: true }); box.addEventListener('touchmove', () => inp.blur(), { passive: true });   // the keyboard makes room as you scroll
    box.addEventListener('wheel', (e) => { if (small.matches || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || box.scrollWidth <= box.clientWidth) return; e.preventDefault(); box.scrollLeft += e.deltaY; }, { passive: false });
    box.addEventListener('load', (e) => { e.target.dataset.ok = ''; }, true); box.addEventListener('error', (e) => { const i = e.target, p = i.closest?.('.ps'); if (p) p.innerHTML = `<b>${esc(p.nextElementSibling?.textContent || '')}</b>`; }, true);
    el.addEventListener('mousedown', (e) => { if (e.target === el) e.preventDefault(); });   // (a double click on the box's second press lands out here, and mustn't take the typing with it)
    let out = false; el.addEventListener('pointerdown', (e) => { out = e.target === el; }); el.addEventListener('click', (e) => { if (e.target === el && out && e.detail < 2) leave(); else if (e.target.closest('.sk[href]') && !(e.metaKey || e.ctrlKey || e.shiftKey)) { went = true; keep(); setTimeout(done); } });
    el.addEventListener('cancel', (e) => { e.preventDefault(); leave(); }); el.addEventListener('close', () => { if (!el.open) end(); });   // (closed by something else, such as the card for a locked account)
    addEventListener('resize', () => { if (el.open) show(); }); small.addEventListener('change', () => { if (el.open) { row._h = ''; show(); } });   // (a phone's buttons sit elsewhere)
    window.visualViewport?.addEventListener('resize', () => { if (el.open) fit(); }); addEventListener('popstate', () => { find.shut(); if (came && came.at === location.href && came.n === (history.state?.n || 0)) again(); }); addEventListener('pageshow', (e) => { if (e.persisted && el.open) end(); });
  }
  function open(words = '') {
    if (document.querySelector('dialog[open]:not(.seek)') || app.classList.contains('way-in')) return; if (!el) make(); src ||= find.source || files(); src.start();
    const inp = pane.querySelector('input'); if (el.open && !going) { inp.focus(); inp.select(); return; }
    clearTimeout(closing); document.documentElement.classList.add('finding'); going = went = false; el.classList.remove('bye'); q = settled = inp.value = words; tab = ''; if (!el.open) { drawn = ''; row._h = ''; box.replaceChildren(); glass.w.x = .34; glass.h.x = 0; glass.w.v = glass.h.v = glass.b.x = glass.b.v = 0; opening = true; el.showModal(); if (!still()) pane.firstChild.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 70, easing: 'ease-out', fill: 'backwards' }); }
    glass.h.k = 210; glass.h.c = 21; outline(); inp.focus({ preventScroll: true }); if (words) inp.select(); hold(); show();
  }
  function again() {   // Back from something you opened here: what you'd looked for is still found, once any popup over the page has gone
    const c = came, d = document.querySelector('dialog[open]:not(.seek)'); came = null; if (d) { d.addEventListener('close', () => setTimeout(() => { if (location.href === c.at) { came = c; again(); } }), { once: true }); return; }
    open(c.q); if (!el.open) return; tab = c.tab; show(); box.scrollTo(c.x, c.y); if (small.matches) { el.tabIndex = -1; el.focus({ preventScroll: true }); }   // (a phone's keyboard stays away)
  }
  const done = () => { if (location.href === came?.at) { came = null; if (find.source) went = !history.state?.find; } leave(); };   // (it found the page you're already on: there's nothing to go Back from)
  function leave() {   // back up into the edge it came from
    if (!el.open || going) return; if (!went && history.state?.find) history.back(); if (still()) { end(); return; } going = true; window.tnFrame.bye(el, pane.firstChild); glass.h.to = -40; glass.w.to = .5; glass.h.k = 260; glass.h.c = 30; flow(); closing = setTimeout(end, 600);   // (and closed by then, even on a slow device)
  }
  function end() { clearTimeout(closing); cancelAnimationFrame(tick); tick = 0; el.close(); if (went) { went = false; if (!document.querySelector('dialog[open]')) app.querySelector('.body')?.focus({ preventScroll: true }); } document.documentElement.classList.remove('finding'); going = false; opening = false; el.classList.remove('bye'); clearTimeout(typing); }

  addEventListener('click', (e) => { const b = e.target.closest?.('[data-find]'); if (b && !(e.metaKey || e.ctrlKey)) { e.preventDefault(); open(b.dataset.find); } });
  addEventListener('keydown', (e) => { const mod = e.metaKey || e.ctrlKey, k = e.key?.toLowerCase(); if ((k === 'k' && mod) || (k === '/' && !mod && (going || !e.target.closest?.('input:not([type=range]),textarea,select')))) { if (document.querySelector('dialog[open]:not(.seek)') || app.classList.contains('way-in')) return; e.preventDefault(); open(); } });
})();
