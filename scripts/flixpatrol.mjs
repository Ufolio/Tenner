// FlixPatrol's daily UK Top 10s, by service: what's really being watched, from the services' own Top 10s. Paid for (their Start plan),
// and shown with their permission as long as they're credited with a link, so every chart from here says so on the site.
// The plan allows about 1,000 calls a month, so each service is asked for a few times a day until that day's chart is in, two or three times more as it's put right, and never past
// the caps below (every six hours is four times a day for six services, inside the 29, so a chart that comes late in the day is still found). The answers are kept in data/flixpatrol.json. Whatever's missing, late or odd, Tenner's own way of ranking stands in.
const API = 'https://api.flixpatrol.com/v2', V = 2, A_DAY = 29, A_MONTH = 900;   // (29 a day is under the 900 in the longest month, so there's always some left for its last days)
// their number for each service, checked against its name before it's trusted
const CO = {
  netflix: ['cmp_IA6TdMqwf6kuyQvxo9bJ4nKX', /^netflix$/i], disney: ['cmp_oGtsgdpOrjIu3XzTEnWPt87Y', /^disney\s?(\+|plus)$/i], prime: ['cmp_qypvowjqFhEIpCc0HlQ6VoYk', /^(amazon )?prime( video)?$/i],
  hbomax: ['cmp_6UhCvnTeRkgZUtcNGslX9bJL', /^(hbo )?max$/i], paramount: ['cmp_riMmDaNhomIc4J2dWGQPKbkZ', /^paramount\s?(\+|plus)$/i], appletv: ['cmp_VvmYc7OphiUds0Hgjbz5MESn', /^apple tv\s?(\+|plus)?$/i],
  now: ['cmp_PtNWruDVbWTRq7LrfwOyYgjX', /^now( tv)?$/i], discovery: ['cmp_TEbgtm4EANJkiftU2bpG5gLo', /^discovery\s?(\+|plus)$/i],
};
const ukDate = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
const open = (x) => x && typeof x === 'object' && x.data && !Array.isArray(x.data) ? x.data : x || {}, idOf = (x) => typeof x === 'string' ? x : open(x).id;
const shapeOf = (x, n = 0) => Array.isArray(x) ? `[${x.length ? shapeOf(x[0], n + 1) : ''}]` : x && typeof x === 'object' ? n > 3 ? '{}' : `{${Object.entries(x).map(([k, v]) => `${k}:${shapeOf(v, n + 1)}`).join(',')}}` : typeof x;   // for the log: what came, without what it says

// one service's rows -> { date, at: { tv, movie }, tv: [[TMDB id or null, title]], movie: … }: each list from the newest day it's whole on
export function readRows(list, co, uk, today) {
  const days = {};
  for (const x of list) {
    const r = open(x), m = open(r.movie), at = [].concat(r.date || {})[0], day = String(at?.from || r.date || '').slice(0, 10), n = +r.ranking, type = +r.type;
    if ((idOf(r.company) || co) !== co || (idOf(r.country) || uk) !== uk || !/^\d{4}-\d\d-\d\d$/.test(day) || day > today || !(n >= 1 && n <= 10) || ![1, 2, 3].includes(type) || !m.title) continue;
    const plain = !idOf(r.language) && !idOf(r.origin); ((days[day] ||= {})[type] ||= []).push({ n, plain, kind: type === 2 ? 'movie' : type === 3 ? 'tv' : { 1: 'movie', 2: 'tv' }[+m.type], id: +m.tmdbId || null, title: String(m.title).slice(0, 200) });
  }
  // a whole list runs 1, 2, 3 … with one title at each place. (Rows for one language's titles would double up: the plain ones are used)
  const whole = (l = []) => { const p = l.some((x) => x.plain) ? l.filter((x) => x.plain) : l; p.sort((a, b) => a.n - b.n); return p.length >= 5 && p.every((x, i) => x.n === i + 1) ? p : null; };
  const got = { date: '', at: {}, tv: [], movie: [] }, mixed = new Set();   // (mixed: shows and films share one list, so theirs are short anyway)
  for (const day of Object.keys(days).sort().reverse()) {
    const d = days[day], both = whole(d[1]), part = (kind) => { const l = both?.filter((x) => x.kind === kind); return l?.length >= 5 ? l : null; };   // (some services publish one list of shows and films together)
    for (const [kind, l] of [['tv', whole(d[3]) || part('tv')], ['movie', whole(d[2]) || part('movie')]]) if (l && (!got.at[kind] || (l.length >= 8 && got[kind].length < 8 && !d[1] && !mixed.has(kind)))) { if (l.length < 8 && both) mixed.add(kind); got[kind] = l.map((x) => [x.id, x.title]); got.at[kind] = day; got.date ||= day; }
  }
  // what came for a list that isn't whole, for the log: "12-28 type 1: 1 2 3 5"
  if (!got.at.tv || !got.at.movie) Object.defineProperty(got, 'odd', { value: Object.entries(days).flatMap(([day, d]) => Object.entries(d).map(([t, l]) => `${day.slice(5)} type ${t}: ${l.map((x) => `${x.n}${x.plain ? '' : 'x'}${x.kind ? x.kind[0] : '?'}`).join(' ')}`)).join('; ') });
  return got;
}

