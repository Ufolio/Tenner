// Run after every push: node scripts/check-live.mjs
// Checks that tenner.stream is serving this version and that everything automatic behind it is running: the hourly chart job,
// and the age and contents of every data file it makes. Exits 1 if anything is wrong.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const SITE = 'https://tenner.stream', RUNS = 'https://api.github.com/repos/Ufolio/Tenner/actions/workflows/charts.yml';
const bad = [], ok = (good, what) => { console.log(`${good ? '  ok ' : 'FAIL '} ${what}`); if (!good) bad.push(what); };
const text = async (u) => { const r = await fetch(`${u}${u.includes('?') ? '&' : '?'}x=${Date.now()}`, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`${u} answered ${r.status}`); return r.text(); };
const json = async (u) => JSON.parse(await text(u)), data = (n) => json(`${SITE}/data/${n}.json`), hours = (t) => (Date.now() - Date.parse(t)) / 36e5, age = (h) => h < 1 ? `${Math.round(h * 60)} min` : `${h.toFixed(1)} h`;
const part = async (name, f) => { try { await f(); } catch (e) { ok(false, `${name}: ${e.message}`); } };
const fresh = (name, t, max) => { const h = hours(t); ok(h < max, `${name} made ${age(h)} ago (at most ${max} h)`); };

