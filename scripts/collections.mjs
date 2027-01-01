// Browse's collections, made each day from the full catalogue (fetch-catalogue.mjs) into site/data/collections.json: which titles are in each.
// A collection shows once five of its titles are streaming here (three for a film series). To add one, add a line; TMDB's ids and
// Wikidata's are checked against the name beside them, so a wrong one is left out with a warning.
import { readFile, writeFile } from 'node:fs/promises';
import { tmdb, pool, warn, getJSON } from './fetch-data.mjs';
import { wonBy } from './winners.mjs';

const G = { action: 28, adventure: 12, animation: 16, comedy: 35, family: 10751, horror: 27, war: 10752, western: 37, documentary: 99, music: 10402 };
const has = (x, ...g) => g.some((n) => x.g.includes(G[n])), film = (x) => x.k[0] === 'm', score = (x) => (x.r * x.v + 63 * 300) / (x.v + 300), years = (a, b) => (x) => film(x) && x.d >= a * 1e4 && x.d < (b + 1) * 1e4 && x.r >= 65 && x.v >= 500;

// won: Wikidata's award, and what it has missed is in winners.mjs. WRONG: ones it has that were only nominated
const WRONG = { 'bafta-film': ['m5801'] };
const AWARDS = [
  ['best-picture', 'Best Picture Winners', ['Q102427', 'Academy Award for Best Picture']],
  ['best-animation', 'Best Animated Feature Winners', ['Q106800', 'Academy Award for Best Animated Feature']],
  ['best-international', 'Best International Film Winners', ['Q105304', 'Academy Award for Best International Feature Film']],
  ['bafta-film', 'BAFTA Best Film Winners', ['Q139184', 'BAFTA Award for Best Film']],
  ['palme-dor', 'Palme d’Or Winners', ['Q179808', 'Palme d\'Or']],
  ['golden-lion', 'Venice Golden Lion Winners', ['Q209459', 'Golden Lion']],
  ['golden-bear', 'Berlin Golden Bear Winners', ['Q154590', 'Golden Bear']],
  ['emmy-series', 'Emmy-Winning Series', ['Q989438', 'Primetime Emmy Award for Outstanding Drama Series'], ['Q2110156', 'Primetime Emmy Award for Outstanding Comedy Series'], ['Q20714679', 'Primetime Emmy Award for Outstanding Limited Miniseries']],
  ['globe-series', 'Golden Globe-Winning Series', ['Q1255198', 'Golden Globe Award for Best Television Series – Drama'], ['Q596294', 'Golden Globe Award for Best Television Series – Musical or Comedy']],
];
// TMDB's companies: a number, or a name to look up
const STUDIOS = [['pixar', 'Pixar', 3], ['marvel', 'Marvel Studios', 420], ['ghibli', 'Studio Ghibli', 10342], ['a24', 'A24', 41077], ['disney-animation', 'Walt Disney Animation Studios', 6125], ['dreamworks', 'DreamWorks Animation', 521], ['illumination', 'Illumination', 6704], ['lucasfilm', 'Lucasfilm', 1],
  ['aardman', 'Aardman', 297], ['blumhouse', 'Blumhouse', 3172], ['working-title', 'Working Title', 10163], ['film4', 'Film4', 'Film4 Productions'], ['bbc-film', 'BBC Film', 288], ['hammer', 'Hammer', 1314], ['ealing', 'Ealing Studios', 'Ealing Studios']];
