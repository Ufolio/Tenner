// The About page's moving parts: what's on the cinema screen, today's posters, the dial, the boxes (on phones they
// slide in as you scroll, from the left, then the right), and what each box does as you reach it. The words are all in about.html, so the page reads without this.
(() => {
  const $ = (s) => document.querySelector(s), page = $('.ab');
  const art = (u, size) => { const m = /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+(\/[\w-]+\.(?:jpg|png|webp))$/.exec(u || ''); return m && `https://image.tmdb.org/t/p/${size}${m[1]}`; };
  const going = new Map(), stop = (el) => { cancelAnimationFrame(going.get(el)); going.delete(el); }, ease = (x) => x < .5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2;   // what's running, by its element
  let reel = [];
  const pic = (src, cls = '') => { const i = new Image(); i.alt = ''; i.decoding = 'async'; i.className = cls; i.src = src; return i; };

  // the audience: three rows, darkest at the front
  const head = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cy="-38" rx="17" ry="21"/><path d="M-42 40C-42 2-26-12 0-12S42 2 42 40z"/></g>`;
  const seat = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M-46 70V8q0-20 20-20h52q20 0 20 20v62z"/>`;
  $('.seats').innerHTML = [[92, .62, 20, '#120d0b'], [138, .86, 15, '#0a0706'], [196, 1.2, 11, '#000']].map(([y, s, n, fill]) => {
    let row = '';
    for (let i = 0; i <= n; i++) { const x = (i + (n % 2 ? .5 : 0)) * 1200 / n; row += ((i * 7 + n) % 5 < 2 ? head(x, y - 6 * s, s) : '') + seat(x, y, s); }
    return `<g fill="${fill}">${row}<path d="M0 ${y + 40 * s}H1200V260H0z"/></g>`;
  }).join('');

  // the six pages, with the menu's own icons and links
  $('.six').append(...[...document.querySelectorAll('.tabs a')].slice(0, 6).map((a) => { const c = a.cloneNode(true); c.removeAttribute('aria-current'); return c; }));

  // how old the charts are, a tick for each minute
  let made = 0, busy = false;   // busy: the dial is mid-animation
  const tick = Array.from({ length: 60 }, (_, i) => `<path d="M200 14v${i % 5 ? 22 : 38}" style="--c:hsl(${(i * 5 + 200) % 360} 90% 62%)" transform="rotate(${i * 6} 200 200)"/>`).join('');
  $('.dial').innerHTML = `${tick}<text x="200" y="202"></text><text x="200" y="238" class="sm"></text>`;
  const ticks = document.querySelectorAll('.dial path'), [big, small] = document.querySelectorAll('.dial text');
  const age = () => made ? Math.max(0, Math.round((Date.now() - made) / 60000)) : 60;
  function face(on, n, words) { ticks.forEach((t, i) => t.classList.toggle('on', i < on)); big.textContent = n; small.textContent = words; }
  function dial() {
    const m = age(), h = Math.floor(m / 60);
    if (!made) face(60, 60, 'minutes'); else if (m < 60) face(m, m, m === 1 ? 'minute old' : 'minutes old'); else face(60, h, h === 1 ? 'hour old' : 'hours old');
  }
  dial(); setInterval(() => { if (!document.hidden && !busy) dial(); }, 30000);

  // how long you've got: a slider to play with, as on Tonight
  const rng = $('.sld input'), mins = (m) => { const h = Math.floor(m / 60), r = m % 60; return [h && `${h} hr`, r && `${r} min`].filter(Boolean).join(' '); };
  function time(v) { rng.value = v; const t = mins(Math.round(v / 10) * 10); $('.sld b i').textContent = t; rng.setAttribute('aria-valuetext', t); $('.sld').style.setProperty('--v', `${(v - 20) / 1.8}%`); }
  rng.addEventListener('pointerdown', () => stop(rng)); rng.addEventListener('input', () => { stop(rng); time(+rng.value); });

  fetch('data/trending.json').then((r) => r.json()).then((d) => {
    made = Date.parse(d.generatedAt) || 0; dial();
    const shows = d.overall?.tv || [], films = d.overall?.movie || [];
    $('.fan').append(...shows.map((x) => art(x.poster, 'w342')).filter(Boolean).slice(0, 10).map((u) => pic(u)));
    // a different trending title on the screen each visit, and another in the "big screen" box
    const wide = films.concat(shows).map((x) => x.backdrop).filter((u) => art(u, 'w300')), n = Math.floor(Math.random() * wide.length);
    if (!wide.length) return;
    $('.scr').prepend(pic(art(wide[n], 'w1280')));
    for (const g of document.querySelectorAll('.haze')) g.append(pic(art(wide[n], 'w300')));
    reel = Array.from({ length: Math.min(8, wide.length) }, (_, i) => art(wide[(n + 1 + i) % wide.length], i ? 'w780' : 'w1280'));
    $('.big8').append(pic(reel[0], 'on'));
    order();
  }).catch(() => {});   // no connection and nothing kept: the page stands without its pictures

  // each thing in a box has its turn, counted from 0
  function order() { for (const l of document.querySelectorAll('.fan,.ntf,.seven,.six,.wd,.folk')) [...l.children].forEach((x, i) => x.style.setProperty('--i', i)); }

  let still = matchMedia('(prefers-reduced-motion: reduce)').matches; try { still ||= localStorage.getItem('tenner-motion') === '0'; } catch { /* storage off */ }
  if (still || !('IntersectionObserver' in window)) return;
  order();
  const root = $('.body'), boxes = document.querySelectorAll('.ab .cdb');
  // phones: each box waits off the side until its place scrolls into view
  page.classList.add('slides');
  const seen = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { e.target.classList.add('here'); seen.unobserve(e.target); } }, { root, rootMargin: '0px 0px -18% 0px' });
  boxes.forEach((x) => seen.observe(x));

  // then each does its thing, once, every time you come back to it. The CSS runs most of them; these three are counted here
  page.classList.add('moves');
  const acts = {
    // the clock ticks all the way round, the charts are new, and it settles on their real age
    n1: { el: $('.dial'), ms: 4300, step(t) {
      busy = t < 4300; if (!busy) return dial();
      if (t < 2700) { const m = Math.min(60, Math.floor(t / 45)); face(m, m, m === 1 ? 'minute' : 'minutes'); }
      else if (t < 3400) face(60, 'New', 'charts'); else { const m = Math.round(Math.min(60, age()) * ease((t - 3400) / 900)); face(m, m, m === 1 ? 'minute old' : 'minutes old'); }
      $('.dial').classList.toggle('new', t >= 2700 && t < 3400);
    }, end() { busy = false; $('.dial').classList.remove('new'); dial(); } },
    // the slider runs up through the evening and back to two hours
    n2: { el: rng, ms: 2900, step(t) { time(t < 1500 ? 20 + 180 * ease(t / 1500) : 200 - 80 * ease((t - 1500) / 1400)); }, end() {} },
    // the big screen goes through its eight titles
    n8: { el: $('.big8'), ms: 5000, start() { if (navigator.connection?.saveData) return; const have = $('.big8').children.length; if (have) reel.slice(have).forEach((u) => $('.big8').append(pic(u))); }, step(t) { frame(Math.min(7, Math.floor(t / 625))); }, end() { frame(0); } },
  };
  function frame(i) {
    const l = $('.big8').children, p = l[i]; if (!p?.complete || !p.naturalWidth) return;   // one that hasn't arrived is passed over
    [...l].forEach((x, j) => x.classList.toggle('on', j === i)); document.querySelectorAll('.dts i').forEach((x, j) => x.classList.toggle('on', j === i));
  }
  function run(a) {
    stop(a.el); a.start?.(); const t0 = performance.now();
    const go = (now) => { const t = Math.min(a.ms, Math.max(0, now - t0)); a.step(t); if (t < a.ms) going.set(a.el, requestAnimationFrame(go)); else { going.delete(a.el); a.end(); } };
    going.set(a.el, requestAnimationFrame(go));
  }
  const play = new IntersectionObserver((l) => {
    for (const e of l) {
      const x = e.target, a = acts[x.firstElementChild.classList[1]];
      if (e.intersectionRatio >= .5 || e.intersectionRect.height > e.rootBounds.height / 2) {   // half the box, or half the screen on a short one
        if (!x.classList.contains('play')) { x.classList.add('play'); if (a) run(a); } }
      else if (!e.isIntersecting && x.classList.contains('play')) { x.classList.remove('play'); if (a) { stop(a.el); a.end(); } }
    }
  }, { root, threshold: [0, .1, .2, .3, .4, .5] });
  [...boxes, $('.zero')].forEach((x) => play.observe(x));
})();
