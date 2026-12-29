// Which titles answer what's typed, and in what order. Where you type it and where it's shown are in tenner.js (`seek`)
(() => {
  const { API } = window.tnStore;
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
  // 502: TMDB was too busy for it. That passes in a moment, so it's asked twice more before anyone's told
  const reach = (path, waits = [700, 1500]) => fetch(API + path, { signal: AbortSignal.timeout?.(15e3) }).then((r) => r.ok ? r.json()
    : r.status === 502 && waits.length ? new Promise((y) => { setTimeout(y, waits[0]); }).then(() => reach(path, waits.slice(1))) : Promise.reject(r.status));

  window.tnFind = { core, fold, foldName, sameName, hit, sift, merge, series, slips, reach };
})();