await Promise.all([
  part('version', async () => {
    const want = readFileSync(new URL('../site/tenner.js', import.meta.url), 'utf8').match(/VER = '([\d.]+)'/)[1];
    let got = ''; for (let i = 0; i < 12 && got !== want; i++) { if (i) await new Promise((r) => setTimeout(r, 5000)); got = (await text(`${SITE}/`)).match(/tenner\.js\?v=([\d.]+)/)?.[1]; }
    ok(got === want, `site is serving ${got} (this version is ${want})`);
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
    const d = await data('trending'); fresh('charts', d.generatedAt, 2); ok(!d.sample, 'charts are real, not sample data');
    ok(d.overall.tv.length >= 10 && d.overall.movie.length >= 10, `UK charts: ${d.overall.tv.length} shows, ${d.overall.movie.length} films`);
    // said once, on its third morning: a show can be this popular and not be out in the UK at all
    for (const x of d.unplaced || []) { const h = hours(x.at); if (hours(x.seen) < 6 && new Date().getUTCHours() < 12) ok(h < 48 || h >= 72, `${x.n} is as popular as the top five, but no source says where it streams in the UK (${Math.round(h)} h)`); }
    for (const s of d.services) ok((s.tv?.length ?? 0) >= 10 && ((s.movie?.length ?? 0) >= 10 || s.key === 'discovery'), `${s.label}: ${s.tv?.length ?? 0} shows, ${s.movie?.length ?? 0} films`);   // Discovery+ has hardly any films, so no film chart
    for (const s of d.services) for (const [k, t] of Object.entries(s.kept || {})) ok(hours(t) < 48, `${s.label}'s ${k === 'tv' ? 'shows' : 'films'} are ${age(hours(t))} old: TMDB has stopped listing it`);
    ok(d.services.length >= 6, `${d.services.length} services`);
    ok((await text(`${SITE}/t/t${d.overall.tv[0].id}/`)).includes('og:title'), 'share page for the No. 1 show');
  }),
  part('Browse', async () => { const d = await data('browse'); fresh('Browse', d.generatedAt, 2); ok(d.items.length >= 100, `Browse has ${d.items.length} titles`); 
    const m = Object.values((await data('browse-more')).items); ok(m.filter((x) => x[1]).length >= m.length * .9, `wide pictures for ${m.filter((x) => x[1]).length} of ${m.length} Browse titles`); }),
  part('title details', async () => { const d = await data('titles'); fresh('title details', d.generatedAt, 2); ok(d.refreshed > 0, `${d.refreshed} title details asked for again`); ok(Object.keys(d.items).length >= 300, `details for ${Object.keys(d.items).length} titles`); const l = Object.values(d.items), rt = l.filter((x) => x.rt).length; ok(rt >= l.length * .9, `running times for ${rt} of ${l.length} (the Watchlist's hours)`); if (d.links?.checked) fresh('links to each service', d.links.checked, 48); }),
  part('versions', async () => {
    const css = (await (await fetch(`${SITE}/`)).text()).match(/tenner\.css\?v=[\d.]+/)?.[0] || 'tenner.css', kept = async (u) => !/no-store/.test((await fetch(`${SITE}/${u}`)).headers.get('cache-control') || '');
    ok(css.includes('?v=') && await kept(css), 'the page and the server are on the same version'); ok(!await kept('tenner.css?v=0.0.0'), 'styles from another version are never kept');
  }),
  part('the pages’ own files', async () => {   // a page without one of its scripts is a blank page
    const pages = await Promise.all(['', 'about.html', 'account.html', 'contact.html', 'legal.html', 'list.html'].map((x) => fetch(`${SITE}/${x}`).then((r) => r.text()))), l = [...new Set(pages.flatMap((h) => [...h.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1])))];
    const gone = (await Promise.all(l.map(async (f) => (await fetch(new URL(f, SITE + '/'))).ok ? '' : f))).filter(Boolean); ok(l.length > 5 && !gone.length, gone.length ? `missing: ${gone.join(', ')}` : `all ${l.length} scripts are there`);
  }),
  part('old share links', async () => { const r = await fetch(`${SITE}/t/m999999999/`, { redirect: 'manual' }); ok(r.status === 302 && r.headers.get('location') === `${SITE}/?t=m999999999`, 'a share link whose page has gone still opens Tenner'); }),
  part('trailer pictures', async () => { const l = Object.values((await data('titles')).items).map((x) => x.tr).filter(Boolean).slice(0, 4), got = await Promise.all(l.map((v) => fetch(`${SITE}/still/${v}.jpg`))); ok(got.some((r) => r.ok && r.headers.get('content-type') === 'image/jpeg'), 'trailer pictures come through'); }),
  part('achievements', async () => { const d = await data('honours'), l = Object.values(d.items); fresh('achievements', d.generatedAt, 2); fresh('Netflix chart history', new Date(d.nfAt).toISOString(), 72); fresh('awards checked with Wikidata,', d.awardsAt, 240);
    ok(l.filter((x) => x.aw).length >= 80 && l.filter((x) => x.w).length >= 40, `achievements: ${l.filter((x) => x.aw).length} titles with awards, ${l.filter((x) => x.w).length} with weeks in Netflix's Top 10`); }),
  part('prices', async () => { const d = await data('prices'), l = Object.values(d.items); fresh('rent and buy prices', d.generatedAt, 2); ok(l.filter((x) => x.o?.length).length >= Math.min(3, l.length) && l.length, `prices for ${l.filter((x) => x.o?.length).length} of ${l.length} films`); fresh('the newest of them', new Date(Math.max(0, ...l.map((x) => x.at))).toISOString(), 96); }),
  part('search', async () => { const r = await fetch('https://tenner-api.danseacroft.workers.dev/search?q=bluey', { headers: { origin: SITE }, signal: AbortSignal.timeout(30000) }), d = await r.json(); ok(r.ok && d.results?.length > 0, `the search and accounts service answers (${r.status})`); }),
  part('accounts service hourly run', async () => { const r = await fetch('https://tenner-api.danseacroft.workers.dev/status', { headers: { origin: SITE }, signal: AbortSignal.timeout(30000) }), d = await r.json(); fresh('the charts, as the accounts service reads them', d.charts, 6); fresh('its hourly run (alerts, the Sunday email)', d.ran, 3); }),
  part('Staff Portal', async () => { const r = await fetch('https://tenner-api.danseacroft.workers.dev/staff/overview', { headers: { origin: SITE } }); ok(r.status === 401 || r.status === 404, `the Staff Portal turns strangers away (${r.status})`); }),
  part('earlier charts', async () => { const d = await data('ten'), days = Object.keys(d.days); fresh('earlier charts', d.generatedAt, 2); ok(days.length > 1 && d.days[days.sort().at(-1)]['all:tv']?.length === 10, `earlier charts kept (${days.length} days)`); }),
  process.env.HEALTH ? 0 : part('health email', async () => {
    const h = await data('health'); fresh('the weekly health email', h.generatedAt, 204);
    const s = await (await fetch('https://tenner-api.danseacroft.workers.dev/status', { headers: { origin: SITE }, signal: AbortSignal.timeout(30000) })).json(); if (s.health !== undefined) ok(s.health === h.week || hours(h.generatedAt) < 4, `it was sent (the week of ${s.health})`);
  }),
  part('This Week', async () => fresh('This Week', (await data('week')).generatedAt, 2)),
  part('New', async () => { const d = await data('new'); fresh('New', d.generatedAt, 36); { const n = d.items.filter((x) => !x.un).length; ok(n >= 10, `New shows ${n} of ${d.items.length} titles`); } const c = await data('cinema'), both = d.items.filter((x) => x.type === 'movie' && [...c.now, ...c.soon].some((y) => y.id === x.id && (Date.parse(x.date) - Date.parse(y.date)) / 864e5 < 7)); ok(!both.length, both.length ? `on New while they open in UK cinemas: ${both.map((x) => x.title).join(', ')}` : 'nothing on New is only opening in cinemas');
    const T = (await data('titles')).items, day = new Date().toISOString().slice(0, 10), odd = d.items.filter((x) => { const t = x.type === 'tv' && T[`t${x.id}`]; return t && t.la !== undefined && (x.date <= day ? !(t.la && t.la[1] >= (x.season || 1)) && t.nx?.[0] !== day : !(t.la && t.la[1] >= (x.season || 1)) && !t.nx); }); ok(!odd.length, odd.length ? `New has seasons that aren't out or dated: ${odd.map((x) => x.title).join(', ')}` : 'every season on New is out, or has a day'); if (d.leavingAt) fresh('Leaving Soon’s list', d.leavingAt, 24 * 7); }),
  part('hero titles', async () => fresh('hero titles', (await data('featured')).generatedAt, 36)),
  part('cinema', async () => { const d = await data('cinema'); fresh('cinema', d.generatedAt, 36); ok(d.now.length >= 4 && d.soon.length >= 4, `cinema: ${d.now.length} out, ${d.soon.length} on the way`); }),
  part('full catalogue', async () => { const d = await data('all'); fresh('full catalogue', d.generatedAt, 50); ok(d.t.length >= 15000 && ['n', 'd', 'r', 'v', 'i', 'g', 's', 'c'].every((f) => d[f].length === d.t.length), `the full catalogue has ${d.t.length} titles, ${d.c.filter(Boolean).length} with an age rating`);
    const few = d.sk.filter((_, i) => d.s.filter((b) => b & 1 << i).length < 100); ok(!few.length, `every service is in it${few.length ? `, except ${few}` : ''}`); 
    const c = await data('collections'); fresh('the collections', c.generatedAt, 50); fresh('their award winners', c.awardsAt, 240); ok(c.groups.length === 5 && c.groups.every((g) => g.items.length > 5), `collections: ${c.groups.map((g) => `${g.name} ${g.items.length}`).join(', ')}`);
    const p = await data('picks'); fresh('the day\'s picks', p.generatedAt, 50); ok(Object.values(p.rows).every((r) => r.length >= 8) && d.m.filter(Boolean).length > 10000, `picks: ${Object.entries(p.rows).map(([k, r]) => `${k} ${r.length}`).join(', ')}, ${p.added.length} arrivals; ${d.m.filter(Boolean).length} running times`);
    const o = p.on?.[new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' })] || []; ok(o.length && o.every((x) => p.rows[x.id]?.length >= 8), `today on Home: ${o.map((x) => `${x.name} (${p.rows[x.id]?.length || 0})`).join(', ')}`); }),
  part('UK interest', async () => { const d = await data('uk'), l = Object.keys(d.days || {}).sort(), n = Object.keys(d.days?.[l.at(-1)] || {}).length; ok(l.length && hours(`${l.at(-1)}T23:59:59Z`) < 72, `the charts’ UK figures run to ${l.at(-1) || 'nowhere'} (at most 3 days old)`); ok(n >= 30, `${n} shows and films the UK was looking up that day`); }),
  part('Trakt', async () => { const d = await data('trakt'); if (d.off) return ok(false, 'Trakt has no key: TRAKT_CLIENT_ID is missing from the repository’s secrets'); fresh('Trakt lists', d.generatedAt, 3); ok(d.world.length >= 10 && d.want.length >= 10, `Trakt: ${d.world.length} trending here, ${d.want.length} anticipated`); }),
  part('FlixPatrol', async () => { const d = await data('flixpatrol'), t = await data('trending'); if (!d.on) return ok(true, 'FlixPatrol isn’t switched on (no FLIXPATROL_API_KEY yet)'); fresh('FlixPatrol', d.generatedAt, 3); const used = t.services.filter((s) => s.flix);
    ok(!d.err || used.length >= 3, `FlixPatrol answers${d.err ? `, except: ${d.err}` : ''}`); ok(used.length >= 3 && used.every((s) => hours(`${s.flix.date}T23:59:59Z`) < 96), `${used.length} services’ own UK Top 10s from FlixPatrol: ${used.map((s) => `${s.key} ${s.flix.date}`).join(', ') || 'none'}`); const old = Object.entries(d.charts).flatMap(([k, c]) => Object.entries(c.at || {}).filter(([, t]) => hours(`${t}T23:59:59Z`) >= 96).map(([w, t]) => `${k}’s ${w === 'tv' ? 'shows' : 'films'} (${t})`)); ok(!old.length, old.length ? `FlixPatrol has nothing new for ${old.join(', ')}` : 'none of them has stopped');
    ok(d.calls.t < 900, `${d.calls.t} of about 1,000 calls used this month`); }),
  part('Netflix', async () => { const d = await data('netflix-status'); ok(d.ok || d.kept, `Netflix's own Top 10 read (week to ${d.week})`); fresh('Netflix Top 10', d.fetchedAt, 36); ok(hours(d.week) < 16 * 24, `it’s a recent week (${d.week})`); }),
  part('Tenner TV', async () => {
    const TV = 'https://tv.tenner.stream', get = (n) => json(`${TV}/data/tv/${n}.json`), now = Date.now() / 6e4, on = (l) => l.some((p) => p.a <= now && p.z > now), [x, one, films, air, page] = await Promise.all([get('index'), get('bbcone'), get('films'), get('onair'), text(`${TV}/`)]);
    ok(page.includes('/tv.js?v=') && /active development/.test(page) && (await text(`${TV}/tv.js`)).length > 2e4, 'Tenner TV is up, with its beta notice'); fresh('TV listings', x.generatedAt, 3); fresh('what’s on, for alerts', air.generatedAt, 3);
    ok(x.ch.length >= 90, `${x.ch.length} channels`); const gone = ['bbcone', 'bbctwo', 'itv1', 'channel4', 'channel5'].filter((k) => !x.ch.some((c) => c.k === k && c.g === 'main')); ok(!gone.length, `the five main channels are there${gone.length ? `, except ${gone}` : ''}`); ok(on(one), 'BBC One has something on now'); ok((one.at(-1).z - now) / 1440 >= 4, `listings run ${((one.at(-1).z - now) / 1440).toFixed(1)} days ahead`); ok(films.length > 100 && films.filter((f) => f.k).length > films.length * .6, `${films.length} films, ${films.filter((f) => f.k).length} matched to Tenner`);
    const up = await Promise.all(x.ch.filter((c) => c.lg).map((c) => fetch(`${TV}/ch/${c.lg}.webp`, { method: 'HEAD' }).then((r) => r.ok))); ok(up.every(Boolean), `${up.length} channel logos`);
  }),
  part('email', async () => {   // the domain's records: without them, password resets go to junk or stop, and nobody can write to support
    const dns = async (n, t) => ((await json(`https://dns.google/resolve?name=${n}tenner.stream&type=${t}`)).Answer || []).map((x) => x.data), [mx, txt, key, sig, back, send] = await Promise.all([dns('', 'MX'), dns('', 'TXT'), dns('resend._domainkey.', 'TXT'), dns('sig1._domainkey.', 'CNAME'), dns('rsend.', 'CNAME'), dns('send.', 'CNAME')]);
    ok(mx.length && mx.every((x) => /icloud\.com\.$/.test(x)) && sig.length, 'email to tenner.stream goes to iCloud'); ok(txt.filter((x) => /v=spf1/.test(x)).length === 1, 'one SPF record');
    ok(key.some((x) => /p=\w/.test(x)) && back.length && send.length, 'Resend’s records are there, so Tenner’s emails can be sent');
  }),
  part('hourly job', async () => {   // a failure or two is let through (a late chart fails by itself above): a run gives way when an update is pushed at the same moment, and the next puts it right
    const h = process.env.GITHUB_TOKEN ? { headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } } : {}, get = async (u) => { const r = await fetch(u, h); if (r.status === 401 || r.status === 403) return JSON.parse(execFileSync('gh', ['api', u.replace('https://api.github.com/', '')], { encoding: 'utf8' })); /* refused here: GitHub's own tool may still get through */ if (!r.ok) throw new Error(`GitHub answered ${r.status}`); return r.json(); };
    const [w, r] = await Promise.all([get(RUNS), get(`${RUNS}/runs?per_page=5&status=completed`)]);
    ok(w.state === 'active', `hourly job is ${w.state}`); fresh('its last run', r.workflow_runs[0].created_at, 3); ok(r.workflow_runs.slice(0, 3).some((x) => x.conclusion === 'success'), `its last run: ${r.workflow_runs.map((x) => x.conclusion).join(', ')}`);
  }),
]);
console.log(bad.length ? `\n${bad.length} PROBLEM${bad.length > 1 ? 'S' : ''}` : '\nEverything is live, fresh and running');
process.exit(bad.length ? 1 : 0);
