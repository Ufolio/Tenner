// The Staff Portal: looking after accounts. It opens for one account only, and that's decided by the accounts service on
// every request (worker/src/staff.js), not here: to anyone else this page is an empty frame.
// Addresses: staff.html, then #locked, #suspended, #banned, #log, or #a/ and an account's ID.
(() => {
  const { esc, I, brand } = window.tnFrame, account = window.tnStore.account, $ = (q, el = document) => el.querySelector(q), app = $('#app'), body = $('#main');
  const svg = (p, z = 18) => `<svg width="${z}" height="${z}" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const lock = '<rect x="4" y="8" width="10" height="7.500" rx="2"/><path d="M6 8V5.500a3 3 0 0 1 6 0V8"/>', clock = '<circle cx="9" cy="9" r="6.500"/><path d="M9 5.500V9l2.500 1.500"/>', ban = '<circle cx="9" cy="9" r="6.500"/><path d="M4.500 4.500l9 9"/>', log = '<path d="M5.500 4.500h10M5.500 9h10M5.500 13.500h10M2.500 4.500h.1M2.500 9h.1M2.500 13.500h.1"/>';
  const VIEWS = { '': { n: 'Accounts', i: I.user }, locked: { n: 'Locked', i: svg(lock), kind: 'lock', none: 'No accounts are locked.' }, suspended: { n: 'Suspended', i: svg(clock), kind: 'suspend', none: 'No accounts are suspended.' }, banned: { n: 'Banned', i: svg(ban), kind: 'ban', none: 'No accounts are banned.' }, log: { n: 'Activity Log', short: 'Log', i: svg(log) } };
  const KIND = { lock: ['Locked', lock], suspend: ['Suspended', clock], ban: ['Banned', ban] };
  const many = (n, w) => `${n.toLocaleString('en-GB')} ${w}${n === 1 ? '' : 's'}`;

  // ---------- dates ----------
  const day = (t, o) => new Date(t).toLocaleDateString('en-GB', o), same = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  const when = (t) => !t ? 'Never' : same(t, Date.now()) ? 'Today' : same(t, Date.now() - 864e5) ? 'Yesterday' : day(t, { day: 'numeric', month: 'short', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
  const lower = (t) => when(t).replace(/^(Today|Yesterday)$/, (m) => m.toLowerCase());   // mid-sentence
  const time = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const ends = (t) => t ? `until ${day(t, { day: 'numeric', month: 'long' })}, ${time(t)}` : 'until you lift it';

  const left = (p) => p.until ? `Ends ${day(p.until, { day: 'numeric', month: 'long' })}` : 'Until you lift it';

  // ---------- pieces ----------
  const face = (p, c = '') => `<span class="av ${c}" style="--h:${+(p.hue ?? 210) || 0}" aria-hidden="true">${esc((p.name || '?').trim()[0]?.toUpperCase() || '?')}</span>`;
  const mark = (p) => `<span class="st k-${p.kind || 'fine'}">${p.kind ? KIND[p.kind][0] : 'Active'}</span>`;
  const row = (p, sub) => `<a class="prs" href="#a/${esc(p.id)}" ${s.id === p.id ? 'aria-current="true"' : ''}>${face(p)}<span class="cp"><span class="nm">${esc(p.name || 'No name')}</span><span class="sub">${esc(sub || p.email || 'No email')}</span></span>${p.kind ? mark(p) : ''}</a>`;
  const li = (n, d, r = '') => `<div class="li"><span class="cp">${n}${d ? `<span class="dim nt">${d}</span>` : ''}</span>${r}</div>`;
  const val = (n, v) => `<div class="li"><span>${n}</span><span class="rt">${v}</span></div>`;
  const lab = (t) => `<h2 class="lab">${t}</h2>`, box = (h, x) => `<section class="box"><h2>${h}</h2>${x}</section>`;
  const DID = { reset: () => 'Password reset sent', 'reset-failed': () => 'Password reset didn’t send', signout: (x) => `Signed out on ${many(+x.detail || 0, 'device')}`, lock: () => 'Locked', suspend: (x) => `Suspended ${x.detail === 'open' ? 'until lifted' : `until ${day(+x.detail, { day: 'numeric', month: 'long' })}`}`, ban: () => 'Banned', lift: (x) => ({ lock: 'Unlocked', suspend: 'Suspension lifted', ban: 'Ban lifted' })[x.detail] || 'Lifted', delete: () => 'Deleted', view: () => 'Opened' };
  const did = (x) => (DID[x.action] || (() => x.action))(x);
  const event = (x, name) => { const inner = `<time datetime="${new Date(x.at).toISOString()}">${when(x.at)}<span>${time(x.at)}</span></time><span class="cp">${name ? `<b>${esc(x.name || 'No name')}</b> · ` : ''}${esc(did(x))}${x.reason ? `<span class="dim nt">${esc(x.reason)}</span>` : ''}</span>`; return name && x.user ? `<a class="li ev" href="#a/${esc(x.user)}">${inner}${I.next}</a>` : `<div class="li ev">${inner}</div>`; };
  const skeleton = '<div class="gh-l" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';
  const oops = (e, again) => `<div class="none"><h2>${e.status ? 'That Didn’t Work' : 'No Connection'}</h2><p class="dim">${esc(e.status ? e.message : 'Check your connection, then try again.')}</p>${again ? '<button type="button" class="btn" data-do="again">Try Again</button>' : ''}</div>`;

  // ---------- state, and asking the accounts service ----------
  const s = { view: '', id: null, q: '', data: {}, acc: null, counts: {} }; let turn = 0, find = 0, timer = 0;
  const ask = async (m, path, b) => { const d = await account.call(m, `/staff${path}`, b); if (d.counts) { s.counts = d.counts; frame(); } return d; };
  function frame() {
    const link = (k, v, tab) => `<a href="#${k}" ${s.view === k ? 'aria-current="page"' : ''}>${v.i}${tab ? v.short || v.n : `<span>${v.n}</span>`}${!tab && s.counts[v.kind] ? `<span class="ct">${s.counts[v.kind]}</span>` : ''}</a>`, all = (tab) => Object.entries(VIEWS).map(([k, v]) => link(k, v, tab)).join('');
    $('.side').innerHTML = `${brand.replace('Tenner</a>', '<span>Tenner</span><span class="stf">Staff</span></a>')}<nav class="nav" aria-label="Staff Portal">${all()}</nav><div class="nav foot"><a href="./#settings">${I.prev}<span>Back to Tenner</span></a></div>`;
    $('.tabs').innerHTML = all(true);
    $('.top').innerHTML = `<div class="mob">${s.id ? `<a class="btn bk" href="#${s.view}">${I.prev}${VIEWS[s.view].n}</a>` : `${brand.replace('Tenner</a>', 'Tenner Staff</a>')}<a class="btn" href="./#settings">Done</a>`}</div>`;
  }
  const toast = (t) => { const l = $('.live'); l.innerHTML = `<div class="toast">${esc(t)}</div>`; clearTimeout(toast.t); toast.t = setTimeout(() => { l.innerHTML = ''; }, 3500); };

  // ---------- the page: a list on the left, and an account (or the overview) beside it ----------
  function draw() {
    const v = VIEWS[s.view], had = document.activeElement?.id === 'find', at = spot(body);
    if (s.view === 'log') body.innerHTML = `<main class="page logs"><div class="hd"><h1>Activity Log</h1><div class="r seg" role="group" aria-label="Show"><button type="button" data-do="kind" data-v="" aria-pressed="${!s.views}">Changes</button><button type="button" data-do="kind" data-v="view" aria-pressed="${!!s.views}">Opened</button></div></div><p class="dim">${s.views ? 'Every account you’ve opened.' : 'Every change made here.'} It’s kept for a year, and can’t be edited.</p><div id="log">${logs()}</div></main>`;
    else body.innerHTML = `<div class="duo ${s.id ? 'open' : ''}"><section class="lst" aria-label="${v.n}"><div class="t"><h1>${v.n}</h1>${s.view ? '' : `<label class="find">${I.find}<input type="search" id="find" value="${esc(s.q)}" placeholder="Name or email" aria-label="Find an account by name or email" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`}</div><div id="list">${list()}</div></section><main class="det" id="det">${detail()}</main></div>`;
    if (had) $('#find')?.focus(); else if (at) $(at, body)?.focus({ preventScroll: true });
  }
  // drawn again, the keyboard stays on the row or button it was on
  const spot = (el) => { const f = el?.contains(document.activeElement) ? document.activeElement : null, h = f?.getAttribute('href'); return h ? `[href="${h}"]` : f?.dataset.act ? `[data-act="${f.dataset.act}"]` : ''; };
  const put = (id, html) => { const el = $(id); if (!el) return; const at = spot(el); el.innerHTML = html; if (at) $(at, el)?.focus({ preventScroll: true }); };
  function list() {
    const d = s.data[s.view]; if (d?.err) return oops(d.err, true); if (!d) return skeleton;
    if (s.view) return d.people.length ? d.people.map((p) => row(p, p.kind === 'suspend' ? left(p) : `Since ${lower(p.held_at)}`)).join('') : `<p class="dim empty">${VIEWS[s.view].none}</p>`;
    const small = `<div class="tot only-s">${totals(d)}</div>`;
    if (s.q.trim().length > 1) {
      const f = s.found; if (!f) return skeleton; if (f.err) return oops(f.err, true);
      if (f.banned) return `<div class="empty"><p>${esc(f.banned)} is banned, and its account has been deleted.</p><button type="button" class="btn" data-do="unban">Lift Ban</button></div>`;
      return f.people.length ? `${lab(f.more ? 'First 10 Found' : `${many(f.people.length, 'Account')} Found`)}${f.people.map((p) => row(p)).join('')}${f.more ? '<p class="dim empty">Type more to narrow it down.</p>' : ''}` : '<p class="dim empty">No accounts match that.</p>';
    }
    const recent = d.recent.filter((p) => !d.look.some((x) => x.id === p.id));
    return `${small}${d.look.length ? lab('Needs a Look') + d.look.map((p) => row(p, p.kind === 'suspend' ? left(p) : `Locked ${lower(p.held_at)}`)).join('') : ''}${recent.length ? lab('Recently Viewed') + recent.map((p) => row(p)).join('') : ''}${d.look.length || d.recent.length ? '' : '<p class="dim empty">Find someone by their name or email address.</p>'}`;
  }
  const totals = (d) => `<div class="sums">${[[d.total, d.total === 1 ? 'account' : 'accounts'], [d.joined, 'joined this week'], [d.active, 'active this week'], [d.restricted, 'restricted']].map(([n, w]) => `<div><b>${n.toLocaleString('en-GB')}</b><span class="dim">${w}</span></div>`).join('')}</div>`;
  function detail() {
    if (s.id) return s.acc?.err ? oops(s.acc.err, s.acc.err.status !== 404) : s.acc ? person(s.acc) : skeleton;
    if (s.view) return `<div class="none"><p class="dim">${s.data[s.view]?.people?.length ? 'Choose an account to see it here.' : ''}</p></div>`;
    const d = s.data['']; if (!d || d.err) return d ? '' : skeleton;
    return `<h1>Overview</h1>${totals(d)}${box('Latest Activity', d.log.length ? d.log.map((x) => event(x, true)).join('') : '<p class="dim empty">Nothing yet. What you do here is kept in a log.</p>')}`;
  }
  function logs() { const d = s.data.log; return d?.err ? oops(d.err, true) : !d ? skeleton : d.log.length ? `<section class="box">${d.log.map((x) => event(x, true)).join('')}</section>${d.more ? '<button type="button" class="btn more" data-do="more">Show More</button>' : ''}` : '<p class="dim">Nothing yet.</p>'; }
  function person(u) {
    const first = esc((u.name || 'They').split(' ')[0]), b = (a, t, c = '', off = '') => `<button type="button" class="btn ${c}" data-act="${a}" ${off ? 'disabled' : ''}>${t}</button>`;
    const noReset = !u.password ? 'They don’t use a password' : !u.confirmed ? 'They haven’t confirmed their email yet' : u.kind && u.kind !== 'lock' ? 'Not while they’re restricted' : '';
    const ways = [u.password && 'Password', u.google && 'Google', u.passkeys && (u.passkeys === 1 ? 'Passkey' : `${u.passkeys} passkeys`)].filter(Boolean).join(', ') || 'Nothing yet';
    const why = { lock: `${first} can sign in, but can’t use Tenner until you unlock it.`, suspend: `${first} can’t sign in ${ends(u.until)}.`, ban: `${first} can’t sign in, or sign up again with the same email.` }[u.kind];
    return `<div class="who">${face(u, 'l')}<div><h1>${esc(u.name || 'No name')}</h1><p class="dim">${esc(u.email || 'No email')}</p></div>${mark(u)}</div>
      ${u.kind ? `<div class="bn k-${u.kind}">${svg(KIND[u.kind][1], 24)}<span class="cp"><b>This account is ${KIND[u.kind][0].toLowerCase()}.</b><span class="dim nt">${why}</span></span>${b('lift', u.kind === 'lock' ? 'Unlock' : u.kind === 'ban' ? 'Lift Ban' : 'Lift', 'pri')}</div>` : ''}
      <div class="g2"><div>${u.you ? box('Your Account', '<p class="dim empty">This is the account you’re signed in to, so nothing here can lock, ban or delete it.</p>') : `
        ${box('Help', li('Password reset', noReset || 'Emails them a link that lasts an hour', b('reset', 'Send', '', noReset)) + li('Sign out everywhere', u.devices.length ? 'They can sign straight back in' : 'They aren’t signed in anywhere', b('signout', 'Sign Out', '', !u.devices.length)))}
        ${box('Restrict', (u.kind ? '' : li('Lock', 'They can sign in, but can’t use Tenner until you unlock it', b('lock', 'Lock'))) + (u.kind === 'ban' ? '' : li('Suspend', u.kind === 'suspend' ? 'Choose a different length' : 'No access for a time you choose', b('suspend', u.kind === 'suspend' ? 'Change' : 'Suspend')) + li('Ban', 'For good. The same email can’t sign up again', b('ban', 'Ban', 'red'))) + li('Delete account', 'Removes everything. It can’t be undone', b('delete', 'Delete', 'red')))}`}</div>
      <div>${box('History', (u.history.map((x) => event(x)).join('')) + `<div class="li ev"><time>${when(u.created)}<span>${time(u.created)}</span></time><span class="cp">Joined</span></div>`)}
        ${box('Account', val('Joined', day(u.created, { day: 'numeric', month: 'short', year: 'numeric' })) + val('Last active', u.seen ? when(u.seen) : 'Not signed in') + (u.password ? val('Email', u.confirmed ? 'Confirmed' : 'Not confirmed') : '') + val('Signs in with', ways) + val('Shared Watchlist', u.shared ? 'On' : 'Off'))}
        ${u.devices.length ? box('Devices', u.devices.map((x) => li(esc(x.label || 'Browser'), `Last used ${lower(x.seen)}`)).join('')) : ''}</div></div>`;
  }

  // ---------- getting things ----------
  async function load() {
    const n = ++turn, v = s.view, k = VIEWS[v].kind;
    try { const d = await ask('GET', v === 'log' ? `/log?kind=${s.views ? 'view' : ''}` : k ? `/held?kind=${k}` : '/overview'); if (n !== turn) return true; s.data[v] = d; } catch (e) { if (shut(e)) return false; if (n !== turn) return true; s.data[v] = { err: e }; }
    if (v === 'log') put('#log', logs()); else { put('#list', list()); if (!s.id) put('#det', detail()); }
    return true;
  }
  async function open(id) {
    try { const d = await ask('GET', `/account/${encodeURIComponent(id)}`); if (s.id !== id) return; s.acc = d.account; } catch (e) { if (shut(e) || s.id !== id) return; s.acc = { err: e }; }
    put('#det', detail());
  }
  async function search() {
    const n = ++find, q = s.q.trim(); if (q.length < 2) { s.found = null; put('#list', list()); return; }
    try { const d = await ask('GET', `/find?q=${encodeURIComponent(q)}`); if (n !== find) return; s.found = d; } catch (e) { if (shut(e) || n !== find) return; s.found = { err: e }; }
    if (!s.view) put('#list', list());
  }
  // not signed in, or not the account this page is for
  function shut(e) {
    const out = e.status === 401 || !account.token(), no = e.status === 404 && !/account/.test(e.message); if (!out && !no) return false;
    turn++; s.id = null; s.acc = null; s.data = {}; s.found = null; $('dialog')?.close(); app.classList.add('shut'); document.title = 'Tenner'; $('.side').innerHTML = ''; $('.tabs').innerHTML = ''; $('.top').innerHTML = '';
    body.innerHTML = `<main class="none"><img src="icon-192.png" width="72" height="72" alt=""><h1>${out ? 'Sign In to Continue' : 'Page Not Found'}</h1><p class="dim">${out ? 'You’ve been signed out.' : 'There’s nothing at this address.'}</p><a class="btn pri" href="${out ? 'account.html?in' : './'}">${out ? 'Sign In' : 'Open Tenner'}</a></main>`;
    return true;
  }
  function go() {
    const h = location.hash.slice(1), m = h.match(/^a\/([\w-]{6,64})$/), was = s.id;
    if (h === 'main') return;
    s.id = m ? m[1] : null; if (!m) s.view = Object.hasOwn(VIEWS, h) ? h : ''; if (m && s.view === 'log') s.view = '';
    if (s.id !== was) s.acc = null; document.title = `${s.id ? 'Account' : VIEWS[s.view].n} · Staff Portal · Tenner`;
    frame(); draw(); body.scrollTop = 0; $('#det')?.scrollTo(0, 0);
    load().then((ok) => { if (ok && s.id && !s.acc) open(s.id); });
  }

  // ---------- the sheet for each action: what will happen, how long, why ----------
  function sheet(a) {
    const u = s.acc, first = esc((u.name || 'They').split(' ')[0]), n = esc(u.name || 'this account');
    const A = {
      reset: [`Send ${n} a Password Reset?`, `An email goes to ${esc(u.password)} with a link that lasts an hour. The password stays the same until it’s used.`, 'Send'],
      signout: [`Sign ${n} Out Everywhere?`, `${first} will be signed out on ${many(u.devices.length, 'device')}, and can sign straight back in.`, 'Sign Out'],
      lock: [`Lock ${n}?`, `${first} will stay signed in, but can’t use anything in Tenner until you unlock it. Nothing is deleted. Alerts and emails stop.`, 'Lock'],
      suspend: [`Suspend ${n}?`, `${first} will be signed out on every device and can’t sign in until it ends. Nothing is deleted. Alerts and emails stop.`, 'Suspend'],
      ban: [`Ban ${n}?`, `${first} will be signed out for good, and can’t sign up again with the same email${u.google ? ' or Google account' : ''}. Nothing is deleted, and you can lift it later.`, 'Ban'],
      delete: [`Delete ${n}?`, `The account and everything in it goes straight away, on every device. It can’t be undone.${u.kind === 'ban' ? ' The ban stays, so the same email still can’t sign up.' : ''}`, 'Delete'],
      lift: [u.kind === 'lock' ? `Unlock ${n}?` : u.kind === 'ban' ? `Lift ${n}’s Ban?` : `Lift ${n}’s Suspension?`, u.kind === 'lock' ? `${first} can use Tenner again straight away.` : `${first} can sign in again straight away.`, u.kind === 'lock' ? 'Unlock' : 'Lift'],
    }[a], must = ['lock', 'suspend', 'ban', 'delete'].includes(a), bad = a === 'ban' || a === 'delete';
    const d = document.createElement('dialog'); d.className = 'ask act'; d.setAttribute('aria-labelledby', 'actH');
    d.innerHTML = `<form method="dialog"><div class="who">${face(u)}<div><h2 id="actH">${A[0]}</h2><p class="dim">${esc(u.email || 'No email')}</p></div></div><p class="dim">${A[1]}</p>
      ${a === 'suspend' ? `<fieldset><legend>For how long</legend><div class="pick">${[[1, '1 day'], [7, '7 days'], [30, '30 days'], [0, 'Until lifted']].map(([v, t]) => `<label><input type="radio" name="days" value="${v}" ${v === 7 ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>` : ''}
      <label class="fld"><span>Reason${must ? '' : ' (optional)'}</span><textarea name="reason" rows="3" maxlength="300" aria-describedby="actN"></textarea><span class="dim nt" id="actN">Kept in the activity log for a year. They never see it.</span></label>
      ${a === 'delete' ? '<label class="fld"><span>Type “delete” to confirm</span><input class="in" name="confirm" autocomplete="off" autocapitalize="off" spellcheck="false"></label>' : ''}
      <p class="err" role="alert"></p><div class="acts"><button type="button" class="btn" data-x>Cancel</button><button type="submit" class="btn ${bad ? 'del' : 'pri'}">${A[2]}</button></div></form>`;
    app.append(d); const f = $('form', d), go2 = $('[type=submit]', f), err = $('.err', f), id = u.id; let busy = false;
    const can = () => { go2.disabled = busy || (must && !f.reason.value.trim()) || (a === 'delete' && f.confirm.value.trim().toLowerCase() !== 'delete'); };
    f.addEventListener('input', can); can();
    d.addEventListener('close', () => d.remove()); d.addEventListener('cancel', (e) => { if (busy) { e.preventDefault(); e.stopImmediatePropagation(); } }); const close = window.tnFrame.soft(d); $('[data-x]', d).onclick = close;
    d.addEventListener('click', (e) => { if (e.target === d && !busy && !f.reason.value) close(); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); if (busy || go2.disabled) return; busy = true; can(); err.textContent = '';
      try {
        const r = await ask('POST', `/account/${encodeURIComponent(id)}/${a}`, { reason: f.reason.value, ...(a === 'suspend' ? { days: +f.days.value } : {}), ...(a === 'delete' ? { confirm: f.confirm.value } : {}) });
        close(); toast({ reset: 'Password reset sent', signout: 'Signed out everywhere', lock: 'Account locked', suspend: 'Account suspended', ban: 'Account banned', delete: 'Account deleted', lift: u.kind === 'lock' ? 'Account unlocked' : u.kind === 'ban' ? 'Ban lifted' : 'Suspension lifted' }[a]);
        s.found = null; if (r.gone) { s.q = ''; if (s.id === id) location.hash = s.view; else load(); return; }
        if (s.id === id) { s.acc = r.account; put('#det', detail()); } load(); if (s.q) search();
      } catch (x) { busy = false; if (shut(x)) return; err.textContent = x.status ? x.message : 'No connection. Try again'; can(); }
    });
    d.showModal(); (a === 'suspend' ? $('input:checked', f) : f.reason).focus();
  }

  // ---------- taps and keys ----------
  addEventListener('click', async (e) => {
    const b = e.target.closest?.('[data-act],[data-do]'); if (!b) return;
    if (b.dataset.act) return sheet(b.dataset.act);
    const v = b.dataset.do;
    if (v === 'again') { if (s.id && s.acc?.err) { s.acc = null; put('#det', detail()); open(s.id); } if (s.found?.err) search(); if (s.data[s.view]?.err) { delete s.data[s.view]; draw(); load(); } }
    if (v === 'kind') { s.views = !!b.dataset.v; delete s.data.log; draw(); $(`[data-do=kind][data-v="${b.dataset.v}"]`).focus(); load(); }
    if (v === 'more') { b.disabled = true; const l = s.data.log; try { const d = await ask('GET', `/log?kind=${s.views ? 'view' : ''}&before=${l.log.at(-1).id}`); if (s.data.log === l) { s.data.log = { log: [...l.log, ...d.log], more: d.more }; put('#log', logs()); } } catch (x) { if (!shut(x)) { b.disabled = false; toast(x.status ? x.message : 'No connection. Try again'); } } }
    if (v === 'unban') { b.disabled = true; try { await ask('POST', '/unban', { email: s.found.banned }); toast('Ban lifted'); search(); } catch (x) { if (!shut(x)) { b.disabled = false; toast(x.status ? x.message : 'No connection. Try again'); } } }
  });
  addEventListener('input', (e) => { if (e.target.id !== 'find') return; s.q = e.target.value; clearTimeout(timer); find++; s.found = null; put('#list', list()); timer = setTimeout(search, 250); });
  addEventListener('keydown', (e) => { if ((e.key === '/' || (e.key === 'k' && (e.metaKey || e.ctrlKey))) && !$('dialog') && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) { const f = $('#find'); if (f) { e.preventDefault(); f.focus(); } } });
  addEventListener('hashchange', go); addEventListener('tn:account', () => { if (!account.token()) shut({ status: 401 }); });
  if (account.token()) go(); else shut({ status: 401 });
})();
