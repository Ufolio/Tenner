// Finds what you meant when a search is misspelt or half remembered. Used by /search and /people in index.js.
const UA = 'Tenner/1.0 (https://tenner.stream)';
const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'on', 'to', 'at', 'for', 'with', 'part', 'movie', 'film', 'show', 'series', 'tv']);
const fold = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
// one word is within so many slips of another (a letter wrong, missing, extra or swapped)
function near(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  let pp = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], pp[j - 2] + 1);
      low = Math.min(low, cur[j]);
    }
    if (low > max) return false;
    pp = prev;
    prev = cur;
  }
  return prev[b.length] <= max;
}
const words = (q) => {
  const all = fold(q).split(' ').filter(Boolean), w = all.filter((x) => !STOP.has(x));
  return w.length ? w : all;
};
const slip = (w) => w.length > 7 ? 2 : w.length > 3 ? 1 : 0;
// how much of a search a name covers, 0 to 1, forgiving a slip or two in the longer words
function fits(name, q) {
  const tw = fold(name).split(' '), qw = words(q);
  if (!qw.length) return 0;
  const joined = tw.join('');
  let hit = 0;
  for (const w of qw) if (tw.some((t) => t === w || w.length > 2 && t.startsWith(w) || slip(w) && near(w, t, slip(w))) || w.length > 5 && joined.includes(w)) hit++;
  return hit / qw.length;
}
// Wikipedia's own "did you mean", and the articles it finds
async function wikiGuess(q, fetcher) {
  try {
    const p = new URLSearchParams({ action: 'query', list: 'search', srsearch: q, srinfo: 'suggestion', srprop: '', srlimit: '3', srnamespace: '0', format: 'json' });
    const r = await fetcher(`https://en.wikipedia.org/w/api.php?${p}`, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(2500) });
    if (!r.ok) return { fix: null, names: [], failed: true };
    const d = await r.json(), fix = d.query?.searchinfo?.suggestion || null;
    const names = (d.query?.search || []).map((h) => String(h.title || '').replace(/\s*\([^)]*\)\s*$/, '').trim()).filter(Boolean);
    return { fix, names };
  } catch {
    return { fix: null, names: [], failed: true };
  }
}
// when nothing TMDB found covers the whole search, try better spellings and its longest words
// (poor: somebody it asked didn't answer, so this isn't kept for long)
export async function smarter(body, q, ask, fetcher = fetch) {
  const name = (x) => x.title || x.name || '', id = (x) => x.k || x.id, list = body?.results || [];
  if (list.some((x) => fits(name(x), q) === 1)) return body;
  const qw = words(q), need = qw.length > 1 ? (qw.length - 1) / qw.length : 1;
  const wiki = await wikiGuess(q, fetcher);
  const tries = [];
  for (const g of [wiki.fix, ...wiki.names].filter(Boolean)) if (fold(g) !== fold(q) && !tries.some(([t]) => fold(t) === fold(g))) tries.push([g, need]);
  if (qw.length > 1) for (const w of qw.filter((w2) => w2.length > 3).sort((a, b) => b.length - a.length).slice(0, 2)) tries.push([w, 1]);
  if (!tries.length) return wiki.failed ? { ...body, poor: true } : body;
  const answers = await Promise.all(tries.slice(0, 5).map(([t]) => ask(t).catch(() => null)));
  const poor = wiki.failed || answers.some((a) => !a) ? { poor: true } : {}, seen = new Set(), found = [];
  answers.forEach((a, n) => (a?.results || []).forEach((x, i) => {
    const f = fits(name(x), q);
    if (f >= tries[n][1] && f > 0 && !seen.has(id(x))) {
      seen.add(id(x));
      found.push([x, f, n, i]);
    }
  }));
  if (!found.length) return { ...body, ...poor };
  found.sort((a, b) => b[1] - a[1] || a[2] - b[2] || a[3] - b[3]);
  const best = found.map(([x]) => x), keep = best.concat(list.filter((x) => !seen.has(id(x)))).slice(0, Math.max(20, list.length));
  return { ...body, results: keep, ...poor };
}
