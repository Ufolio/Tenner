// Trailer Reel: one trailer after another, full screen, at #trailers. tenner.js loads this the first time it's opened, and
// hands over its own pieces in `x`. It moves by the browser's own scrolling, a trailer at a time, so a swipe feels as it does
// everywhere else and works from the video too. There's one YouTube player: it sits over the picture of whichever trailer
// you've stopped at and is never rebuilt, so each one starts quickly and the sound stays as you left it. Nothing is asked of
// YouTube until the reel is open, and nothing of ours ever covers its player while it plays (YouTube's rule)
window.tnReel = (x) => {
  let left = 0; const leave = () => { if (Date.now() - left > 400) { left = Date.now(); x.back(); } };   // a double click, or Escape twice, is still one step back
  const { app, s, IMG, I, esc, im, btn, act, seg } = x, YT = 'https://www.youtube-nocookie.com', MUTED = 'tenner-reel-muted';
  const icon = (d) => `<svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7v4h2.500L9 14V4L5.500 7z"/>${d}</svg>`, LOUD = icon('<path d="M11.500 6.500a3.500 3.500 0 0 1 0 5M13.500 4.500a6.300 6.300 0 0 1 0 9"/>'), QUIET = icon('<path d="M12 7l4 4M16 7l-4 4"/>');
  const el = document.createElement('dialog'); el.className = 'rl'; el.tabIndex = -1; el.setAttribute('aria-label', 'Trailer Reel');
  el.innerHTML = `<div class="rl-bg" aria-hidden="true"></div><div class="rl-h"><button type="button" class="btn sq" data-r="shut" aria-label="Close" title="Close">${I.x}</button><div class="rl-g"></div><button type="button" class="btn sq" data-r="sound"></button></div>
<div class="rl-w" tabindex="-1"><div class="rl-l"></div><div class="rl-v"></div></div><div class="rl-u" role="group" aria-label="Trailers"></div><p class="rl-say" role="status"></p>`;
  const $ = (q, on = el) => on.querySelector(q), win = $('.rl-w'), reel = $('.rl-l'), seatOf = $('.rl-v'), strip = $('.rl-u'), bg = $('.rl-bg'), hover = matchMedia('(hover:hover) and (pointer:fine)');
  let list = [], i = 0, going = -1, frame = null, talking = false, played = false, state = -9, muted = x.get(MUTED) === '1', hushed = false, waits = [], rest = 0, open = false, closing = 0, resume = false, faced = '', drawn = '';
  const put = (on, html) => { if (on._h !== html) { on._h = html; on.innerHTML = html; } };
  const wide = (t, w) => `${IMG}${w}${t.bd}`, quietly = () => x.calm() || navigator.connection?.saveData;

  // ---------- what a trailer looks like ----------
  const words = (t) => {
    const w = x.watch(t);
    return `<div class="rl-i"><p class="on">${x.badge(t)}${esc(x.claim(t))}</p><h2>${esc(t.title)}</h2><p class="meta">${[t.year, t.g[0], t.c && `Rated ${t.c}`, t.r && !t.soon && window.tnStore.prefs.get().ratings !== false ? `★ ${t.r.toFixed(1)}` : ''].filter(Boolean).map((v) => `<span>${esc(v)}</span>`).join('')}</p>${t.ov ? `<p class="ln">${esc(t.ov)}</p>` : ''}</div>
<div class="acts">${w?.href ? `<a class="btn pri" href="${esc(w.href)}" target="_blank" rel="noopener" aria-label="${esc(w.label)}" title="${esc(w.label)}">${w.face}</a>` : ''}${btn('save', x.face(t), { c: w?.href ? '' : 'pri', v: t.k, al: x.keepFor(t) })}<a class="btn" href="?t=${t.k}" ${act('go', '?t=' + t.k)}>More Info</a></div>`;
  };
  const slide = (t) => `<section class="rl-s" aria-label="${esc(t.title)}"><div class="rl-f"><img src="${wide(t, 'w1280')}" alt="" loading="lazy" decoding="async"><button type="button" class="rl-p" data-r="play" aria-label="Play trailer">${I.play}</button><p class="rl-m"></p></div><div class="rl-t">${words(t)}</div></section>`;
  const cur = () => reel.children[i];
  function dressAll() {
    const on = $('.rl-g').contains(document.activeElement); const sg = $('.rl-g .seg'); if (sg) for (const b of sg.children) b.setAttribute('aria-pressed', b.dataset.v === x.kind()); else put($('.rl-g'), seg('reelOf', x.kind(), [['hot', 'Trending'], ['soon', 'Coming Soon']], 'Which trailers')); if (on) $('.rl-g [aria-pressed=true]')?.focus();
    put(strip, list.map((t, n) => `<button type="button" data-r="to" data-n="${n}" aria-label="${esc(t.title)}">${im(wide(t, 'w300'))}</button>`).join(''));
    mark(i);
    const off = muted || hushed, b = $('[data-r=sound]'); put(b, off ? QUIET : LOUD); b.setAttribute('aria-label', off ? 'Turn sound on' : 'Turn sound off'); b.title = off ? 'Turn Sound On' : 'Turn Sound Off';
  }
  const mark = (at) => [...strip.children].forEach((b, n) => { if (n === at) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  const centre = (smooth, at = i) => { const b = strip.children[at]; if (b) strip.scrollTo({ left: b.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2, behavior: smooth && !x.calm() ? 'smooth' : 'auto' }); };
  let lit = null; function light(t) { lit = t;   // the picture's colours behind it all, one melting into the next
    if (bg.lastChild?.dataset.k === t.k) return;
    const d = document.createElement('i'); d.dataset.k = t.k; const p = new Image(); p.src = wide(t, 'w300');
    p.decode().catch(() => {}).then(() => { if (lit !== t) return; d.style.backgroundImage = `url(${p.src})`; const old = [...bg.children]; bg.append(d); d.animate({ opacity: [0, 1] }, { duration: x.calm() ? 0 : 700, easing: 'ease' }).finished.then(() => old.forEach((o) => o.remove()), () => {}); });
  }

  // ---------- the player ----------
  const cmd = (func, args = []) => frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: 1, channel: 'widget' }), YT);
  let skip = 0; const still = () => { clearTimeout(skip); waits.forEach(clearTimeout); waits = []; }, after = (ms, f) => waits.push(setTimeout(f, ms));
  const cover = (on, mode = '') => { seatOf.classList.toggle('on', !on); for (const c of reel.children) delete c.dataset.is; if (cur()) cur().dataset.is = mode; };
  const tell = (m) => { const p = cur() && $('.rl-m', cur()); if (p) p.textContent = m; };
  const drop = () => { still(); frame?.remove(); frame = null; talking = played = false; state = -9; };
  function play() {
    const t = list[i]; if (!t || !open) return; if (reel.contains(document.activeElement)) el.focus({ preventScroll: true }); still(); played = false; tell(''); cover(true, 'load');
    if (frame && talking) { cmd('loadVideoById', [t.tr]); if (hushed || muted) cmd('mute'); } else {
      drop(); frame = document.createElement('iframe'); frame.title = `Trailer: ${t.title}`; frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; frame.allowFullscreen = true;
      frame.src = `${YT}/embed/${t.tr}?autoplay=1&rel=0&playsinline=1&enablejsapi=1&mute=${muted ? 1 : 0}&origin=${encodeURIComponent(location.origin)}`;
      const f = frame; let n = 0; const hello = () => { if (frame !== f || talking || n++ > 40) return; f.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), YT); setTimeout(hello, 250); };
      f.addEventListener('load', hello); seatOf.append(f);
    }
    frame.title = `Trailer: ${t.title}`;
    // a browser that won't start a trailer with its sound on (iPhones, at first) starts it without
    after(1800, () => { if (!played && talking && state !== 3 && !muted && !document.hidden) { hushed = true; cmd('mute'); cmd('playVideo'); dressAll(); } });
    after(6500, () => { if (!played && frame) { if (talking) cover(false); else { cover(true, 'fail'); tell('This trailer is taking a while. Check your connection'); } } });   // its own play button is there to press
  }
  function moved(v) {
    state = v; if (v === 1 && !played && document.hidden) { resume = true; cmd('pauseVideo'); return; }
    if (v === 1) { played = true; still(); cover(false); } else if (v === 0 && played) { played = false; if (i < list.length - 1) turn(1); else cover(true, 'ask'); }
  }
  addEventListener('message', (e) => {
    if (!frame || e.source !== frame.contentWindow || e.origin !== YT) return; let d; try { d = JSON.parse(e.data); } catch { return; }
    if (!talking) { talking = true; cmd('addEventListener', ['onStateChange']); cmd('addEventListener', ['onError']); }
    const v = d.event === 'onStateChange' ? (typeof d.info === 'object' ? d.info?.data : d.info) : d.info?.playerState;
    if (d.event === 'onError') { still(); cover(true, 'fail'); tell('YouTube can’t show this trailer here'); if (i < list.length - 1) skip = setTimeout(() => { if (open) turn(1); }, 1800); return; }
    if (played && typeof d.info?.muted === 'boolean' && d.info.muted !== (muted || hushed) && Date.now() - pressed > 1500) { hushed = false; muted = d.info.muted; x.put(MUTED, muted ? '1' : null); dressAll(); }   // the sound changed with YouTube's own button
    if (typeof v === 'number' && v !== state) moved(v);
  });

  // ---------- moving between them ----------
  const high = () => win.clientHeight || 1;
  function seat() { const f = cur() && $('.rl-f', cur()); if (f) Object.assign(seatOf.style, { top: `${cur().offsetTop + f.offsetTop}px`, left: `${f.offsetLeft}px`, width: `${f.offsetWidth}px`, height: `${f.offsetHeight}px` }); }
  function pass(n) { if (n === near) return; near = n; mark(n); centre(true, n); }   // the strip keeps up as you go
  let near = -1;
  function settle(n) {   // stopped at one: the player moves over its picture
    going = -1; if (n === i && settled) { if (resting) { resting = false; if (state === 2) cmd('playVideo'); } return; }
    settled = true; resting = false; i = n; const t = list[i], held = reel.contains(document.activeElement) || (frame && document.activeElement === frame); if (!t) return; cover(true, quietly() ? 'ask' : 'load'); [...reel.children].forEach((c, m) => { c.inert = m !== i; }); if (held) el.focus({ preventScroll: true });
    seat(); pass(i); light(t); x.at(t.k); $('.rl-say').textContent = `${t.title}, ${i + 1} of ${list.length}`; if (quietly()) { if (frame) drop(); } else play();
  }
  let settled = false, resting = false;
  const soften = () => { if (!x.calm()) reel.animate({ opacity: [0, 1] }, { duration: 260, easing: 'ease' }); };   // a jump, or another list: it fades in where it lands
  function to(n) { clearTimeout(skip);
    if (!list[n]) return; const far = Math.abs(n - (going < 0 ? i : going)) > 1; going = n; pass(n);
    if (x.calm() || far) { win.scrollTo({ top: n * high(), behavior: 'instant' }); soften(); settle(n); } else win.scrollTo({ top: n * high(), behavior: 'smooth' });
  }
  const turn = (d) => to(Math.max(0, Math.min(list.length - 1, (going < 0 ? i : going) + d)));
  const done = () => { clearTimeout(rest); if (!open || touching) { return; } const n = Math.round(win.scrollTop / high()); if (going >= 0 && n !== going) return; if (Math.abs(win.scrollTop - n * high()) < 3) settle(n); };
  let touching = false;
  win.addEventListener('scroll', () => {
    if (!open || !list.length) return; const y = win.scrollTop, n = Math.max(0, Math.min(list.length - 1, Math.round(y / high()))), off = y - i * high();
    if (going < 0) pass(n); if (settled && Math.abs(off) > high() * .35 && state === 1) { resting = true; cmd('pauseVideo'); }
    if (going < 0 && hover.matches && Math.abs(off) > 30 && Math.abs(off) < high() * .5) turn(Math.sign(off));   // a wheel turned over the video, which only its page hears
    clearTimeout(rest); rest = setTimeout(() => { going = -1; done(); }, 160);
  }, { passive: true });
  win.addEventListener('scrollend', done);
  // pulled down from the first one: that closes it
  let pull = null; win.addEventListener('touchstart', (e) => { touching = true; going = -1; pull = i === 0 && win.scrollTop <= 0 && e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
  const up = (e) => { touching = false; const d = pull === null ? 0 : e.changedTouches[0].clientY - pull.clientY, over = pull && Math.abs(e.changedTouches[0].clientX - pull.clientX); pull = null; if (e.type === 'touchend' && d > 100 && d > over && win.scrollTop <= 0) x.back(); else { clearTimeout(rest); rest = setTimeout(done, 160); } };
  win.addEventListener('touchend', up); win.addEventListener('touchcancel', up);
  // one turn of a wheel, or one push on a trackpad, is one trailer, however long it glides on for
  let sum = 0, quiet = 0, held = 0, size = 0;
  el.addEventListener('wheel', (e) => {
    if (e.target.closest('.rl-u') && Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; e.preventDefault(); if (e.ctrlKey) return;
    const d = e.deltaY * (e.deltaMode ? 30 : 1), n = Math.abs(d); clearTimeout(quiet); quiet = setTimeout(() => { sum = held = size = 0; }, 140);
    if (held) { if (Date.now() - held > 480 && n > 24 && n > size * 1.5) { held = 0; sum = 0; } else { size = n; return; } }
    sum += d; size = n; if (Math.abs(sum) > 40) { const w = Math.sign(sum); sum = 0; held = Date.now(); turn(w); }
  }, { passive: false });
  el.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const d = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key];
    if (d) { e.preventDefault(); turn(d); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); to(e.key === 'Home' ? 0 : list.length - 1); } else if (e.key.toLowerCase() === 'm') sound(); else if (e.key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); if (state === 1) cmd('pauseVideo'); else if (seatOf.classList.contains('on')) cmd('playVideo'); else play(); }
  });
  let pressed = 0; function sound() { pressed = Date.now(); const off = muted || hushed; hushed = false; muted = !off; x.put(MUTED, muted ? '1' : null); cmd(muted ? 'mute' : 'unMute'); if (off) { cmd('setVolume', [100]); cmd('playVideo'); } dressAll(); }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-r]'); if (!b) return; e.stopPropagation();
    ({ shut: leave, sound, play, to: () => to(+b.dataset.n) })[b.dataset.r]?.();
  }, true);
  el.addEventListener('cancel', (e) => { if (e.target === el) { e.preventDefault(); leave(); } });
  el.addEventListener('close', () => { if (open && s.cine) leave(); });
  document.addEventListener('visibilitychange', () => { if (!open || !frame) return; if (document.hidden) { resume = state === 1 || (!played && state !== 0); cmd('pauseVideo'); } else if (resume) { resume = false; cmd('playVideo'); } });
  new ResizeObserver(() => { if (!open || !list.length) return; going = -1; win.scrollTo({ top: i * high(), behavior: 'instant' }); seat(); centre(false); }).observe(win);

  // ---------- opening, closing and keeping up ----------
  let behind = 0, madeBy = ''; const by = () => x.stamp().split('|').slice(4).join('|');   // services, Family Mode, kind and genre
  function fill() {
    list = x.list(x.kind()); const k = x.from(); i = Math.max(0, list.findIndex((t) => t.k === k)); faced = x.kind(); madeBy = by(); settled = false; going = near = -1;
    el.classList.toggle('none-here', !list.length); put(reel, list.length ? list.map(slide).join('') : x.empty()); dressAll(); if (!list.length) { drop(); return; }
    win.scrollTo({ top: i * high(), behavior: 'instant' }); settle(i); centre(false);
  }
  return {
    show() {
      clearTimeout(closing); closing = 0; el.classList.remove('bye');
      if (!open) { open = true; if (!el.isConnected) app.append(el); if (!el.open) { el.style.animation = ''; el.showModal(); el.focus({ preventScroll: true }); } behind = setTimeout(() => app.classList.add('reeled'), x.calm() ? 0 : 300); fill(); } else if (faced !== x.kind() || madeBy !== by() || (!list.length && drawn !== x.stamp())) { fill(); soften(); }
      else list.forEach((t, n) => { const c = $('.rl-t', reel.children[n]), h = words(t); if (c._h === h) return; const a = c.contains(document.activeElement) && document.activeElement.dataset.a; put(c, h); if (a) $(`[data-a="${a}"]`, c)?.focus({ preventScroll: true }); });
      drawn = x.stamp(); if (x.live.parentNode !== el) el.append(x.live);
    },
    hide() {
      if (!open) return; clearTimeout(behind); app.classList.remove('reeled'); open = hushed = false; clearTimeout(rest); drop(); seatOf.classList.remove('on'); x.home(); window.tnFrame.bye(el); closing = setTimeout(() => { el.close(); if (document.activeElement === document.body || el.contains(document.activeElement)) app.querySelector('.body')?.focus({ preventScroll: true }); el.classList.remove('bye'); bg.textContent = ''; put(reel, ''); }, x.calm() ? 0 : 220);
    },
  };
};
