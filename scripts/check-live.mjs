// Run after every push: node scripts/check-live.mjs
// Checks that tenner.stream is serving this version and that everything automatic behind it is running: the hourly chart job,
// and the age and contents of every data file it makes. Exits 1 if anything is wrong. One source being away makes a dozen files old, so
// what's wrong is said once, as a FAIL, and whatever only waits for that is a "wait".
import { AsyncLocalStorage } from 'node:async_hooks';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const SITE = 'https://tenner.stream', RUNS = 'https://api.github.com/repos/Ufolio/Tenner/actions/workflows/charts.yml';
// GitHub's own answers
const h = process.env.GITHUB_TOKEN ? { headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } } : {}, get = async (u) => { const r = await fetch(u, h); if (r.status === 401 || r.status === 403) return JSON.parse(execFileSync('gh', ['api', u.replace('https://api.github.com/', '')], { encoding: 'utf8' })); /* refused here: GitHub's own tool may still get through */ if (!r.ok) throw new Error(`GitHub answered ${r.status}`); return r.json(); };
const said = [], here = new AsyncLocalStorage(), ok = (good, what, waits = false) => { said.push({ good, what, waits, of: here.getStore() }); return good; };   // waits: it's only wrong because something already said is
const text = async (u) => { const r = await fetch(`${u}${u.includes('?') ? '&' : '?'}x=${Date.now()}`, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`${u.startsWith(`${SITE}/`) ? u.slice(SITE.length + 1) || 'the front page' : new URL(u).hostname} couldn’t be read (${r.status})`); return r.text(); };
const json = async (u) => JSON.parse(await text(u)), data = (n) => json(`${SITE}/data/${n}.json`), hours = (t) => (Date.now() - Date.parse(t)) / 36e5, many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, age = (h) => !(h < 1e5) ? 'no time' : h < 1 ? many(Math.max(0, Math.round(h * 60)), 'minute') : h < 48 ? many(Math.round(h), 'hour') : many(Math.round(h / 24), 'day');
const part = (name, f) => here.run(name, async () => { try { await Promise.race([f(), new Promise((_, no) => setTimeout(() => no(new Error('no answer in 80 seconds')), 8e4))]); } catch (e) { ok(false, `${name}: ${e.message}`); } });
const fresh = (name, t, max, waits) => { const h = hours(t); return ok(h < max, h < max ? `${name}: ${age(h)} old` : h < 1e5 ? `${name}: ${age(h)} old, and should be under ${age(max)}` : `${name}: nothing at all`, waits); };
let stuck = 0, late = 0;   // how many hours old the charts are, when that's too old, and how many of them the site is behind what's been made

try { for (let i = 1; ; i++) try { await text(`${SITE}/`); break; } catch (e) { if (i > 2) throw e; await new Promise((r) => setTimeout(r, 5000)); } }
catch (e) { console.log(`FAIL  tenner.stream isn’t answering (${e.message}), so nothing else could be looked at`); process.exit(1); }

