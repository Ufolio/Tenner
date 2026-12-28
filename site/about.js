// The About page's moving parts: today's No. 1 in the big 1, the posters, the dial, the boxes (on phones they
// slide in as you scroll, from the left, then the right), and what some of them do as you reach them. The words are all in about.html, so the page reads without this.
(() => {
  const $ = (s) => document.querySelector(s), page = $('.ab'), { still, aboutPics } = window.tnFrame, quiet = still();
  const going = new Map(), stop = (el) => { cancelAnimationFrame(going.get(el)); going.delete(el); }, ease = (x) => x < .5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2;   // what's running, by its element
  const pic = (src, cls = '') => { const i = new Image(); i.alt = ''; i.decoding = 'async'; i.className = cls; i.src = src; return i; };

  // a box that's only news for a while (the new logo's) goes by itself after its last day
  for (const x of document.querySelectorAll('.cdb[data-until]')) if (new Date().toISOString().slice(0, 10) > x.dataset.until) x.remove();

  // the six pages, with the menu's own icons and links
  $('.six').append(...[...document.querySelectorAll('.tabs a')].slice(0, 6).map((a) => { const c = a.cloneNode(true); c.removeAttribute('aria-current'); return c; }));

  // how old the charts are, a tick for each minute
  let made = 0, busy = false;   // busy: the dial is mid-animation
  const tick = Array.from({ length: 60 }, (_, i) => `<path d="M200 14v${i % 5 ? 22 : 38}" style="--c:hsl(${(i * 5 + 200) % 360} 90% 62%)" transform="rotate(${i * 6} 200 200)"/>`).join('');
  $('.dial').innerHTML = `${tick}<text x="200" y="202"></text><text x="200" y="238" class="sm"></text>`;
  const ticks = document.querySelectorAll('.dial path'), [big, small] = document.querySelectorAll('.dial text');
  const age = () => made ? Math.max(0, Math.round((Date.now() - made) / 60000)) : 60;
  let faced = '';
  function face(on, n, words) {
    const is = `${on} ${n} ${words}`; if (is === faced) return; faced = is;   // asked every frame, changed far less often
    ticks.forEach((t, i) => t.classList.toggle('on', i < on)); big.textContent = n; small.textContent = words;
  }
  function dial() {
    const m = age(), h = Math.floor(m / 60);
    if (!made) face(60, 60, 'minutes'); else if (m < 60) face(m, m, m === 1 ? 'minute old' : 'minutes old'); else if (h < 48) face(60, h, h === 1 ? 'hour old' : 'hours old'); else face(60, Math.round(h / 24), 'days old');
  }
  dial(); setInterval(() => { if (!document.hidden && !busy) dial(); }, 30000);

  // how long you've got: a slider to play with, as on Tonight
  const rng = $('.sld input'), mins = (m) => { const h = Math.floor(m / 60), r = m % 60; return [h && `${h} hr`, r && `${r} min`].filter(Boolean).join(' '); };
  function time(v) { rng.value = v; const t = mins(Math.round(v / 10) * 10); $('.sld b i').textContent = t; rng.setAttribute('aria-valuetext', t); $('.sld').style.setProperty('--v', `${(v - 20) / 1.8}%`); }
  rng.addEventListener('pointerdown', () => stop(rng)); rng.addEventListener('input', () => { stop(rng); time(+rng.value); });

  // today's No. 1, inside the big 1: TMDB crops the picture round its star, who stands in the number's stem
  function top({ one, screen, haze }) {
    if (!screen) return;
    if (one) { const a = document.createElement('a'), p = $('.top1'); a.href = `./?t=t${+one.id}`; a.textContent = one.title; const l = document.createElement('span'), m = document.createElement('span'); const old = Date.now() - made > 864e5;   // (no newer chart to be had: it says which day this one's from)
      l.append(a, old ? ` was the No. 1 show on ${new Date(made).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' }).replace(' ', '\u00a0')}.` : ' is the No. 1 show today.'); m.textContent = `${old ? 'Today' : 'Tomorrow'}, it could be anything.`; p.replaceChildren(l, m); }
    const big = pic(screen); unpack(big).then(() => { if (big.naturalWidth) $('.no1 div').append(big); });
    const small = new Image(); small.crossOrigin = 'anonymous'; small.onload = () => { for (const g of document.querySelectorAll('.haze')) try { g.replaceChildren(blurred(small, g)); } catch { /* the room stays dark */ } }; small.src = haze;
  }
  // its light on the room: the picture blurred once into a few hundred dots and stretched, where a live blur this big is worked out again on every frame
  function blurred(img, box) {
    const DOT = 26, S = 64 / DOT, w = Math.max(8, Math.round(box.clientWidth / DOT)), h = Math.max(8, Math.round(box.clientHeight / DOT)), floor = box.classList.contains('floor');
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = h; g.imageSmoothingQuality = 'high';
    const z = Math.max(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * z, ih = img.naturalHeight * z; g.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
    const px = g.getImageData(0, 0, w, h), d = px.data, n = Math.ceil(S * 3), k = Array.from({ length: 2 * n + 1 }, (_, i) => Math.exp(-((i - n) ** 2) / (2 * S * S))), sum = k.reduce((a, b) => a + b);
    let a = Float32Array.from(d);
    for (const [step, len] of [[1, w], [w, h]]) {   // across, then down
      const b = new Float32Array(a.length);
      for (let i = 0; i < w * h; i++) { const at = step === 1 ? i % w : Math.floor(i / w); for (let j = -n; j <= n; j++) if (at + j >= 0 && at + j < len) for (let q = 0; q < 4; q++) b[i * 4 + q] += a[(i + j * step) * 4 + q] * k[j + n] / sum; }
      a = b;
    }
    for (let i = 0; i < w * h; i++) {
      const x = (i % w + .5) / w, y = (Math.floor(i / w) + .5) / h, o = a[i * 4 + 3] / 255 || 1, [R, G, B] = [0, 1, 2].map((q) => a[i * 4 + q] / o), l = .213 * R + .715 * G + .072 * B;
      const fade = floor ? 1 - Math.hypot((x - .5) / .56, (y - .46) / .5) : (1 - y) / .4;   // it fades out in a pool on the floor, and towards the foot
      [R, G, B].forEach((v, q) => { d[i * 4 + q] = (l + (v - l) * 1.6) / 2; }); d[i * 4 + 3] = a[i * 4 + 3] * Math.min(1, Math.max(0, fade));
    }
    g.putImageData(px, 0, 0); return c;
  }
  // a picture is shown once it's ready to draw, so nothing stops to unpack it part way through
  // how many titles there are to browse, to the nearest thousand below: counted once a day with the catalogue
  const lot = $('.nall .n'); let titles = 32000; const count = (n) => { lot.textContent = n.toLocaleString('en-GB'); };
  fetch('data/count.json').then((r) => r.json()).then((d) => { if (d.n >= 1000) { titles = Math.floor(d.n / 1000) * 1000; if (!going.has(lot)) count(titles); } }).catch(() => {});
  const unpack = (i) => Promise.race([i.decode(), new Promise((_, no) => setTimeout(no, 6000))]).catch(() => {});
  fetch('data/trending.json').then((r) => r.json()).then((d) => {
    made = Date.parse(d.generatedAt) || 0; dial();
    const p = aboutPics(d); top(p);
    $('.nall').insertAdjacentHTML('afterbegin', window.tnFrame.wall(p.many));   // more posters, drifting behind the biggest number
    const cards = p.posters.map((u) => pic(u)); Promise.all(cards.map(unpack)).then(() => { $('.fan').append(...cards); });   // all together, or not yet
    if (!p.big) return;
    $('.big8').append(pic(p.big, 'on'));
  }).catch(() => {});   // no connection and nothing kept: the page stands without its pictures

  if (quiet || !('IntersectionObserver' in window)) return;
  [...$('.n5 .wd').children].forEach((x, i) => x.style.setProperty('--i', i));   // the five ways in arrive in turn
  const root = $('.body'), boxes = document.querySelectorAll('.ab .cdb');
  // phones: the big 1 slides into the side as you scroll past it, and back again. The CSS ties it to the scroll; browsers that can't yet are told how far here
  if (!CSS.supports('animation-timeline: view()')) { const top = $('.cine'); let due = 0; root.addEventListener('scroll', () => { due ||= requestAnimationFrame(() => { due = 0; const p = Math.min(1, root.scrollTop / top.offsetHeight / .8); if (p < 1 || top.style.getPropertyValue('--p') !== '1') top.style.setProperty('--p', p); }); }, { passive: true }); }
  // phones: each box waits off the side until its place scrolls into view
  page.classList.add('slides');
  const seen = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { e.target.classList.add('here'); seen.unobserve(e.target); } }, { root, rootMargin: '0px 0px -18% 0px' });
  boxes.forEach((x) => seen.observe(x));

  // a box a screen away gets its parts ready to move, so starting costs nothing
  const near = new IntersectionObserver((l) => { for (const e of l) e.target.classList.toggle('near', e.isIntersecting); }, { root, rootMargin: '80% 0px' });
  [...boxes, $('.zero')].forEach((x) => near.observe(x));

  // then four of them (the catalogue, 5, 2 and 1) and the ring round Nothing do their thing the first time you reach them, and stay as they finished. The CSS runs 5 and the ring; the rest are counted here
  page.classList.add('moves');
  // the new logo's box leans towards the pointer (-1 to 1 each way), and settles when it leaves
  const logo = $('.nlogo'), lean = (x, y) => { logo.style.setProperty('--x', x.toFixed(3)); logo.style.setProperty('--y', y.toFixed(3)); };
  let box = null; const side = (v) => Math.max(-1, Math.min(1, v * 2 - 1));
  logo?.addEventListener('pointerenter', () => { box = logo.parentNode.getBoundingClientRect(); });
  logo?.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && box) lean(side((e.clientX - box.left) / box.width), side((e.clientY - box.top) / box.height)); }, { passive: true });
  logo?.addEventListener('pointerleave', () => { box = null; lean(0, 0); });
  const acts = {
    // the catalogue counts itself
    nall: { el: lot, ms: 1800, step(t) { count(Math.round(titles * (1 - (1 - t / 1800) ** 3) / 10) * 10); }, end() { count(titles); } },
    // the clock ticks all the way round, the charts are new, and it settles on their real age
    n1: { el: $('.dial'), ms: 4300, step(t) {
      busy = t < 4300; if (!busy) return dial();
      if (t < 2700) { const m = Math.min(60, Math.floor(t / 45)); face(m, m, m === 1 ? 'minute' : 'minutes'); }
      else if (t < 3400) face(60, 'New', 'charts'); else { const m = Math.round(Math.min(60, age()) * ease((t - 3400) / 900)); face(m, m, m === 1 ? 'minute old' : 'minutes old'); }
      $('.dial').classList.toggle('new', t >= 2700 && t < 3400);
    }, end() { busy = false; $('.dial').classList.remove('new'); dial(); } },
    // the slider runs up through the evening and back to two hours
    n2: { el: rng, ms: 2900, step(t) { time(t < 1500 ? 20 + 180 * ease(t / 1500) : 200 - 80 * ease((t - 1500) / 1400)); }, end() {} },
  };
  function run(a) {
    const t0 = performance.now();
    const go = (now) => { const t = Math.min(a.ms, Math.max(0, now - t0)); a.step(t); if (t < a.ms) going.set(a.el, requestAnimationFrame(go)); else { going.delete(a.el); a.end(); } };
    going.set(a.el, requestAnimationFrame(go));
  }
  const play = new IntersectionObserver((l) => {
    for (const e of l) {
      if (!(e.intersectionRatio >= .35 || e.intersectionRect.height > e.rootBounds.height * .35)) continue;   // a third of the box, or of the screen on a short one
      const x = e.target, a = acts[x.firstElementChild.classList[1]]; x.classList.add('play'); play.unobserve(x); if (a) run(a);
      near.unobserve(x); x.classList.add('near'); setTimeout(() => x.classList.remove('near'), 6000);   // it won't move again
    }
  }, { root, threshold: [0, .1, .2, .3, .35, .5] });
  [...boxes, $('.zero')].forEach((x) => play.observe(x));
})();
