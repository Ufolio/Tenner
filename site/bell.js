// Notifications: the bell at the top right of every page, the panel that glides out from it, and the banner that drops in when one arrives while
// you're here. Two parts. News about Tenner, for everybody: data/news.json, written by hand. And yours, once you're signed in: worked out by the
// accounts service (worker/src/bell.js). This only shows them, in one list. tenner-told is how far through the news you've read and cleared.
// tenner-bell keeps the last answer, so the panel opens at once and still opens with no connection: { list, looks, top }
(() => {
  const st = window.tnStore, F = window.tnFrame, { esc, I } = F, A = st.account, KEY = 'tenner-bell', app = document.querySelector('.app');
  if (!('popover' in HTMLElement.prototype)) return;   // (a browser too old for it goes without, as it does with the services list)
  const NEWS = 'tenner-news', TOLD = 'tenner-told', beta = /^beta\./.test(location.hostname), told = (n) => Math.max(+st.obj(TOLD)[n] || 0, A.user() ? st.prefs.get()[n] : 0);
  const tell = (n, t) => { if (t <= told(n)) return; st.put(TOLD, JSON.stringify({ ...st.obj(TOLD), [n]: t })); if (A.user() && !A.locked()) st.prefs.set(n, t); };   // (kept with your settings too, so it's read on every device)
  const heard = () => { const l = st.obj(NEWS).items, gone = told('ungone'), upTo = Math.max(told('told'), Date.now() - 30 * 864e5); return (Array.isArray(l) ? l : []).filter((x) => x?.title && (!x.only || (x.only === 'beta' && beta))).map((x) => ({ ...x, id: `n-${x.id}`, kind: 'news', k: '', at: Date.parse(x.at) })).filter((x) => x.at > gone && x.at <= Date.now() && x.at > Date.now() - 120 * 864e5).filter((x) => ![].concat(st.obj(TOLD).off || []).includes(x.id)).map((x) => ({ ...x, read: x.at <= upTo || [].concat(st.obj(TOLD).seen || []).includes(x.id) })); };
  const mark = (n, id) => { const o = st.obj(TOLD), l = Array.isArray(o[n]) ? o[n] : []; if (l.includes(id)) return; const all = [...l, id], c = all.filter((x) => /^c-/.test(x)).slice(-40); st.put(TOLD, JSON.stringify({ ...o, [n]: all.filter((x) => !/^c-/.test(x) || c.includes(x)).slice(-160) })); };
  const has = () => { const d = st.obj(KEY); if (!Array.isArray(d.list)) return null; d.list = d.list.filter((x) => x && typeof x === 'object'); return d; }, on = () => !!A.user() && !A.locked() && !!has(), kids = () => st.get('tenner-lock') === '1',
    shown = () => [...(on() ? has().list : []), ...lag(), ...heard()].filter((x) => !kids() || !x.k).sort((a, b) => b.at - a.at), news = () => shown().filter((x) => !x.read).length;   // (Family Mode: a title might be an 18, so none are said)
  // Catch Up's: a show you've fallen behind with, worked out by tenner.js on this device
  const lag = () => { const l = A.user() && !A.locked() ? st.obj('tenner-behind').list : []; return (Array.isArray(l) ? l : []).filter((x) => /^c-/.test(x?.id) && x.at > st.prefs.get().laggone && ![].concat(st.obj(TOLD).off || []).includes(x.id)).map((x) => ({ ...x, kind: 'catch', read: x.at <= st.prefs.get().lagtold || [].concat(st.obj(TOLD).seen || []).includes(x.id) })); };
  const settle = (n) => { const t = Math.max(0, ...lag().map((x) => x.at)); if (t > st.prefs.get()[n]) st.prefs.set(n, t); };   // (kept with your settings, so the other devices know)
  const calm = () => F.still(), DAY = 864e5, day0 = (t) => new Date(t).setHours(0, 0, 0, 0);

  // ---------- the bell. Each page's header has one for a phone (frame.js); computers have this one, over whatever the page puts there ----------
  const wide = document.createElement('div'); wide.className = 'bell-d'; wide.innerHTML = F.bell('Notifications'); app.querySelector('.pane').prepend(wide);
  const label = (n) => (n ? `Notifications, ${n} new` : 'Notifications');
  let drawn = '';
  function badge() {
    const mob = app.querySelector('.mob'); if (mob && !mob.querySelector('[data-bell]')) { const b = document.createElement('div'); b.innerHTML = F.bell('Notifications'); mob.insertBefore(b.firstChild, mob.querySelector('[data-me],[href^=account]')); drawn = ''; }
    const n = news(); if (`${n}` === drawn) return; drawn = `${n}`;
    app.querySelectorAll('.top,.bell-d').forEach((e) => e.style.setProperty('--bells', n ? `"${n > 9 ? '9+' : n}"` : 'none'));   // (only where it's read: on the whole page, every part of it is restyled)
    app.querySelectorAll('[data-bell]').forEach((b) => b.setAttribute('aria-label', label(n)));
  }
  app.classList.add('belled'); F.bells = () => label(news());   // what the phone's bell says when a page draws its header again

  // ---------- the panel ----------
  const box = document.createElement('div'); box.className = 'bells'; box.setAttribute('popover', 'auto'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Notifications'); box.tabIndex = -1; app.append(box);
  const say = document.createElement('p'); say.className = 'sr'; say.setAttribute('role', 'status'); app.append(say);   // there before it has anything to say, or screen readers miss it
  let face = 'list', from = null, note = '', only = false, one = '', opts = '';   // only: just the unread; one: the notice that's open; opts: the one whose ••• has been pressed
  const ago = (t) => Math.round((day0(Date.now()) - day0(t)) / DAY), when = (t) => { const d = new Date(t), gap = ago(t); return gap <= 0 ? d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-GB', gap < 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' }); };
  const btn = (x, act, w, pri) => `<button type="button" class="btn${pri ? ' pri' : ''}" data-do="${act}" data-id="${esc(x.id)}" aria-label="${w}: ${esc(x.title)}">${w}</button>`;
  // news can be laid out as it likes: `hero` (a picture across the top, with `logo`, a title's artwork, over it), `text` (paragraphs, with links written
  // [like this](contact.html)) and up to three `buttons` ({ text, to, main }). `to` can be a page here, #top10, ?t=t123 or https://…; pictures are ours or TMDB's
  const goes = (to, id) => { const n = ` data-id="${esc(id)}"`, t = String(to || ''); return /^(#[\w/-]*|\?t=[mt]\d+)$/.test(t) ? `href="./${t}" data-a="go" data-v="${t}"${n}` : /^[a-z]+\.html$/.test(t) ? `href="./${t}"${n}` : /^https:\/\/[^\s"'<>]+$/.test(t) ? `href="${esc(t)}" target="_blank" rel="noopener"${n}` : ''; };
  const pic = (u) => (/^(https:\/\/image\.tmdb\.org\/t\/p\/[\w./-]+|[\w-]+\.(webp|png|jpg))$/.test(u || '') ? esc(u) : '');
  const words = (t, id) => String(t).split(/(\[[^\]]+\]\([^)\s]+\))/).map((s) => { const m = s.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/), a = m && goes(m[2], id); return a ? `<a ${a}>${esc(m[1])}</a>` : esc(m ? m[1] : s); }).join('');
  // a long one shows its start and a More button, which opens the rest where it is. The start's the first paragraph, or as many whole sentences of it as fit
  const opened = new Set(), parted = (l) => {
    if (l.join('').length < 200) return [l, []]; if (l[0].length < 220) return [l.slice(0, 1), l.slice(1)];
    let a = ''; for (const s of l[0].match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?]+|$)\s*/g) || [l[0]]) { if (a && a.length + s.length > 180) break; a += s; } const b = l[0].slice(a.length).trim(); return [[a.trim()], [b, ...l.slice(1)].filter(Boolean)];
  };
  // a title's own wide picture, for the top of a notice about it: asked for once, when it's opened ('' if there isn't one)
  const wides = new Map(), wideOf = (k) => { if (!wides.has(k)) { wides.set(k, null); fetch(`${st.API}/title/${k}`).then((r) => (r.ok ? r.json() : null)).then((d) => pic((d?.info?.backdrop || '').replace('/w1280/', '/w780/')), () => '').then((u) => { wides.set(k, u); if (face === 'one' && find(one)?.k === k) draw(); }); } return wides.get(k); };
  const find = (id) => shown().find((x) => String(x.id) === String(id)), title = (x) => (/^[mt]\d+$/.test(x.k || '') ? x.k : ''), safe = (x) => /^(signin|done)$/.test(x.kind);
  // every notice has one picture, the size and shape of an app's icon: a title's artwork with its service's own icon at the corner (Tenner's, when it says none),
  // Tenner's icon for news, and a tile in the logo's colours for the account's
  const ON = [['netflix', 'Netflix'], ['prime', 'Prime Video'], ['disney', 'Disney+'], ['hbomax', 'HBO Max'], ['paramount', 'Paramount+'], ['appletv', 'Apple TV'], ['now', 'on NOW'], ['discovery', 'Discovery+']];
  const mark0 = (x) => { const k = ON.find(([, n]) => String(x.line).includes(n))?.[0]; return k ? `svc/${k}.webp` : /\bfree\b/.test(x.line) ? 'svc/free.svg' : 'icon-96.png'; };
  const face0 = (x) => `<span class="pc${safe(x) ? ' hue4' : x.kind === 'news' ? '' : x.poster ? ' ti' : ' hue3'}" aria-hidden="true">${safe(x) ? I.shield : x.kind === 'news' ? `<img src="${pic(x.pic) || 'icon-96.png'}" alt="">` : x.poster ? `<img src="${esc(x.poster)}" alt="" loading="lazy" decoding="async"><i><img src="${mark0(x)}" alt=""></i>` : I.bell}</span>`;
  const answers = (x) => (x.kind === 'signin' ? btn(x, 'me', 'It Was Me') + btn(x, 'notme', 'It Wasn’t') : x.kind === 'soon' ? (x.ask ? btn(x, 'want', 'Remind Me', 1) : '') + btn(x, 'no', 'Not This One') : '');
  // in the list: a picture, two lines, when it came, and ••• for what can be done without opening it
  const row = (x) => {
    const id = esc(x.id), name = esc(x.title), on = opts === String(x.id);
    return `<li class="${x.read ? '' : 'un'}" data-n="${id}"><button type="button" class="bl-t" data-do="show" data-id="${id}">${face0(x)}<span><span class="bl-u"><b>${name}${x.read ? '' : '<span class="sr">, new</span>'}</b><time datetime="${new Date(x.at).toISOString()}">${when(x.at)}</time></span><span class="ln">${esc(x.line)}</span></span></button><button type="button" class="btn sq bl-d" data-do="opts" data-id="${id}" aria-expanded="${on}" aria-label="Options: ${name}">${I.more}</button>
<div class="bl-m${on ? ' open' : ''}"${on ? '' : ' inert'}><div><div class="acts">${x.read ? '' : btn(x, 'seen', 'Mark as Read')}${answers(x) || btn(x, 'drop', 'Remove')}</div></div></div></li>`;
  };
  // opened, in the same panel: a picture across the top, all of what it says (with More, if that's a lot) and its buttons
  const whole = (x) => {
    const id = esc(x.id), k = title(x), wide = x.kind === 'news' ? pic(x.hero) : k ? wideOf(k) : '', logo = wide && pic(x.logo), [short, rest] = parted([].concat(x.text || x.line || '').map(String).slice(0, 12)), p = (l) => l.map((t) => `<p>${x.kind === 'news' ? words(t, x.id) : esc(t)}</p>`).join(''), more = opened.has(String(x.id));
    const go = x.kind === 'news' ? (Array.isArray(x.buttons) ? x.buttons : []).slice(0, 3).map((b) => { const a = goes(b?.to, x.id); return a && b.text ? `<a class="btn${b.main ? ' pri' : ''}" ${a}>${esc(b.text)}</a>` : ''; }).join('') : x.to ? `<a class="btn pri" ${goes(x.to, x.id)}>${esc(x.go)}</a>` : k ? `<a class="btn${x.ask ? '' : ' pri'}" ${goes(`?t=${k}`, x.id)}>View Title</a>` : x.kind === 'done' ? '<a class="btn" href="account.html">My Account</a>' : '';
    const way = [-1, 1].map(beside), at = trail.filter(find), go2 = at.length > 1 ? `<span class="bl-n">${at.indexOf(String(x.id)) + 1} of ${at.length}</span>${way.map((w, i) => `<button type="button" class="btn sq" data-do="step" data-id="${i ? 1 : -1}"${w ? '' : ' disabled'} aria-label="${i ? 'Next' : 'Previous'} notification" title="${i ? 'Next' : 'Previous'}">${i ? I.next : I.prev}</button>`).join('')}` : '';
    return `<div class="bl-h"><button type="button" class="btn sq" data-do="back" aria-label="Back to all notifications" title="Back">${I.prev}</button><h2 class="sr">Notification</h2><span class="bl-e"></span>${go2}</div><p class="bl-s">${esc(note)}</p><article class="bl-w${wide === '' ? ' bare' : ''}">${wide === '' ? face0(x) : `<div class="bl-p" aria-hidden="true">${x.poster && k ? `<img class="bl-q" src="${esc(x.poster)}" alt="">` : ''}${wide ? `<img class="bl-i" src="${wide}" alt="" decoding="async">` : ''}${logo ? `<img class="lg" src="${logo}" alt="">` : ''}</div>`}
<div><h3>${esc(x.title)}</h3><time datetime="${new Date(x.at).toISOString()}">${ago(x.at) <= 0 ? 'Today, ' : ''}${when(x.at)}</time>${p(short)}${rest.length ? `<div class="bl-m${more ? ' open' : ''}" id="bellMore${id}"${more ? '' : ' inert'}><div>${p(rest)}</div></div><button type="button" class="link bl-b" data-do="more" data-id="${id}" aria-expanded="${more}" aria-controls="bellMore${id}">${more ? 'Less' : 'More'}</button>` : ''}<div class="acts">${x.kind === 'soon' && x.ask ? answers(x) + go : go + answers(x)}</div></div></article>`;
  };
  const list = () => {
    const all = shown(), l = only ? all.filter((x) => !x.read) : all, n = news(), parts = [['Today', (x) => ago(x.at) <= 0], ['This Week', (x) => ago(x.at) > 0 && ago(x.at) < 7], ['Earlier', (x) => ago(x.at) > 6]];
    return `<div class="bl-h"><h2>Notifications</h2>${n || all.some((x) => x.kind !== 'signin') ? `<button type="button" class="btn" data-do="${n ? 'read' : 'clear'}">${n ? 'Mark All Read' : 'Clear All'}</button>` : ''}${on() ? `<button type="button" class="btn sq" data-do="set" aria-label="What we’ll tell you about" title="Notification Settings">${I.gear}</button>` : ''}</div>${all.length ? `<div class="bl-o" role="group" aria-label="Which to show">${[['', 'All'], ['1', 'Unread']].map(([v, w]) => `<button type="button" data-do="only" data-id="${v}" aria-pressed="${only === !!v}">${w}</button>`).join('')}</div>` : ''}<p class="bl-s">${esc(note)}</p>${
      l.length ? parts.map(([h, f]) => { const p = l.filter(f); return p.length ? `<h3 data-n="h ${h}">${h}</h3><ul data-n="u ${h}">${p.map(row).join('')}</ul>` : ''; }).join('') : all.length ? `<div class="bl-0">${I.tick}<b>All Caught Up</b><p>Nothing new since you last looked.</p></div>` : on() && kids() ? `<div class="bl-0">${I.family}<b>Family Mode Is On</b><p>Titles stay tucked away until you turn it off.</p></div>` : `<div class="bl-0">${I.bell}<b>All Quiet</b><p>${on() ? 'Save, watch or love a few things. When a new season’s on its way, or something lands on one of your services, you’ll hear about it here. Tenner looks every morning.' : 'When there’s news about Tenner, you’ll find it here.'}</p></div>`}${A.user() ? '' : '<div class="bl-in"><p>Sign in, and you’ll also hear when a new season’s on its way, or something you like lands on one of your services.</p><a class="btn pri" href="account.html?in">Sign In</a></div>'}`;
  };
  const WHAT = [[F.ico('watchlist', 0, 18), 'nlist', 'Your Watchlist', 'Arrivals, last chances, price drops and new seasons'], [I.heart, 'nseen', 'Shows You’ve Watched or Loved', 'When the next season has a date'], [I.eye, 'nlook', 'Titles You Keep Looking At', 'Looked twice? We’ll keep an eye on it'], [I.tv, 'nours', 'Now on Yours', 'Something you like, on a service you have']];
  const choices = () => {
    const p = st.prefs.get(), n = has()?.looks || 0;
    return `<div class="bl-h"><button type="button" class="btn sq" data-do="back" aria-label="Back to notifications" title="Back">${I.prev}</button><h2>Notification Settings</h2></div><p class="bl-s">${esc(note)}</p><div class="box bl-x">${WHAT.map(([i, k, h, t], n) => `<button type="button" class="li" role="switch" aria-checked="${p[k]}" data-do="pref" data-id="${k}"><span class="bl-y hue${4 - n}">${i}</span><span class="cp">${h}<span class="dim nt">${t}</span></span><span class="sw"></span></button>`).join('')}${p.weekly ? `<div class="li"><span class="bl-y hue2">${F.ico('new', 0, 18)}</span><span class="cp">Weekly Reminder<span class="dim nt">On ${p.weekly.split(',').length === 1 ? 'one service' : `${p.weekly.split(',').length} services`}. Set on each one’s New page</span></span><button type="button" class="btn" data-do="noweek">Stop</button></div>` : ''}</div>
<div class="box bl-x"><div class="li"><span class="bl-y hue4">${I.shield}</span><span class="cp">What You’ve Looked At<span class="dim nt">${n ? `${n} title${n === 1 ? '' : 's'}, kept` : 'Nothing kept yet. It’s kept'} with your account and seen only by you</span></span>${n ? '<button type="button" class="btn" data-do="forget">Clear</button>' : ''}</div></div><p class="dim bl-f">Sign-in alerts and news about Tenner always arrive.</p>`;
  };
  // Each face is a pane of its own (.bl-v), which scrolls by itself. What's on show is changed in place (meld), never drawn again from nothing: that's what
  // keeps a glide going when an answer comes back halfway through it, and lets the rows, the dots and the switches flow from one state to the next
  const EASE = 'cubic-bezier(.32,.72,0,1)', html = (f) => (f === 'set' ? choices() : f === 'one' ? whole(find(one)) : list());
  // its heading stays put, and what's under it scrolls. On phones it's a sheet from the bottom, as Settings is (the owner's), always one height
  const SHUT = `<button type="button" class="btn sq bl-q0" data-do="shut" aria-label="Close" title="Close">${I.x}</button>`, flat = matchMedia('(max-width:760px)');
  const paneOf = (f) => { const v = document.createElement('div'), c = document.createElement('div'); v.className = 'bl-v'; c.className = 'bl-c'; v.innerHTML = html(f); v.firstElementChild.insertAdjacentHTML('beforeend', SHUT); c.append(...[...v.childNodes].filter((x) => !x.matches?.('.bl-h,.bl-o,.bl-s'))); v.append(c); return v; };
  const listOf = (v) => v.lastElementChild.matches('.bl-c') ? v.lastElementChild : v.querySelector('.bl-c');
  function meld(a, b) {
    if (a.isEqualNode(b)) return; if (a.nodeType !== 1) { a.nodeValue = b.nodeValue; return; }
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name); for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    const keyed = (p) => { const n = {}; return new Map([...p.childNodes].map((x) => { const k = x.dataset?.n || `${x.nodeName} ${x.classList?.[0] || ''} ${x.dataset?.do || ''}`, i = n[k] = (n[k] || 0) + 1; return [`${k} ${i}`, x]; })); };
    const was = keyed(a), now = keyed(b); for (const [k, x] of was) if (!now.has(k)) x.remove();
    let at = a.firstChild; for (const [k, x] of now) { const o = was.get(k); if (!o) a.insertBefore(x, at); else { meld(o, x); if (o === at) at = at.nextSibling; else a.insertBefore(o, at); } }
  }
  let pane = box.appendChild(document.createElement('div')), leaving = null, grown = null, slid = null; pane.className = 'bl-v';
  const moving = () => slid?.playState === 'running', up = () => box.matches(':popover-open'), xOf = (v) => new DOMMatrix(getComputedStyle(v).transform).m41;
  // the panel's height follows what's in it, from wherever it has got to
  function grow(was, ms = 480) { grown?.cancel(); grown = null; box.style.height = ''; const to = box.offsetHeight; if (!calm() && up() && Math.abs(to - was) > 1) grown = box.animate([{ height: `${was}px` }, { height: `${to}px` }], { duration: ms, easing: EASE }); }
  function draw() {
    if (drag?.on) return; if (opts && !find(opts)) opts = ''; if (face === 'one' && !find(one)) { if (up()) { const held = box.contains(document.activeElement); turnTo('list', -1); if (held) box.focus({ preventScroll: true }); return; } face = 'list'; }
    if (say.textContent !== note) say.textContent = note; const next = paneOf(face); if (next.innerHTML === pane.innerHTML) return;
    const still = calm() || !up() || moving(), was = box.offsetHeight, inner = listOf(pane), top = inner?.getBoundingClientRect().top || 0, inIt = pane.contains(document.activeElement), parts = () => [...pane.querySelectorAll('li,h3,.bl-in,.bl-0')], old = still ? [] : parts().map((e) => [e, e.getBoundingClientRect()]);
    meld(pane, next); if (inIt && !pane.contains(document.activeElement)) box.focus({ preventScroll: true }); if (still) { if (up() && !calm()) grow(was); return; }
    const o = { duration: 480, easing: EASE }, before = new Map(old), by = inner?.scrollTop || 0;
    for (const e of parts()) { const r = before.get(e); if (r) { const d = r.top - e.getBoundingClientRect().top; if (Math.abs(d) > 1) e.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], o); } else if (face === 'list') e.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], o); }
    for (const [e, r] of old) if (!e.isConnected && face === 'list' && r.height) {   // one that's gone fades where it was, while the rest close up over it
      const g = document.createElement('div'); g.className = 'bl-g'; g.inert = true; g.style.cssText = `top:${r.top - top + by}px;height:${r.height}px`; g.append(e); (inner || pane).append(g); g.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }], { duration: 240, easing: 'ease-out', fill: 'forwards' }).finished.then(() => g.remove(), () => g.remove());
    }
    grow(was);
  }
  // to another pane: the two glide past together, side by side, and the panel's height goes with them. dir: 1 on, -1 back; ready: one a finger has already pulled in
  function turnTo(f, dir, ready, ms = 520) {
    const was = box.offsetHeight, old = pane, x = up() ? xOf(old) : 0, w = box.offsetWidth; if (face === 'list') listAt = listOf(old)?.scrollTop || 0; leaving?.remove(); slid?.cancel(); face = f; named();
    pane = ready || paneOf(f); old.inert = true; old.classList.add('off'); pane.classList.remove('off'); pane.inert = false; if (!ready) box.append(pane); old.style.transform = pane.style.transform = ''; leaving = old; if (f === 'list') listOf(pane).scrollTop = listAt;
    const mine = leaving, gone = () => { mine.remove(); if (leaving === mine) leaving = null; };
    if (calm() || !up()) { gone(); box.style.height = ''; return; }
    const o = { duration: ms, easing: EASE }; grow(was, ms); slid = pane.animate([{ transform: `translateX(${x + dir * w}px)` }, { transform: 'none' }], o); old.animate([{ transform: `translateX(${x}px)` }, { transform: `translateX(${-dir * w}px)` }], { ...o, fill: 'forwards' }).finished.then(gone, gone);
  }
  const named = () => box.setAttribute('aria-label', face === 'one' ? find(one)?.title || 'Notification' : face === 'set' ? 'Notification Settings' : 'Notifications');
  let listAt = 0, trail = [];   // where the list had got to; and the order to go through them in, as it was when the first was opened
  const beside = (d) => { const i = trail.indexOf(String(one)); for (let j = i + d; i >= 0 && trail[j]; j += d) if (find(trail[j])) return trail[j]; return ''; };
  const step = (d) => { const id = beside(d); if (!id) return; one = id; note = ''; turnTo('one', d); const b = pane.querySelector(`[data-do=step][data-id="${d}"]`); (b.disabled ? pane.querySelector('[data-do=step]:not(:disabled)') || box : b).focus({ preventScroll: true }); read(id); const x = find(id), n = trail.filter(find); setTimeout(() => { if (x && one === id) say.textContent = `${x.title}. ${n.indexOf(id) + 1} of ${n.length}`; }, 60); };   // (once read() has drawn, which empties it)
  // a finger moves them too: across to the next or the one before, and back to the list from the first
  let drag = null;
  box.addEventListener('pointerdown', (e) => { const b = e.target.closest('.bl-t'), x = b && find(b.dataset.id); if (x && title(x)) wideOf(title(x)); if (drag?.on) return; drag = face === 'one' && e.pointerType === 'touch' && e.isPrimary ? { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, at: e.timeStamp, v: 0, d: 0 } : null; });
  const pull = () => {
    const g = drag; if (!g?.on) return; g.raf = 0; const w = box.offsetWidth, d = g.dx < 0 ? 1 : -1;
    if (d !== g.d) { g.pane?.remove(); g.d = d; g.to = beside(d); g.pane = null; if (g.to || d < 0) { const now = one; if (g.to) one = g.to; g.pane = paneOf(g.to ? 'one' : 'list'); one = now; g.pane.classList.add('off'); g.pane.inert = true; box.append(g.pane); const c = listOf(g.pane); if (!g.to) c.scrollTop = listAt; g.high = flat.matches ? g.h : Math.min(g.pane.offsetHeight - c.offsetHeight + c.scrollHeight, g.max); } }
    const x = g.pane ? g.dx : g.dx * .22, k = Math.min(1, Math.abs(x) / w); pane.style.transform = `translateX(${x}px)`; if (g.pane) { g.pane.style.transform = `translateX(${x + d * w}px)`; box.style.height = `${g.h + (g.high - g.h) * k}px`; }
  };
  box.addEventListener('pointermove', (e) => {
    const g = drag; if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.on) { if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { drag = null; return; } if (Math.abs(dx) < 10) return; g.on = true; pane.getAnimations().forEach((a) => a !== slid && a.finish()); box.querySelectorAll('.bl-v.off').forEach((v) => v !== leaving && v.remove()); if (moving()) { slid.finish(); leaving?.remove(); leaving = null; } g.x += Math.sign(dx) * 10; grown?.cancel(); g.h = box.offsetHeight; g.max = parseFloat(getComputedStyle(box).maxHeight) || innerHeight; try { box.setPointerCapture(g.id); } catch { /* already lifted */ } }
    const t = Math.max(1, e.timeStamp - g.at); g.v = g.v * .4 + (e.clientX - g.last) / t * .6; g.last = e.clientX; g.at = e.timeStamp; g.dx = e.clientX - g.x; g.raf ||= requestAnimationFrame(pull);
  });
  const lift = (e) => {
    const g = drag; if (!g || e.pointerId !== g.id) return; drag = null; if (!g.on) return; cancelAnimationFrame(g.raf); drag = g; pull(); drag = null; const w = box.offsetWidth, v = e.timeStamp - g.at > 90 ? 0 : g.v, on = e.type === 'pointerup' && g.pane && (Math.abs(g.dx) > w * .4 || (Math.abs(v) > .3 && Math.sign(v) === -g.d)) && !(Math.abs(v) > .3 && Math.sign(v) === g.d);
    if (on) { const ms = Math.max(260, Math.min(480, (w - Math.abs(g.dx)) / Math.max(.8, Math.abs(v)) * 1.6)); note = ''; if (g.to) one = g.to; turnTo(g.to ? 'one' : 'list', g.d, g.pane, ms); box.focus({ preventScroll: true }); if (g.to) read(one); draw(); return; }
    const o = { duration: calm() ? 0 : 420, easing: EASE }, x = xOf(pane), was = box.offsetHeight, p = g.pane; pane.style.transform = ''; pane.animate([{ transform: `translateX(${x}px)` }, { transform: 'none' }], o); grow(was, 420); if (p) p.animate([{ transform: `translateX(${x + g.d * w}px)` }, { transform: `translateX(${g.d * w}px)` }], { ...o, fill: 'forwards' }).finished.then(() => p.remove(), () => p.remove()); draw();
  };
  box.addEventListener('pointerup', lift); box.addEventListener('pointercancel', lift); box.addEventListener('keydown', (e) => { if (face === 'one' && /^Arrow(Left|Right)$/.test(e.key) && !e.altKey && !e.metaKey && !e.ctrlKey) { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); } });
  box.addEventListener('load', (e) => { if (e.target.closest('.bl-p') && !calm()) e.target.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' }); }, true);   // a picture that turns up late comes up gently
  F.sheet(box, '.bl-h');
  function place() { const r = from?.getBoundingClientRect(); if (!r?.width) return; box.style.setProperty('--by', `${Math.round(r.bottom + 8)}px`); const edge = innerWidth <= 760 ? 8 : innerWidth - (app.querySelector('.me-d')?.lastElementChild || from).getBoundingClientRect().right; box.style.setProperty('--bx', `${Math.round(edge)}px`); box.style.setProperty('--bo', `${Math.round(innerWidth - r.right - edge + r.width / 2)}px`); }
  function open(b, id) { from = b; opts = ''; only = false; face = 'list'; note = ''; if (id && find(id)) { face = 'one'; one = String(id); } named(); trail = shown().map((x) => String(x.id)); leaving?.remove(); leaving = null; grown?.cancel(); slid?.cancel(); grown = slid = null; listAt = 0; pane.replaceWith(pane = paneOf(face)); place(); drop(); box.showPopover(); F.flow(pane.querySelectorAll('.bl-h,.bl-o,h3,.bells li,.bl-0,.bl-in,.bl-w')); box.focus({ preventScroll: true }); if (face === 'one') read(one); load(); }
  // (pressing the bell while it's open: the browser has already put the panel away by the time the click's heard)
  let shutAt = 0; box.addEventListener('toggle', (e) => { app.querySelectorAll('[data-bell]').forEach((b) => b.setAttribute('aria-expanded', e.newState === 'open')); if (e.newState === 'closed') { shutAt = performance.now(); if (drag?.on) { drag.pane?.remove(); pane.style.transform = box.style.height = ''; } drag = null; } });
  app.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-bell]'); if (b) b.dataset.was = box.matches(':popover-open') ? '1' : ''; }, true);
  app.addEventListener('click', (e) => { const b = e.target.closest('[data-bell]'); if (!b) return; const was = b.dataset.was === '1'; b.dataset.was = ''; if (was || box.matches(':popover-open') || performance.now() - shutAt < 60) { if (box.matches(':popover-open')) box.hidePopover(); return; } open(b); });
  document.addEventListener('pointerdown', (e) => { if (box.matches(':popover-open') && !box.contains(e.target) && !e.target.closest('[data-bell]')) box.hidePopover(); }, true);   // (iPhones before iOS 18.3 leave it open)
  app.addEventListener('focusin', (e) => { if (box.matches(':popover-open') && !box.contains(e.target) && !e.target.closest('[data-bell]')) box.hidePopover(); });   // (Tab past its last button)
  let across = innerWidth; addEventListener('resize', () => { if (innerWidth !== across && box.matches(':popover-open')) { from = [...app.querySelectorAll('[data-bell]')].find((b) => b.offsetWidth) || from; place(); } across = innerWidth; });

  // ---------- the service ----------
  const keep = (d) => { const now = JSON.stringify(d), bare = (x) => x && JSON.stringify({ ...x, at: 0 }), same = bare(d) === bare(has()); st.put(KEY, now); badge(); if (!same && box.matches(':popover-open')) draw(); };
  const change = (f) => { const d = has(); if (d) { d.list = f(d.list); keep(d); } };
  let asked = has()?.at || 0, busy = null, turn = 0, going = 0;
  function load() {
    const t = A.token(); if (!t || A.locked()) return Promise.resolve(); if (busy) return busy; asked = Date.now(); const mine = turn;
    return busy = A.call('GET', '/me/bell').then((d) => {
      if (A.token() !== t) { again = !!A.token(); return; } if (!Array.isArray(d.list)) return; d.list = d.list.filter((x) => Number.isInteger(x?.id)); if (mine !== turn || going) { again = true; return; }   // (something was marked or answered meanwhile: what's come back doesn't know)
      const was = has(), top = Math.max(0, was?.top || 0, ...d.list.map((x) => x.at)), fresh = was ? d.list.filter((x) => x.at > was.top && !x.read) : [], off = note.startsWith('No connection'); if (off) note = ''; keep({ list: d.list, looks: d.looks ?? was?.looks ?? 0, top, at: Date.now() }); if (off && box.matches(':popover-open')) draw(); if (fresh.length) arrive(fresh);
    }).catch((e) => { if (A.token() !== t) { again = !!A.token(); return; } if (e.status === 404) { if (has()) { st.put(KEY, null); badge(); } } else if (box.matches(':popover-open') && !e.status) { note = note || 'No connection, so this may be out of date.'; draw(); } }).finally(() => { busy = null; if (again && !going) { again = false; load(); } });
  }
  let again = false;
  const sent = (c) => { turn++; going++; return c.finally(() => { going--; turn++; if (again && !going && !busy) { again = false; load(); } }); }, send = (body) => sent(A.call('POST', '/me/bell', body)), failed = (e, was) => { note = e.status && e.status !== 404 ? `${e.message}.` : e.status ? 'That one has already gone.' : 'No connection, so that wasn’t saved. Try again.'; const said = note; if (was && has()) keep({ ...has(), list: was.list, looks: was.looks }); return load().then(() => { note = said; draw(); }); };
  const newest = () => Math.max(0, ...heard().map((x) => x.at));
  const caught = () => { badge(); if (box.matches(':popover-open')) draw(); };
  const read = (id) => { if (/^c-/.test(id)) { mark('seen', id); if (lag().every((x) => x.read)) settle('lagtold'); caught(); return; } if (/^n-/.test(id)) { mark('seen', id); if (heard().every((x) => x.read)) tell('told', newest()); caught(); return; } id = +id; if (!has()?.list.some((x) => x.id === id && !x.read)) return; change((l) => l.map((x) => (x.id === id ? { ...x, read: true } : x))); send({ read: [id] }).catch(() => {}); };
  let readAt = -1e4;   // Clear All comes up where Mark All Read was: a double click mustn't do both
  const ACTS = {
    shut() { box.hidePopover(); },
    read() { readAt = performance.now(); tell('told', newest()); if (!kids()) { lag().forEach((x) => mark('seen', x.id)); settle('lagtold'); } caught(); if (!on()) return; const l = has().list.filter((x) => !kids() || !x.k), ids = new Set(l.map((x) => x.id)); change((x) => x.map((y) => (ids.has(y.id) ? { ...y, read: true } : y))); return send(kids() ? { read: [...ids] } : { read: true, to: has().top }); },
    clear() { if (performance.now() - readAt < 1500) return; tell('ungone', newest()); if (!kids()) { settle('laggone'); lag().forEach((x) => mark('off', x.id)); } caught(); if (!on()) return; const ids = new Set(shown().filter((x) => !/^(signin|news|catch)$/.test(x.kind)).map((x) => x.id)); change((x) => x.filter((y) => !ids.has(y.id))); return ids.size ? send({ gone: [...ids], ...(kids() ? {} : { to: has().top }) }).then(() => load()) : null; },   // (a sign-in nobody's answered for stays)
    set() { note = ''; turnTo('set', 1); box.focus({ preventScroll: true }); if (A.token()) A.call('GET', '/me/looks').then((d) => { const h = has(); if (h && Number.isInteger(d.looks)) keep({ ...h, looks: d.looks }); }, () => {}); }, back() { note = ''; const was = face === 'one' && one; turnTo('list', -1); ([...pane.querySelectorAll('.bl-t')].find((x) => x.dataset.id === was) || box).focus({ preventScroll: true }); },
    show(id) { note = ''; one = id; opts = ''; trail = shown().filter((x) => !only || !x.read).map((x) => String(x.id)); turnTo('one', 1); box.focus({ preventScroll: true }); read(id); }, step(id) { step(+id); }, seen(id) { opts = ''; read(id); draw(); },
    only(v) { only = !!v; opts = ''; note = ''; draw(); },
    opts(id) { opts = opts === id ? '' : id; box.querySelectorAll('.bl-d').forEach((b) => { const on = b.dataset.id === opts, m = b.nextElementSibling; b.setAttribute('aria-expanded', on); m.classList.toggle('open', on); m.inert = !on; if (on) setTimeout(() => { if (m.isConnected) m.parentNode.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); }, 200); }); },
    drop(id) { opts = ''; if (/^[nc]-/.test(id)) { mark('off', id); caught(); return null; } change((l) => l.filter((x) => x.id !== +id)); return send({ gone: [+id] }); },
    more(id, b) {   // (only this one's changed, not the panel drawn again, so it opens smoothly)
      const on = !opened.has(id), m = b.previousElementSibling; opened[on ? 'add' : 'delete'](id); m.classList.toggle('open', on); m.inert = !on; b.setAttribute('aria-expanded', on); b.textContent = on ? 'Less' : 'More';
    },
    pref(k) { st.prefs.set(k, !st.prefs.get()[k]); const b = box.querySelector(`[data-do=pref][data-id="${k}"]`); if (b) b.setAttribute('aria-checked', String(!!st.prefs.get()[k])); else draw(); },   // (only the switch, so it slides)
    noweek() { st.prefs.set('weekly', ''); const l = st.obj('tenner-behind').list, left = (Array.isArray(l) ? l : []).filter((x) => !/^c-new-/.test(x?.id)); st.put('tenner-behind', left.length ? JSON.stringify({ list: left }) : null); badge(); draw(); },
    forget() { const d = has(); if (d) keep({ ...d, looks: 0 }); return sent(A.call('DELETE', '/me/looks')); },
    want(id) { change((l) => l.map((x) => (x.id === id ? { ...x, ask: false, read: true } : x))); note = 'Done. You’ll hear from us on the day.'; draw(); return send({ id, act: 'want' }); },
    no(id) { const k = has()?.list.find((x) => x.id === id)?.k; note = 'Fair enough. We won’t mention it here again.'; change((l) => l.filter((x) => x.k !== k)); draw(); return send({ id, act: 'no' }); },
    me(id) { note = 'Good. Just checking.'; change((l) => l.filter((x) => x.id !== id)); draw(); return send({ id, act: 'me' }); },
    notme(id) { return send({ id, act: 'notme' }).then((d) => change((l) => l.map((x) => (x.id === id ? { ...x, kind: 'done', read: true, line: d.line } : x)))); },
  };
  box.addEventListener('click', async (e) => {
    const a = e.target.closest('a[data-id]'); if (a) { read(a.dataset.id); if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !a.target) box.hidePopover(); return; }
    const b = e.target.closest('[data-do]'); if (!b) return; const id = b.dataset.id; note = '';
    if (b.dataset.do === 'notme') { note = 'One moment…'; draw(); box.querySelectorAll(`.acts [data-id="${id}"]`).forEach((x) => { x.disabled = true; }); box.focus({ preventScroll: true }); }
    const was = has(); try { await ACTS[b.dataset.do](/^(pref|more|show|step|seen|only|opts|drop)$/.test(b.dataset.do) ? id : +id, b); if (b.dataset.do === 'notme') { note = ''; draw(); } } catch (x) { if (A.token()) await failed(x, was); }
  });

  // ---------- one arriving while you're here ----------
  let falling = 0; function drop() { clearTimeout(falling); const d = app.querySelector('.fall'); if (!d) return; d.classList.add('bye'); setTimeout(() => d.remove(), calm() ? 0 : 260); }
  function arrive(l) {
    l = l.filter((x) => !kids() || !x.k); if (!l.length || document.hidden || window.tnSettle?.on() || app.querySelector(':is(.bells,.me-p):popover-open') || document.querySelector('dialog[open]')) return; app.querySelector('.fall')?.remove(); clearTimeout(falling);
    const x = l[0], d = document.createElement('div'); d.className = 'fall'; say.textContent = `${x.title}. ${x.line}`;
    d.innerHTML = `<button type="button">${face0(x)}<span><b>${esc(x.title)}</b><span class="ln">${esc(x.line)}</span>${l.length > 1 ? `<span class="dim">And ${l.length - 1} more</span>` : ''}</span></button>`;
    app.append(d); const go = () => { falling = setTimeout(drop, 7000); }; go(); for (const e of ['pointerenter', 'focusin']) d.addEventListener(e, () => clearTimeout(falling)); for (const e of ['pointerleave', 'focusout']) d.addEventListener(e, () => { clearTimeout(falling); go(); });
    let y0 = null, off = false;   // swiped up: put away
    d.addEventListener('pointerdown', (e) => { y0 = e.pointerType === 'mouse' ? null : e.clientY; off = false; });
    d.addEventListener('pointermove', (e) => { if (y0 === null) return; const y = Math.min(0, e.clientY - y0); if (y < -8) off = true; d.style.transform = `translateY(${y}px)`; });
    for (const n of ['pointerup', 'pointercancel']) d.addEventListener(n, (e) => { if (y0 === null) return; const y = e.clientY - y0; y0 = null; if (y < -24) drop(); else d.style.transform = ''; });
    d.addEventListener('click', () => { if (off) return; const b = [...app.querySelectorAll('[data-bell]')].find((y) => y.offsetWidth); if (b) open(b, x.id); else drop(); });
  }

  // ---------- titles you look at (more than once, and it's one to keep an eye on) ----------
  const looked = new Set();
  addEventListener('tn:look', (e) => {
    const k = e.detail; if (!on() || !st.prefs.get().nlook || looked.has(k)) return; looked.add(k); setTimeout(() => looked.delete(k), 18e5);   // (once in half an hour, as the service counts them)
    A.call('POST', '/me/looks', { k }).catch(() => looked.delete(k));
  });

  let toldAt = 0; const hear = () => { if (Date.now() - toldAt < 6e5) return; toldAt = Date.now(); fetch('data/news.json').then((r) => (r.ok ? r.json() : null)).then((d) => { if (!Array.isArray(d?.items)) return; st.put(NEWS, JSON.stringify({ items: d.items.slice(0, 20) })); caught(); }).catch(() => { toldAt = 0; }); };
  const look = () => { if (document.hidden) return; hear(); if (Math.abs(Date.now() - asked) > 3e5) load(); };   // (yours are made once a day, and each asking counts towards Cloudflare's daily allowance)
  addEventListener('tn:behind', caught);
  addEventListener('tn:account', () => { caught(); if (!on()) { drop(); face = 'list'; } if (A.token() && !has()) load(); }); addEventListener('tn:locked', () => { face = 'list'; caught(); drop(); }); app.addEventListener('click', (e) => { if (e.target.closest('.fam,.fam-m,[data-a=lock]')) { setTimeout(badge); drop(); } }); addEventListener('tn:prefs', () => { badge(); if (face === 'set' && box.matches(':popover-open')) draw(); });
  addEventListener('storage', (e) => { if ([KEY, NEWS, TOLD, 'tenner-lock', 'tenner-behind'].includes(e.key)) { badge(); if (box.matches(':popover-open')) draw(); } }); document.addEventListener('visibilitychange', look); addEventListener('online', load); setInterval(look, 9e5);
  badge(); setTimeout(look, 1500);
})();