await Promise.all([
  part('version', async () => {
    const want = readFileSync(new URL('../site/tenner.js', import.meta.url), 'utf8').match(/VER = '([\d.]+)'/)[1];
    let got = ''; for (let i = 0; i < 12 && got !== want; i++) { if (i) await new Promise((r) => setTimeout(r, 5000)); got = (await text(`${SITE}/`)).match(/tenner\.js\?v=([\d.]+)/)?.[1]; }
    ok(got === want, `site is serving ${got} (this version is ${want})`);
    ok(!/@@|<{7}|>{7}|\|{7}/.test(await text(`${SITE}/tenner.css`)), 'nothing stray in the stylesheet');   // a browser drops the whole rule after it
  }),
  part('chart pages', async () => {   // each chart's own address, with today's ten written in for Google
    const l = ['top10', 'netflix', 'disney', 'prime', 'hbomax', 'paramount', 'appletv', 'now', 'discovery', 'free'], map = await text(`${SITE}/sitemap.xml`);
    const bad = (await Promise.all(l.map(async (k) => { const t = await text(`${SITE}/${k}`).catch(() => ''); return t.includes(`rel="canonical" href="${SITE}/${k}"`) && (t.match(/<li><a href="\/\?t=/g) || []).length > 9 && !/noindex/.test(t) && map.includes(`${SITE}/${k}<`) ? '' : k; }))).filter(Boolean);
    ok(!bad.length, bad.length ? `chart pages without their chart, or missing: ${bad.join(', ')}` : `all ${l.length} chart pages have today’s chart written in`);
  }),
  part('how fast it opens', async () => {   // by weight, as a time swings with the computer it's taken on. What's fetched before Home is drawn, then the rest of a first visit; both squeezed, as they travel
    const kb = async (l) => (await Promise.all(l.map(async (f) => gzipSync(await text(`${SITE}/${f}`)).length))).reduce((a, b) => a + b, 0) / 1024;
    const [first, rest] = await Promise.all([kb(['', 'tenner.css', ...['tenner', 'store', 'frame', 'search', 'links'].map((f) => `${f}.js`), ...['trending', 'featured', 'browse'].map((f) => `data/${f}.json`)]), kb(['browse-more', 'titles', 'new', 'picks', 'honours', 'trakt', 'cinema', 'prices'].map((f) => `data/${f}.json`))]);
    ok(first < 450 && rest < 800, `Home opens with ${Math.round(first)} KB (up to 450), and fetches ${Math.round(rest)} KB after (up to 800)`);
    const big = (await Promise.all(['tenner.js', 'tenner.css', 'data/browse.json'].map(async (f) => [f, (await fetch(`${SITE}/${f}`, { signal: AbortSignal.timeout(30000) })).headers.get('content-encoding')]))).filter((x) => !x[1]); ok(!big.length, big.length ? `sent at full size, not squeezed: ${big.map((x) => x[0]).join(', ')}` : 'files are squeezed before they’re sent');   // (not the pages: no-transform keeps Cloudflare's trackers off them, and its squeezing. They're under 12 KB)
  }),
  part('nothing added', async () => {   // Cloudflare adds its analytics and a cookie-setting bot check to pages not marked no-transform
    for (const p of ['/', '/about', '/contact', '/legal.html', '/account']) {
      const r = await fetch(`${SITE}${p}?x=${Date.now()}`, { headers: { 'user-agent': 'Mozilla/5.0 Chrome/140', accept: 'text/html' }, signal: AbortSignal.timeout(30000) }), t = await r.text();
      ok(/no-transform/.test(r.headers.get('cache-control')) && !/cloudflareinsights|challenge-platform/.test(t) && !r.headers.get('set-cookie'), `${p} goes out with no tracking and no cookies added`);
      const rules = r.headers.get('content-security-policy') || '', want = [...t.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
      ok(/frame-ancestors 'none'/.test(rules) && !/script-src[^;]*unsafe/.test(rules) && want.every((x) => rules.includes(x)) && r.headers.get('x-content-type-options') === 'nosniff', `${p} is locked down, and its own scripts are allowed`);
    }
  }),
  part('charts', async () => {
    const d = await data('trending'); if (!(hours(d.generatedAt) < 2)) { stuck = hours(d.generatedAt); late = stuck - hours(JSON.parse(readFileSync(new URL('../site/data/trending.json', import.meta.url), 'utf8')).generatedAt); } else fresh('the charts', d.generatedAt, 2); ok(!d.sample, 'charts are real, not sample data');
    ok(d.overall.tv.length >= 10 && d.overall.movie.length >= 10, `UK charts: ${d.overall.tv.length} shows, ${d.overall.movie.length} films`);
    // said once, on its third morning: a show can be this popular and not be out in the UK at all
    for (const x of d.unplaced || []) { const h = hours(x.at); if (hours(x.seen) < 6 && new Date().getUTCHours() < 12) ok(h < 48 || h >= 72, `${x.n} is as popular as the top five, but no source says where it streams in the UK (${Math.round(h)} h)`); }
    for (const s of d.services) ok((s.tv?.length ?? 0) >= (s.flix ? 8 : 10) && ((s.movie?.length ?? 0) >= (s.flix ? 8 : 10) || s.key === 'discovery'), `${s.label}: ${s.tv?.length ?? 0} shows, ${s.movie?.length ?? 0} films`);   // Discovery+ has hardly any films, so no film chart. FlixPatrol can list one twice, and the page makes it up to ten (check-look.mjs counts those)
    for (const s of d.services) for (const [k, t] of Object.entries({ ...s.unlisted, ...s.kept })) ok(hours(t) < 48, `${s.label}'s ${k === 'tv' ? 'shows' : 'films'} are ${age(hours(t))} old, as TMDB has stopped listing it`);
    for (const s of d.services) if (s.gone) ok(false, `TMDB no longer has number ${s.gone.join(' or ')}, which is part of ${s.label}: its titles are missing until its new number is written in`);
    ok(d.services.length >= 6, `${d.services.length} services`);
    const r = await fetch(`${SITE}/t/t${d.overall.tv[0].id}/`, { signal: AbortSignal.timeout(30000) }), t = await r.text(), its = createHash('sha256').update(t.match(/<script>([\s\S]*?)<\/script>/)?.[1] || '').digest('base64');
    ok(t.includes('og:title') && r.headers.get('content-security-policy')?.includes(its), 'share page for the No. 1 show, and it may send people on');
  }),
  part('Browse', async () => { const d = await data('browse'); fresh('Browse', d.generatedAt, 2); ok(d.items.length >= 100, `Browse has ${d.items.length} titles`); 
    const m = Object.values((await data('browse-more')).items); ok(m.filter((x) => x[1]).length >= m.length * .9, `wide pictures for ${m.filter((x) => x[1]).length} of ${m.length} Browse titles`); }),
  part('title details', async () => { const d = await data('titles'); fresh('title details', d.generatedAt, 2); fresh('the newest of them', new Date(Math.max(0, ...Object.values(d.items).map((x) => x.at || 0))).toISOString(), 3); ok(Object.keys(d.items).length >= 300, `details for ${Object.keys(d.items).length} titles`); const l = Object.values(d.items), rt = l.filter((x) => x.rt).length; ok(rt >= l.length * .9, `running times for ${rt} of ${l.length} (the Watchlist's hours)`); if (d.links?.checked) fresh('links to each service, from Wikidata', d.links.checked, 48); }),
  part('versions', async () => {
    const css = (await (await fetch(`${SITE}/`)).text()).match(/tenner\.css\?v=[\d.]+/)?.[0] || 'tenner.css', kept = async (u) => !/no-store/.test((await fetch(`${SITE}/${u}`)).headers.get('cache-control') || '');
    ok(css.includes('?v=') && await kept(css), 'the page and the server are on the same version'); ok(!await kept('tenner.css?v=0.0.0'), 'styles from another version are never kept');
  }),
  part('the pages’ own files', async () => {   // a page without one of its scripts is a blank page
    const pages = await Promise.all(['', 'about.html', 'account.html', 'contact.html', 'legal.html', 'list.html'].map((x) => fetch(`${SITE}/${x}`).then((r) => r.text()))), l = [...new Set(pages.flatMap((h) => [...h.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1])))];
    const new16 = [], gone = (await Promise.all(l.map(async (f) => { const r = await fetch(new URL(f, SITE + '/')); if (!r.ok) return f; if (/\(\?<[=!]|AbortSignal\.timeout\(/.test(await r.text())) new16.push(f); return ''; }))).filter(Boolean); ok(!new16.length, new16.length ? `iPhones before iOS 16.4 can’t read ${new16.join(', ')}` : 'older iPhones can read every script'); ok(l.length > 5 && !gone.length, gone.length ? `missing: ${gone.join(', ')}` : `all ${l.length} scripts are there`);
  }),
  part('old share links', async () => { const r = await fetch(`${SITE}/t/m999999999/`, { redirect: 'manual' }); ok(r.status === 302 && r.headers.get('location') === `${SITE}/?t=m999999999`, 'a share link whose page has gone still opens Tenner'); }),
  part('trailer pictures', async () => { const l = Object.values((await data('titles')).items).map((x) => x.tr).filter(Boolean).slice(0, 4), got = await Promise.all(l.map((v) => fetch(`${SITE}/still/${v}.jpg`))); ok(got.some((r) => r.ok && r.headers.get('content-type') === 'image/jpeg'), 'trailer pictures come through'); }),
  part('achievements', async () => { const d = await data('honours'), l = Object.values(d.items); fresh('achievements', d.generatedAt, 2); const a = fresh('Netflix’s chart history', new Date(d.nfAt).toISOString(), 72, !(hours((await data('netflix-status')).fetchedAt) < 36)), b = fresh('awards, from Wikidata', d.awardsAt, 240);
    ok(l.filter((x) => x.aw).length >= 80 && l.filter((x) => x.w).length >= 40, `achievements: ${l.filter((x) => x.aw).length} titles with awards, ${l.filter((x) => x.w).length} with weeks in Netflix's Top 10`, !a || !b); }),
  part('prices', async () => { const d = await data('prices'), l = Object.values(d.items); fresh('rent and buy prices', d.generatedAt, 2); const away = !(hours((await data('new')).generatedAt) < 36); if (l.length) fresh('the newest prices, from Watchmode', new Date(Math.max(...l.map((x) => x.at))).toISOString(), 96, away); ok(l.length && l.filter((x) => x.o?.length).length >= Math.min(3, l.length), `Watchmode has prices for ${l.filter((x) => x.o?.length).length} of ${many(l.length, 'film')}`, away); }),
  part('search', async () => { const r = await fetch('https://api.tenner.stream/search?q=bluey', { headers: { origin: SITE }, signal: AbortSignal.timeout(30000) }), d = await r.json(); ok(r.ok && d.results?.length > 0, `the search and accounts service answers (${r.status})`); }),
  part('accounts service hourly run', async () => { const r = await fetch('https://api.tenner.stream/status', { headers: { origin: SITE }, signal: AbortSignal.timeout(30000) }), d = await r.json(); if (!r.ok) throw new Error(`it couldn’t be asked (${r.status})`); fresh('the charts, as the accounts service reads them', d.charts, 6, stuck || hours((await data('trending')).generatedAt) > 2); fresh('the accounts service’s last hourly run (alerts, the Sunday email)', d.ran, 3); }),
  part('Staff Portal', async () => { const r = await fetch('https://api.tenner.stream/staff/overview', { headers: { origin: SITE } }); ok(r.status === 401 || r.status === 404 || r.status >= 500, `the Staff Portal turns strangers away (${r.status})`); }),
  part('earlier charts', async () => { const d = await data('ten'), days = Object.keys(d.days); fresh('earlier charts', d.generatedAt, 2); ok(days.length > 1 && d.days[days.sort().at(-1)]['all:tv']?.length === 10, `earlier charts kept (${days.length} days)`); }),
  process.env.HEALTH ? 0 : part('health email', async () => {
    const h = await data('health'); fresh('the weekly health email', h.generatedAt, 204);
    const s = await (await fetch('https://api.tenner.stream/status', { headers: { origin: SITE }, signal: AbortSignal.timeout(30000) })).json(); if (s.health !== undefined) ok(s.health === h.week || hours(h.generatedAt) < 4, `it was sent (the week of ${s.health})`);
  }),
  part('This Week', async () => fresh('This Week', (await data('week')).generatedAt, 2)),
  part('New', async () => { const d = await data('new'), up = fresh('New’s releases, from Watchmode', d.generatedAt, 36); { const n = d.items.filter((x) => !x.un).length; ok(n >= 10, `New shows ${n} of ${d.items.length} titles`, !up); } const c = await data('cinema'), both = d.items.filter((x) => x.type === 'movie' && [...c.now, ...c.soon].some((y) => y.id === x.id && (Date.parse(x.date) - Date.parse(y.date)) / 864e5 < 7)); ok(!both.length, both.length ? `on New while they open in UK cinemas: ${both.map((x) => x.title).join(', ')}` : 'nothing on New is only opening in cinemas');
    const T = (await data('titles')).items, day = new Date().toISOString().slice(0, 10), odd = d.items.filter((x) => { const t = x.type === 'tv' && T[`t${x.id}`]; return t && t.la !== undefined && (x.date <= day ? !(t.la && t.la[1] >= (x.season || 1)) && t.nx?.[0] !== day : !(t.la && t.la[1] >= (x.season || 1)) && !t.nx); }); ok(!odd.length, odd.length ? `New has seasons that aren't out or dated: ${odd.map((x) => x.title).join(', ')}` : 'every season on New is out, or has a day', !(hours((await data('trending')).generatedAt) < 2)); if (d.leavingAt) fresh('Leaving Soon’s list, from Watchmode', d.leavingAt, 24 * 7, !up); }),
  part('hero titles', async () => fresh('hero titles', (await data('featured')).generatedAt, 36)),
  part('cinema', async () => { const d = await data('cinema'); fresh('cinema', d.generatedAt, 36); ok(d.now.length >= 4 && d.soon.length >= 4, `cinema: ${d.now.length} out, ${d.soon.length} on the way`); }),
  part('full catalogue', async () => { const d = await data('all'); const up = fresh('the full catalogue', d.generatedAt, 36); ok(d.t.length >= 15000 && ['n', 'd', 'r', 'v', 'i', 'g', 's', 'c'].every((f) => d[f].length === d.t.length), `the full catalogue has ${d.t.length} titles, ${d.c.filter(Boolean).length} with an age rating`);
    const few = d.sk.filter((_, i) => d.s.filter((b) => b & 1 << i).length < 100); ok(!few.length, `every service is in it${few.length ? `, except ${few}` : ''}`);
    const { fell } = await data('count'); ok(!fell, fell ? `the full catalogue has shrunk: ${fell.join(', ')}` : 'it hasn’t suddenly shrunk');
    const c = await data('collections'); fresh('the collections', c.generatedAt, 50, !up); fresh('their award winners, from Wikidata', c.awardsAt, 240, !up || !(hours((await data('honours')).awardsAt) < 240)); ok(c.groups.length === 5 && c.groups.every((g) => g.items.length > 5), `collections: ${c.groups.map((g) => `${g.name} ${g.items.length}`).join(', ')}`);
    const nobody = Object.entries(c.unknown || {}).filter(([, t]) => hours(t) > 20).map(([x]) => x); ok(!nobody.length, nobody.length ? `renamed or gone on TMDB or Wikidata, so left out of Browse’s collections or Home’s rows: ${nobody.join(', ')}` : 'everything named in the lists kept by hand is still known');   // (said once a second day agrees)
    const p = await data('picks'); fresh('the day’s picks', p.generatedAt, 50, !up); const thin = Object.entries(p.rows).filter(([, r]) => r.length < 8); ok(!thin.length, thin.length ? `hardly any picks for ${thin.map(([k, r]) => `${k} (${r.length})`).join(', ')}` : 'every row of picks is long enough'); ok(d.m.filter(Boolean).length > 10000, `picks: ${Object.entries(p.rows).map(([k, r]) => `${k} ${r.length}`).join(', ')}, ${p.added.length} arrivals; ${d.m.filter(Boolean).length} running times`);
    const o = p.on?.[new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' })] || []; ok(o.length && o.every((x) => p.rows[x.id]), o.length ? `today on Home: ${o.map((x) => `${x.name} (${p.rows[x.id]?.length || 'missing'})`).join(', ')}` : 'Home has no row for today', !up); }),
  part('age ratings', async () => {   // Family Mode goes by these, whichever file a page read first
    const [a, { items }] = await Promise.all([data('all'), data('titles')]), at = new Map(a.t.map((id, i) => [(id < 0 ? 't' : 'm') + Math.abs(id), i])), kind = (c) => c === 'U' || c === 'PG', of = Object.entries(items).filter(([k]) => at.has(k)), odd = of.filter(([k, x]) => kind(x.c) !== kind(a.ck[a.c[at.get(k)]])).map(([k]) => a.n[at.get(k)]);
    ok(odd.length <= Math.max(3, of.length * .005), odd.length ? `${many(odd.length, 'title')} of ${of.length} ${odd.length === 1 ? 'is' : 'are'} in Family Mode by one file and not by another: ${odd.slice(0, 5).join(', ')}` : `the hourly files and the full catalogue agree on what Family Mode shows (${of.length} titles)`, !(hours(a.generatedAt) < 50)); }),
  part('sources', async () => { const d = await data('sources'); fresh('how the sources answered', d.generatedAt, 3); const bad = [d.hourly, d.catalogue?.of].flatMap((x) => Object.entries(x || {})).filter(([, h]) => h.lost > 2 && h.lost > h.n * .05);
    ok(!bad.length, bad.length ? `not answering every time: ${bad.map(([k, h]) => `${k} (${h.lost} of ${h.n} lost)`).join(', ')}` : `every source answers: ${Object.values(d.hourly).reduce((n, h) => n + h.n, 0)} questions last hour, ${Object.values(d.hourly).reduce((n, h) => n + h.lost, 0)} lost`); }),
  part('UK interest', async () => { const d = await data('uk'), l = Object.keys(d.days || {}).sort(), n = Object.keys(d.days?.[l.at(-1)] || {}).length; const up = ok(l.length && hours(`${l.at(-1)}T23:59:59Z`) < 72, l.length ? `Wikipedia’s UK figures run to ${l.at(-1)} (at most 3 days old)` : 'there are no UK figures from Wikipedia (or Wikidata, which says what each page is about)'); ok(n >= 30, `${n} shows and films the UK was looking up that day`, !up); }),
  part('Trakt', async () => { const d = await data('trakt'); if (d.off) return ok(false, 'Trakt has no key: TRAKT_CLIENT_ID is missing from the repository’s secrets'); const up = fresh('Trakt’s list', d.generatedAt, 3) && fresh('Trakt’s answers', d.wantAt, 72); ok(d.want.length >= 10, `Trakt: ${d.want.length} anticipated`, !up); }),
  part('FlixPatrol', async () => { const d = await data('flixpatrol'), t = await data('trending'); if (!d.on) return ok(false, 'FlixPatrol isn’t switched on: FLIXPATROL_API_KEY is missing from the repository’s secrets'); fresh('FlixPatrol', d.generatedAt, 3); const used = t.services.filter((s) => s.flix);
    const up = ok(!d.err || used.length >= 3, d.err ? `FlixPatrol isn’t answering: ${d.err}` : 'FlixPatrol answers'); ok(used.length >= 3 && used.every((s) => hours(`${s.flix.date}T23:59:59Z`) < 96), `${used.length} services’ own UK Top 10s from FlixPatrol: ${used.map((s) => `${s.key} ${s.flix.date}`).join(', ') || 'none'}`, !up); const old = Object.entries(d.charts).flatMap(([k, c]) => Object.entries(c.at || {}).filter(([, t]) => hours(`${t}T23:59:59Z`) >= 96).map(([w, t]) => `${k}’s ${w === 'tv' ? 'shows' : 'films'} (${t})`)); ok(!old.length, old.length ? `FlixPatrol has nothing new for ${old.join(', ')}` : 'none of them has stopped', !up || used.length < 3);
    ok(d.calls.t < 900, `${d.calls.t} of about 1,000 calls used this month`); }),
  part('Netflix', async () => { const d = await data('netflix-status'), up = fresh('Netflix’s own Top 10', d.fetchedAt, 36); ok(d.week && (d.ok || d.kept), `Netflix’s own Top 10 is the week to ${d.week || 'nowhere'}`, !up); if (d.week) ok(hours(d.week) < 16 * 24, `it’s a recent week (${d.week})`, !up); }),
  part('Tenner TV', async () => ok((await text('https://tv.tenner.stream/')).includes('<h1>Back Soon</h1>'), 'tv.tenner.stream shows its notice')),
  part('email', async () => {   // the domain's records: without them, password resets go to junk or stop, and nobody can write to support
    const dns = async (n, t) => ((await json(`https://dns.google/resolve?name=${n}tenner.stream&type=${t}`)).Answer || []).map((x) => x.data), [mx, txt, key, sig, back, send] = await Promise.all([dns('', 'MX'), dns('', 'TXT'), dns('resend._domainkey.', 'TXT'), dns('sig1._domainkey.', 'CNAME'), dns('rsend.', 'CNAME'), dns('send.', 'CNAME')]);
    ok(mx.length && mx.every((x) => /icloud\.com\.$/.test(x)) && sig.length, 'email to tenner.stream goes to iCloud'); ok(txt.filter((x) => /v=spf1/.test(x)).length === 1, 'one SPF record');
    ok(key.some((x) => /p=\w/.test(x)) && back.length && send.length, 'Resend’s records are there, so Tenner’s emails can be sent');
  }),
  part('hourly job', async () => {   // a failure or two is let through (a late chart fails by itself above): a run gives way when an update is pushed at the same moment, and the next puts it right
    const [w, r] = await Promise.all([get(RUNS), get(`${RUNS}/runs?per_page=5&status=completed`)]);
    ok(w.state === 'active', `hourly job is ${w.state}`); fresh('the hourly job’s last run', r.workflow_runs[0].created_at, 3); ok(r.workflow_runs.slice(0, 3).some((x) => x.conclusion === 'success'), `its last run: ${r.workflow_runs.map((x) => x.conclusion).join(', ')}`);
  }),
  part('Instagram', async () => {   // tried several times from 5pm. A try that fails early says so quietly and still counts as a good run, so the step that only runs once the post is up is what's looked for
    const at = RUNS.replace('charts.yml', 'instagram.yml'), w = await get(at); ok(w.state === 'active', `the daily Instagram post is ${w.state}`); if (Date.now() < Date.parse('2027-01-01')) return;   // (the first one is due on 31 December)
    const l = (await get(`${at}/runs?per_page=30&created=%3E%3D${new Date(Date.now() - 27 * 36e5).toISOString().slice(0, 19)}Z`)).workflow_runs; let up = false;
    for (const x of l) if (!up && x.conclusion === 'success') up = (await get(`${RUNS.split('/workflows/')[0]}/runs/${x.id}/jobs`)).jobs.some((j) => j.steps?.some((s) => s.name === 'Today\'s post is up' && s.conclusion === 'success'));
    ok(up, up ? 'the daily Instagram post went up' : `no Instagram post has gone up in 27 hours (${l.length} tries)`);
  }),
]);
// everything made from TMDB is old when the charts are, so it's said once, with why
const FROM = new Set(['charts', 'Browse', 'title details', 'sources', 'prices', 'earlier charts', 'This Week', 'hero titles', 'cinema', 'full catalogue', 'UK interest', 'Trakt', 'FlixPatrol', 'Netflix']), idle = said.some((x) => !x.good && /^the hourly job’s last run/.test(x.what));
if (said.some((x) => !x.good && x.of === 'search')) for (const x of said) if (!x.good && x.of === 'accounts service hourly run') x.waits = true;
if (stuck) { for (const x of said) if (!x.good && FROM.has(x.of)) x.waits = true;
  said.push({ good: false, what: `the charts are ${age(stuck)} old, and everything made with them. ${late > 1 ? 'Newer ones have been made, but Cloudflare hasn’t put them on the site' : idle ? 'The hourly job that makes them isn’t running' : 'Most likely TMDB isn’t answering, or its key (TMDB_TOKEN) has stopped working'}. ${idle && !(late > 1) ? 'Start it again on GitHub, under Actions' : 'They put themselves right once it does'}` }); }
// the same words can't say both that it's right and that it's wrong
const WRONG = [[/^charts are real, not sample data/, 'the charts are made-up sample data'], [/^share page for the No\. 1 show/, 'the share page for the No. 1 show is missing'], [/goes out with no tracking and no cookies added/, 'has tracking or a cookie added to it'], [/is locked down, and its own scripts are allowed/, 'isn’t locked down, or its own scripts are blocked'],
  [/^the page and the server are on the same version/, 'the page and the server are on different versions'], [/^styles from another version are never kept/, 'styles from another version are being kept'], [/^all \d+ scripts are there/, 'some of the site’s scripts are missing'], [/still opens Tenner$/, 'doesn’t open Tenner'], [/^trailer pictures come through/, 'trailer pictures aren’t coming through from YouTube'],
  [/^the daily Instagram post went up/, 'the daily Instagram post didn’t go up'], [/^the search and accounts service answers/, 'the search and accounts service isn’t working, so nobody can search or sign in'], [/^the Staff Portal turns strangers away/, 'the Staff Portal didn’t turn a stranger away'], [/^email to tenner.stream goes to iCloud/, 'email to tenner.stream isn’t set up to reach iCloud'], [/^one SPF record/, 'tenner.stream doesn’t have exactly one SPF record, so its emails may go to junk'],
  [/^Resend’s records are there, so Tenner’s emails can be sent/, 'Resend’s records are missing, so Tenner’s emails may not be sent'], [/shows its notice$/, 'isn’t showing its notice'], [/^it was sent \(/, 'the weekly health email wasn’t sent (the last to go was '], [/^it’s a recent week/, 'Netflix hasn’t given a newer week'], [/^every service is in it, except/, 'the full catalogue has hardly anything from'], [/^0 shows and films the UK/, 'no shows or films the UK']];
for (const x of said) if (!x.good) for (const [right, wrong] of WRONG) x.what = x.what.replace(right, wrong);
const bad = said.filter((x) => !x.good && !x.waits); for (const x of said) console.log(`${x.good ? '  ok ' : x.waits ? 'wait ' : 'FAIL '} ${x.what}`);
console.log(bad.length ? `\n${bad.length} PROBLEM${bad.length > 1 ? 'S' : ''}` : '\nEverything is live, fresh and running');
process.exit(bad.length ? 1 : 0);
