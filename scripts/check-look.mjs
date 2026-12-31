// Opens the real site in Chrome, as a visitor would, and says what looks wrong: a chart with a repeat or without its ten, a row of
// buttons that breaks in two, anything off the edge, a page that's empty or has a fault. At every sort of window, as faults hide in the
// ones between a phone and a computer. Run each hour by charts.yml on main, and by hand after an update: node scripts/check-look.mjs [address]
// Needs Playwright (NODE_PATH says where). CHROME: the browser to use, if not Playwright's own.
import { createRequire } from 'node:module';
const need = createRequire(import.meta.url); let kit; try { kit = need('playwright-core'); } catch { kit = need('playwright'); }
const SITE = (process.argv[2] || 'https://tenner.stream').replace(/\/$/, ''), WIDE = [1920, 1440, 1280, 1180, 1101, 1024, 960, 911, 880, 834, 800, 761], SLIM = [760, 600, 430, 390, 360, 320];
const PAGES = ['/', '/#new', '/#new/netflix', '/#calendar', '/#collection/star-wars-in-order', '/#top10', '/#top10/disney/films', '/#top10/netflix/shows', '/#tonight', '/#browse', '/#browse/drama', '/?t=m603', '/?t=t66732', '/?p=6384', '/about.html', '/contact.html', '/account.html', '/legal.html'];
const wrong = new Map(), say = (what, where) => wrong.set(what, [...(wrong.get(what) || []), where]);
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined;
const chrome = await kit.chromium.launch({ proxy, executablePath: process.env.CHROME || undefined });
const open = async (width, touch) => {
  const c = await chrome.newContext({ viewport: { width, height: 900 }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', reducedMotion: 'reduce', ignoreHTTPSErrors: !!proxy });
  await c.route(/image\.tmdb\.org|google|gstatic|youtube|ytimg/, (r) => r.abort()); const p = await c.newPage(); p.faults = [];
  p.on('pageerror', (e) => { if (!/gis is not defined/.test(e.message)) p.faults.push(e.message.slice(0, 160)); }); return p;
};
// loaded, and as many tries as it takes for the page to have something on it
const go = async (p, path) => { p.faults.length = 0; for (let i = 1; ; i++) try { await p.goto('about:blank'); await p.goto(SITE + path, { waitUntil: 'load', timeout: 25000 }); await p.waitForFunction(() => (document.querySelector('#main')?.innerText || '').length > 60, null, { timeout: 15000 }); await p.waitForTimeout(500); return true; } catch (e) { if (i === 3) { say(`${path} is empty or won’t open`, e.message.split('\n')[0].slice(0, 80)); return false; } } };
const look = () => {
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden'; }, out = [];
  if (document.documentElement.scrollWidth > innerWidth) out.push('goes off the edge');
  // the page scrolls inside .body, which trims what sticks out: nothing you can press or type in may
  const pane = document.querySelector('.body'), rim = pane ? pane.getBoundingClientRect().left + pane.clientWidth + 1 : innerWidth, slides = (e) => { for (let p = e.parentElement; p && p !== pane; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true; return false; };
  for (const e of pane?.querySelectorAll('button, select, input, textarea') || []) if (seen(e) && e.getBoundingClientRect().right > rim && !e.closest('[inert], [popover]') && !slides(e)) { out.push(`has a button or box off the edge (${(e.innerText || e.getAttribute('aria-label') || e.name || '').trim().slice(0, 30)})`); break; }
  if (/Went Wrong|Couldn’t Load|undefined|NaN|\[object/.test(document.body.innerText)) out.push('says something went wrong');
  if (innerWidth > 760) for (const a of document.querySelectorAll('.acts')) { const l = [...a.children].filter(seen).map((e) => e.getBoundingClientRect()); if (l.length > 1 && l.some((r) => r.top >= l[0].bottom)) out.push(`breaks its buttons onto two lines (${a.innerText.replace(/\s+/g, ' ').slice(0, 50)})`); }
  for (const b of document.querySelectorAll('.btn')) { if (!seen(b) || !b.innerText.trim() || getComputedStyle(b).fontSize === '0px') continue; const r = document.createRange(); r.selectNodeContents(b); const t = r.getBoundingClientRect(), e = b.getBoundingClientRect(); if (t.width && (t.left < e.left - 1 || t.right > e.right + 1)) out.push(`cuts off a button (${b.innerText.trim().slice(0, 30)})`); }   // (its words, not its size: on a phone what can be tapped is bigger than what's drawn)
  const at = (sel) => [...document.querySelectorAll(sel)].filter((e) => seen(e) && e.innerText.trim());
  for (const e of at('#main h1, #main h2, .hero .btn')) { if (e.closest('.row, .vids, [inert]')) continue; const r = e.getBoundingClientRect(), c = getComputedStyle(e).color.match(/[\d.]+/g), n = e.innerText.trim().slice(0, 30); if (r.left < -1 || r.right > innerWidth + 1) out.push(`has something off the edge (${n})`); if (c.length > 3 && +c[3] < .1) out.push(`has words nobody can see (${n})`); }
  const home = location.pathname === '/' && !location.search, rows = [...document.querySelectorAll('#main h2')].filter((e) => e.textContent.trim()).length, least = home && { '': 5, '#new': 5 }[location.hash];
  if (home && ![...document.querySelectorAll('nav')].some((n) => seen(n) && n.querySelectorAll('a').length > 3)) out.push('has no menu');
  if (least && rows < least) out.push(`has only ${rows} rows`);
  for (const i of document.images) if (i.src.startsWith(location.origin) && i.complete && !i.naturalWidth && seen(i)) out.push(`has a broken picture (${i.src.split('/').pop()})`);
  // in the middle, top to bottom: a bar's row in its bar, and what's in a button in its button
  const mid = (r) => (r.top + r.bottom) / 2, lone = (e) => (e.getAttribute('aria-label') || e.innerText || e.className || e.tagName).trim().slice(0, 30);
  for (const b of document.querySelectorAll('.mob, .pane > .tabs')) { const l = [...b.children].filter(seen).map((e) => e.getBoundingClientRect()); if (seen(b) && l.length) { const r = b.getBoundingClientRect(), d = Math.min(...l.map((x) => x.top)) - r.top - (r.bottom - Math.max(...l.map((x) => x.bottom))); if (Math.abs(d) > 2) out.push(`has a bar that’s ${Math.abs(d).toFixed()}px out of the middle (${b.className})`); } }
  for (const b of document.querySelectorAll('.btn, .tabs a, .seg button')) { if (!seen(b) || b.closest('.row, [inert]')) continue; const s = b.innerText.trim() && !b.closest('.tabs') ? null : b.querySelector('svg'), r = b.getBoundingClientRect(); let q = s; if (!s) { if (getComputedStyle(b).fontSize === '0px' || !b.innerText.trim()) continue; q = document.createRange(); q.selectNodeContents(b); } q = q.getBoundingClientRect();
    if (Math.abs(mid(q) - mid(r)) > 2 || (s && Math.abs(q.left + q.right - r.left - r.right) > 4)) out.push(`has a button that isn’t centred (${lone(b)})`); }
  return [...new Set(out)];
};
const looks = async (widths, touch, pages) => { const p = await open(widths[0], touch); for (const path of pages) { await p.setViewportSize({ width: widths[0], height: 900 }); if (!await go(p, path)) continue; for (const w of widths) { await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(150); let l = await p.evaluate(look); if (l.length) { await p.waitForTimeout(1500); l = await p.evaluate(look); } for (const x of l) say(`${path} ${x}`, w); } for (const f of p.faults) say(`${path} has a fault: ${f}`, touch ? 'phone' : 'computer'); } await p.context().close(); };
// every service's ten, as it's shown: ten different titles, numbered one to ten
const charts = async (list) => { const p = await open(1440, false); for (const [k, name, w] of list) { const path = `/#top10/${k}/${w}`; if (!await go(p, path)) continue; await p.waitForSelector('.ten-l button', { timeout: 8000 }).catch(() => {});
  const l = await p.evaluate(() => [...document.querySelectorAll('.ten-l button')].map((b) => [b.dataset.v || b.querySelector('.nm').textContent, b.querySelector('b').textContent, b.querySelector('.nm').textContent])), twice = l.filter((x, i) => l.findIndex((y) => y[0] === x[0]) !== i).map((x) => x[2]);
  if (twice.length) say(`${name}’s ${w} chart has ${twice.join(', ')} in it twice`, path); if (l.length < 8) say(`${name}’s ${w} chart has ${l.length} in it, not ten`, path); else if (l.some((x, i) => +x[1] <= (i ? +l[i - 1][1] : 0)) || +l.at(-1)[1] > 10) say(`${name}’s ${w} chart isn’t numbered one to ten`, path);   // (one or two TMDB doesn't know leave their places empty)
  } await p.context().close(); };
const data = await (await fetch(`${SITE}/data/trending.json?v=${Date.now()}`)).json(), all = [['all', 'The UK'], ...data.services.map((s) => [s.key, s.label])].flatMap(([k, n]) => ['shows', 'films'].map((w) => [k, n, w])).filter(([k, , w]) => k === 'all' || data.services.find((s) => s.key === k)[w === 'shows' ? 'tv' : 'movie'].length);   // (Discovery+ has no films)
{ const p = await open(1440, false); if (!await go(p, '/')) { console.log('FAIL  the front page is empty or won’t open, so nothing else was looked at'); process.exit(1); } await p.context().close(); }
const part = (l, n, of) => l.filter((_, i) => i % of === n);
await Promise.all([...[0, 1, 2].map((n) => looks(WIDE, false, part(PAGES, n, 3))), ...[0, 1].map((n) => looks(SLIM, true, part(PAGES, n, 2))), ...[0, 1].map((n) => charts(part(all, n, 2)))]); await chrome.close();
for (const [what, where] of wrong) console.log(`FAIL  ${what}: ${where.join(', ')}`);
console.log(wrong.size ? `${wrong.size} thing${wrong.size > 1 ? 's' : ''} to fix` : `Everything looks right: ${PAGES.length} pages at ${WIDE.length + SLIM.length} widths, ${all.length} charts`); process.exit(wrong.size ? 1 : 0);
