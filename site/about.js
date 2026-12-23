// The About page's moving parts: what's on the cinema screen, today's posters, the dial, and (on phones) the boxes that
// slide in as you scroll, from the left, then the right. The words are all in about.html, so the page reads without this.
(() => {
  const $ = (s) => document.querySelector(s), page = $('.ab');
  const art = (u, size) => { const m = /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+(\/[\w-]+\.(?:jpg|png|webp))$/.exec(u || ''); return m && `https://image.tmdb.org/t/p/${size}${m[1]}`; };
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
  let made = 0;
  function dial() {
    const min = made ? Math.max(0, Math.round((Date.now() - made) / 60000)) : 60, on = Math.min(60, min), hours = Math.floor(min / 60);
    const [n, w] = !made ? ['60', 'minutes'] : min < 60 ? [min, min === 1 ? 'minute old' : 'minutes old'] : [hours, hours === 1 ? 'hour old' : 'hours old'];
    $('.dial').innerHTML = `${Array.from({ length: 60 }, (_, i) => `<path d="M200 14v${i % 5 ? 22 : 38}" stroke="${i < on ? `hsl(${(i * 5 + 200) % 360} 90% 62%)` : 'var(--ctl2)'}" transform="rotate(${i * 6} 200 200)"/>`).join('')}<text x="200" y="202">${n}</text><text x="200" y="238" class="sm">${w}</text>`;
  }
  dial(); setInterval(() => { if (!document.hidden) dial(); }, 30000);

  fetch('data/trending.json').then((r) => r.json()).then((d) => {
    made = Date.parse(d.generatedAt) || 0; dial();
    const shows = d.overall?.tv || [], films = d.overall?.movie || [];
    $('.fan').append(...shows.map((x) => art(x.poster, 'w342')).filter(Boolean).slice(0, 10).map((u) => pic(u)));
    // a different trending title on the screen each visit, and another in the "big screen" box
    const wide = films.concat(shows).map((x) => x.backdrop).filter((u) => art(u, 'w300')), n = Math.floor(Math.random() * wide.length);
    if (!wide.length) return;
    $('.scr').prepend(pic(art(wide[n], 'w1280')));
    for (const g of document.querySelectorAll('.haze')) g.append(pic(art(wide[n], 'w300')));
    $('.big8').append(pic(art(wide[(n + 1) % wide.length], 'w1280')));
  }).catch(() => {});   // no connection and nothing kept: the page stands without its pictures

  // phones: each box waits off the side until its place scrolls into view
  let still = matchMedia('(prefers-reduced-motion: reduce)').matches; try { still ||= localStorage.getItem('tenner-motion') === '0'; } catch { /* storage off */ }
  if (still || !('IntersectionObserver' in window)) return;
  page.classList.add('slides');
  const seen = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { e.target.classList.add('here'); seen.unobserve(e.target); } }, { root: $('.body'), rootMargin: '0px 0px -18% 0px' });
  document.querySelectorAll('.ab .cdb').forEach((x) => seen.observe(x));
})();