// the names a studio went by before, whose animation is its own
const ONCE = { 'disney-animation': ['Walt Disney Feature Animation', 'Walt Disney Productions'] };
const DIRECTORS = ['Steven Spielberg', 'Christopher Nolan', 'Alfred Hitchcock', 'Quentin Tarantino', 'Martin Scorsese', 'Ridley Scott', 'Stanley Kubrick', 'Wes Anderson', 'David Fincher', 'Denis Villeneuve', 'James Cameron', 'Peter Jackson', 'Tim Burton', 'Edgar Wright', 'Danny Boyle', 'Guy Ritchie', 'Joel Coen', 'Hayao Miyazaki', 'Bong Joon Ho', 'Kathryn Bigelow', 'Sofia Coppola', 'Jordan Peele', 'Spike Lee', 'Clint Eastwood', 'Francis Ford Coppola', 'Akira Kurosawa', 'Greta Gerwig', 'Ron Howard', 'Robert Zemeckis', 'Paul Thomas Anderson', 'Ken Loach', 'Michael Mann', 'Sam Mendes', 'Christopher Guest', 'Nora Ephron', 'Jane Campion'];
// film series TMDB's name doesn't suit once Collection is off the end, by its number there
const CALLED = { 31562: 'Jason Bourne', 192492: 'Jack Ryan', 24761: 'Millennium', 453993: 'Wolverine', 1156666: 'My Fault', 115575: 'Star Trek (Reboot)', 790538: 'Out of My League' };
// themes whose best known title says something else (Martial Arts had Batman, In the Courtroom Good Will Hunting): the one whose picture they have
const FACES = { 'martial-arts': 'm566525', courtroom: 'm389', 'road-trips': 'm490132', 'best-of-british': 'm346648' };
// words: TMDB's keywords, any of them; from: a country; fits: which of those count
const THEMES = [
  ['true-stories', 'Based on a True Story', { words: ['based on true story'] }], ['whodunnits', 'Whodunnits', { words: ['whodunit'] }], ['heists', 'Heists', { words: ['heist'] }], ['time-travel', 'Time Travel', { words: ['time travel'] }],
  ['space', 'Space', { words: ['space', 'spacecraft', 'outer space', 'space travel'] }], ['superheroes', 'Superheroes', { words: ['superhero'] }], ['spies', 'Spies', { words: ['spy', 'secret agent', 'espionage'] }], ['end-of-the-world', 'The End of the World', { words: ['post-apocalyptic future', 'end of the world'] }],
  ['coming-of-age', 'Growing Up', { words: ['coming of age'] }], ['robots', 'Robots and AI', { words: ['artificial intelligence (a.i.)', 'robot', 'android'] }], ['zombies', 'Zombies', { words: ['zombie'] }], ['big-monsters', 'Dinosaurs and Monsters', { words: ['dinosaur', 'giant monster', 'kaiju'] }],
  ['martial-arts', 'Martial Arts', { words: ['martial arts'] }], ['road-trips', 'Road Trips', { words: ['road trip'] }], ['courtroom', 'In the Courtroom', { words: ['courtroom', 'court case'] }], ['musicals', 'Musicals', { words: ['musical'] }], ['sport', 'For the Love of Sport', { words: ['sports', 'football (soccer)', 'boxing'], fits: (x) => x.r >= 60 && x.v >= 200 && !x.g.includes(80) }],
  ['best-of-british', 'Best of British', { from: 'GB', fits: (x) => x.r >= 70 && x.v >= 200 }], ['world-cinema', 'World Cinema', { from: 'FR|ES|IT|DE|JP|KR|DK|SE|NO|MX|BR|IN|IR|PL', foreign: true, fits: (x) => film(x) && x.r >= 72 && x.v >= 300 && !has(x, 'animation') }],
  ['fifties', 'The Fifties and Before', { fits: years(1900, 1959) }], ['sixties', 'The Sixties', { fits: years(1960, 1969) }], ['seventies', 'The Seventies', { fits: years(1970, 1979) }], ['eighties', 'The Eighties', { fits: years(1980, 1989) }], ['nineties', 'The Nineties', { fits: years(1990, 1999) }], ['noughties', 'The Noughties', { fits: years(2000, 2009) }],
];

const shown = (name) => name === 'Joel Coen' ? 'The Coen Brothers' : name;

