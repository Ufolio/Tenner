// FlixPatrol's daily UK Top 10s, by service: what's really being watched, from the services' own Top 10s. Paid for (their Start plan),
// and shown with their permission as long as they're credited with a link, so every chart from here says so on the site.
// The plan allows about 1,000 calls a month, so each service is asked for a few times a day until that day's chart is in, and never past
// the caps below. The answers are kept in data/flixpatrol.json. Whatever's missing, late or odd, Tenner's own way of ranking stands in.
const API = 'https://api.flixpatrol.com/v2', V = 1, A_DAY = 30, A_MONTH = 900;
// their number for each service, checked against its name before it's trusted
const CO = {
  netflix: ['cmp_IA6TdMqwf6kuyQvxo9bJ4nKX', /^netflix$/i], disney: ['cmp_oGtsgdpOrjIu3XzTEnWPt87Y', /^disney\s?(\+|plus)$/i], prime: ['cmp_qypvowjqFhEIpCc0HlQ6VoYk', /^(amazon )?prime( video)?$/i],
  hbomax: ['cmp_6UhCvnTeRkgZUtcNGslX9bJL', /^(hbo )?max$/i], paramount: ['cmp_riMmDaNhomIc4J2dWGQPKbkZ', /^paramount\s?(\+|plus)$/i], appletv: ['cmp_VvmYc7OphiUds0Hgjbz5MESn', /^apple tv\s?(\+|plus)?$/i],
  now: ['cmp_PtNWruDVbWTRq7LrfwOyYgjX', /^now( tv)?$/i], discovery: ['cmp_TEbgtm4EANJkiftU2bpG5gLo', /^discovery\s?(\+|plus)$/i],
};
const ukDate = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
const open = (x) => x && typeof x === 'object' && x.data && !Array.isArray(x.data) ? x.data : x || {}, idOf = (x) => typeof x === 'string' ? x : open(x).id;
const shapeOf = (x, n = 0) => Array.isArray(x) ? `[${x.length ? shapeOf(x[0], n + 1) : ''}]` : x && typeof x === 'object' ? n > 3 ? '{}' : `{${Object.entries(x).map(([k, v]) => `${k}:${shapeOf(v, n + 1)}`).join(',')}}` : typeof x;   // for the log: what came, without what it says

// one service's rows -> { date, tv: [[TMDB id or null, title]], movie: … }: the newest day whose lists are whole
export function readRows(list, co, uk, today) {
  const days = {};
  for (const x of list) {
    const r = open(x), m = open(r.movie), at = [].concat(r.date || {})[0], day = String(at?.from || r.date || '').slice(0, 10), n = +r.ranking, type = +r.type;
    if ((idOf(r.company) || co) !== co || (idOf(r.country) || uk) !== uk || !/^\d{4}-\d\d-\d\d$/.test(day) || day > today || !(n >= 1 && n <= 10) || ![1, 2, 3].includes(type) || !m.title) continue;
    const plain = !idOf(r.language) && !idOf(r.origin); ((days[day] ||= {})[type] ||= []).push({ n, plain, kind: type === 2 ? 'movie' : type === 3 ? 'tv' : { 1: 'movie', 2: 'tv' }[+m.type], id: +m.tmdbId || null, title: String(m.title).slice(0, 200) });
  }
  // a whole list runs 1, 2, 3 … with one title at each place. (Rows for one language's titles would double up: the plain ones are used)
  const whole = (l = []) => { const p = l.some((x) => x.plain) ? l.filter((x) => x.plain) : l; p.sort((a, b) => a.n - b.n); return p.length >= 5 && p.every((x, i) => x.n === i + 1) ? p : null; };
  const out = (l) => l.map((x) => [x.id, x.title]);
  for (const day of Object.keys(days).sort().reverse()) {
    const d = days[day], both = whole(d[1]), part = (kind) => { const l = both?.filter((x) => x.kind === kind); return l?.length >= 5 ? l : null; };   // (some services publish one list of shows and films together)
    const tv = whole(d[3]) || part('tv'), movie = whole(d[2]) || part('movie'); if (tv || movie) return { date: day, tv: out(tv || []), movie: out(movie || []) };
  }
  return null;
}

