// Tenner TV: a guide to every Freeview channel, one channel at a time. The listings are files made each hour by scripts/fetch-tv.mjs.
(() => {
  const { esc, I } = window.tnFrame, $ = (q, r = document) => r.querySelector(q), API = 'https://tenner-api.danseacroft.workers.dev', IMG = 'https://image.tmdb.org/t/p/', SKY = 'https://images.metadata.sky.com/pd-image/', MAIL = 'tv@tenner.stream';
  const svg = (p, z = 18) => `<svg width="${z}" height="${z}" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const STAR = '<path d="M9 2.500l2 4.200 4.500.6-3.300 3.200.8 4.500L9 12.800 5 15l.8-4.500L2.500 7.300 7 6.700z"/>', star = (on) => on ? svg(STAR).replace('fill="none"', 'fill="currentColor"') : svg(STAR);
  const IC = { guide: svg('<path d="M2.500 4.500h4M9 4.500h6.500M2.500 9h8M13 9h2.500M2.500 13.500h3M8 13.500h7.500"/>'), films: I.film, sport: svg('<circle cx="9" cy="9" r="6.500"/><path d="M9 5.800l3 2.200-1.100 3.500H7.100L6 8z"/>'), children: svg('<circle cx="9" cy="9" r="6.500"/><path d="M6.500 11a3 3 0 0 0 5 0M6.800 7.200v.1M11.200 7.200v.1"/>'), channels: star(0), reminders: I.bell, search: I.find, settings: I.gear };
  const BELL = (on) => on ? I.bell.replace('fill="none"', 'fill="currentColor"') : I.bell;
  const PAGES = [['', 'Guide', 'guide'], ['films', 'Films', 'films'], ['sport', 'Sport', 'sport'], ['children', 'Children', 'children'], ['channels', 'My Channels', 'channels'], ['reminders', 'Reminders', 'reminders']], NAMED = new Set(['films', 'sport', 'children', 'channels', 'reminders', 'search', 'settings']);
  const FAV = 'tenner-tv-fav', PAT = 'tenner-tv-pat', OPS = 'tenner-tv-ops';   // your channels, when the account last had them, and the stars it hasn't heard about yet
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off */ } } };
  const list = (v) => Array.isArray(v) ? v : [], calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, wide = () => innerWidth > 1000, lite = window.tnFrame.lite;
  const app = $('#app'), side = $('.side'), top = $('.tt'), body = $('#main'), tabs = $('.tabs'), say = $('.live');

  // ---------- time, always the UK's ----------
  const mins = () => Math.floor(Date.now() / 6e4);
  const fmt = (o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', ...o }), CLK = fmt({ hour: 'numeric', minute: '2-digit', hour12: true }), DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }), LONG = fmt({ weekday: 'long', day: 'numeric', month: 'long' }), SHORT = fmt({ weekday: 'short', day: 'numeric' }), HR = fmt({ hour: '2-digit', hourCycle: 'h23' });
  const parts = (m) => { const p = CLK.formatToParts(m * 6e4), g = (t) => p.find((x) => x.type === t)?.value || ''; return [`${+g('hour')}:${g('minute')}`, g('dayPeriod').toLowerCase().replace(/[^a-z]/g, '')]; };
  const clock = (m) => parts(m).join(''), time = (m) => { const [a, b] = parts(m); return `<time class="pf" datetime="${new Date(m * 6e4).toISOString()}">${a}<small>${b}</small></time>`; };
  const hour = (m) => +HR.format(m * 6e4);
  const noon = (d) => Date.parse(`${d}T12:00:00Z`), next = (d, n = 1) => DATE.format(noon(d) + n * 864e5);
  const dayOf = (m) => { const d = DATE.format(m * 6e4); return hour(m) < 5 ? next(d, -1) : d; };   // a day of telly runs from 5 in the morning, whichever way the clocks have just gone
  const SPECIAL = { '12-24': 'Christmas Eve', '12-25': 'Christmas Day', '12-26': 'Boxing Day', '12-31': 'New Year’s Eve', '01-01': 'New Year’s Day' };
  const dayName = (d, short) => { const t = dayOf(mins()); return d === t ? (hour(mins()) >= 17 || hour(mins()) < 5 ? 'Tonight' : 'Today') : SPECIAL[d.slice(5)] || (d === next(t) ? 'Tomorrow' : (short ? SHORT : LONG).format(noon(d))); };
  const when = (m) => { const d = dayOf(m), n = dayName(d, 1); return d === dayOf(mins()) ? (hour(m) >= 17 || hour(m) < 5 ? 'Tonight' : 'Today') : n; };
  const length = (n) => { const h = Math.floor(n / 60), m = n % 60; return [h && `${h}h`, m && `${m}m`].filter(Boolean).join(' ') || '0m'; };
  const left = (p) => { const n = Math.max(1, p.z - mins()); return `${length(n)} left`; }, done = (p) => Math.min(1, Math.max(0, (Date.now() / 6e4 - p.a) / (p.z - p.a)));
  const bar = (p) => `<span class="pb"><i data-a0="${p.a}" data-z0="${p.z}" style="transform:scaleX(${done(p).toFixed(4)})"></i></span>`;

  // ---------- the listings ----------
  let ix = null, ixAt = 0, byKey = new Map(), failed = false;
  const files = new Map();   // name -> { at, d, p }
  function load(name, max = 15) {
    const f = files.get(name); if (f && (f.p || Date.now() - f.at < max * 6e4)) return f.p || Promise.resolve(f.d);
    const e = { d: f?.d, at: f?.at || 0 }; files.set(name, e);
    e.p = fetch(`/data/tv/${name}.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => { e.d = d; e.at = Date.now(); return d; }).catch((x) => { if (e.d) { e.at = Date.now() - (max - 1) * 6e4; return e.d; } files.delete(name); throw x; }).finally(() => { e.p = null; });
    return e.p;
  }
  const have = (name) => files.get(name)?.d;
  const where = () => ['e', 's', 'w', 'n'].includes(store.get('tenner-tv-where', 'e')) ? store.get('tenner-tv-where', 'e') : 'e';
  const mine = () => (ix?.ch || []).filter((c) => !c.at || c.at.includes(where()));
  // a starred channel, as it is where you live: BBC One in Scotland is BBC One Scotland, and ITV1 is STV (the old Tenner TV kept names instead)
  const SAME = [['bbcone', 'bbcones', 'bbconew', 'bbconen'], ['bbctwo', 'bbctwow', 'bbctwon'], ['itv1', 'stv', 'itv1w', 'utv']];
  const local = (k) => { const l = mine(), at = (x) => l.find(x)?.k; if (at((c) => c.k === k)) return k; const n = byKey.has(k) ? k : ix?.ch.find((c) => c.n === k)?.k, g = SAME.find((x) => x.includes(n)); return at((c) => (g ? g.includes(c.k) : c.k === n)) || k; };
  const stars = () => [...new Set(list(store.get(FAV, [])).map(local))].filter((k) => byKey.has(k));
  const row = () => { const f = new Set(stars()), l = mine(); return [...l.filter((c) => f.has(c.k)), ...l.filter((c) => !f.has(c.k) && !['shop'].includes(c.g)), ...l.filter((c) => !f.has(c.k) && c.g === 'shop')]; };
  const onNow = (c) => c.on.find((x) => x[0] <= mins() && x[1] > mins());
  async function index(force) {
    if (!force && ix && Date.now() - ixAt < 6e5) return;
    const d = await load('index', force ? 0 : 10); if (!Array.isArray(d?.ch) || !d.ch.length) throw new Error('empty'); ixAt = Date.now() - (d === ix ? 48e4 : 0); ix = d; byKey = new Map(d.ch.map((c) => [c.k, c])); if (v.key && !byKey.has(v.key)) v = read();
  }
  const logo = (c, cls = '') => c.lg ? `<img src="/ch/${esc(c.lg)}.webp" alt="${esc(c.n)}"${cls}>` : `<b>${esc(c.n)}</b>`;
  const chip = (c) => `<span class="chip">${logo(c, ' loading="lazy"')}</span>`;

  // ---------- pictures and title logos ----------
  const arts = (p, big) => { const w = big && innerWidth * Math.min(devicePixelRatio || 1, 2) > 1500 && !lite(); return [p.b && `${IMG}${big ? (w ? 'w1920_and_h1080_multi_faces' : 'w1280') : 'w780'}${p.b}`, p.i && `${SKY}${encodeURIComponent(p.i)}/16-9/${big ? (w ? 1920 : 1280) : 640}`, p.i && `${SKY}${encodeURIComponent(p.i)}/cover/${big ? 1280 : 640}`].filter(Boolean); };
  const seen = new Map();
  const art = (p) => { const k = p.b || p.i || ''; if (!k) return Promise.resolve(''); if (!seen.has(k)) seen.set(k, (async () => { for (const u of arts(p, 1)) { const i = new Image(); i.src = u; try { await i.decode(); return u; } catch { /* the next one */ } } seen.delete(k); return ''; })()); return seen.get(k); };
  const logos = new Map();
  function measure(lg) {   // a black logo would vanish into the picture: its name is shown instead
    if (logos.has(lg)) return logos.get(lg).p; const e = { v: undefined }; logos.set(lg, e); if (lg.endsWith('.svg')) { e.v = 0; return e.p = Promise.resolve(); }
    const img = new Image(); img.crossOrigin = 'anonymous'; img.src = `${IMG}w500${lg}?logo`;
    return e.p = Promise.race([img.decode(), new Promise((_, no) => setTimeout(no, 5000))]).then(() => {
      const c = document.createElement('canvas'), w = c.width = 60, h = c.height = Math.max(1, Math.round(60 * img.naturalHeight / img.naturalWidth)), g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { s += .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]; n++; }
      const W = img.naturalWidth, H = img.naturalHeight, z = Math.min(360 / W, 132 / H, Math.sqrt(21000 / (W * H))) * (innerWidth <= 760 ? .8 : 1); e.v = n && s / n > 70 ? { src: img.src, w: Math.round(W * z), h: Math.round(H * z) } : 0;
    }).catch(() => { e.v = 0; });
  }
  const name = (p) => { const [a, ...b] = p.t.split(': '), v = p.lg ? logos.get(p.lg)?.v : 0; return v ? `<h1><img class="lg" src="${esc(v.src)}" crossorigin="anonymous" alt="${esc(p.f ? p.t : a)}" style="width:${v.w}px;height:${v.h}px"></h1>${!p.f && b.length ? `<h2 class="pf">${esc(b.join(': '))}</h2>` : ''}` : `<h1 class="pf${p.t.length > 26 ? ' long' : ''}"><span class="${v === undefined ? 'wait' : ''}">${esc(p.t)}</span></h1>`; };
  const words = (p) => String(p.d || '').replace(/^\(.*?\)\s*/, '').replace(/\s*(\[[^\]]*\]|\((V?S|(S ?\d+,? ?)?Ep ?\d+(\/\d+)?)\))\s*$/i, '');
  const ep = (p) => [p.s && p.s < 1900 && `Series ${p.s}`, p.e && `Episode ${p.e}`].filter(Boolean).join(', '), sub = (p) => p.f ? ['Film', p.y, p.c].filter(Boolean).join(', ') : ep(p) || words(p) || length(p.z - p.a);

  // ---------- where you are ----------
  let v = { page: '', key: '', at: 0, q: '', day: '' }, scrolls = new Map(), shown = '';
  const inner = () => (!v.page && wide() && $('.g-l')) || body, keepAt = () => scrolls.set(shown, inner().scrollTop);   // the part of the page that scrolls
  const arrived = (was) => { if (was === v.page + v.key) return; say.textContent = v.page ? TITLE[v.page] : byKey.get(v.key)?.n || ''; if (document.activeElement === document.body) body.focus({ preventScroll: true }); };
  const first = () => { const k = store.get('tenner-tv-last', ''), l = mine(); return l.some((c) => c.k === k) ? k : row()[0]?.k || 'bbcone'; };
  function read() {
    const seg = location.pathname.split('/')[1] || '', q = new URLSearchParams(location.search), at = parseInt(q.get('at') || '', 36) || 0;
    if (NAMED.has(seg)) return { page: seg, key: '', at: 0, q: q.get('q') || '', day: q.get('day') || '' };
    return { page: '', key: byKey.has(seg) ? seg : first(), at, q: '', day: '' };
  }
  const link = (k, a) => `/${k}${a ? `?at=${a.toString(36)}` : ''}`;
  function go(to, { replace } = {}) { keepAt(); const was = v.page + v.key; if (to !== location.pathname + location.search) history[replace || history.state?.sheet ? 'replaceState' : 'pushState'](null, '', to); v = read(); draw(); body.scrollTop = 0; arrived(was); }
  addEventListener('popstate', () => { shut(1); keepAt(); const was = v.page + v.key; v = read(); draw(); inner().scrollTop = scrolls.get(shown) || 0; arrived(was); });
  // only what changed is drawn again, and the focus stays where it was
  const put = (el, html) => {   // (the bars and the minutes left are moved on by tick)
    const same = html.replace(/scaleX\([\d.]+\)/g, '').replace(/(data-left="\d+">)[^<]*/g, '$1'); if (el._h === same) return false; const f = el.contains(document.activeElement) ? document.activeElement : null, key = f && (f.id ? `#${f.id}` : f.dataset.a ? `[data-a="${f.dataset.a}"][data-v="${CSS.escape(f.dataset.v || '')}"]` : f.dataset.i ? `[data-i="${f.dataset.i}"]` : f.getAttribute('href') ? `a[href="${CSS.escape(f.getAttribute('href'))}"]` : '');
    el._h = same; el.innerHTML = html; if (f) ((key && $(key, el)) || dlg || body).focus({ preventScroll: true }); return true;
  };

  // ---------- the frame ----------
  const u = () => acct.token() ? acct.user() || { name: 'Account' } : null;
  const face = (p) => /^https:|^data:image/.test(p.picture || '') ? `<img class="av who" src="${esc(p.picture)}" alt="" referrerpolicy="no-referrer">` : `<span class="av who" style="--h:${+(p.hue ?? 210) || 0}">${esc((p.name || '?').trim()[0]?.toUpperCase() || '?')}</span>`;
  const brand = '<a class="brand" href="/"><img src="/icon-96.png" alt="">Tenner TV</a>';
  function frame() {
    const n = rem.all().length, me = u(), cur = (k) => v.page === k ? ' aria-current="page"' : '', nav = (l) => l.map(([k, t, i]) => `<a href="/${k}"${cur(k)}>${IC[i]}<span>${t.replace('My ', '<span class="my">My </span>')}</span>${i === 'reminders' && n ? `<span class="cnt">${n}</span>` : ''}</a>`).join('');
    if (!$('.find input', side)) side.innerHTML = `${brand}<label class="find">${I.find}<input type="search" id="q" placeholder="Search" aria-label="Search programmes and channels" autocomplete="off"></label><nav class="nav" aria-label="Pages"></nav><div class="nav foot"></div>`;
    if (document.activeElement !== $('#q')) $('#q').value = v.page === 'search' ? v.q : '';
    put($('.nav', side), `<a class="to-find" href="/search"${cur('search')}>${IC.search}Search</a>${nav(PAGES)}`);
    put($('.foot', side), `${me ? `<a href="/settings" title="Your account">${face(me)}<span class="nm">${esc(me.name || 'Account')}</span></a>` : `<button type="button" class="sign-in" data-a="in">${I.user}Sign In</button>`}<a href="/settings"${cur('settings')}>${I.gear}Settings</a><a href="https://tenner.stream/">${I.home}Tenner</a>`);
    put(tabs, nav(PAGES.filter((x) => x[0] !== 'children').map(([k, t, i]) => [k, t.replace('My ', ''), i])));
    if (!$('.strip', top)) { top.innerHTML = `<div class="mob phone">${brand}<a class="btn sq" href="/search" aria-label="Search">${I.find}</a><a class="btn sq" href="/settings" aria-label="Settings">${I.gear}</a></div><div class="strip-w" hidden><nav class="strip" aria-label="Channels"></nav><div class="arr"><button type="button" class="btn sq" data-a="slide" data-v="-1" aria-label="Earlier channels">${I.prev}</button><button type="button" class="btn sq" data-a="slide" data-v="1" aria-label="More channels">${I.next}</button></div></div>`; $('.strip').addEventListener('scroll', arrows, { passive: true }); }
    const s = $('.strip', top); $('.strip-w', top).hidden = !!v.page || !ix; if (v.page || !ix) return;
    let l = row(); if (!l.some((c) => c.k === v.key) && byKey.has(v.key)) l = [byKey.get(v.key), ...l];
    const was = s._k; put(s, l.map((c) => `<a class="ct" href="/${c.k}" title="${esc(c.n)}"${c.k === v.key ? ' aria-current="page"' : ''}>${logo(c, ' loading="lazy"')}</a>`).join('')); s._k = v.key;
    if (was !== v.key) { const e = $('[aria-current]', s); if (e) s.scrollTo({ left: e.offsetLeft - (s.clientWidth - e.offsetWidth) / 2, behavior: was && !calm() ? 'smooth' : 'auto' }); } arrows();
  }
  const arrows = () => { const s = $('.strip', top), [a, b] = top.querySelectorAll('.arr .btn'); a.disabled = s.scrollLeft < 8; b.disabled = s.scrollLeft > s.scrollWidth - s.clientWidth - 8; };

  // ---------- the guide ----------
  const cur = () => { const l = have(v.key); if (!l) return null; return (v.at && wide() && l.find((p) => p.a === v.at && p.z > mins())) || l.find((p) => p.a <= mins() && p.z > mins()) || l.find((p) => p.a > mins()) || null; };
  const live = (p) => p.a <= mins() && p.z > mins();
  const id = (k, a) => `${k}.${a.toString(36)}`;
  const bell = (k, p) => { const on = rem.has(id(k, p.a)); return `<button type="button" class="btn sq" data-a="rem" data-v="${k}:${p.a}" aria-pressed="${on}" aria-label="${esc(`${on ? 'Remove the reminder for' : 'Remind me about'} ${p.t} at ${clock(p.a)}`)}">${BELL(on)}</button>`; };
  const actions = (k, p, more) => { const c = byKey.get(k), on = live(p), r = rem.has(id(k, p.a)); return `${on && c.w ? `<a class="btn pri" href="${esc(c.w[1])}" target="_blank" rel="noopener" title="Watch live on ${esc(c.w[0])}">${I.play}Watch</a>` : p.a > mins() ? `<button type="button" class="btn ${r ? '' : 'pri'}" data-a="rem" data-v="${k}:${p.a}" aria-pressed="${r}">${r ? 'Reminder Set' : 'Remind Me'}</button>` : ''}${more ? `<button type="button" class="btn" data-a="info" data-v="${k}:${p.a}">More Info</button>` : ''}`; };
  function guide() {
    const c = byKey.get(v.key), l = have(v.key), p = cur(); if (!$('.gd', body)) { body.innerHTML = '<div class="gd"><div class="g-art" aria-hidden="true"></div><section class="g-tx" aria-label="Programme"></section><section class="g-sch" aria-label="Schedule"><div class="g-day"></div><div class="g-l" tabindex="-1"></div></section></div>'; body._h = null; $('.g-l').addEventListener('scroll', spy, { passive: true }); for (const e of ['wheel', 'pointerdown', 'keydown']) $('.g-l').addEventListener(e, () => { picked = ''; }, { passive: true }); }
    const tx = $('.g-tx'), sch = $('.g-l'), day = $('.g-day');
    if (!l) { tell(tx, `<div class="chl wait">${logo(c)}</div>`); put(day, ''); put(sch, '<div class="gh" style="height:320px"></div>'); paint(null); load(v.key).then(() => draw(), () => { if (v.key === c.k) { put(sch, '<div class="none"><p>This channel’s listings didn’t load. Check your connection and try again.</p><button type="button" class="btn" data-a="again">Try Again</button></div>'); } }); return; }
    load(v.key).then((d) => { if (d !== l && v.key === c.k) draw(); }, () => {});
    if (!p) { tell(tx, `<div class="chl">${logo(c)}</div><h1 class="pf">${esc(c.n)}</h1><p class="bl">There’s nothing in the listings for this channel at the moment.</p>`); put(day, ''); put(sch, ''); paint(null); return; }
    if (p.lg && logos.get(p.lg)?.v === undefined) measure(p.lg).then(() => { if (!v.page && cur() === p) draw(); });
    const st = live(p);
    const called = name(p); tick.at = l.find((x) => x.a > mins())?.a || 0; tell(tx, `<div class="chl">${logo(c)}</div>${called}<p class="bl">${esc(words(p) || sub(p))}</p><div class="pr">${st ? `${bar(p)}<span data-left="${p.z}">${left(p)}</span>` : `<span class="pf">${clock(p.a)}</span><span>${esc(when(p.a))}</span>`}</div><div class="acts">${actions(v.key, p, 1)}</div>`, id(v.key, p.a), called);
    paint(p);
    const from = l.filter((x) => x.z > mins()), days = [...new Set(from.map((x) => dayOf(x.a)))], today = dayOf(mins()); if (days[0] < today) days.shift();
    put(day, days.length ? `<select class="pop" data-i="day" aria-label="Day">${days.map((d) => `<option value="${d}">${esc(dayName(d))}</option>`).join('')}</select>` : '');
    let d0 = days[0]; if (sch._c !== v.key) picked = ''; const was = sch._c === v.key ? sch.scrollTop : 0; sch._c = v.key; const sc = scroller(), eye = was || (!wide() && body.scrollTop > 40) ? [...sch.querySelectorAll('.sl:not(.now)')].find((x) => x.getBoundingClientRect().top > 200) : null, eyeAt = eye && $('.pick', eye).getBoundingClientRect().top;
    put(sch, `<ol>${from.map((x) => { const d = dayOf(x.a), h = d > d0 ? (d0 = d, `<li class="nd"><h2 id="d${d}">${esc(dayName(d))}</h2></li>`) : '', on = live(x); return `${h}<li class="sl${on ? ' now' : ''}"><button type="button" class="pick" data-a="pick" data-v="${v.key}:${x.a}"${wide() && x === p ? ' aria-current="true"' : ''}>${time(x.a)}<span><b>${esc(x.t)}</b><em>${on ? `<span data-left="${x.z}">${left(x)}</span>` : esc(sub(x))}</em>${on ? bar(x) : ''}</span></button>${on ? '' : bell(v.key, x)}</li>`; }).join('')}</ol>`); sch.scrollTop = was; if (eye) { const e = $(`[data-v="${$('.pick', eye).dataset.v}"]`, sch); if (e) sc.scrollTop += e.getBoundingClientRect().top - eyeAt; } spy();
    clearTimeout(guide.t); guide.t = setTimeout(() => { if (lite() || document.hidden) return; const r = row(), i = r.findIndex((x) => x.k === c.k); [r[i + 1], r[i - 1]].forEach((x) => x && load(x.k).then((d) => { const n = d.find(live); if (n) { art(n); if (n.lg) measure(n.lg); } }, () => {})); }, 700);
  }
  function tell(tx, html, k = '', called = '') {   // the words fade in for another programme, not each time one's drawn again. A logo that comes later fades in by itself
    if (!put(tx, html)) return; tx.className = `g-tx${k && k === tx._p ? called === tx._n ? ' same' : ' named' : ''}`; tx._p = k; tx._n = called;
  }
  function paint(p) {   // the picture fades in over the last one
    const g = $('.g-art'), k = p ? p.b || p.i || 'none' : 'wait'; if (g._k === k) return; g._k = k; if (k === 'wait') return;
    art(p).then((url) => { if (g._k !== k || !g.isConnected) return; const e = document.createElement('div'); e.className = url ? 'im' : 'im none'; if (url) e.style.backgroundImage = `url("${url}")`; const old = [...g.children]; g.append(e); setTimeout(() => old.forEach((x) => x.remove()), 700); });
  }
  const scroller = () => wide() ? $('.g-l') : body;
  function spy() {   // the day in the menu is the one you're looking at
    const s = $('.g-day select'); if (!s) return; if (!wide()) { const h = $('.g-l h2'); if (body.scrollTop < 200 && !(h?.getBoundingClientRect().top < 200)) s.selectedIndex = 0; return; }   // (on a phone the menu's at the top of the list, so that's always the first)
    const l = $('.g-l'), y = l.getBoundingClientRect().top + 40; let d = s.options[0]?.value; if (l.scrollTop > 40 && l.scrollTop + l.clientHeight >= l.scrollHeight - 4) { if (picked) s.value = picked; return; }
    for (const h of l.querySelectorAll('h2')) if (h.getBoundingClientRect().top <= y) d = h.id.slice(1); if (d && s.value !== d) s.value = d; }
  let picked = '';   // the last days can be too short to reach the top
  function jump(d) { picked = d; const h = document.getElementById(`d${d}`), s = scroller(), off = wide() ? 0 : top.offsetHeight + $('.beta').offsetHeight; const aim = () => h ? s.scrollTop + h.getBoundingClientRect().top - (wide() ? s.getBoundingClientRect().top + 20 : off) : 0; s.scrollTo({ top: aim(), behavior: 'auto' }); requestAnimationFrame(() => { s.scrollTop = aim(); }); }
  const step = (n) => { const l = row(), i = l.findIndex((c) => c.k === v.key), c = l[(i + n + l.length) % l.length]; if (c) go(link(c.k), { replace: true }); };

  // ---------- films, sport and children ----------
  const KIND = { films: ['Films', 'films', 'No films are listed for this day.'], sport: ['Sport', 'sport', 'No sport is listed on Freeview at the moment.'], children: ['Children', 'kids', 'Nothing for children is listed for this day.'] };
  const card = (p) => { const c = byKey.get(p.h), on = live(p), a = arts(p); return `<a class="cd" href="${link(p.h, p.a)}" data-a="info" data-v="${p.h}:${p.a}">${a.length ? `<img src="${esc(a[0])}" ${a[1] ? `data-next="${esc(a.slice(1).join(' '))}"` : ''} alt="" loading="lazy" decoding="async">` : ''}${chip(c)}<span class="cp"><b class="pf">${esc(p.t)}</b><em><span>${on ? `<span data-left="${p.z}">${left(p)}</span>` : v.page === 'sport' ? `${esc(when(p.a))} at ${clock(p.a)}` : clock(p.a)}</span><span>${esc(p.f ? [p.y, p.c].filter(Boolean).join(', ') : ep(p) || length(p.z - p.a))}</span></em>${on ? bar(p) : ''}</span></a>`; };
  const wait = '<div class="cds">' + '<div class="gh" style="aspect-ratio:16/9"></div>'.repeat(8) + '</div>';
  const lost = '<div class="none"><p>The listings didn’t load. Check your connection and try again.</p><button type="button" class="btn" data-a="again">Try Again</button></div>';
  function cards() {
    const [title, file, empty] = KIND[v.page], d = have(file), ok = new Set(mine().map((c) => c.k)); let inner = wait, days = [];
    load(file).then((x) => { if (x !== d) draw(); }, () => { if (KIND[v.page]?.[1] === file) page(title, lost); });
    if (d) {
      const l = d.filter((p) => ok.has(p.h) && p.z > mins()), t = dayOf(mins()); tick.at = l.find((p) => p.a > mins())?.a || 0; days = [...new Set(l.map((p) => dayOf(Math.max(p.a, mins()))))].sort(); const day = days.includes(v.day) ? v.day : days[0] || t, by = new Map(), add = (k, p) => { const g = by.get(k) || by.set(k, []).get(k); if (v.page === 'sport' || !g.some((x) => x.t === p.t)) g.push(p); };
      if (v.page === 'sport') for (const p of l) add(live(p) ? 'On Now' : dayName(dayOf(p.a)), p);
      else for (const p of l.filter((p) => dayOf(Math.max(p.a, mins())) === day)) { const h = hour(p.a); add(live(p) ? 'On Now' : h < 5 ? 'Late' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening', p); }
      inner = (v.page === 'sport' ? '' : `<div class="days" role="group" aria-label="Day">${days.map((x) => `<a class="btn" href="/${v.page}?day=${x}" data-a="day" data-v="${x}"${x === day ? ' aria-current="true"' : ''}>${esc(dayName(x, 1))}</a>`).join('')}</div>`) + ([...by].map(([k, g]) => `<section><div class="hd"><h2>${esc(k)}</h2></div><div class="cds">${g.map(card).join('')}</div></section>`).join('') || `<div class="none"><p>${empty}</p></div>`);
    }
    const keep = cards.on === location.href ? $('.days', body)?.scrollLeft : null; cards.on = location.href; page(title, inner, v.page === 'films' ? '<a class="btn kid" href="/children">For Children</a>' : ''); { const w = $('.days', body), on = w && $('[aria-current]', w); if (on) w.scrollLeft = keep ?? on.offsetLeft - w.offsetLeft - (w.clientWidth - on.offsetWidth) / 2; }   // (on phones, Children isn't in the bar at the bottom)
  }
  const page = (h, html, r = '') => {   // it fades in when it's a different page, not when a star or a reminder changes on it
    const at = location.pathname + location.search, same = body.firstElementChild?._at === at; put(body, `<main class="page" data-k="${v.page}"><div class="hd"><h1>${esc(h)}</h1>${r}</div>${html}</main>`); const m = body.firstElementChild; if (m._at !== at) { m._at = at; m.classList.toggle('same', same); }
  };

  // ---------- my channels, reminders, search and settings ----------
  function channels() {
    const f = new Set(stars()), by = new Map(), l = mine(), li = (c) => { const p = onNow(c), on = f.has(c.k); return `<div class="li"><a class="ct" href="/${c.k}" tabindex="-1" aria-hidden="true">${logo(c, ' loading="lazy"')}</a><a href="/${c.k}"><span class="nm">${esc(c.n)}</span><span class="sb dim">${p ? esc(p[2]) : 'Nothing listed now'}</span></a><button type="button" class="btn sq" data-a="star" data-v="${c.k}" aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Add'} ${esc(c.n)} ${on ? 'from' : 'to'} My Channels">${star(on)}</button></div>`; };
    for (const c of l) if (!f.has(c.k)) (by.get(c.g) || by.set(c.g, []).get(c.g)).push(c);
    const m = l.filter((c) => f.has(c.k)); page('My Channels', `<section>${m.length ? `<div class="box chs">${m.map(li).join('')}</div>` : '<p class="dim">Star the channels you watch most, and they come first in the guide.</p>'}</section>${Object.keys(ix.groups).filter((g) => by.has(g)).map((g) => `<section><div class="hd"><h2>${esc(ix.groups[g])}</h2></div><div class="box chs">${by.get(g).map(li).join('')}</div></section>`).join('')}`);
  }
  const keyOf = (r) => r.id.split('.')[0], startOf = (r) => Math.round(r.at / 6e4);
  function reminders() {
    const l = rem.all(), by = new Map(); for (const r of l) { const d = dayOf(startOf(r)); (by.get(d) || by.set(d, []).get(d)).push(r); }
    page('Reminders', l.length ? `<p class="dim">You’ll be told five minutes before each one, while Tenner TV is open. Add them to your calendar to be told even when it’s closed.</p>${[...by].map(([d, g]) => `<section><div class="hd"><h2>${esc(dayName(d))}</h2></div><div class="box chs rems">${g.map((r) => { const c = byKey.get(keyOf(r)); return `<div class="li">${time(startOf(r))}<a href="${c ? link(c.k, startOf(r)) : '/'}"${c ? ` data-a="info" data-v="${c.k}:${startOf(r)}"` : ''}><span class="nm">${esc(r.t)}</span><span class="sb dim">${esc(r.ch)}</span></a><button type="button" class="btn sq" data-a="drop" data-v="${esc(r.id)}" aria-label="Remove the reminder for ${esc(r.t)}">${I.x}</button></div>`; }).join('')}</div></section>`).join('')}` : `<div class="none"><p>Nothing yet. Press the bell beside a programme and it’s kept here.</p><a class="btn" href="/">Open the Guide</a></div>`, l.length ? '<button type="button" class="btn" data-a="cal">To Calendar</button>' : '');
  }
  const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5 }, nums = (s) => fold(s).replace(/\b(one|two|three|four|five)\b/g, (w) => NUM[w]), tight = (s) => nums(s).replace(/ /g, '');   // "ITV 1", "BBC1"
  function search() {
    const box = $('#q2'); if (!box) { page('Search', `<label class="find s-in">${I.find}<input type="search" id="q2" value="${esc(v.q)}" placeholder="Programmes and channels" aria-label="Search programmes and channels" autocomplete="off"></label><div class="res-l"></div>`); if (!wide() || innerWidth <= 1100) $('#q2').focus({ preventScroll: true }); } else if (document.activeElement !== box) box.value = v.q;
    const out = $('.res-l', body), q = fold(v.q), f = have('find'); load('find').then((d) => { if (d !== f && v.page === 'search') draw(); }, () => { if (!f) put(out, lost); });
    const heard = (t) => { if (say.textContent !== t) say.textContent = t; };   // the page is drawn again each minute: said once, not every time
    if (q.length < 2 && !/^[45]$/.test(q)) { heard(''); return put(out, '<p class="dim">Search the week ahead on every channel.</p>'); } if (!f) return put(out, '<div class="gh" style="height:240px"></div>');
    const ok = new Set(mine().map((c) => c.k)), ch = mine().filter((c) => fold(c.n).includes(q) || tight(c.n).startsWith(tight(v.q).replace(/^(c|ch|channel)?(?=[45]$)/, 'channel'))).slice(0, 12), hit = [];
    for (const [t, film, on] of f) { const n = fold(t); let i = ` ${n}`.indexOf(` ${q}`); if (i < 0 && q.includes(' ')) i = ` ${nums(t)} `.indexOf(` ${nums(v.q)} `); if (i < 0) continue; const x = on.filter((o) => ok.has(o[0]) && o[2] > mins()); if (x.length) hit.push([n === q ? 0 : i ? 2 : 1, x[0][1], t, film, x]); }
    hit.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    put(out, (ch.length ? `<section><div class="hd"><h2>Channels</h2></div><div class="box chs">${ch.map((c) => `<div class="li"><a class="ct" href="/${c.k}" tabindex="-1" aria-hidden="true">${logo(c)}</a><a href="/${c.k}"><span class="nm">${esc(c.n)}</span><span class="sb dim">${esc(onNow(c)?.[2] || '')}</span></a></div>`).join('')}</div></section>` : '') + (hit.length ? `<section><div class="hd"><h2>Programmes</h2></div><div class="box chs">${hit.slice(0, 40).map(([, , t, , x]) => { const [k, a, z] = x[0], c = byKey.get(k), more = x.length - 1; return `<div class="li"><span class="ct">${logo(c)}</span><a href="${link(k, a)}" data-a="info" data-v="${k}:${a}"><span class="nm">${esc(t)}</span><span class="sb dim">${a <= mins() && z > mins() ? 'On now' : `${esc(when(a))} at ${clock(a)}`} on ${esc(c.n)}${more > 0 ? `, and ${more} more` : ''}</span></a></div>`; }).join('')}</div></section>` : '') || `<div class="none"><p>Nothing called “${esc(v.q)}” is on Freeview in the next week.</p></div>`);
    heard(`${ch.length ? `${ch.length} ${ch.length === 1 ? 'channel' : 'channels'} and ` : ''}${hit.length} ${hit.length === 1 ? 'programme' : 'programmes'} found${hit.length > 40 ? '. The first 40 are listed' : ''}`);
  }
  // Settings is laid out as Tenner's own is, from the same parts (tenner.css): your account, a card for each kind of setting, and a preview of what you choose
  const note = () => !('Notification' in window) ? 'This browser can’t show notifications from websites' : { granted: 'On. You can turn them off in your browser’s settings', denied: 'Blocked in your browser’s settings' }[Notification.permission] || 'So a reminder can reach you while you’re doing something else';
  function settings() {
    const me = u(), th = (() => { try { return localStorage.getItem('tenner-theme') || 'dark'; } catch { return 'dark'; } })(), said = 'Notification' in window ? Notification.permission : '', n = mine().length, n2 = rem.all().length, out = `<span class="dim">`;
    put(body, '<main class="page set" data-k="settings"><div class="wall" aria-hidden="true"></div><section class="you"></section><div class="glance out"><div class="cards"><div></div><div></div></div><aside><h2>Preview</h2><div class="mini" aria-hidden="true"></div></aside></div><p class="dim foot-note from"></p><p class="dim foot-note"><a href="https://tenner.stream/">Tenner</a><a href="https://tenner.stream/contact.html">Contact</a><a href="https://tenner.stream/legal.html">Privacy and Terms</a></p></main>');
    const card = (h, x) => `<section class="box"><h2>${h}</h2>${x}</section>`, [c1, c2] = $('.cards', body).children;
    put($('.you', body), `${me ? face(me).replace('av who', 'av big') : `<span class="av big">${I.user}</span>`}<h1>${me ? esc(me.name || 'Your Account') : 'Settings'}</h1><p>${me ? 'Your channels and reminders are on every device you sign in on.' : 'Sign in to keep your channels and reminders on every device. Free.'}</p><button type="button" class="btn${me ? '' : ' pri'}" data-a="${me ? 'out' : 'in'}">${me ? 'Sign Out' : 'Sign In'}</button>`);
    put(c1, card('Appearance', `<div class="looks" role="group" aria-label="Appearance">${[['light', 'Day'], ['dark', 'Night'], ['auto', 'Auto']].map(([k, x]) => `<button type="button" data-a="look" data-v="${k}" aria-pressed="${k === th}"><span class="${k}" aria-hidden="true"><b></b><i></i><i></i><i></i></span>${x}</button>`).join('')}</div>`)
      + card('Notifications', `<button type="button" class="li" role="switch" aria-checked="${said === 'granted'}" data-a="allow"${said === 'default' ? '' : ' disabled'}><span class="cp">Reminder alerts<span class="dim nt">${note()}</span></span><span class="sw"></span></button>`));
    put(c2, card('Channels', `<div class="li"><span class="cp">Where you live<span class="dim nt">For your own BBC and ITV</span></span><select class="pop" data-i="where" aria-label="Where you live">${[['e', 'England'], ['s', 'Scotland'], ['w', 'Wales'], ['n', 'Northern Ireland']].map(([k, x]) => `<option value="${k}"${k === where() ? ' selected' : ''}>${x}</option>`).join('')}</select></div><a class="li" href="/channels"><span class="cp">My Channels<span class="dim nt">Choose what’s in your guide</span></span>${out}${ix ? n : ''}</span>${I.next}</a><a class="li" href="/reminders"><span class="cp">Reminders<span class="dim nt">Programmes you’ve asked to be told about</span></span>${out}${n2 || 'None'}</span>${I.next}</a>`));
    put($('.from', body), `Tenner TV is a beta. Listings are for Freeview${ix ? `, last updated ${Date.now() - Date.parse(ix.generatedAt) < 6e6 ? '' : `${esc(when(Date.parse(ix.generatedAt) / 6e4)).replace(/^(Today|Tonight|Tomorrow|Yesterday)/, (x) => x.toLowerCase())} `}at ${clock(Date.parse(ix.generatedAt) / 6e4)}` : ''}. Film and programme details come from TMDB, which doesn’t endorse or certify Tenner TV.`);
    if (!ix) return;
    // the preview is your own guide as it is now, and the wall is this week's films
    const k = first(), c = byKey.get(k), d = have(k), films = have('films'), again = (x, was) => { if (x !== was && v.page === 'settings') draw(); };
    load(k).then((x) => again(x, d), () => {}); load('films').then((x) => again(x, films), () => {});
    const p = d?.find(live), pic = p && arts(p)[0], soon = (d || []).filter((x) => x.a > mins()).slice(0, 4);
    if (c) put($('.mini', body), `<div class="mp">${pic ? `<img src="${esc(pic)}" alt="">` : ''}<div class="ms">${row().slice(0, 4).map((x) => `<span class="ct">${logo(x)}</span>`).join('')}</div>${p ? `<div class="mt"><b>${esc(p.t)}</b><span>On ${esc(c.n)} now</span></div>` : ''}</div>${soon.length ? `<b>Up Next</b><div class="me">${soon.map((x) => `<div><span>${clock(x.a)}</span>${esc(x.t)}</div>`).join('')}</div>` : ''}`);
    const w = $('.wall', body), l = [...new Set((films || []).map((x) => x.b).filter(Boolean))].slice(0, 20);
    if (!w.firstChild && l.length > 11) { const x = document.createElement('div'); x.innerHTML = window.tnFrame.wall(l); w.append(...x.firstChild.children); }
  }

  // ---------- a programme ----------
  let dlg = null;
  const lift = () => { const b = $('.bann'); if (b) { (dlg || app).append(b); b.showPopover?.(); } };   // a reminder stays on top, and can be pressed
  const shut = (now) => { const d = dlg; if (!d) return; dlg = null; if (now) { d.close(); return; } if (history.state?.sheet) history.back(); window.tnFrame.bye(d); setTimeout(() => d.close(), 220); };
  function open(cls, html, label) {
    shut(1); const from = document.activeElement, d = document.createElement('dialog'); d.className = `tvd ${cls}`; d.setAttribute('aria-labelledby', label); d.innerHTML = html; d.tabIndex = -1; app.append(d); dlg = d;
    d.addEventListener('cancel', (e) => { e.preventDefault(); shut(); }); d.addEventListener('close', () => { if (dlg === d) dlg = null; lift(); d.remove(); const back = from?.isConnected ? from : from?.dataset?.a ? $(`[data-a="${from.dataset.a}"][data-v="${CSS.escape(from.dataset.v || '')}"]`) : null; (back || body).focus({ preventScroll: true }); });
    let down = false; d.addEventListener('pointerdown', (e) => { down = e.target === d; }); d.addEventListener('click', (e) => { if (e.target === d && down && !d.classList.contains('fbd')) shut(); });
    d.showModal(); d.focus({ preventScroll: true }); lift(); if (!history.state?.sheet) history.pushState({ sheet: 1 }, ''); return d;   // (Back closes it, and leaves you on the page)
  }
  async function info(k, a) {
    const was = v, c = byKey.get(k); let l = null; try { l = await load(k); } catch { if (v === was) toast('That didn’t load. Check your connection and try again.'); return; }
    if (v !== was) return;   // you've moved on
    const p = l.find((x) => x.a === a); if (!p || !c) { toast('That programme isn’t in the listings any more.'); return; }
    const facts = [[p.r && p.r.toFixed(1), 'TMDB rating'], [p.c, 'Certificate'], [p.f && p.y, 'Year'], [length(p.z - p.a), 'Length']].filter((x) => x[0]);
    const d = open('', `<button type="button" class="btn sq" data-a="shut" aria-label="Close">${I.x}</button><div class="tvd-s"><div class="tvd-a"></div><div class="tvd-b"><h2 class="pf" id="pT">${esc(p.t)}</h2><div class="tvd-m">${chip(c)}<span class="wn"></span>${ep(p) ? `<span class="dim">${ep(p)}</span>` : ''}</div>${words(p) ? `<p>${esc(words(p))}</p>` : ''}<div class="tvd-f">${facts.map(([b, t]) => `<div><b class="pf">${esc(b)}</b><span>${t}</span></div>`).join('')}</div><div class="acts pa"></div><div class="also"></div>${live(p) && c.w ? `<p class="fine">Watch opens ${esc(c.w[0])}. You need a TV Licence to watch live.</p>` : ''}</div></div>`, 'pT');
    d._p = [k, p]; acts(); art(p).then((x) => { if (x) $('.tvd-a', d).style.backgroundImage = `url("${x}")`; });
    load('find').then((f) => { if (dlg !== d) return; const ok = new Set(mine().map((x) => x.k)), on = (f.find((x) => x[2].some((o) => o[0] === k && o[1] === a))?.[2] || []).filter((o) => ok.has(o[0]) && o[2] > mins() && !(o[0] === k && o[1] === a)).slice(0, 5); if (on.length) $('.also', d).innerHTML = `<h3>Also On</h3>${on.map(([x, s]) => `<a class="li" href="${link(x, s)}" data-a="info" data-v="${x}:${s}">${chip(byKey.get(x))}<span class="cp">${s <= mins() ? 'On now' : `${esc(when(s))} at ${clock(s)}`}</span></a>`).join('')}`; }, () => {});
  }
  function acts() { const d = dlg; if (!d?._p) return; const [k, p] = d._p; put($('.wn', d), live(p) ? `On now until ${clock(p.z)}` : `${esc(when(p.a))}, ${clock(p.a)} to ${clock(p.z)}`); put($('.pa', d), `${actions(k, p)}${p.a > mins() ? `<button type="button" class="btn" data-a="cal1" data-v="${k}:${p.a}">To Calendar</button>` : ''}<button type="button" class="btn" data-a="share" data-v="${k}:${p.a}">Share</button>${/^[mt]\d+$/.test(p.k || '') ? `<a class="btn" href="https://tenner.stream/?t=${p.k}">See on Tenner</a>` : ''}`); }
  const find = (s) => { const [k, a] = s.split(':'); return [k, +a, have(k)?.find((x) => x.a === +a)]; };

  // ---------- feedback ----------
  let draft = '';
  function feedback() {
    const d = open('fbd', `<form><h2 id="fbT">Send Feedback</h2><textarea class="note" id="fb" maxlength="1000" placeholder="What’s working, what isn’t, what’s missing?" aria-labelledby="fbT">${esc(draft)}</textarea><div class="acts"><p role="status"></p><button type="button" class="btn" data-a="shut">Cancel</button><button class="btn pri">Submit</button></div></form>`, 'fbT'), t = $('#fb', d), b = $('.pri', d), msg = $('.acts p', d); t.focus(); b.disabled = !draft.trim();
    t.addEventListener('input', () => { draft = t.value; b.disabled = !draft.trim(); msg.textContent = ''; });
    $('form', d).addEventListener('submit', async (e) => {
      e.preventDefault(); const text = t.value.trim(); if (!text || b.disabled) return; b.disabled = true; msg.textContent = 'Sending…';
      try { const r = await fetch(`${API}/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, page: location.pathname }), signal: AbortSignal.timeout(15000) }); if (!r.ok) throw r; draft = ''; if (dlg === d) shut(); toast('Thank you. Your feedback has been sent.'); }
      catch (x) { b.disabled = false; msg.innerHTML = x?.status === 429 ? 'That’s a lot for one day. Try again tomorrow.' : `That didn’t send. <a href="mailto:${MAIL}?subject=${encodeURIComponent('Tenner TV feedback')}&body=${encodeURIComponent(text)}">Email it instead</a>`; }
    });
  }
  let toastT = 0;
  function toast(t) { $('.toast', app)?.remove(); const e = document.createElement('div'); e.className = 'toast'; e.textContent = t; if (dlg) e.popover = 'manual'; (dlg || $('.pane')).append(e); if (dlg) e.showPopover?.(); say.textContent = t; clearTimeout(toastT); toastT = setTimeout(() => { e.classList.add('bye'); setTimeout(() => e.remove(), 250); }, 3600); }

  // ---------- reminders: on this device, and in your account if you're signed in ----------
  const REM = 'tenner-tv-rem', GONE = 'tenner-tv-gone', FIRED = 'tenner-tv-fired';
  const rem = {
    all: () => list(store.get(REM, [])).filter((r) => r?.id && r.end > Date.now()), has: (x) => rem.all().some((r) => r.id === x),
    add(k, p) { const r = { id: id(k, p.a), t: p.t, ch: byKey.get(k).n, ep: which(p) || undefined, at: p.a * 6e4, end: p.z * 6e4, add: Date.now() }, g = store.get(GONE, {}) || {}; delete g[r.id]; store.set(GONE, g); store.set(REM, [...rem.all().filter((o) => o.id !== r.id), r].sort((a, b) => a.at - b.at)); acct.soon(); },
    drop(x) { const g = store.get(GONE, {}) || {}; g[x] = Date.now(); store.set(GONE, g); store.set(REM, rem.all().filter((r) => r.id !== x)); acct.soon(); },
  };
  async function remind(s) {
    const [k, a, p] = find(s), x = id(k, a); if (rem.has(x)) { rem.drop(x); draw(); acts(); toast('Reminder removed.'); return; } if (!p) return;
    rem.add(k, p); draw(); acts(); if ('Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* not allowed here */ } }
    toast(`You’ll be told five minutes before ${p.t}, while Tenner TV is open.`);
  }
  const ics = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''), icsS = (t) => String(t || '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
  function calendar(l) {
    const ev = l.flatMap((r) => ['BEGIN:VEVENT', `UID:${r.id}@tv.tenner.stream`, `DTSTAMP:${ics(Date.now())}`, `DTSTART:${ics(r.at)}`, `DTEND:${ics(r.end)}`, `SUMMARY:${icsS(`${r.t} (${r.ch})`)}`, `LOCATION:${icsS(r.ch)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsS(r.t)}`, 'TRIGGER:-PT5M', 'END:VALARM', 'END:VEVENT']);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tenner//Tenner TV//EN', ...ev, 'END:VCALENDAR', ''].join('\r\n')], { type: 'text/calendar' })); a.download = 'Tenner TV.ics'; app.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  // a programme that's been moved takes its reminder with it: the same name on the same channel, within two hours of when it was
  const which = (p) => ep(p) || words(p).slice(0, 160);
  function moved(k, l) {
    const is = (r, p) => p.t === r.t && (!r.ep || which(p) === r.ep), off = rem.all().filter((r) => keyOf(r) === k && startOf(r) > mins() && !l.some((p) => p.a === startOf(r) && is(r, p))), to = [];
    for (const r of off) { const at = startOf(r), p = l.filter((x) => is(r, x) && x.a > mins() && Math.abs(x.a - at) <= 120 && !to.some((t) => t[1] === x) && (off.some((o) => o.id === id(k, x.a)) || !rem.has(id(k, x.a)))).sort((a, b) => Math.abs(a.a - at) - Math.abs(b.a - at))[0]; if (p) to.push([r, p]); }
    for (const [r] of to) rem.drop(r.id); for (const [, p] of to) rem.add(k, p); if (to.length) draw();
  }
  const recheck = () => { for (const k of new Set(rem.all().map(keyOf))) if (byKey.has(k)) load(k, 9).then((l) => Array.isArray(l) && moved(k, l)).catch(() => {}); };
  function check() {
    if (document.hidden && !('Notification' in window && Notification.permission === 'granted')) return;   // nobody would see it: it waits for the tab you're looking at
    const n = Date.now(), f = list(store.get(FIRED, [])), due = rem.all().filter((r) => !f.includes(r.id) && r.at - 3e5 <= n && n <= r.at + 6e5);
    if (due.length) { store.set(FIRED, [...f, ...due.map((r) => r.id)].slice(-60)); alarm(due); }
  }
  let ring = [];   // the reminders in the banner
  const line = (r) => { const m = Math.round((r.at - Date.now()) / 6e4); return `${m > 0 ? `Starts in ${m} ${m === 1 ? 'minute' : 'minutes'}` : m > -3 ? 'Starting now' : `Started at ${clock(startOf(r))}`} on ${r.ch}`; };
  function ringing() {   // what the banner says moves on, and a programme that's over leaves it
    const b = $('.bann'); if (!b) return; for (const e of b.querySelectorAll('.bn')) { const r = ring.find((x) => x.id === e.dataset.r); if (!r || r.end <= Date.now()) e.remove(); else { const t = $('.cp>span', e), w = line(r); if (t.textContent !== w) t.textContent = w; } }
    if (!$('.bn', b)) b.remove();
  }
  function alarm(due) {
    ring = [...($('.bann') ? ring : []).filter((r) => r.end > Date.now()), ...due]; $('.bann')?.remove();
    const b = document.createElement('div'); b.className = 'bann'; b.popover = 'manual'; b.setAttribute('role', 'alert'); b.innerHTML = `<div>${ring.map((r) => { const w = byKey.get(keyOf(r))?.w; return `<div class="bn" data-r="${esc(r.id)}"><span class="cp"><b>${esc(r.t)}</b><span>${esc(line(r))}</span></span>${w ? `<a class="btn pri" href="${esc(w[1])}" target="_blank" rel="noopener" aria-label="Watch ${esc(r.t)}">Watch</a>` : ''}</div>`; }).join('')}</div><button type="button" class="btn sq" data-a="hush" aria-label="Close">${I.x}</button>`; app.append(b); lift();
    for (const r of due) { const c = byKey.get(keyOf(r)), head = line(r); if ('Notification' in window && Notification.permission === 'granted') { const o = { body: head, tag: r.id, icon: '/icon-192.png', data: { url: c ? link(c.k, startOf(r)) : '/' } }; navigator.serviceWorker?.getRegistration().then((g) => { if (!g) throw 0; return g.showNotification(r.t, o); }).catch(() => { try { new Notification(r.t, o); } catch { /* the banner is enough */ } }); } }
  }

  // ---------- your account: signed in on tenner.stream, which hands this site a session of its own ----------
  const SESS = 'tenner-tv-session', USER = 'tenner-tv-user', HELD = 'tenner-tv-held'; let soon = 0, syncing = null, owed = false, changed = false;   // owed: something here hasn't reached the account; changed: it's happened since the last send
  const acct = {
    token: () => store.get(SESS, null), user: () => store.get(USER, null),
    async call(m, p, b, t = acct.token()) { const r = await fetch(API + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: b && JSON.stringify(b) }), d = await r.json().catch(() => ({})); if (r.status === 401 && t && t === acct.token()) acct.forget(); if (t && t === acct.token() && (r.ok || r.status === 423)) acct.lock(!r.ok); if (!r.ok) throw Object.assign(new Error(d.error || r.status), { status: r.status }); return d; },
    // locked in the Staff Portal: the page is covered until it's unlocked, from the moment it opens
    lock(on) { store.set(HELD, on || null); acct.cover(); },
    cover: () => window.tnFrame.held(!!acct.token() && !!store.get(HELD, null), () => acct.call('GET', '/me'), async () => { await acct.call('POST', '/auth/logout').catch(() => {}); acct.forget(); }),
    // The account's channels come first, then any stars changed here go on top of them, so two devices never undo each other. Anything changed
    // while an answer is on its way goes round again, rather than being written over by it
    sync: () => !acct.token() ? Promise.resolve() : syncing ||= (async () => {
      clearTimeout(soon);
      for (let i = 0; i < 6; i++) {
        changed = false; const t = acct.token(), got = await acct.call('PUT', '/me/data', { data: { tv: { pins: list(store.get(FAV, [])), pat: store.get(PAT, 0) || 0, rem: rem.all(), gone: store.get(GONE, {}) || {} } } }), d = got.data?.tv; if (got.user && t && acct.token() === t) store.set(USER, got.user);
        if (!d || !t || acct.token() !== t) return;
        let pins = list(d.pins); const ops = Object.entries(store.get(OPS, {}) || {}).filter(([k, on]) => !!on !== pins.some((x) => x === k || local(x) === k));   // (the ones the account doesn't have yet)
         for (const [k, on] of ops) { pins = pins.filter((x) => x !== k && local(x) !== k); if (on) pins.push(k); }
        store.set(FAV, pins); store.set(PAT, ops.length ? Math.max(Date.now(), (d.pat || 0) + 1) : d.pat || 0); store.set(OPS, ops.length ? Object.fromEntries(ops) : null);
        if (changed || ops.length) continue;
        store.set(REM, list(d.rem)); store.set(GONE, d.gone || {}); owed = false; draw(); return;
      }
    })().catch(() => {}).finally(() => { syncing = null; }),
    soon() { if (!acct.token()) return; owed = changed = true; clearTimeout(soon); soon = setTimeout(acct.sync, 1200); },
    forget() { acct.lock(false); [SESS, USER, 'tenner-tv-wl', REM, GONE, FAV, PAT, OPS].forEach((k) => store.set(k, null)); clearTimeout(soon); owed = false; draw(); },
  };
  const signIn = () => { try { sessionStorage.setItem('tenner-tv-asked', String(Date.now())); } catch { /* storage off */ } location.href = 'https://tenner.stream/account.html?to=tv'; };
  async function arrive() {   // only a session this tab asked for: a link from someone else can't sign you in as them
    const m = location.hash.match(/^#signin=([\w-]{20,80})$/); if (!m) return acct.sync(); let asked = 0; try { asked = Date.now() - (+sessionStorage.getItem('tenner-tv-asked') || 0) < 9e5; sessionStorage.removeItem('tenner-tv-asked'); } catch { /* storage off */ }
    history.replaceState(null, '', location.pathname + location.search); if (!asked) return acct.sync();
    // what's been starred here joins the channels already in the account
    try { const { user } = await acct.call('GET', '/me', undefined, m[1]); store.set(OPS, Object.fromEntries(list(store.get(FAV, [])).map((k) => [k, 1]))); store.set(PAT, 0); store.set(SESS, m[1]); store.set(USER, user); await acct.sync(); draw(); toast('You’re signed in. Welcome to Tenner TV!'); } catch { toast('That sign-in didn’t work. Please try again.'); }
  }

  // ---------- drawing, and what the buttons do ----------
  const TITLE = { films: 'Films', sport: 'Sport', children: 'Children', channels: 'My Channels', reminders: 'Reminders', search: 'Search', settings: 'Settings' };
  function draw() {
    shown = location.pathname + location.search; frame(); const t = `${v.page ? TITLE[v.page] : byKey.get(v.key)?.n || 'Guide'} | Tenner TV`; if (document.title !== t) document.title = t;
    if (!ix && v.page !== 'settings') { put(body, `<main class="page">${failed ? lost : wait}</main>`); return; }
    if (!v.page) { store.set('tenner-tv-last', v.key); guide(); } else ({ films: cards, sport: cards, children: cards, channels, reminders, search, settings })[v.page]();
  }
  const DO = {
    in: signIn, fb: feedback, shut: () => shut(), rem: remind, info: (s) => { const [k, a] = find(s); info(k, a); }, share: async (s) => { const [k, a, p] = find(s), url = location.origin + link(k, a); if (navigator.share) { try { await navigator.share({ title: p?.t, url }); } catch { /* changed their mind */ } return; } try { await navigator.clipboard.writeText(url); toast('Link copied.'); } catch { toast(url); } },
    pick: (s) => { const [k, a, p] = find(s); if (!wide()) return info(k, a); if (p) { history.replaceState(null, '', live(p) ? link(k) : link(k, a)); v = read(); draw(); } },
    slide: (n) => { const s = $('.strip'); s.scrollBy({ left: n * s.clientWidth * .7, behavior: calm() ? 'auto' : 'smooth' }); }, hush: () => $('.bann')?.remove(),
    star: (k) => { const on = !stars().includes(k); store.set(FAV, [...list(store.get(FAV, [])).filter((x) => local(x) !== k), ...(on ? [k] : [])]); if (acct.token()) store.set(OPS, { ...(store.get(OPS, {}) || {}), [k]: on ? 1 : 0 }); acct.soon(); draw(); }, drop: (x) => { const at = [...document.querySelectorAll('.rems [data-a=drop]')].findIndex((b) => b.dataset.v === x); rem.drop(x); draw(); const l = document.querySelectorAll('.rems [data-a=drop]'); (l[Math.min(at, l.length - 1)] || body).focus({ preventScroll: true }); }, cal: () => calendar(rem.all()), cal1: (s) => { const [k, a, p] = find(s); if (p) calendar([{ id: id(k, a), t: p.t, ch: byKey.get(k).n, at: p.a * 6e4, end: p.z * 6e4 }]); },
    day: (d) => go(`/${v.page}?day=${d}`, { replace: true }), look: (t) => { try { localStorage.setItem('tenner-theme', t); } catch { /* storage off */ } window.tnTheme(t); draw(); }, allow: async () => { try { await Notification.requestPermission(); } catch { /* not allowed here */ } draw(); },
    out: async () => { if (owed) await Promise.race([Promise.resolve(syncing).then(acct.sync), new Promise((r) => setTimeout(r, 4000))]); const t = acct.call('POST', '/auth/logout').catch(() => {}); await Promise.race([t, new Promise((r) => setTimeout(r, 2500))]); acct.forget(); toast('Thanks for stopping by. You’ve been signed out safely.'); }, again: () => start(),
  };
  app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'), mod = e.metaKey || e.ctrlKey || e.shiftKey || e.button; if (b && !(b.href && mod)) { e.preventDefault(); DO[b.dataset.a]?.(b.dataset.v); return; }
    const a = e.target.closest('a[href]'); if (!a || mod || a.target || a.download || a.origin !== location.origin || a.getAttribute('href')[0] === '#') return; e.preventDefault(); shut(1); go(a.getAttribute('href'), { replace: !v.page && a.matches('.strip a') });
  });
  app.addEventListener('change', (e) => { const i = e.target.dataset.i; if (i === 'day') jump(e.target.value); if (i === 'where') { store.set('tenner-tv-where', e.target.value); draw(); } });
  let qT = 0; app.addEventListener('input', (e) => { if (!/^q2?$/.test(e.target.id)) return; const q = e.target.value; clearTimeout(qT); qT = setTimeout(() => { if (!q.trim() && v.page !== 'search') return; go(`/search${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`, { replace: v.page === 'search' }); }, 160); });
  addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey || dlg || e.target.matches?.('input,textarea,select')) return; if (e.key === '/') { e.preventDefault(); innerWidth > 1100 ? $('#q').focus() : go('/search'); } if (v.page || !ix) return; if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); } });
  { let x = 0, y = 0, on = false; body.addEventListener('touchstart', (e) => { on = !v.page && e.touches.length === 1 && !!e.target.closest('.g-tx,.g-art,.gd') && !e.target.closest('.g-sch'); x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true }); body.addEventListener('touchend', (e) => { const t = e.changedTouches[0], dx = t.clientX - x; if (on && Math.abs(dx) > 56 && Math.abs(dx) > 2 * Math.abs(t.clientY - y)) step(dx < 0 ? 1 : -1); on = false; }, { passive: true }); }
  body.addEventListener('scroll', () => { if (!v.page && !wide() && body.scrollTop < 200) spy(); top.classList.toggle('fr', body.scrollTop > (v.page ? 8 : 200)); }, { passive: true });
  document.addEventListener('load', (e) => { if (e.target.matches?.('.cd>img')) e.target.dataset.ok = ''; }, true);
  document.addEventListener('error', (e) => { const i = e.target; if (!i.matches?.('.cd>img')) return; const [n, ...r] = (i.dataset.next || '').split(' '); if (n) { i.dataset.next = r.join(' '); i.src = n; } else i.remove(); }, true);
  let w0 = wide(); addEventListener('resize', () => { if (ix && wide() !== w0) { w0 = wide(); draw(); } arrows(); });
  addEventListener('storage', (e) => { if (e.key?.startsWith('tenner-tv') && !/-(last|fired|ops|pat)$/.test(e.key) && ix) draw(); if (e.key === HELD || e.key === SESS) acct.cover(); });
  let asked = Date.now();   // a page left open asks every five minutes, as tenner.stream does
  function tick() {   // the bars and minutes move on; when a programme ends, the page moves to the next
    check(); ringing(); if ((owed || Date.now() - asked > 3e5) && !syncing && navigator.onLine) { asked = Date.now(); acct.sync(); } if (document.hidden) return; if (navigator.onLine && document.querySelector('.body [data-a="again"]')) { start(); return; } const n = mins(); for (const i of document.querySelectorAll('[data-a0]')) i.style.transform = `scaleX(${done({ a: +i.dataset.a0, z: +i.dataset.z0 }).toFixed(4)})`; for (const s of document.querySelectorAll('[data-left]')) s.textContent = left({ z: +s.dataset.left });
    if ([...document.querySelectorAll('[data-z0]')].some((i) => +i.dataset.z0 <= n) || (tick.at && tick.at <= n) || dayOf(n) !== tick.d || (/^(channels|search|reminders)$/.test(v.page) && tick.m !== n)) { tick.m = n; tick.d = dayOf(n); tick.at = 0; draw(); acts(); } if (ix && Date.now() - ixAt > 6e5) index(1).then(() => { recheck(); draw(); }, () => { ixAt = Date.now() - 48e4; });
  }
  acct.cover(); tick.d = dayOf(mins()); setInterval(tick, 15000); document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); acct.sync(); } });
  async function start() {
    failed = false; v = read(); draw(); if (!start.on) { start.on = 1; arrive(); } try { await index(); } catch { failed = true; draw(); return; }
    v = read(); draw(); check(); recheck(); if (v.at) { load(v.key).then(() => { if (!wide()) info(v.key, v.at); }, () => {}); }
  }
  start(); if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