// was: the last data/flixpatrol.json. Never throws: what went wrong is in `err`, and said in the run's log
export async function buildFlix(was, key, { now = Date.now(), get = fetch, warn = console.warn, late = 0 } = {}) {
  const today = ukDate(now), ago = (n) => ukDate(now - n * 864e5), old = was?.v === V ? was : {}, out = { v: V, generatedAt: new Date(now).toISOString(), on: !!key, ids: { ...old.ids }, calls: { ...was?.calls }, tried: { ...old.tried }, charts: { ...old.charts }, auth: old.auth };
  if (!key) return out;
  if (out.calls.d !== today) { out.calls.d = today; out.calls.n = 0; out.calls.s = {}; } if (out.calls.m !== today.slice(0, 7)) { out.calls.m = today.slice(0, 7); out.calls.t = 0; }
  const left = () => out.calls.n < A_DAY && out.calls.t < A_MONTH && !(late && Date.now() > late);
  const auths = { plain: `Basic ${key}`, coded: `Basic ${Buffer.from(`${key}:`).toString('base64')}` };
  const ask = async (url) => {
    for (const how of out.auth ? [out.auth] : ['plain', 'coded']) {
      if (!left()) throw Object.assign(new Error('the day’s calls are used up'), { stop: 1 });
      out.calls.n++; out.calls.t++;
      const r = await get(url, { headers: { authorization: auths[how], accept: 'application/json', 'user-agent': 'Tenner/1.0 (https://tenner.stream)' }, signal: AbortSignal.timeout(20e3) }).catch((err) => { throw Object.assign(new Error(err.message), { stop: 1 }); });   // no answer at all: one call an hour finds out when it's back, not twenty seconds for every service
      if (r.status === 401 || r.status === 403) { if (!out.auth) continue; out.auth = undefined; break; }
      if (!r.ok) throw Object.assign(new Error(`${r.status}`), { stop: r.status === 429 || r.status === 402 || r.status >= 500 });
      out.auth = how; return r.json();
    }
    throw Object.assign(new Error('it didn’t accept the key'), { stop: 1 });
  };
  const url = (path, q = {}) => `${API}/${path}?${new URLSearchParams(q)}`, said = [];
  // the day's chart is put right after it first comes out: most by mid-morning, and Netflix's, a first draft until then, twice in the
  // afternoon. So a chart that's in is asked for again once after each of these times (UTC)
  const settled = (k) => Math.max(0, ...[10.75, ...(k === 'netflix' ? [14.75] : []), 16.75].map((h) => Date.parse(new Date(now).toISOString().slice(0, 10)) + h * 3600e3).filter((t) => t <= now));
  const early = now % 864e5 < 5.75 * 3600e3;   // the day's charts aren't out yet
  const due = Object.keys(CO).filter((k) => { const c = out.charts[k], since = (now - (Date.parse(out.tried[k]) || 0)) / 3600e3; return c?.at?.tv === today && c.at.movie === today ? (Date.parse(out.tried[k]) || 0) < settled(k) : c && early ? false : since >= (c ? 6 : out.ids[k] === 0 ? 168 : out.ids[k] ? 24 : 3) - .2; });
  if (due.length) try {
    if (!out.ids.uk) {
      const l = (await ask(url('countries', { 'code[eq]': 'GB' }))).data, c = (Array.isArray(l) ? l : []).map(open).find((x) => x.code === 'GB' || x.name === 'United Kingdom');
      if (!c?.id) throw new Error('it has no United Kingdom'); out.ids.uk = c.id;
    }
    for (const k of due) {
      const [id, name] = CO[k], before = out.tried[k], held = out.charts[k]?.at?.tv === today && out.charts[k].at.movie === today; out.tried[k] = new Date(now).toISOString();
      // a correction that didn't come through is asked for again next hour, twice at most in a day
      const slip = () => { const n = (out.calls.s ||= {})[k] || 0; if (held && n < 2) { out.calls.s[k] = n + 1; out.tried[k] = before; } };
      try {
        if (out.ids[k] !== id) { const c = open(await ask(`${API}/companies/${id}`)); if (!name.test(String(c.name).trim())) { out.ids[k] = 0; throw new Error(`its number is for ${String(c.name).slice(0, 40)}`); } out.ids[k] = id; }
        const c = out.charts[k], rows = []; let next = url('top10s', { 'company[eq]': id, 'country[eq]': out.ids.uk, 'date[type][eq]': 1, 'date[from][gte]': c?.date >= ago(2) ? ago(1) : ago(3) });
        for (let page = 0; next && page < 3; page++) { const j = await ask(next); if (!Array.isArray(j.data)) throw new Error(`an answer it can’t read: ${shapeOf(j).slice(0, 600)}`); rows.push(...j.data); const n = j.links?.next; next = typeof n === 'string' && n.startsWith(`${API}/`) && n !== next ? n : null; }
        const got = readRows(rows, id, out.ids.uk, today);
        if (!got.date) { if (rows.length) throw new Error(`no whole chart in ${rows.length} rows (${got.odd.slice(0, 300)}): ${shapeOf(rows[0]).slice(0, 600)}`); slip(); said.push(`${k} nothing`); continue; }
        if (got.odd) console.log(`FlixPatrol, ${k}: no whole list of ${got.at.tv ? 'films' : 'shows'}. ${got.odd.slice(0, 700)}`);
        let short = false; for (const kind of ['tv', 'movie']) if (c?.at?.[kind] > (got.at[kind] || '') || (c?.at?.[kind] === got.at[kind] && c?.[kind]?.length > got[kind].length)) { got[kind] = c[kind]; got.at[kind] = c.at[kind]; short = true; }   // (a list that's late, or comes back shorter, keeps the last one)
        if (short) slip();
        got.date = [got.at.tv, got.at.movie].filter(Boolean).sort().at(-1); out.charts[k] = got; said.push(`${k} ${got.date}`);
      } catch (err) { slip(); if (err.stop) { out.tried[k] = before; throw err; }   // (it's down, not this chart: asked for again as soon as it's back)
        warn('FlixPatrol', `${k}: ${err.message}`); }
    }
  } catch (err) { out.err = String(err.message).slice(0, 200); warn('FlixPatrol', `${out.err}, so the last charts are kept, and Tenner’s own way of ranking stands in for any that are too old`); }
  for (const [k, c] of Object.entries(out.charts)) if (c.date < ago(14)) delete out.charts[k];
  if (said.length) console.log(`FlixPatrol: ${said.join(', ')}. ${out.calls.n} calls today, ${out.calls.t} this month`);
  return out;
}

// the charts recent enough to show as today's: { netflix: { date, tv, movie } }
export const flixNow = (d, now = Date.now()) => Object.fromEntries(Object.entries((d?.on && d.charts) || {}).map(([k, c]) => { const ok = (kind) => (c.at?.[kind] || '') >= ukDate(now - 3 * 864e5); return [k, { ...c, tv: ok('tv') ? c.tv : [], movie: ok('movie') ? c.movie : [] }]; }).filter(([, c]) => c.tv.length || c.movie.length));
