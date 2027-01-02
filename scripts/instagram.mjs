// Makes the day's Instagram post from the site as it's published (this copy of it, so nothing on the way can get between them; SITE=https://tenner.stream asks the live one): the Chart Bulletin's headline, then the full Top 10, and a caption.
// It reads what Tenner itself is showing, so the words and places are always the site's own. Nothing is posted from here.
//   node scripts/instagram.mjs <folder>   →  1.jpg, 2.jpg, caption.txt
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core');
const out = process.argv[2] || 'post', here = new URL('..', import.meta.url), TYPES = { js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml' };
const own = process.env.SITE ? null : createServer((q, a) => {   // (an address without a file of its own, /top10 say, is Home's page, as it is on the site)
  const p = new URL(q.url, 'http://localhost').pathname, file = /^\/[\w./-]+\.\w+$/.test(p) && !p.includes('..') ? p : '/index.html', at = new URL(`site${file}`, here);
  if (!existsSync(at)) { a.writeHead(404).end(); return; } a.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] || (file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream') }).end(readFileSync(at));
});
if (own) await new Promise((r) => own.listen(0, '127.0.0.1', r)); const SITE = process.env.SITE || `http://localhost:${own.address().port}`;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const data = (path, type) => `data:${type};base64,${readFileSync(new URL(path, here)).toString('base64')}`;
const stop = (why) => { console.error(`No post today: ${why}`); process.exit(1); };

const proxy = process.env.HTTPS_PROXY && !SITE.includes('localhost') ? { server: process.env.HTTPS_PROXY } : undefined;
const browser = await chromium.launch({ proxy, channel: process.env.CHROME || undefined }), page = await browser.newPage({ viewport: { width: 1350, height: 900 }, locale: 'en-GB', timezoneId: 'Europe/London', reducedMotion: 'reduce', serviceWorkers: 'block' });
// what the site says today
await page.goto(`${SITE}/`); await page.waitForSelector('.bul li', { timeout: 30000 }).catch(() => stop('the bulletin isn’t on Home'));
await page.waitForFunction(() => document.querySelectorAll('.bul li').length > 1, null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(3000);   // (it's written as the data comes in)
const lines = await page.$$eval('.bul li b', (l) => l.map((x) => x.textContent.trim()).filter(Boolean));
const bold = await page.$$eval('.bul li b', (l) => l.map((x) => [...x.childNodes].map((n) => [n.textContent, n.nodeName === 'STRONG'])));   // the same lines, with the shows' names marked
const story = await page.$eval('.bul li small', (x) => x.textContent.trim()).catch(() => '');   // what No. 1 is about
await page.goto(`${SITE}/top10`); await page.waitForSelector('.ten-l', { timeout: 30000 }).catch(() => stop('the Top 10 isn’t showing'));
// a long name that comes in capitals would be shouting (as calmly() in tenner.js)
const calmly = (x) => x.length < 12 || x !== x.toUpperCase() ? x : x.toLowerCase().replace(/(^|[^\p{L}’])(\p{L}+)/gu, (m, a, w, i) => i && /^(a|an|and|at|for|in|of|on|or|the|to)$/.test(w) ? m : a + w[0].toUpperCase() + w.slice(1));
const chart = async () => (await page.$$eval('.ten-l button', (l) => l.map((x) => { const t = x.innerText.split('\n').map((v) => v.trim()).filter(Boolean); return { n: +t[0], t: t[1] || '', m: t[3] || '' }; }))).map((x) => ({ ...x, t: calmly(x.t) }));
await page.waitForFunction(() => { const l = [...document.querySelectorAll('.ten-l button')]; return l.length === 10 && l.every((x) => /^\d+\s+\S/.test(x.innerText.trim())); }, null, { timeout: 20000 }).catch(() => {});   // (its shape is there before its titles)
const full = (l) => l.length === 10 && l.every((x, i) => x.n === i + 1 && x.t), ten = await chart();
const source = await page.evaluate(() => document.querySelector('.body')?.innerText.match(/Updated .*/)?.[0] || '');
if (!full(ten)) stop('the chart isn’t a full ten');
// the films, on a picture of their own. If they can't be read the shows still go out
let films = [];
try { const was = await page.evaluate(() => document.querySelector('.ten-l').innerText); await page.click('button[data-a=show][data-v=movie]'); await page.waitForFunction((was) => document.querySelector('button[data-a=show][data-v=movie]')?.getAttribute('aria-pressed') === 'true' && document.querySelectorAll('.ten-l button').length && document.querySelector('.ten-l').innerText !== was, was, { timeout: 15000 }); await page.waitForTimeout(1500); films = await chart(); } catch { /* said below */ }
if (!full(films)) { films = []; console.log('::warning title=Instagram::The films chart couldn’t be read, so today’s post is the shows alone'); }
if (lines.length < 2) stop('the bulletin has too little to say');
if (!/Updated (just now|\d+ minutes?|[1-3] hours?|an hour)/i.test(source)) stop(`the charts are old (${source || 'no time given'})`);

// the day's own words (scripts/words.mjs), if they're today's and the places in them still stand. They're due before five, so until six it waits for them
const words = await (await fetch(`${SITE}/data/words.json`)).json().catch(() => null), nowIn = (o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', ...o }).format(new Date());
const ranks = await (await fetch(`${SITE}/data/trending.json`)).json().then((d) => new Map(['tv', 'movie'].flatMap((w) => d.overall[w].map((x, i) => [`${w[0]}${x.id}`, i + 1])))), own1 = words?.day === new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/London' }) && words.post?.text && words.post.at.every(([k, n]) => ranks.get(k) === n) ? words.post.text : '';
if (!own1 && process.env.GITHUB_ACTIONS && +nowIn({ hour: 'numeric', hourCycle: 'h23' }) === 17) stop('today’s words aren’t written yet, or the chart has moved since'); if (!own1) console.log('::warning title=Instagram::No words of its own today, so the saved ones are used');

const day = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/London' }).format(new Date()).replace(',', '');
const css = `@font-face{font-family:I;font-weight:100 900;src:url(${data('site/fonts/inter-latin.woff2', 'font/woff2')})}@font-face{font-family:P;font-weight:600;src:url(${data('site/fonts/playfair-latin.woff2', 'font/woff2')})}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;background:#000;color:#fff;font:400 32px/1.35 I,sans-serif;position:relative;overflow:hidden;-webkit-font-smoothing:antialiased}
.glow{position:absolute;inset:0 0 auto;height:760px;overflow:hidden;-webkit-mask:linear-gradient(#000 25%,transparent)}.glow i{position:absolute;border-radius:50%;filter:blur(110px);opacity:.85}
.in{position:absolute;inset:0;padding:72px;display:flex;flex-direction:column}.top{display:flex;align-items:center;gap:20px;font-weight:600;font-size:34px}.top img{width:72px}.top span{margin-left:auto;font-weight:400;font-size:28px;opacity:.85}
.ft{margin-top:auto;font-weight:600;font-size:32px}
.say{height:900px;margin-top:130px;display:flex;flex-direction:column;justify-content:center}.say b{font-size:30px;font-weight:600;opacity:.9}h1{font-weight:700;letter-spacing:-.03em;text-wrap:balance}.say h1{font-size:88px;line-height:1.06;margin-top:18px}
.story{margin-top:32px;font-size:36px;line-height:1.36;text-wrap:pretty;color:#e8e8ed}.also{margin-top:52px;display:grid;gap:30px;font-weight:400;font-size:42px;line-height:1.28;letter-spacing:-.015em;color:#a1a1a8;text-wrap:pretty}
.also strong{font-weight:700;color:#fff}
.list h1{font-size:66px;letter-spacing:-.025em;margin:40px 0 14px}.r{display:flex;align-items:center;height:89px}.r+.r{border-top:1px solid rgba(255,255,255,.13)}.r b{font:600 62px/1 P,serif;font-variant-numeric:lining-nums;width:112px;flex:none}.r span{font-weight:600;font-size:38px;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.r em{margin-left:auto;padding-left:24px;font-style:normal;font-size:28px;white-space:nowrap;color:#a1a1a8}.r .up{color:#34c759}.r .dn{color:#ff5e55}`;
const blob = ([x, y, w, h, c]) => `<i style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;background:${c}"></i>`;
const glow = (h) => `<div class="glow" style="height:${h}px">${[[-10, -14, 62, 62, '#f0254f'], [30, -26, 58, 58, '#ff8a1c'], [66, -6, 56, 56, '#c82f8f'], [-16, 34, 60, 60, '#5a1fd0'], [34, 40, 70, 60, '#0838c9']].map(blob).join('')}</div>`;
const sheet = (h, cls, inside) => `<style>${css}</style>${glow(h)}<div class="in ${cls}"><div class="top"><img src="${data('site/icon-512.png', 'image/png')}" alt="">Tenner<span>${day}</span></div>${inside}<div class="ft">tenner.stream</div></div>`;
const listed = (name, l) => sheet(560, 'list', `<h1>${name}</h1>${l.map((x) => `<div class="r"><b>${x.n}</b><span>${esc(x.t)}</span><em class="${/▲/.test(x.m) ? 'up' : /▼/.test(x.m) ? 'dn' : ''}">${esc(x.m.replace(/([▲▼])\s*/, '$1 '))}</em></div>`).join('')}`);
const slides = [
  sheet(760, '', `<div class="say"><b>Chart Bulletin</b><h1>${esc(lines[0])}</h1>${story ? `<p class="story">${esc(story)}</p>` : ''}<div class="also">${bold.slice(1, 3).map((x) => `<p>${x.map(([t, b]) => b ? `<strong>${esc(t)}</strong>` : esc(t)).join('')}</p>`).join('')}</div></div>`),
  listed('Top 10 Shows in the UK', ten), ...films.length ? [listed('Top 10 Films in the UK', films)] : [],
];
mkdirSync(out, { recursive: true }); await page.goto('about:blank'); await page.setViewportSize({ width: 1080, height: 1350 });
for (const [i, html] of slides.entries()) {
  await page.setContent(html); await page.evaluate(() => document.fonts.ready);
  // long titles: the headline comes down in size until everything has room, then the last line goes
  await page.evaluate(() => { const box = document.querySelector('.say'), h = box?.querySelector('h1'); if (!h) return; const over = () => box.scrollHeight > box.clientHeight || h.scrollWidth > h.clientWidth || [...box.children].reduce((a, x) => a + x.offsetHeight, 102) > 890;
    for (let s = 88; s > 64 && over(); s -= 4) h.style.fontSize = `${s}px`; if (over()) box.querySelector('.also p + p')?.remove(); });
  if (await page.evaluate(() => { const l = [...document.querySelectorAll('.also,.r')].at(-1), f = document.querySelector('.ft'); return l && l.getBoundingClientRect().bottom > f.getBoundingClientRect().top - 24; })) stop(`picture ${i + 1} has more words than fit`);
  await page.evaluate(() => { for (const x of document.querySelectorAll('.r span')) for (let s = 38; s > 27 && x.scrollWidth > x.clientWidth; s--) x.style.fontSize = `${s}px`; });
  await page.screenshot({ path: `${out}/${i + 1}.jpg`, type: 'jpeg', quality: 94 });
}
await browser.close(); own?.close(); own?.closeAllConnections();
const FILM = /^Over in films, /, caption = [...own1 ? [own1] : [[lines[0], story].filter(Boolean).join(' '), [...lines.slice(1).filter((x) => !FILM.test(x)).slice(0, 3), ...lines.filter((x) => FILM.test(x))].join('\n'), films.length ? 'Swipe for the Top 10 shows and films. What’s your No. 1?' : 'Swipe for the full Top 10. What’s your No. 1?'], `The UK’s streaming charts, updated every day: tenner.stream`, '#UKTV #WhatToWatch #Top10 #Streaming'].join('\n\n').replace(/\u00a0/g, ' ');
writeFileSync(`${out}/caption.txt`, caption); console.log(caption);