// all: every title, by key; whole, filed: the catalogue's own searches; unknown: filled in with the names below that TMDB or Wikidata no longer knows; spare(): true while there's time left; dir: site/data/
export async function buildCollections({ all, whole, filed, base, spare, dir, today, unknown }) {
  const memo = await readFile(new URL('series.json', dir), 'utf8').then(JSON.parse).catch(() => ({})), films = memo.films || {}, sets = memo.sets || {};
  const l = [...all.values()].sort((a, b) => b.p - a.p), rank = new Map(l.map((x, i) => [x.k, i])), byPop = (a, b) => rank.get(a.k) - rank.get(b.k), groups = [], fold = (v) => v.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const titles = (keys) => [...new Set(keys)].map((k) => all.get(k)).filter(Boolean), group = (id, name) => { const g = { id, name, items: [] }; groups.push(g); return g; };
  const add = (g, id, name, list, min = 5) => { if (list.length >= min) g.items.push({ id, name, l: list }); else { console.log(`  ${name}: only ${list.length}`); if (!list.length) stay(g, name); } };
  const each = async (list, g, f) => { for (const x of list) try { await f(x, g); } catch (e) { warn('Collections', `no ${Array.isArray(x) ? x[1] : x} (${e.message})`); if (e.unknown || /^404\b/.test(e.message)) unknown.add(Array.isArray(x) ? x[1] : x); stay(g, Array.isArray(x) ? x[1] : x); } };
  // one that couldn't be made this time stays as it was last time
  const last = await readFile(new URL('collections.json', dir), 'utf8').then(JSON.parse).catch(() => null), held = new Set(), before = (g, name) => last?.groups?.find((x) => x.id === g.id)?.items.find((x) => x.name === shown(name));
  const stay = (g, name) => { const c = before(g, name); if (c && !g.items.some((x) => x.id === c.id)) { g.items.push({ id: c.id, name: c.name, l: titles(c.k) }); held.add(name); } };
  const nobody = (why) => Object.assign(new Error(why), { unknown: true });

  // ---------- film series: which one a film belongs to comes one film at a time, so the answers are kept ----------
  const ask = l.filter((x) => film(x) && x.v >= 400 && !(today - films[x.k]?.[1] < 120)).sort((a, b) => (films[a.k]?.[1] || 0) - (films[b.k]?.[1] || 0) || b.v - a.v);
  let asked = 0; await pool(ask.map((x) => async () => { if (!spare()) return; try { const d = await tmdb(`/movie/${x.k.slice(1)}`); if (!d?.id) return; films[x.k] = [d.belongs_to_collection?.id || 0, today]; asked++; } catch { /* next time */ } }), 24);
  const ids = [...new Set(Object.values(films).map((f) => f[0]).filter(Boolean))], due = ids.filter((id) => !(today - sets[id]?.at < 30));
  await pool(due.map((id) => async () => { if (!spare()) return; try { const c = await tmdb(`/collection/${id}`, { language: 'en-GB' }); if (!c?.id || !c.parts?.length) return; sets[id] = { n: c.name, k: (c.parts || []).filter((p) => p.release_date && Date.parse(p.release_date) < Date.now() && !p.adult).sort((a, b) => a.release_date < b.release_date ? -1 : 1).map((p) => `m${p.id}`), at: today }; } catch { /* next time */ } }), 24);
  const series = { id: 'series', name: 'Film Series', items: [] };
  for (const [id, c] of Object.entries(sets)) { const t = titles(c.k); if (t.length >= 3) series.items.push({ id: `s${id}`, name: CALLED[id] || c.n.replace(/\s*(\(.*\)|collection|film series|saga|- collezione)\s*$/i, '').replace(/\s*(collection)\s*$/i, '') || c.n, l: t, of: c.k.length }); }
  series.items.sort((a, b) => b.l.reduce((n, x) => n + x.v, 0) - a.l.reduce((n, x) => n + x.v, 0));
  console.log(`series: ${asked} of ${ask.length} films asked about, ${due.length} series due, ${series.items.length} to show`);

  // ---------- award winners ----------
  const awards = group('awards', 'Award Winners');
  const ask2 = async (q) => (await getJSON(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, { 'user-agent': 'Tenner/1.0 (https://tenner.stream)', accept: 'application/sparql-results+json' }, 3)).results.bindings;
  try {
    const got = await ask2(`SELECT ?a ?l ?m ?t WHERE { VALUES ?a { ${AWARDS.flatMap((a) => a.slice(2)).map(([q]) => `wd:${q}`).join(' ')} } ?a rdfs:label ?l . FILTER(LANG(?l) = "en") ?x wdt:P166 ?a . OPTIONAL { ?x wdt:P4947 ?m } OPTIONAL { ?x wdt:P4983 ?t } FILTER(BOUND(?m) || BOUND(?t)) }`);
    if (!got.length) throw new Error('an empty answer');
    for (const [id, name, ...from] of AWARDS) {
      const ok = from.filter(([q, label]) => { const b = got.find((x) => x.a.value.endsWith(`/${q}`)); const right = b && fold(b.l.value) === fold(label); if (!right) { warn('Collections', `${q} is ${b?.l.value || 'nothing'}, not ${label}`); unknown.add(label); } return right; }).map(([q]) => q);
      const was = ok.length < from.length ? before(awards, name)?.k || [] : []; if (was.length) for (const [, label] of from) held.add(label);   // (an award renamed: last time's winners stay)
      add(awards, id, name, titles([...was, ...got.filter((x) => ok.some((q) => x.a.value.endsWith(`/${q}`))).flatMap((x) => [x.m && `m${x.m.value}`, x.t && `t${x.t.value}`]).filter((k) => k && !WRONG[id]?.includes(k)), ...l.filter((x) => wonBy(film(x), x.n, Math.floor(x.d / 1e4)).some((w) => w.id === id)).map((x) => x.k)]).filter((x) => x.v >= 20).sort((a, b) => b.d - a.d));
    }
  } catch (e) { warn('Collections', `no awards today (${e.message}); the last ones stay`); awards.keep = true; }
  const awardsAt = awards.keep ? last?.awardsAt || last?.generatedAt : new Date().toISOString();
  if (series.items.length) groups.push(series);

  // ---------- studios, directors and themes ----------
  const inAll = async (q, types = ['movie', 'tv']) => { const out = []; for (const type of types) for (const r of await whole(type, { ...base, ...q })) out.push(type[0] + r.id); return titles(out).sort(byPop); };
  await each(STUDIOS, group('studios', 'Studios'), async ([id, name, num], g) => {
    if (typeof num === 'string') { const f = (await tmdb('/search/company', { query: num })).results?.filter((c) => fold(c.name) === fold(num)).map((c) => c.id); if (!f?.length) throw nobody('TMDB doesn’t know it'); return add(g, id, name, (await inAll({ with_companies: f.join('|') })).filter((x) => x.v >= 20).slice(0, 200)); }
    const c = await tmdb(`/company/${num}`); if (!fold(c.name).includes(fold(name).slice(0, 8)) && !fold(name).includes(fold(c.name).slice(0, 8))) throw nobody(`company ${num} is ${c.name}`);
    const was = []; for (const n of ONCE[id] || []) was.push(...((await tmdb('/search/company', { query: n })).results || []).filter((x) => fold(x.name) === fold(n)).map((x) => x.id));
    add(g, id, name, (await inAll({ with_companies: [num, ...was].join('|') })).filter((x) => x.v >= 20 && (!was.length || has(x, 'animation'))).slice(0, 200));
  });
  await each(DIRECTORS, group('directors', 'Directors'), async (name, g) => {
    const p = (await tmdb('/search/person', { query: name })).results?.find((x) => fold(x.name) === fold(name) && x.known_for_department === 'Directing') || (await tmdb('/search/person', { query: name })).results?.find((x) => fold(x.name) === fold(name)); const num = p?.id || before(g, name)?.id.slice(1); if (!num) throw nobody('TMDB doesn’t know them');
    const c = await tmdb(`/person/${num}/movie_credits`); add(g, `d${num}`, shown(name), titles((c.crew || []).filter((x) => x.job === 'Director').map((x) => `m${x.id}`)).filter((x) => x.v >= 50 && x.n !== 'The Tragedy of Macbeth' && !has(x, 'documentary', 'music')).sort(byPop), 4);
  });
  await each(THEMES, group('themes', 'Themes and Eras'), async ([id, name, o], g) => {
    let t = o.words ? titles(await filed(o.words)) : o.from ? await inAll({ with_origin_country: o.from }, o.foreign ? ['movie'] : undefined) : l;
    if (o.foreign) t = t.filter((x) => x.o !== 'en');   // (The Fifth Element is French, but in English)
    add(g, id, name, t.filter(o.fits || ((x) => x.r >= 60 && x.v >= 200)).sort((a, b) => score(b) - score(a)).slice(0, 150).sort(byPop));
  });

  // each one's picture is its best known title's, and no two share one. Not an 18's while there's another
  const used = new Set(), usedF = new Set();
  for (const g of groups) for (const c of g.items) { const by = c.l.filter((x) => x.b).sort((a, b) => b.v - a.v), t = by.find((x) => x.k === FACES[c.id]) || by.find((x) => !used.has(x.k) && x.c && !['18', 'R18'].includes(x.c)) || by.find((x) => !used.has(x.k)) || by[0]; if (t) { used.add(t.k); c.b = t.b; }
    const kind = [t, ...by].filter((x) => x && ['U', 'PG'].includes(x.c)), f = kind.find((x) => x === t || !usedF.has(x.k)) || kind[0]; if (f) { usedF.add(f.k); c.f = f.b; } }   // Family Mode's: from a U or a PG
  const out = groups.map((g) => g.keep ? last?.groups?.find((x) => x.id === g.id) : { id: g.id, name: g.name, items: g.items.filter((c) => c.b).map((c) => ({ id: c.id, name: c.name, b: c.b, f: c.f || '', k: c.l.map((x) => x.k), ...(c.of > c.l.length ? { of: c.of } : {}) })) }).filter(Boolean).map((g) => {   // a day when much of a group couldn't be read keeps the last one, for a week at most
    const was = last?.groups?.find((x) => x.id === g.id); if (g === was || !was || g.items.length >= was.items.length * .8 || Date.now() - Date.parse(was.kept || new Date()) > 7 * 864e5) return g;
    warn('Collections', `${g.name}: only ${g.items.length} of ${was.items.length}, so the last ones stay`); return { ...was, kept: was.kept || new Date().toISOString() };
  }).filter((g) => g.items.length);
  console.log(`collections: ${out.map((g) => `${g.name} ${g.items.length}`).join(', ')}`);
  if (process.argv.includes('--occasions')) for (const g of out) for (const c of g.items.slice(0, 60)) console.log(`  [${g.id}] ${c.name} (${c.k.length}${c.of ? ` of ${c.of}` : ''}): ${c.k.slice(0, 7).map((k) => all.get(k).n).join(' | ')}`);
  for (const k of Object.keys(films)) if (!all.has(k)) delete films[k];
  const live = new Set(Object.values(films).map((f) => String(f[0]))); for (const id of Object.keys(sets)) if (!live.has(id)) delete sets[id];
  await writeFile(new URL('series.json', dir), JSON.stringify({ films, sets }));
  if (out.length < 3) throw new Error('hardly any');
  await writeFile(new URL('collections.json', dir), JSON.stringify({ generatedAt: new Date().toISOString(), awardsAt, groups: out, ...(held.size ? { held: [...held] } : {}), unknown: Object.fromEntries([...unknown].map((x) => [x, last?.unknown?.[x] || new Date().toISOString()])) }));
}
