// Notifications: the bell at the top right of every page, the panel that glides out from it, and the banner that drops in when one arrives while
// you're here. Two parts. News about Tenner, for everybody: data/news.json, written by hand. And yours, once you're signed in: worked out by the
// accounts service (worker/src/bell.js). This only shows them, in one list. tenner-told is how far through the news you've read and cleared.
// tenner-bell keeps the last answer, so the panel opens at once and still opens with no connection: { list, looks, top }
(() => {
  const st = window.tnStore, F = window.tnFrame, { esc, I } = F, A = st.account, KEY = 'tenner-bell', app = document.querySelector('.app'), root = document.documentElement, main = !('page' in document.body.dataset);
  if (!('popover' in HTMLElement.prototype)) return;   // (a browser too old for it goes without, as it does with the services list)
  const NEWS = 'tenner-news', TOLD = 'tenner-told', beta = /^beta\./.test(location.hostname), told = (n) => Math.max(+st.obj(TOLD)[n] || 0, A.user() ? st.prefs.get()[n] : 0);
  const tell = (n, t) => { if (t <= told(n)) return; st.put(TOLD, JSON.stringify({ ...st.obj(TOLD), [n]: t })); if (A.user() && !A.locked()) st.prefs.set(n, t); };   // (kept with your settings too, so it's read on every device)
  const heard = () => { const l = st.obj(NEWS).items, gone = told('ungone'), upTo = Math.max(told('told'), Date.now() - 30 * 864e5); return (Array.isArray(l) ? l : []).filter((x) => x?.title && (!x.only || (x.only === 'beta' && beta))).map((x) => ({ ...x, id: `n-${x.id}`, kind: 'news', k: '', at: Date.parse(x.at) })).filter((x) => x.at > gone && x.at <= Date.now() && x.at > Date.now() - 120 * 864e5).map((x) => ({ ...x, read: x.at <= upTo })); };
  const has = () => { const d = st.obj(KEY); if (!Array.isArray(d.list)) return null; d.list = d.list.filter((x) => x && typeof x === 'object'); return d; }, on = () => !!A.user() && !A.locked() && !!has(), kids = () => st.get('tenner-lock') === '1',
    shown = () => [...(on() ? has().list : []), ...heard()].filter((x) => !kids() || !x.k).sort((a, b) => b.at - a.at), news = () => shown().filter((x) => !x.read).length;   // (Family Mode: a title might be an 18, so none are said)
  const calm = () => F.still(), DAY = 864e5, day0 = (t) => new Date(t).setHours(0, 0, 0, 0);

  // ---------- the bell. Each page's header has one for a phone (frame.js); computers have this one, over whatever the page puts there ----------
  const wide = document.createElement('div'); wide.className = 'bell-d'; wide.innerHTML = F.bell('Notifications'); app.querySelector('.pane').prepend(wide);
  const label = (n) => (n ? `Notifications, ${n} new` : 'Notifications');
  let drawn = '';
  function badge() {
    const mob = app.querySelector('.mob'); if (mob && !mob.querySelector('[data-bell]')) { const b = document.createElement('div'); b.innerHTML = F.bell('Notifications'); mob.insertBefore(b.firstChild, mob.querySelector('[href^=account]')); drawn = ''; }
    const n = news(); if (`${n}` === drawn) return; drawn = `${n}`;
    root.style.setProperty('--bells', n ? `"${n > 9 ? '9+' : n}"` : 'none');
    app.querySelectorAll('[data-bell]').forEach((b) => b.setAttribute('aria-label', label(n)));
  }
  app.classList.add('belled'); F.bells = () => label(news());   // what the phone's bell says when a page draws its header again

  // ---------- the panel ----------
  const box = document.createElement('div'); box.className = 'bells'; box.setAttribute('popover', 'auto'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'bellH'); box.tabIndex = -1; app.append(box);
  const say = document.createElement('p'); say.className = 'sr'; say.setAttribute('role', 'status'); app.append(say);   // there before it has anything to say, or screen readers miss it
  let face = 'list', from = null, note = '';
  const ago = (t) => Math.round((day0(Date.now()) - day0(t)) / DAY), when = (t) => { const d = new Date(t), gap = ago(t); return gap <= 0 ? d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-GB', gap < 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' }); };
  const btn = (x, act, w, pri) => `<button type="button" class="btn${pri ? ' pri' : ''}" data-do="${act}" data-id="${x.id}" aria-label="${w}: ${esc(x.title)}">${w}</button>`;
  // news can be laid out as it likes: `hero` (a picture across the top, with `logo`, a title's artwork, over it), `text` (paragraphs, with links written
  // [like this](contact.html)) and up to three `buttons` ({ text, to, main }). `to` can be a page here, #top10, ?t=t123 or https://…; pictures are ours or TMDB's
  const goes = (to, id) => { const n = ` data-id="${esc(id)}"`, t = String(to || ''); return /^(#[\w/-]*|\?t=[mt]\d+)$/.test(t) ? `href="./${t}" data-a="go" data-v="${t}"${n}` : /^[a-z]+\.html$/.test(t) ? `href="./${t}"${n}` : /^https:\/\/[^\s"'<>]+$/.test(t) ? `href="${esc(t)}" target="_blank" rel="noopener"${n}` : ''; };
  const pic = (u) => (/^(https:\/\/image\.tmdb\.org\/t\/p\/[\w./-]+|[\w-]+\.(webp|png|jpg))$/.test(u || '') ? esc(u) : '');
  const words = (t, id) => String(t).split(/(\[[^\]]+\]\([^)\s]+\))/).map((s) => { const m = s.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/), a = m && goes(m[2], id); return a ? `<a ${a}>${esc(m[1])}</a>` : esc(m ? m[1] : s); }).join('');
  const story = (x) => {
    const to = goes(x.to, x.id), hero = pic(x.hero), logo = hero && pic(x.logo), name = esc(x.title), text = [].concat(x.text || x.line || '').slice(0, 6), bs = (Array.isArray(x.buttons) ? x.buttons : []).slice(0, 3).map((b) => { const a = goes(b?.to, x.id); return a && b.text ? `<a class="btn${b.main ? ' pri' : ''}" ${a}>${esc(b.text)}</a>` : ''; }).join('');
    return `<li class="${hero ? 'big ' : ''}${x.read ? '' : 'un'}" data-n="${esc(x.id)}">${hero ? `<div class="bl-p" aria-hidden="true"><img src="${hero}" alt="" decoding="async">${logo ? `<img class="lg" src="${logo}" alt="">` : ''}</div>` : `<span class="pc tn" aria-hidden="true"><img src="${pic(x.pic) || 'icon-96.png'}" alt=""></span>`}
<div><b>${to ? `<a ${to}>${name}</a>` : name}${x.read ? '' : '<span class="sr">, new</span>'}</b>${text.map((t) => `<p>${words(t, x.id)}</p>`).join('')}${bs ? `<div class="acts">${bs}</div>` : ''}</div><time datetime="${new Date(x.at).toISOString()}">${when(x.at)}</time></li>`;
  };
  const row = (x) => {
    if (x.kind === 'news') return story(x);
    const to = /^[mt]\d+$/.test(x.k || '') ? `?t=${x.k}` : '', name = esc(x.title), shield = /^(signin|done)$/.test(x.kind);
    const acts = x.kind === 'signin' ? btn(x, 'me', 'It Was Me') + btn(x, 'notme', 'It Wasn’t') : x.kind === 'done' ? '<a class="btn" href="account.html">My Account</a>' : x.kind === 'soon' ? (x.ask ? btn(x, 'want', 'Remind Me', 1) : '') + btn(x, 'no', 'Not This One') : '';
    return `<li class="${x.read ? '' : 'un'}" data-n="${x.id}">${shield ? `<span class="pc" aria-hidden="true">${I.shield}</span>` : `<span class="pc" aria-hidden="true">${x.poster ? `<img src="${esc(x.poster)}" alt="" loading="lazy" decoding="async">` : I.bell}</span>`}
<div><b>${to ? `<a href="./${to}" data-a="go" data-v="${to}" data-id="${x.id}">${name}</a>` : name}${x.read ? '' : '<span class="sr">, new</span>'}</b><p>${esc(x.line)}</p>${acts ? `<div class="acts">${acts}</div>` : ''}</div><time datetime="${new Date(x.at).toISOString()}">${when(x.at)}</time></li>`;
  };
  const list = () => {
    const l = shown(), n = news(), parts = [['Today', (x) => ago(x.at) <= 0], ['This Week', (x) => ago(x.at) > 0 && ago(x.at) < 7], ['Earlier', (x) => ago(x.at) > 6]];
    return `<div class="bl-h"><h2 id="bellH">Notifications</h2>${n || l.some((x) => x.kind !== 'signin') ? `<button type="button" class="btn" data-do="${n ? 'read' : 'clear'}">${n ? 'Mark All Read' : 'Clear All'}</button>` : ''}${on() ? `<button type="button" class="btn sq" data-do="set" aria-label="What we’ll tell you about" title="What We’ll Tell You About">${I.gear}</button>` : ''}</div><p class="bl-s">${esc(note)}</p>${
      l.length ? parts.map(([h, f]) => { const p = l.filter(f); return p.length ? `<h3>${h}</h3><ul>${p.map(row).join('')}</ul>` : ''; }).join('') : on() && kids() ? `<div class="bl-0">${I.family}<b>Family Mode is on</b><p>Titles stay tucked away until you turn it off.</p></div>` : `<div class="bl-0">${I.bell}<b>All quiet</b><p>${on() ? 'Save, watch or love a few things. When a new season’s on its way, or something lands on one of your services, you’ll hear about it here.' : 'When there’s news about Tenner, you’ll find it here.'}</p></div>`}${A.user() ? '' : '<div class="bl-in"><p>Sign in, and you’ll also hear when a new season’s on its way, or something you like lands on one of your services.</p><a class="btn pri" href="account.html?in">Sign In</a></div>'}`;
  };
  const WHAT = [['nlist', 'Your Watchlist', 'What’s arrived, what’s leaving, and new seasons'], ['nseen', 'Shows You’ve Watched or Loved', 'When the next season has a date'], ['nlook', 'Titles You Keep Looking At', 'Looked more than once? We’ll keep an eye on it'], ['nours', 'Now on Yours', 'When something you like joins a service you have']];
  const choices = () => {
    const p = st.prefs.get(), n = has()?.looks || 0;
    return `<div class="bl-h"><button type="button" class="btn sq" data-do="back" aria-label="Back to notifications" title="Back">${I.prev}</button><h2 id="bellH">What We’ll Tell You About</h2></div><p class="bl-s">${esc(note)}</p>${WHAT.map(([k, h, t]) => `<button type="button" class="li" role="switch" aria-checked="${p[k]}" data-do="pref" data-id="${k}"><span class="cp">${h}<span class="dim nt">${t}</span></span><span class="sw"></span></button>`).join('')}
<div class="li"><span class="cp">What You’ve Looked At<span class="dim nt">${n ? `${n} title${n === 1 ? '' : 's'}, kept` : 'Nothing kept yet. It’s kept'} with your account and seen only by you</span></span>${n ? '<button type="button" class="btn" data-do="forget">Clear</button>' : ''}</div><p class="dim bl-f">Sign-in alerts and news about Tenner always arrive.</p>`;
  };
  function draw() {
    const at = box.scrollTop, f = document.activeElement, was = box.contains(f) && f !== box ? [f.dataset.do, f.dataset.id] : null; box.innerHTML = face === 'set' ? choices() : list(); box.scrollTop = at; if (say.textContent !== note) say.textContent = note;
    if (was) ([...box.querySelectorAll('[data-do],[data-id]')].find((x) => x.dataset.do === was[0] && x.dataset.id === was[1]) || box).focus({ preventScroll: true });
  }
  function place() { const r = from?.getBoundingClientRect(); if (!r?.width) return; box.style.setProperty('--by', `${Math.round(r.bottom + 8)}px`); box.style.setProperty('--bx', `${Math.round(innerWidth - r.right)}px`); }
  function open(b) { from = b; face = 'list'; note = ''; draw(); place(); drop(); box.showPopover(); box.scrollTop = 0; box.focus({ preventScroll: true }); load(); }
  // (pressing the bell while it's open: the browser has already put the panel away by the time the click's heard)
  let shutAt = 0; box.addEventListener('toggle', (e) => { app.querySelectorAll('[data-bell]').forEach((b) => b.setAttribute('aria-expanded', e.newState === 'open')); if (e.newState === 'closed') shutAt = performance.now(); });
  app.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-bell]'); if (b) b.dataset.was = box.matches(':popover-open') ? '1' : ''; }, true);
  app.addEventListener('click', (e) => { const b = e.target.closest('[data-bell]'); if (!b) return; const was = b.dataset.was === '1'; b.dataset.was = ''; if (was || box.matches(':popover-open') || performance.now() - shutAt < 60) { if (box.matches(':popover-open')) box.hidePopover(); return; } open(b); });
  document.addEventListener('pointerdown', (e) => { if (box.matches(':popover-open') && !box.contains(e.target) && !e.target.closest('[data-bell]')) box.hidePopover(); }, true);   // (iPhones before iOS 18.3 leave it open)
  app.addEventListener('focusin', (e) => { if (box.matches(':popover-open') && !box.contains(e.target) && !e.target.closest('[data-bell]')) box.hidePopover(); });   // (Tab past its last button)
  let across = innerWidth; addEventListener('resize', () => { if (innerWidth !== across && box.matches(':popover-open')) { from = [...app.querySelectorAll('[data-bell]')].find((b) => b.offsetWidth) || from; place(); } across = innerWidth; });

  // ---------- the service ----------
  const keep = (d) => { const now = JSON.stringify(d), same = now === st.get(KEY); st.put(KEY, now); badge(); if (!same && box.matches(':popover-open')) draw(); };
  const change = (f) => { const d = has(); if (d) { d.list = f(d.list); keep(d); } };
  let asked = 0, busy = null, turn = 0, going = 0;
  function load() {
    const t = A.token(); if (!t || A.locked()) return Promise.resolve(); if (busy) return busy; asked = Date.now(); const mine = turn;
    return busy = A.call('GET', '/me/bell').then((d) => {
      if (A.token() !== t) { again = !!A.token(); return; } if (!Array.isArray(d.list)) return; d.list = d.list.filter((x) => Number.isInteger(x?.id)); if (mine !== turn || going) { again = true; return; }   // (something was marked or answered meanwhile: what's come back doesn't know)
      const was = has(), top = Math.max(0, was?.top || 0, ...d.list.map((x) => x.at)), fresh = was ? d.list.filter((x) => x.at > was.top && !x.read) : [], off = note.startsWith('No connection'); if (off) note = ''; keep({ list: d.list, looks: d.looks || 0, top }); if (off && box.matches(':popover-open')) draw(); if (fresh.length) arrive(fresh);
    }).catch((e) => { if (A.token() !== t) { again = !!A.token(); return; } if (e.status === 404) { if (has()) { st.put(KEY, null); badge(); } } else if (box.matches(':popover-open') && !e.status) { note = note || 'No connection, so this may be out of date.'; draw(); } }).finally(() => { busy = null; if (again && !going) { again = false; load(); } });
  }
  let again = false;
  const sent = (c) => { turn++; going++; return c.finally(() => { going--; turn++; if (again && !going && !busy) { again = false; load(); } }); }, send = (body) => sent(A.call('POST', '/me/bell', body)), failed = (e, was) => { note = e.status && e.status !== 404 ? `${e.message}.` : e.status ? 'That one has already gone.' : 'No connection, so that wasn’t saved. Try again.'; const said = note; if (was && has()) keep({ ...has(), list: was.list, looks: was.looks }); return load().then(() => { note = said; draw(); }); };
  const newest = () => Math.max(0, ...heard().map((x) => x.at));
  const caught = () => { badge(); if (box.matches(':popover-open')) draw(); };
  const read = (id) => { if (/^n-/.test(id)) { tell('told', heard().find((x) => x.id === id)?.at || 0); caught(); return; } id = +id; if (!has()?.list.some((x) => x.id === id && !x.read)) return; change((l) => l.map((x) => (x.id === id ? { ...x, read: true } : x))); send({ read: [id] }).catch(() => {}); };
  const ACTS = {
    read() { tell('told', newest()); caught(); if (!on()) return; const l = has().list.filter((x) => !kids() || !x.k), ids = new Set(l.map((x) => x.id)); change((x) => x.map((y) => (ids.has(y.id) ? { ...y, read: true } : y))); return send(kids() ? { read: [...ids] } : { read: true }); },
    clear() { tell('ungone', newest()); caught(); if (!on()) return; const ids = new Set(shown().filter((x) => !/^(signin|news)$/.test(x.kind)).map((x) => x.id)); change((x) => x.filter((y) => !ids.has(y.id))); return ids.size ? send({ gone: [...ids] }).then(() => load()) : null; },   // (a sign-in nobody's answered for stays)
    set() { face = 'set'; note = ''; box.scrollTop = 0; draw(); box.focus({ preventScroll: true }); }, back() { face = 'list'; note = ''; box.scrollTop = 0; draw(); box.focus({ preventScroll: true }); },
    pref(k) { st.prefs.set(k, !st.prefs.get()[k]); const b = box.querySelector(`[data-do=pref][data-id="${k}"]`); if (b) b.setAttribute('aria-checked', String(!!st.prefs.get()[k])); else draw(); },   // (only the switch, so it slides)
    forget() { const d = has(); if (d) keep({ ...d, looks: 0 }); return sent(A.call('DELETE', '/me/looks')); },
    want(id) { change((l) => l.map((x) => (x.id === id ? { ...x, ask: false, read: true } : x))); note = 'Done. You’ll hear from us on the day.'; draw(); return send({ id, act: 'want' }); },
    no(id) { const k = has()?.list.find((x) => x.id === id)?.k; change((l) => l.filter((x) => x.k !== k)); note = 'Fair enough. We won’t mention it again.'; draw(); return send({ id, act: 'no' }); },
    me(id) { change((l) => l.filter((x) => x.id !== id)); note = 'Good. Just checking.'; draw(); return send({ id, act: 'me' }); },
    notme(id) { return send({ id, act: 'notme' }).then((d) => change((l) => l.map((x) => (x.id === id ? { ...x, kind: 'done', read: true, line: d.line } : x)))); },
  };
  box.addEventListener('click', async (e) => {
    const a = e.target.closest('a[data-id]'); if (a) { read(a.dataset.id); if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !a.target) box.hidePopover(); return; }
    const b = e.target.closest('[data-do]'); if (!b) return; const id = b.dataset.id;
    if (b.dataset.do === 'notme') { note = 'One moment…'; draw(); box.querySelectorAll(`.acts [data-id="${id}"]`).forEach((x) => { x.disabled = true; }); }
    const was = has(); try { await ACTS[b.dataset.do](b.dataset.do === 'pref' ? id : +id); if (b.dataset.do === 'notme') { note = ''; draw(); } } catch (x) { if (A.token()) await failed(x, was); }
  });

  // ---------- one arriving while you're here ----------
  let falling = 0; function drop() { clearTimeout(falling); const d = app.querySelector('.fall'); if (!d) return; d.classList.add('bye'); setTimeout(() => d.remove(), calm() ? 0 : 260); }
  function arrive(l) {
    l = l.filter((x) => !kids() || !x.k); if (!l.length || document.hidden || box.matches(':popover-open') || document.querySelector('dialog[open]')) return; app.querySelector('.fall')?.remove(); clearTimeout(falling);
    const x = l[0], d = document.createElement('div'); d.className = 'fall'; say.textContent = `${x.title}. ${x.line}`;
    d.innerHTML = `<button type="button">${/^(signin|done)$/.test(x.kind) ? `<span class="pc">${I.shield}</span>` : `<span class="pc">${x.poster ? `<img src="${esc(x.poster)}" alt="">` : I.bell}</span>`}<span><b>${esc(x.title)}</b><span class="ln">${esc(x.line)}</span>${l.length > 1 ? `<span class="dim">And ${l.length - 1} more</span>` : ''}</span></button>`;
    app.append(d); const go = () => { falling = setTimeout(drop, 7000); }; go(); for (const e of ['pointerenter', 'focusin']) d.addEventListener(e, () => clearTimeout(falling)); for (const e of ['pointerleave', 'focusout']) d.addEventListener(e, () => { clearTimeout(falling); go(); });
    d.addEventListener('click', () => { const b = [...app.querySelectorAll('[data-bell]')].find((y) => y.offsetWidth); if (b) open(b); else drop(); });
  }

  // ---------- titles you look at (more than once, and it's one to keep an eye on) ----------
  const looked = new Set();
  addEventListener('tn:look', (e) => {
    const k = e.detail; if (!on() || !st.prefs.get().nlook || looked.has(k)) return; looked.add(k); setTimeout(() => looked.delete(k), 18e5);   // (once in half an hour, as the service counts them)
    A.call('POST', '/me/looks', { k }).catch(() => looked.delete(k));
  });

  let toldAt = 0; const hear = () => { if (Date.now() - toldAt < 6e5) return; toldAt = Date.now(); fetch('data/news.json').then((r) => (r.ok ? r.json() : null)).then((d) => { if (!Array.isArray(d?.items)) return; st.put(NEWS, JSON.stringify({ items: d.items.slice(0, 20) })); caught(); }).catch(() => { toldAt = 0; }); };
  const look = () => { if (document.hidden) return; hear(); if (Date.now() - asked > 6e4) load(); };
  addEventListener('tn:account', () => { caught(); if (!on()) { drop(); face = 'list'; } if (A.token() && !has()) load(); }); addEventListener('tn:locked', () => { face = 'list'; caught(); drop(); }); app.addEventListener('click', (e) => { if (e.target.closest('.fam,.fam-m,[data-a=lock]')) { setTimeout(badge); drop(); } }); addEventListener('tn:prefs', () => { badge(); if (face === 'set' && box.matches(':popover-open')) draw(); });
  addEventListener('storage', (e) => { if ([KEY, NEWS, TOLD, 'tenner-lock'].includes(e.key)) { badge(); if (box.matches(':popover-open')) draw(); } }); document.addEventListener('visibilitychange', look); addEventListener('online', load); setInterval(look, 3e5);
  if (main) addEventListener('popstate', () => { if (box.matches(':popover-open')) box.hidePopover(); });
  badge(); setTimeout(() => { hear(); load(); }, 1500);
})();
