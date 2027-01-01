// Settling In: what somebody new sees once they've joined. They name three titles they love from a wall of posters, say
// whether they're after shows, films or both, and which services they have, and Home is built around them. The same wall, tilted and dimmed, is what's behind signing in
// and signing up (account.js), so joining straightens it into the picker. Its styles are in join.css.
(() => {
  const { API, account, stars, services, prefs } = window.tnStore, { esc, curl, brand, still, alike, I } = window.tnFrame, IMG = 'https://image.tmdb.org/t/p/w342';
  const S = [['netflix', 'Netflix'], ['disney', 'Disney+'], ['prime', 'Prime Video'], ['hbomax', 'HBO Max'], ['paramount', 'Paramount+'], ['appletv', 'Apple TV'], ['now', 'NOW'], ['discovery', 'Discovery+'], ['free', 'Free to Watch']];
  const PART = 'tenner-part';   // how far you've got, kept until you've finished: shutting the page halfway loses nothing
  const E = 'cubic-bezier(.22,1,.36,1)', wait = (ms) => new Promise((r) => setTimeout(r, still() ? Math.min(ms, 60) : ms)), ready = (l) => Promise.race([Promise.all(l.map((e) => e.decode().catch(() => {}))), wait(2500)]);
  let root = null, W = [], pool = [], $ = null, $$ = null, drawn = null, running = false;

  // forty-eight titles most people will know: half shows and half films, one from each series, no more than a few of a kind, and some of ours among the shows
  function known(d) {
    const of = (type, n, ours, some) => {
      const had = new Set(), kinds = {}, out = [], take = (l, most) => { for (const x of l) { const g = x.g[0], f = x.title.toLowerCase().replace(/^the /, '').split(/[:,–]| \d| and the | vol/)[0].replace(/^(\S{6,}) .*/, '$1'); if (out.length >= most) return; if (had.has(f) || (kinds[g] || 0) > 5) continue; had.add(f); kinds[g] = (kinds[g] || 0) + 1; out.push(x); } };
      const l = d.filter((x) => x.type === type && x.r >= 7.3 && x.g[0] !== 'Horror').sort((a, b) => b.v - a.v); if (some) take(l.filter((x) => x.g.includes(some)), 5); take(l, n - ours); take(l.filter((x) => x.s.includes('free')), n); return out;
    };
    const a = of('tv', 24, 7), b = of('movie', 24, 0, 'Romance').sort((a, b) => b.v - a.v), mix = a.slice(0, 17); a.slice(17).forEach((x, i) => mix.splice(2 + i * 3, 0, x)); return mix.flatMap((x, i) => [x, b[i]]).filter(Boolean);
  }
  // Family Mode and Hide 18s, as they stand now: signing in can bring them, so they're asked for again as the picker opens
  const limit = () => { try { if (localStorage.getItem('tenner-lock') === '1') return 'U PG'; } catch {} return prefs.get().no18 ? 'U PG 12A 12 15' : ''; };
  let coming = null, under = '';
  const file = async (n) => (await fetch(`data/${n}.json`, { signal: AbortSignal.timeout?.(8000) })).json();
  const load = () => { const r = limit(); if (coming && r === under) return coming; under = r; W = []; return coming = (async () => {
    const [d, t] = await Promise.all([file('browse'), r && file('titles')]), n = d.genres; if (r !== under) return;
    const may = r && r.split(' '), fine = (x) => !r || may.includes(t.items[x.t[0] + x.i]?.c);   // (nobody's said what it's rated: left out)
    pool = d.items.filter(fine).filter((x) => /^\/[\w-]+\.(jpg|png|webp)$/.test(x.img || '')).map((x) => ({ k: x.t[0] + x.i, type: x.t, title: curl(String(x.n || '')), year: +String(x.d).slice(0, 4) || 0, r: +x.r || 0, v: +x.v || 0, img: x.img, g: (x.g || []).map((g) => n[g]).filter(Boolean), s: x.s || [] }));
    W = known(pool);
  })().catch(() => { if (r === under) coming = null; }); };

  // behind the questions: the big pictures of what's trending now, one fading into the next. Shows, films or both, whichever's been picked
  let pics = null, bgAt = 0, bgT = 0, bgN = 0;
  const trending = () => pics ||= (async () => {
    const d = await window.tnFrame.charts(), l = (k) => (d?.overall?.[k] || []).filter((x) => /^https:\/\/image\.tmdb\.org\/t\/p\/w1280\/[\w-]+\.(jpg|png|webp)$/.test(x?.backdrop || '') && (!limit() || pool.some((y) => y.k === k[0] + x.id))).slice(0, 6).map((x) => (innerHeight > innerWidth * 1.2 ? x.backdrop.replace('/w1280/', '/w600_and_h900_face/') : innerWidth * Math.min(devicePixelRatio || 1, 2) > 1500 && !navigator.connection?.saveData ? x.backdrop.replace('/w1280/', '/w1920_and_h1080_multi_faces/') : x.backdrop));
    const tv = l('tv'), movie = l('movie'); return { tv, movie, '': tv.flatMap((x, i) => [x, movie[i]]).filter(Boolean) };
  })().catch(() => { pics = null; return null; });
  async function scene(from) {
    clearTimeout(bgT); const me = ++bgN, l = (await trending())?.[sort || ''], bg = root && $('.jn-bg'); if (me !== bgN || !bg || !l?.length) return; if (from !== undefined) bgAt = from;
    const src = l[bgAt++ % l.length], im = new Image(); im.alt = ''; im.src = src;
    if (bg.lastChild?.src !== src) { const fine = await im.decode().then(() => 1, () => 0); if (me !== bgN || !root) return; if (fine) { bg.append(im); root.classList.add('jn-lit'); const old = [...bg.children].slice(0, -1), end = () => old.forEach((e) => e.remove()); if (still()) end(); else im.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1400, easing: 'ease-in-out' }).finished.then(end, end); } }
    if (l.length > 1 && !still()) bgT = setTimeout(function go() { if (document.hidden) bgT = setTimeout(go, 7000); else scene(); }, 7000);
  }
  const dark = () => { clearTimeout(bgT); bgN++; root?.classList.remove('jn-lit'); };

  // the wall, put behind the page straight away (tilted, until somebody's joined)
  async function behind(app) {
    if (root) return; root = document.createElement('div'); root.className = 'jn jn-tilt'; root.inert = true;
    $ = (q) => root.querySelector(q); $$ = (q) => [...root.querySelectorAll(q)];
    root.innerHTML = '<div class="jn-glow" aria-hidden="true"><i></i><i></i><i></i></div><section class="jn-step" data-n="1"><h1 tabindex="-1">Name three you love</h1><p class="jn-lead">Shows, films, a bit of both. We’ll build your Home around them.</p><div class="jn-picks" role="group" aria-label="Titles"></div></section><div class="jn-shade"></div>';
    app.prepend(root); drawn = null;
    $('.jn-picks').addEventListener('error', (e) => { const b = e.target.closest('button'); if (!b || pick.includes(+b.dataset.i)) return; if (running) b.textContent = b.getAttribute('aria-label'); else b.hidden = true; }, true);   // a poster that won't load: its name does instead, once you're choosing
    await load(); hang();
  }
  function hang() {
    if (!W.length || !root || drawn === W) return; drawn = W;
    const wall = $('.jn-picks'); wall.innerHTML = W.map((x, i) => `<button type="button" data-i="${i}" aria-pressed="false" aria-label="${esc(x.title)}"><img src="${IMG}${x.img}" alt="" decoding="async"${i > 31 ? ' loading="lazy"' : ''}></button>`).join('');
    if (!still()) [...wall.children].forEach((e, i) => e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: (i * 7 % 32) * 22, fill: 'backwards' }));
  }
  const gone = () => { clearTimeout(bgT); bgN++; root?.remove(); root = null; };

  // ---------- the moving parts ----------
  const seen = (l) => l.filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > -80 && r.top < innerHeight + 80 && r.width; });
  const rise = (l, y = 60) => still() || seen(l).forEach((e, i) => { const o = { duration: 900, delay: 80 + i * 24, easing: E, fill: 'backwards' }; e.animate([{ transform: `translateY(${y}px) scale(.94)` }, { transform: 'none' }], o); e.animate([{ opacity: 0 }, { opacity: 1 }], { ...o, duration: 420, easing: 'ease-out' }); });
  const fall = (l) => still() ? Promise.resolve([]) : Promise.all(seen(l).map((e, i) => { const o = { duration: 460, delay: i % 8 * 22, easing: 'cubic-bezier(.5,0,.75,.3)', fill: 'forwards' }, a = e.animate([{ opacity: getComputedStyle(e).opacity }, { opacity: 0 }], { ...o, easing: 'ease-in' }), b = e.animate([{ transform: 'none' }, { transform: `translateY(${80 + i % 5 * 18}px) scale(.9)` }], o); return b.finished.then(() => [a, b]); }));
  const SP = window.CSS?.supports?.('transition-timing-function', 'linear(0,1)');   // (Safari before 17.2 can't)
  const settleOn = (e) => still() || e.animate([{ transform: 'scale(1.1)' }, { transform: 'none' }], { duration: 700, easing: (SP && getComputedStyle(root).getPropertyValue('--sp').trim()) || E });
  // one poster from here to there: drawn at the bigger of the two sizes, so it's never stretched; across on one curve, up and down on another, so it goes in an arc
  function fly(src, a, b, { ms = 820, tilt = -7, done }) {
    if (still()) { done(); return; }
    const w = Math.max(a.width, b.width), h = w * 1.5, x = (r) => r.left + r.width / 2 - w / 2, y = (r) => r.top + r.height / 2 - h / 2, f = document.createElement('div'); f.className = 'jn-fly'; f.style.cssText = `width:${w}px;height:${h}px`; f.innerHTML = '<div><img alt=""></div>';
    const up = f.firstChild, im = up.firstChild; im.src = src; root.append(f);
    f.animate([{ transform: `translateX(${x(a)}px)` }, { transform: `translateX(${x(b)}px)` }], { duration: ms, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'both' }); im.animate([{ transform: 'none', easing: 'cubic-bezier(.3,0,.6,1)' }, { transform: `rotate(${tilt}deg)`, offset: .42, easing: 'cubic-bezier(.4,0,.3,1)' }, { transform: 'none' }], { duration: ms });
    up.animate([{ transform: `translateY(${y(a)}px) scale(${a.width / w})` }, { transform: `translateY(${y(b)}px) scale(${b.width / w})` }], { duration: ms, easing: 'cubic-bezier(.5,-.32,.22,1)', fill: 'both' }).finished.then(() => { done(); return f.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }).finished; }).catch(() => {}).then(() => f.remove());
  }
  // a poster's own colour, for the light behind the page: its strongest colours, averaged, and never too bright. (Read from a tiny copy with an
  // address of its own, as the big one may be kept in a form that can't be read)
  const hue = {}, tint = (i) => hue[i] ||= (async () => {
    const m = new Image(), c = document.createElement('canvas'), x = c.getContext('2d'); m.crossOrigin = 'anonymous'; m.src = `${IMG.replace('w342', 'w92')}${W[i].img}?haze`; await m.decode(); c.width = c.height = 8; x.drawImage(m, 0, 0, 8, 8);
    const d = x.getImageData(0, 0, 8, 8).data, v = [0, 0, 0]; let t = 0; for (let k = 0; k < 256; k += 4) { const l = [d[k], d[k + 1], d[k + 2]], p = Math.max(...l), q = (p - Math.min(...l)) * p / 255 + 4; l.forEach((z, j) => { v[j] += z * q; }); t += q; }
    const p = v.map((z) => z / t), a = (p[0] + p[1] + p[2]) / 3, o = p.map((z) => Math.max(0, a + (z - a) * 1.5)), u = Math.max(...o) || 1; return o.map((z) => Math.round(z * Math.min(2.2, 190 / u))).join(' ');
  })().catch(() => '90 100 130');

  // ---------- the steps ----------
  let pick = [null, null, null], have = new Set(), step = 1, sort = null, busy = false, end = null; const like = {};
  const full = () => pick.every((x) => x != null), slots = () => $$('.jn-slot'), more = (k) => like[k] ||= Promise.race([fetch(`${API}/more/${k}`).then((r) => r.ok ? r.json() : null), wait(6000)]).then((d) => (Array.isArray(d?.like) ? d.like : []).map((x) => x.k)).catch(() => []);
  function paint() {
    const n = pick.filter((x) => x != null).length, go = $('.jn-go'); $('.jn-step').classList.toggle('jn-full', n === 3); const on = step === 1 ? n === 3 : step === 'k' ? sort !== null : have.size > 0;
    if (running) window.tnStore.put(PART, JSON.stringify({ k: pick.map((i) => W[i]?.k || ''), s: [...have], sort, step }));
    go.classList.toggle('pri', on); go.setAttribute('aria-disabled', !on); go.textContent = step === 1 ? ['Pick Three', 'Two More', 'One More', 'Next'][n] : step === 'k' ? on ? 'Next' : 'Pick One' : on ? 'Build My Home' : 'Pick at Least One';
  }
  function add(i, b) {
    const s = pick.indexOf(null); if (s < 0) return; pick[s] = i; const x = W[i], e = slots()[s], g = $$('.jn-glow i')[s]; b.setAttribute('aria-pressed', 'true'); paint(); if (full() && b.matches(':focus-visible')) $('.jn-go').focus({ preventScroll: true }); tint(i).then((c) => { if (pick[s] === i) { g.style.setProperty('--c', c); g.classList.add('on'); } }); more(x.k);
    fly(IMG + x.img, b.getBoundingClientRect(), e.getBoundingClientRect(), { done() { if (pick[s] !== i || !root) return; e.innerHTML = `<img src="${IMG}${x.img}" alt="">`; e.disabled = false; e.setAttribute('aria-label', `Remove ${x.title}`); settleOn(e); } });
  }
  function drop(s) {
    const i = pick[s]; if (i == null || step > 1) return; pick[s] = null; const e = slots()[s], b = $(`[data-i="${i}"]`), from = e.getBoundingClientRect(); if (document.activeElement === e) b.focus({ preventScroll: true }); e.textContent = s + 1; e.disabled = true; e.setAttribute('aria-label', 'Nothing here yet'); $$('.jn-glow i')[s].classList.remove('on'); paint();
    fly(IMG + W[i].img, from, b.getBoundingClientRect(), { ms: 700, tilt: 6, done() { if (!pick.includes(i)) b.setAttribute('aria-pressed', 'false'); } });
  }
  const parts = (n) => [...$(`[data-n="${n}"]`).children].flatMap((e) => /jn-picks|jn-svs/.test(e.className) ? [...e.children] : [e]);
  const show = (n) => { step = n; $$('.jn-step').forEach((e) => { e.hidden = e.dataset.n !== String(n); }); $(`[data-n="${n}"] h1`).focus({ preventScroll: true }); };
  async function next() {
    if (busy || $('.jn-go').getAttribute('aria-disabled') === 'true') return; busy = true;
    if (step === 2) await build(); else { const to = step === 1 ? 'k' : 2, a = await fall(parts(step)); show(to); scene(); a.flat().forEach((x) => x.cancel()); paint(); rise(parts(to), 36); } busy = false;
  }
  async function build() {
    const mine = pick.map((i) => W[i]), from = slots().map((e) => e.getBoundingClientRect()), fan = $('.jn-fan'); fan.innerHTML = mine.map((x) => `<img src="${IMG}${x.img}" alt="">`).join(''); const im = [...fan.children]; await ready(im);
    // kept now, so shutting the page here loses nothing
    stars.add(mine.map((x) => x.k), true); services.set(S.map(([k]) => k).filter((k) => have.has(k))); prefs.set('kind', sort || 'both'); try { localStorage.setItem('tenner-kind', sort || 'both'); } catch {} prefs.set('settled', true); window.tnStore.put(PART, null); const kept = account.sync();
    const a = await fall(parts(2)); show(3); dark(); a.flat().forEach((x) => x.cancel()); $('.jn-skip').hidden = true; root.classList.add('jn-built');
    const w = im[0].offsetWidth, X = [-.62, 0, .62], R = [-9, 0, 9], Z = [1, 2, 1], box = fan.getBoundingClientRect(), cx = box.left + box.width / 2;
    im.forEach((e, i) => { e.style.zIndex = Z[i]; e.style.transform = `translate(${X[i] * w}px,${i === 1 ? 0 : 14}px) rotate(${R[i]}deg)`; if (still()) return; const f = from[i]; e.animate([{ transform: `translate(${f.left + f.width / 2 - cx}px,${f.top + f.height / 2 - box.top - e.offsetHeight / 2}px) scale(${f.width / w})`, easing: 'cubic-bezier(.45,0,.35,1)' }, { transform: 'translate(0,-14px) scale(1.03)', offset: .5, easing: 'cubic-bezier(.35,0,.15,1)' }, { transform: e.style.transform }], { duration: 1500, delay: i * 70, easing: 'linear', fill: 'backwards' }); });
    $('.jn-tray').classList.add('jn-gone'); rise(parts(3).slice(1), 24);
    // the rows Home will have: what TMDB's members liked as well, then titles of the same kind, all on services you have
    const pause = wait(2700), used = new Set(mine.map((x) => x.k)), on = pool.filter((x) => (!sort || x.type === sort) && x.s.some((k) => have.has(k))), rows = [];
    for (const x of mine) { const l = alike(x, on.filter((y) => !used.has(y.k)), await more(x.k)).slice(0, 12); if (l.length < 4) continue; l.forEach((y) => used.add(y.k)); rows.push([x, l]); }
    if (!rows.length) { await Promise.all([pause, kept]); end(true); return; }   // nothing alike on those services: straight to Home, which has plenty
    const home = $('[data-n="4"]'); home.innerHTML = `<div><h1 tabindex="-1">Welcome home</h1><p class="jn-lead">All of it on services you have. The more you love, the sharper it gets.</p>${rows.map(([x, l]) => `<section class="jn-rw"><header><img src="${IMG}${x.img}" alt=""><h2>Because You Love ${esc(x.title)}</h2></header><div class="jn-r3" tabindex="0" role="group" aria-label="Because You Love ${esc(x.title)}">${l.map((y, i) => `<img src="${IMG}${y.img}" alt="${esc(y.title)}"${i > 7 ? ' loading="lazy"' : ''}>`).join('')}</div></section>`).join('')}</div>`;
    await Promise.all([pause, ready([...home.querySelectorAll('img:not([loading])')])]); const old = im.map((e) => e.getBoundingClientRect()); show(4); $('.jn-off').hidden = false;
    rise([...home.querySelectorAll('h1,.jn-lead,h2,.jn-r3 img'), $('.jn-off')], 40);
    if (!still()) home.querySelectorAll('.jn-rw header img').forEach((e, n) => {
      const i = mine.indexOf(rows[n][0]), t = e.getBoundingClientRect(), o = old[i], h = w * 1.5, l = o.left + o.width / 2 - w / 2, y = o.top + o.height / 2 - h / 2, f = document.createElement('div'); f.className = 'jn-fly'; f.innerHTML = `<img src="${e.src}" alt="">`; f.style.cssText = `left:${l}px;top:${y}px;width:${w}px;height:${h}px;z-index:${8 + Z[i]}`; root.append(f); e.style.opacity = 0;
      f.firstChild.animate([{ transform: `rotate(${R[i]}deg)` }, { transform: `translate(${t.left + t.width / 2 - l - w / 2}px,${t.top + t.height / 2 - y - h / 2}px) scale(${t.width / w})` }], { duration: 1050, delay: i * 60, easing: 'cubic-bezier(.5,0,.15,1)', fill: 'both' }).finished.then(() => { e.style.opacity = 1; return f.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }).finished; }).catch(() => {}).then(() => f.remove());
    });
    await kept;
  }
  // somebody new, or an account with nothing in it yet. Resolves once they've finished (true), skipped it (false), or it couldn't be shown (null)
  const wanted = () => account.user() && !account.stale && !account.locked() && !prefs.get().settled && ![window.tnStore.saved.all(), Object.keys(stars.map()), window.tnStore.seen.list(), Object.keys(window.tnStore.progress.all())].some((l) => l.length);
  async function run(app, card) {
    await behind(app); await load(); hang(); const was = prefs.get().settled ? {} : window.tnStore.obj(PART); if (!root || $$('.jn-picks button:not([hidden])').length < 12) return null;
    pick = [null, null, null]; have = new Set(services.get()); sort = null; step = 1; bgAt = 0;
    root.insertAdjacentHTML('beforeend', `<div class="jn-bg" aria-hidden="true"></div><div class="jn-foot"></div><header class="jn-top">${brand}<button type="button" class="btn jn-skip">Skip</button></header>
<section class="jn-step" data-n="k" hidden><h1 tabindex="-1">What would you like to see?</h1><p class="jn-lead">Home opens on your pick. Switch any time.</p><div class="jn-svs jn-ks" role="group" aria-label="Shows or films">${[['tv', 'Shows', I.tv], ['movie', 'Films', I.film], ['', 'Both', '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6.500" width="14" height="9" rx="2"/><path d="M4 4h10M6 1.800h6"/></svg>']].map(([k, n, i]) => `<button type="button" data-sort="${k}" aria-pressed="false">${i}<span>${n}</span><i>${I.tick}</i></button>`).join('')}</div></section>
<section class="jn-step" data-n="2" hidden><h1 tabindex="-1">And what have you got?</h1><p class="jn-lead">Your picks will only be things you can actually watch.</p><div class="jn-svs" role="group" aria-label="Your services">${S.map(([k, n]) => `<button type="button" data-s="${k}" aria-pressed="${have.has(k)}"><img src="svc/${k}.${k === 'free' ? 'svg' : 'webp'}" alt=""><span>${n}</span><i>${I.tick}</i></button>`).join('')}</div></section>
<section class="jn-step jn-end" data-n="3" hidden><div class="jn-fan"></div><h1 tabindex="-1">Excellent taste</h1><p class="jn-lead">Give us a second. We’re moving the furniture.</p></section><section class="jn-step jn-rows" data-n="4" hidden></section>
<div class="jn-tray jn-gone">${[1, 2, 3].map((n) => `<button type="button" class="jn-slot" aria-label="Nothing here yet" disabled>${n}</button>`).join('')}<button type="button" class="btn jn-go" aria-live="polite"></button></div><p class="sr" role="status"></p><button type="button" class="btn pri jn-off" hidden>${(() => { try { return /"save":/.test(sessionStorage.getItem('tenner-want')); } catch { return false; } })() ? 'Done' : 'Go to Home'}</button>`);
    root.inert = false; paint();
    const done = new Promise((r) => { end = r; }), off = () => { if (!account.token()) end(null); }; running = true; addEventListener('tn:account', off);   // (signed out somewhere else: nothing here would be kept)
    try {
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button,a'); if (!b) return; if (b.nodeName === 'A') { e.preventDefault(); e.stopPropagation(); return; }
      if (b.matches('.jn-picks button')) { const i = +b.dataset.i, s = pick.indexOf(i); if (busy) return; if (s >= 0) drop(s); else if (full()) { const p = $('.sr'); p.textContent = ''; setTimeout(() => { p.textContent = 'You’ve picked three. Take one out to swap it'; }, 50); $('.jn-tray').animate(still() ? [] : [{ transform: 'translateX(-50%)' }, { transform: 'translateX(calc(-50% - 7px))' }, { transform: 'translateX(calc(-50% + 6px))' }, { transform: 'translateX(calc(-50% - 3px))' }, { transform: 'translateX(-50%)' }], 340); if (still()) $('.jn-tray').animate([{ outline: '2px solid #fff' }, { outline: '2px solid transparent' }], 600); } else add(i, b); }
      else if (b.matches('.jn-slot')) { if (!busy) drop(slots().indexOf(b)); }
      else if (b.dataset.s) { const k = b.dataset.s; if (have.has(k)) have.delete(k); else have.add(k); b.setAttribute('aria-pressed', have.has(k)); paint(); }
      else if (b.dataset.sort !== undefined) { if (busy) return; sort = b.dataset.sort; $$('[data-sort]').forEach((x) => x.setAttribute('aria-pressed', x === b)); paint(); scene(0); }
      else if (b.matches('.jn-go')) next().catch(() => end(true)); else if (b.matches('.jn-off')) end(true);
      else if (b.matches('.jn-skip')) { prefs.set('settled', true); window.tnStore.put(PART, null); Promise.race([account.sync(), wait(2500)]).then(() => end(false)); }
    });
    // the card melts, and the wall behind it comes round to face you
    if (card && !still()) await card.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(30px) scale(.95)' }], { duration: 300, easing: 'ease-in', fill: 'forwards' }).finished;
    root.classList.remove('jn-tilt'); if (card) card.style.visibility = 'hidden'; $('h1').focus({ preventScroll: true }); setTimeout(() => $('.jn-tray')?.classList.remove('jn-gone'), still() ? 0 : 300);
    if (Array.isArray(was.k)) {   // back where you were
      was.k.slice(0, 3).forEach((k, s) => { const i = W.findIndex((x) => x.k === k); if (i < 0) return; pick[s] = i; const e = slots()[s]; $(`[data-i="${i}"]`).setAttribute('aria-pressed', 'true'); e.innerHTML = `<img src="${IMG}${W[i].img}" alt="">`; e.disabled = false; e.setAttribute('aria-label', `Remove ${W[i].title}`); });
      if (Array.isArray(was.s) && was.step === 2) { have = new Set(was.s); $$('[data-s]').forEach((b) => b.setAttribute('aria-pressed', have.has(b.dataset.s))); } if (typeof was.sort === 'string') { sort = was.sort; $$('[data-sort]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.sort === sort)); }
      if (!pick.includes(null) && (was.step === 'k' || was.step === 2)) { show(was.step); scene(); } paint();
    }
    return await done;
    } finally { running = false; removeEventListener('tn:account', off); }
  }
  window.tnSettle = { behind, gone, wanted, run, on: () => running, ready: async () => { await load(); return W.length > 11; } };
})();