// was: the last data/flixpatrol.json. Never throws: what went wrong is in `err`, and said in the run's log
export async function buildFlix(was, key, { now = Date.now(), get = fetch, warn = console.warn, late = 0 } = {}) {
  const today = ukDate(now), ago = (n) => ukDate(now - n * 864e5), old = was?.v === V ? was : {}, out = { v: V, generatedAt: new Date(now).toISOString(), on: !!key, ids: { ...old.ids }, calls: { ...old.calls }, tried: { ...old.tried }, charts: { ...old.charts }, auth: old.auth };
  if (!key) return out;
  if (out.calls.d !== today) { out.calls.d = today; out.calls.n = 0; } if (out.calls.m !== today.slice(0, 7)) { out.calls.m = today.slice(0, 7); out.calls.t = 0; }
  const left = () => out.calls.n < A_DAY && out.calls.t < A_MONTH && !(late && Date.now() > late);
  const auths = { plain: `Basic ${key}`, coded: `Basic ${Buffer.from(`${key}:`).toString('base64')}` };
  const ask = async (url) => {
    for (const how of out.auth ? [out.auth] : ['plain', 'coded']) {
      if (!left()) throw Object.assign(new Error('the day’s calls are used up'), { stop: 1 });
      out.calls.n++; out.calls.t++;
      const r = await get(url, { headers: { authorization: auths[how], accept: 'application/json', 'user-agent': 'Tenner/1.0 (https://tenner.stream)' }, signal: AbortSignal.timeout(20e3) });
      if (r.status === 401 || r.status === 403) { if (!out.auth) continue; out.auth = undefined; break; }
      if (!r.ok) throw Object.assign(new Error(`${r.status}`), { stop: r.status === 429 || r.status === 402 || r.status >= 500 });
      out.auth = how; return r.json();
    }
    throw Object.assign(new Error('it didn’t accept the key'), { stop: 1 });
  };
  const url = (path, q = {}) => `${API}/${path}?${new URLSearchParams(q)}`, said = [];
  const due = Object.keys(CO).filter((k) => { const c = out.charts[k], since = (now - (Date.parse(out.tried[k]) || 0)) / 3600e3; return c?.date === today ? false : since >= (c ? c.date >= ago(1) ? 6 : 3 : out.ids[k] === 0 ? 168 : out.ids[k] ? 24 : 3) - .2; });
  if (due.length) try {
    if (!out.ids.uk) {
      const l = (await ask(url('countries', { 'code[eq]': 'GB' }))).data, c = (Array.isArray(l) ? l : []).map(open).find((x) => x.code === 'GB' || x.name === 'United Kingdom');
      if (!c?.id) throw new Error('it has no United Kingdom'); out.ids.uk = c.id;
    }
    for (const k of due) {
      const [id, name] = CO[k]; out.tried[k] = new Date(now).toISOString();
      try {
        if (out.ids[k] !== id) { const c = open(await ask(`${API}/companies/${id}`)); if (!name.test(String(c.name).trim())) { out.ids[k] = 0; throw new Error(`its number is for ${String(c.name).slice(0, 40)}`); } out.ids[k] = id; }
        const c = out.charts[k], rows = []; let next = url('top10s', { 'company[eq]': id, 'country[eq]': out.ids.uk, 'date[type][eq]': 1, 'date[from][gte]': c?.date >= ago(2) ? ago(1) : ago(3) });
        for (let page = 0; next && page < 3; page++) { const j = await ask(next); if (!Array.isArray(j.data)) throw new Error(`an answer it can’t read: ${shapeOf(j).slice(0, 600)}`); rows.push(...j.data); const n = j.links?.next; next = typeof n === 'string' && n.startsWith(`${API}/`) && n !== next ? n : null; }
        const got = readRows(rows, id, out.ids.uk, today);
        if (!got) { if (rows.length) throw new Error(`no whole chart in ${rows.length} rows: ${shapeOf(rows[0]).slice(0, 600)}`); said.push(`${k} nothing`); continue; }
        if (!(c?.date > got.date)) out.charts[k] = got; said.push(`${k} ${got.date}`);
      } catch (err) { if (err.stop) throw err; warn('FlixPatrol', `${k}: ${err.message}`); }
    }
  } catch (err) { out.err = String(err.message).slice(0, 200); warn('FlixPatrol', `${out.err}, so the last charts are kept, and Tenner’s own way of ranking stands in for any that are too old`); }
  for (const [k, c] of Object.entries(out.charts)) if (c.date < ago(14)) delete out.charts[k];
  if (said.length) console.log(`FlixPatrol: ${said.join(', ')}. ${out.calls.n} calls today, ${out.calls.t} this month`);
  return out;
}

// the charts recent enough to show as today's: { netflix: { date, tv, movie } }
export const flixNow = (d, now = Date.now()) => Object.fromEntries(Object.entries((d?.on && d.charts) || {}).filter(([, c]) => c.date >= ukDate(now - 3 * 864e5)));
