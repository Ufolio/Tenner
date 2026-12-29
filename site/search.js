// Search. On a computer you type in the menu's own box and what's found is listed under it, in the menu. On Browse it goes on the
// page instead (tnFind.source.page, in tenner.js). The slim menu opens out for it, and a phone's slides over the page (data-find). / and
// Command K go to the box. The main site gives it its own titles (tnFind.source); the pages of their own read the same hourly files here
(() => {
  const st = window.tnStore, { API } = st, { esc, curl } = window.tnFrame, IMG = 'https://image.tmdb.org/t/p/', app = document.querySelector('.app');
  const ODD = { æ: 'ae', Æ: 'ae', ø: 'o', Ø: 'o', ı: 'i' }, plainly = (s) => /^[ -~]*$/.test(s) ? s : s.replace(/[¼-¾⅐-⅞]/g, ' $&').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[æÆøØı]/g, (c) => ODD[c]);   // (most names have no accents to take off. Alien³ is alien3)
  const fold = (s) => plainly(String(s || '')).toLowerCase().replace(/&/g, ' and ').replace(/['’‘]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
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
  const core = (q) => q.replace(/\s+(the\s+)?(tv\s+)?(films?|movies?|shows?|series|programmes?)$/i, '');   // 'christmas films' is a search for Christmas, when nothing's called that
  const sift = (from, q) => {
    const l = [], sort = () => l.sort((a, b) => b[1] - a[1] || (b[0].pop || 0) - (a[0].pop || 0)); for (const t of from) { const h = answers(t, q); if (h) l.push([t, h]); } sort();
    // one that isn't letter for letter leads only if it's better known than all that start with what's typed: half way through Con Air, The Con would
    let one = 0; const n = (x) => x[0].v || 0, most = l.reduce((m, x) => x[1] === 3.5 ? Math.max(m, n(x)) : m, 0), top = l.reduce((m, x) => x[1] < 3.5 && x[1] > 2.5 ? Math.max(m, n(x)) : m, 0); if (l.some((x) => x[1] === 4 && n(x) * 10 < most)) { for (const x of l) if (x[1] === 4 && n(x) * 10 < most) x[1] = 3.5; sort(); }   // (nor does a little-known Ocean's 11 come before Ocean's Eleven)
    for (const x of l) { if (x[1] < 3.5) break; if (foldName(x[0].title) !== q && (one++ || n(x) < top)) { x[1] = 3; one = 2; } }
    return (one > 1 ? sort() : l).map((x) => x[0]);
  };
  const known = (t) => t.s.length > 0 || t.pop > 0;   // it streams here, or it's in the hourly files: not one only the search service has heard of
  // near: what sift found. said: the search service's answer, best first (none until it comes). The names here that are what's typed, or start with it, then the rest of its answer.
  // Its first leads when nothing here is called that, or only something few have heard of is (endgame, no way home)
  function merge(near, said, q) {
    const h = (t) => answers(t, q); if (ending(q).year) said = [...said].sort((a, b) => (h(b) > 3) - (h(a) > 3));   // (dune 1984: the one from that year)
    const on = near.filter((t) => known(t) && h(t) > 2), named = on.filter((t) => h(t) > 3), t = said[0], n = t ? h(t) : 0, sure = (x) => known(x) || h(x) > 2 || x.r > 0;   // (the service only gives a score with twenty votes behind it)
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
    if (!p) return false; const h = hit(p.name, q), of = l.filter((t) => known(t) && (t.v >= 100 || t.pop > 1)), best = Math.max(0, ...of.map((t) => answers(t, q)));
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
  const find = window.tnFind = { core, fold, foldName, sameName, hit, sift, merge, series, slips, reach, source: null, open, says, get on() { return on; }, fresh: () => { if (on && !due) due = requestAnimationFrame(() => { due = 0; show(); }); } };

  // Kept light: every title (a big file) is only fetched once you type; each letter looks through what the last one found; and posters out of sight wait

  // ---------- titles for the pages of their own ----------
  function files() {
    const T = new Map(), get = (n) => fetch(`data/${n}.json`, { signal: AbortSignal.timeout?.(n === 'all' ? 18e4 : 6e4) }).then((r) => r.ok ? r.json() : null).catch(() => null), day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }), today = day.format(new Date()), l = (x) => Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : [];
    const put = (k, x) => { const t = T.get(k); if (!t) T.set(k, { k, type: k[0] === 'm' ? 'movie' : 'tv', s: [], ...x }); else for (const f in x) if (x[f] && !(Array.isArray(x[f]) ? t[f]?.length : t[f])) t[f] = x[f]; return T.get(k); };
    const card = (x) => put(`${x.type === 'tv' ? 't' : 'm'}${x.id}`, { title: curl(String(x.title || '')), year: +x.year || +String(x.date || '').slice(0, 4) || null, img: file(x.poster), s: x.service ? [x.service] : [] });
    let sets = [], hot = [], began = 0, ready = false, full = false, asOf = 0, lock, no18, hid;
    const rules = () => { if (Date.now() - asOf > 300) { asOf = Date.now(); lock = st.get('tenner-lock') === '1'; no18 = st.prefs.get().no18; hid = st.hidden.map(); } };   // (read again now and then, not for every title)
    const self = {
      size: () => T.size, titles: () => T.values(), get: (k) => T.get(k), sets: () => sets, ready: () => ready, busy: () => began === 2 && !full,   // busy: every title is still on its way
      ok: (t) => { rules(); return !!t?.img && !hid[t.k]?.[0] && !(no18 && ['18', 'R18', '', undefined].includes(t.c)) && (!lock || t.c === 'U' || t.c === 'PG'); },
      take: (d) => l(d.results).filter((x) => /^[mt]\d+$/.test(x.k)).map((x) => put(x.k, { title: curl(String(x.title || '')), year: +x.year || null, r: +x.rating || 0, img: file(x.poster) })),
      hot: () => hot,
      start() {
        if (began) return; began = 1;
        const top = get('trending').then((d) => { const o = d?.overall || {}; for (const s of l(d?.services)) for (const w of ['tv', 'movie']) for (const x of l(s[w])) if (x.id) { const t = card({ ...x, type: w }); if (!t.s.includes(s.key)) t.s = [...t.s, s.key]; } hot = [...Array(10).keys()].flatMap((i) => [['tv', l(o.tv)[i]], ['movie', l(o.movie)[i]]]).filter(([, x]) => x?.id).map(([type, x]) => card({ ...x, type })); find.fresh(); });
        top.then(async () => { rules(); if (lock || no18) for (const [k, x] of Object.entries((await get('titles'))?.items || {})) if (T.has(k)) T.get(k).c ||= x?.c; }).catch(() => {}).then(() => { ready = true; find.fresh(); });   // (that list comes without ratings)
        get('collections').then((d) => { sets = l(d?.groups).flatMap((g) => l(g.items).filter((c) => /^[a-z0-9-]{1,40}$/.test(c.id) && Array.isArray(c.k)).map((c) => ({ id: c.id, in: g.id, of: c.of, k: c.k, name: String(c.name || ''), get pic() { return file(`/${lock ? c.f || '' : c.b}.jpg`); }, get n() { rules(); return full ? c.k.filter((k) => self.ok(T.get(k))).length : lock || no18 ? 0 : c.k.length; } }))); find.fresh(); });
      },
      again() { if (!full) { began = 0; ready = false; self.start(); } },
      more() {
        if (began > 1) return; began = 2; get('all').then(async (d) => { const n = d?.t?.length; if (!n || !['n', 'd', 'i', 's', 'c'].every((f) => d[f]?.length === n) || !Array.isArray(d.ck) || !Array.isArray(d.sk)) { began = 3; setTimeout(() => { began = 1; }, 15e3); find.fresh(); return; }   // (asked for again in a while)
          const on = new Map(); let at = performance.now();
          for (let i = 0; i < n; i++) { if (i % 64 === 63 && performance.now() - at > 8) { await new Promise((r) => setTimeout(r)); at = performance.now(); }   // a little at a time, so typing never sticks
            const id = d.t[i], b = d.s[i], t = put((id < 0 ? 't' : 'm') + Math.abs(id), { title: curl(String(d.n[i] || '')), year: +String(d.d[i] || '').slice(0, 4) || null, img: `/${d.i[i]}${String(d.i[i]).includes('.') ? '' : '.jpg'}` }); t.c = d.ck[d.c[i]] || ''; if (!on.has(b)) on.set(b, d.sk.filter((x, j) => b & 1 << j)); t.s = on.get(b); t.pop = 1 - i / n; t.v = +d.v?.[i] || 0; sameName(t.title); } full = true; find.fresh(); });
      },
      all: (q) => { location.href = `./#q=${encodeURIComponent(q)}`; },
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
  let src, on = false, q = '', settled = '', typing = 0, told = '', telling = 0, due = 0, drawn = '', nearFor = ['', 0], near = [], at = '';
  const side = app.querySelector('.side'), $ = (x) => side.querySelector(x), slim = matchMedia('(max-width:1100px)'), MOST = 20;   // slim: no room for a list in the menu as it stands
  const line = (key, to, pic, name, sub, c = '', ico = '') => [key, `<a class="ht${c}" href="./${esc(to)}" data-a="go" data-v="${esc(to)}"><span class="ps">${pic ? `<img src="${IMG}${pic}" alt="" decoding="async" loading="lazy">` : ''}</span><span class="tx"><span class="nm">${esc(name)}</span><span class="sb">${ico}<span>${esc(sub)}</span></span></span></a>`];
  const title = (t) => { const mine = st.services.get(), k = t.s.find((x) => mine.includes(x)) || t.s[0]; return line(t.k, `?t=${t.k}`, t.img && `w154${esc(t.img)}`, t.title, [W[t.type], t.year].filter(Boolean).join(', '), '', k ? `<img class="ico" src="svc/${esc(k)}.${k === 'free' ? 'svg' : 'webp'}" alt="">` : ''); };
  const face = (p) => line(`p${p.id}`, `?p=${p.id}`, `w185${esc(file(p.photo))}`, p.name, st.get('tenner-lock') === '1' || st.prefs.get().no18 ? p.dept : p.known?.[0] || p.dept || '', ' who');
  const set = (c) => line(`set-${c.id}`, `#collection/${c.id}`, c.pic && `w300${esc(c.pic)}`, c.name, `Collection, ${c.n} title${c.n === 1 ? '' : 's'}`);
  function look() {
    let now = fold(q) || q.trim().toLowerCase(), words = q.trim();
    if (!now) { const l = src.hot().filter(src.ok); return { rows: l.map(title), head: 'Trending', wait: !l.length && !src.ready() }; }   // (the slim menu and a phone's, before you type)
    src.more(); const n = src.size(), [was, had] = nearFor;   // (a word that carries on from the last can only be in what that found, unless more titles have come, or it now means something else: seve, seven, 7)
    if (was !== now || had !== n) { const wasSame = same(was); nearFor = [now, n, words]; near = sift(was && had === n && !ending(now).name && now.startsWith(was) && wasSame.length > 1 && sameAs(now).startsWith(wasSame) ? near : src.titles(), now); }
    if (!near.length && core(words) !== words) { nearFor[2] = core(words); near = sift(src.titles(), fold(nearFor[2]) || nearFor[2].toLowerCase()); }
    if (nearFor[2] !== words && core(words) === nearFor[2]) { words = nearFor[2]; now = fold(words) || words.toLowerCase(); }
    let l = near.filter(src.ok), people = [], busy = now.length > 1, failed = false;
    if (busy && settled === q) {
      const path = `/search?q=${encodeURIComponent(words)}`, r = ask(path), p = ask(`/people?q=${encodeURIComponent(words)}`); busy = r === undefined || p === undefined; failed = r === null;
      const said = (asked.get(path)?.l || []).filter(src.ok); l = merge(l, said, now); if (!busy) l = [...new Set([...slips(src.titles(), n, now, l).filter(src.ok), ...l])];
      people = (p?.results || []).filter((x) => file(x.photo) && x.pop > 1).slice(0, 3);
    }
    if (now.length > 1) l = series(l, src.sets(), (k) => { const t = src.get(k); return src.ok(t) ? t : null; }, now); const sets = now.length > 1 ? src.sets().filter((c) => hit(c.name, now) > 1 && c.n) : [];
    const lead = l.slice(0, star(people[0], l, now) ? 0 : 5), top = l.some((t) => known(t) && hit(t.title, now) >= 3.5) ? [] : sets.filter((c) => c.in !== 'series' && hit(c.name, now) >= 3.5).slice(0, 1);
    const rows = [...(lead.length ? top : []).map(set), ...lead.map(title), ...people.map(face), ...sets.slice(0, 2).filter((c) => !lead.length || !top.includes(c)).map(set), ...l.slice(lead.length, MOST).map(title)];
    return { rows, n: l.length + people.length + sets.length, wait: (busy || src.busy()) && !rows.length, failed };
  }
  function show() {
    const box = $('.hits'); if (!box) return; const d = look(), now = d.rows.map((r) => r[1]).join('') || (d.wait ? 'wait' : `none${d.failed}`), words = !q.trim() ? '' : d.wait ? 'Searching…' : d.failed && !d.rows.length ? 'Search couldn’t load' : `${d.n || 'No'} result${d.n === 1 ? '' : 's'}`;
    if (drawn !== now || !box.firstChild) {
      drawn = now; const old = new Map([...box.children].filter((x) => x.dataset.k).map((x) => [x.dataset.k, x])), used = document.activeElement?.dataset?.k, make = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstChild; };
      if (d.rows.length) {
        const put = d.rows.map(([k, html]) => { let x = old.get(k); if (x?._h !== html) { x = make(html); x._h = html; x.dataset.k = k; } return x; });
        box.replaceChildren(...(d.head ? [make(`<h2>${d.head}</h2>`)] : []), ...put, ...(d.head ? [] : [make('<button type="button" class="btn every">See All Results</button>')])); if (box._q !== q) box.scrollTop = 0; box._q = q; if (used && !box.contains(document.activeElement)) box.querySelector(`[data-k="${CSS.escape(used)}"]`)?.focus({ preventScroll: true });
        box.querySelectorAll('img:not([data-ok])').forEach((i) => { if (i.complete && i.naturalWidth) i.dataset.ok = ''; });
      } else if (d.wait) box.innerHTML = '<span class="ht" aria-hidden="true"><span class="ps gh"></span></span>'.repeat(5);
      else box.innerHTML = `<div class="none"><h2>${d.failed ? 'Search Couldn’t Load' : 'No Matches'}</h2><p class="dim">${d.failed ? 'Check your connection, then try again.' : st.get('tenner-lock') === '1' ? 'Family Mode only shows titles rated U or PG.' : 'Check the spelling, or try fewer words.'}</p>${d.failed ? '<button type="button" class="btn again">Try Again</button>' : ''}</div>`;
    }
    const tell = q + words; if (tell !== told) { told = tell; clearTimeout(telling); telling = setTimeout(() => { const s = $('.look [role=status]'); if (s) s.textContent = words; }, 700); }   // (said once you pause, not at every letter)
  }

  // ---------- opening and closing ----------
  // On a phone it's a step of its own, so Back closes it. The step remembers what you'd looked for (find), so Back from something it found, or a reload, brings it back
  const pane = app.querySelector('.pane'), inp = () => $('.look input'), blocked = () => !!document.querySelector('dialog[open]') || app.classList.contains('way-in');
  const mark = () => { if (history.state?.find) history.replaceState({ ...history.state, find: { q, y: $('.hits').scrollTop } }, ''); };
  function list(yes) { if (yes) { src ||= find.source || files(); src.start(); } on = yes; app.classList.toggle('seeking', yes); pane.inert = yes && small.matches; if (yes) show(); }
  function open() {
    if (blocked()) return; if (slim.matches && find.source?.box()) return;   // (Browse has a box of its own for these)
    if (small.matches && !on && !history.state?.find) history.pushState({ ...history.state, n: (history.state?.n || 0) + 1, find: {} }, ''); at = location.href;
    if (slim.matches || (q.trim() && !find.source?.page(null))) list(true); inp().focus({ preventScroll: true }); inp().select();
  }
  function again(f) { q = settled = inp().value = f.q || ''; at = location.href; list(true); $('.hits').scrollTop = f.y || 0; }   // (a phone's keyboard stays away)
  function wipe() { clearTimeout(typing); q = settled = inp().value = ''; if (find.source?.page('')) return; if (!slim.matches) list(false); else if (on) show(); }
  function leave() { if (slim.matches && inp()) { q = settled = inp().value = ''; inp().blur(); } if (on && small.matches && history.state?.find) history.back(); else list(false); }
  function says(w) { const i = inp(); if (!i || (w === null && said === null)) return; said = w; if (i.value !== (w || '')) { q = settled = i.value = w || ''; if (on && !slim.matches) list(false); } }   // the words Browse is showing. Anywhere else (null) it's only emptied as you leave Browse
  let said = null;
  const all = () => { if (!q.trim()) return; mark(); src ||= find.source || files(); list(false); src.all([...q.trim()].slice(0, 80).join('')); };

  side.addEventListener('input', (e) => { if (e.target !== inp()) return; q = e.target.value; if (find.source?.page(q)) return; clearTimeout(typing); if (!slim.matches && !q.trim()) { list(false); return; } typing = setTimeout(() => { settled = q; mark(); if (on) show(); }, 220); list(true); });
  side.addEventListener('focusin', (e) => { if (e.target !== inp() || on || slim.matches) return; if (q.trim() && !find.source?.page(null)) list(true); setTimeout(() => inp().select()); });
  side.addEventListener('click', (e) => {
    if (slim.matches && !on && e.target.closest('.find')) { e.preventDefault(); open(); return; }
    const x = e.target.closest('.look button'); if (e.target.closest('.ht[href]')) { if (e.metaKey || e.ctrlKey || e.shiftKey) return; mark(); if (document.activeElement === inp()) inp().blur(); setTimeout(() => list(false)); return; } if (!x) return; e.preventDefault();
    if (x.matches('.every')) all(); else if (x.matches('.again')) { asked.clear(); src.again(); inp().focus(); show(); } else if (slim.matches) leave(); else { wipe(); inp().focus(); }
  });
  side.addEventListener('keydown', (e) => {
    if (!e.target.closest('.look') || e.isComposing || e.keyCode === 229) return; const l = [...side.querySelectorAll('.ht[href]')], i = l.indexOf(e.target), to = { ArrowDown: i + 1, ArrowUp: i - 1 }[e.key];   // still choosing characters (Safari only says so with 229)
    if (e.key === 'Escape') { if (slim.matches ? !on : !q) return; e.preventDefault(); e.stopPropagation(); if (slim.matches) leave(); else { wipe(); inp().focus(); } }
    else if (e.key === 'Enter' && e.target === inp()) { e.preventDefault(); if (!on && slim.matches) open(); else if (!find.source?.page(q)) all(); }
    else if (on && to !== undefined && l.length) { e.preventDefault(); if (to < 0) inp().focus(); else l[to]?.focus(); }
  });
  side.addEventListener('load', (e) => { e.target.dataset.ok = ''; }, true); side.addEventListener('touchmove', (e) => { if (e.target.closest('.hits')) inp().blur(); }, { passive: true });   // the keyboard makes room as you scroll
  addEventListener('pointerdown', (e) => { if (on && !small.matches && !e.target.closest('.side,dialog')) { if (slim.matches) leave(); else list(false); } });   // the menu comes back; the words stay in the box
  addEventListener('popstate', (e) => { const f = history.state?.find; if (f && small.matches) setTimeout(() => again(f)); else if (on) { if (at === location.href && small.matches) e.stopImmediatePropagation(); list(false); } });   // (first to hear of it: the page under it hasn't changed)
  addEventListener('pageshow', () => setTimeout(() => { if (history.state?.find && small.matches) again(history.state.find); else if (!on && !said && inp()?.value) inp().value = q; })); slim.addEventListener('change', () => { if (on) leave(); }); small.addEventListener('change', () => { if (on) list(false); });

  addEventListener('click', (e) => { if (e.target.closest?.('[data-find]') && !(e.metaKey || e.ctrlKey)) { e.preventDefault(); open(); } }, true);   // (heard first: a tap that redraws the bar can leave a search button where another one was)
  addEventListener('keydown', (e) => { const mod = e.metaKey || e.ctrlKey, k = e.key?.toLowerCase(); if ((k === 'k' && mod) || (k === '/' && !mod && !e.target.closest?.('input,textarea,select'))) { if (blocked()) return; e.preventDefault(); open(); } });
})();
