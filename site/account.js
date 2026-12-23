// The account page: signing in and up (Google, a passkey, or an email and password), and once you're in, your profile,
// ways to sign in, devices, sharing and deleting it all. The accounts Worker is worker/src/auth.js; what's kept in step
// is store.js's job.
(() => {
  const { API, account: A, saved, seen, stars, progress, get, put } = window.tnStore, { esc, I, wall, tally } = window.tnFrame, $ = (q) => document.querySelector(q), main = $('#main'), live = $('.live');
  const GOOGLE = '573684167951-69isfjep31v7kl8hs0083228flhbq53e.apps.googleusercontent.com';
  const HUES = { 210: 'Blue', 265: 'Purple', 330: 'Pink', 5: 'Red', 30: 'Orange', 145: 'Green', 175: 'Teal' };
  const enc = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
  const many = (n, w) => `${n.toLocaleString('en-GB')} ${w}${n === 1 ? '' : 's'}`;
  const day = (t) => { const d = (Date.now() - t) / 864e5; return d < 1 ? 'today' : d < 2 ? 'yesterday' : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(d > 300 ? { year: 'numeric' } : {}) }); };
  const says = (e) => e?.name === 'NotAllowedError' ? 'Cancelled' : e?.name === 'InvalidStateError' ? 'This device already has a passkey for your account' : e instanceof TypeError ? (navigator.onLine ? 'Couldn’t reach Tenner. Check your connection and try again' : 'You’re offline. Try again when you’re back online') : e?.message || 'Something went wrong';
  const NAME = { netflix: 'Netflix', disney: 'Disney+', prime: 'Prime Video', hbomax: 'HBO Max', paramount: 'Paramount+', appletv: 'Apple TV', free: 'Free to Watch' };
  let tt = 0;
  const toast = (m) => { clearTimeout(tt); live.innerHTML = `<div class="toast">${esc(m)}</div>`; tt = setTimeout(() => { live.innerHTML = ''; }, 4000); };

  // ---------- the ways in ----------
  // the password never leaves the device: only a key stretched from it does
  async function pwKey(email, pw) {
    const u = new TextEncoder(), k = await crypto.subtle.importKey('raw', u.encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    return enc(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: u.encode(`tenner.stream:${email.trim().toLowerCase()}`), iterations: 310000 }, k, 256));
  }
  async function passkeyIn() {
    const { id, options: o } = await A.call('POST', '/auth/login/start');
    const c = await navigator.credentials.get({ publicKey: { ...o, challenge: dec(o.challenge), allowCredentials: [] } }), r = c.response;
    await enter(await A.call('POST', '/auth/login/finish', { id, credential: { id: c.id, type: c.type, response: { clientDataJSON: enc(r.clientDataJSON), authenticatorData: enc(r.authenticatorData), signature: enc(r.signature), userHandle: r.userHandle ? enc(r.userHandle) : null } } }));
  }
  async function passkeyNew(name) {
    const { id, options: o } = await A.call('POST', '/auth/passkey/start', name ? { name } : {});
    const c = await navigator.credentials.create({ publicKey: { ...o, challenge: dec(o.challenge), user: { ...o.user, id: dec(o.user.id) }, excludeCredentials: (o.excludeCredentials || []).map((x) => ({ ...x, id: dec(x.id) })) } });
    const d = await A.call('POST', '/auth/passkey/finish', { id, credential: { id: c.id, type: c.type, response: { clientDataJSON: enc(c.response.clientDataJSON), attestationObject: enc(c.response.attestationObject) } } });
    if (d.token) await enter(d);
  }
  let gsi = null;
  function google(el, done, bad) {
    gsi ||= new Promise((y, n) => { const e = document.createElement('script'); e.src = 'https://accounts.google.com/gsi/client'; e.async = true; e.onload = y; e.onerror = () => { gsi = null; e.remove(); n(); }; document.head.append(e); });
    gsi.then(() => {
      if (!window.google?.accounts?.id || !el.isConnected) return;
      google.accounts.id.initialize({ client_id: GOOGLE, ux_mode: 'popup', callback: async ({ credential }) => {
        const go = async (replace) => { const d = await A.call('POST', '/auth/google', { credential, ...(replace ? { replace: true } : {}) }); if (d.token) await enter(d); else done(); };
        try { await go(false); } catch (e) {
          const o = e.data?.other; if (!o) { bad(e); return; }
          if (confirm(`That Google account is linked to ${o.name ? `“${o.name}”` : 'another Tenner account'}, made ${day(o.created)}${+o.titles ? `, with ${many(+o.titles, 'title')} on its Watchlist` : ''}. Delete that account and link Google to this one instead? This can’t be undone.`)) go(true).catch(bad);
        }
      } });
      el.innerHTML = ''; google.accounts.id.renderButton(el, { type: 'standard', theme: document.documentElement.dataset.theme === 'dark' ? 'filled_black' : 'outline', size: 'large', shape: 'rectangular', text: 'continue_with', width: Math.min(360, el.clientWidth || 300) });
      const or = $('.or'); if (or) or.hidden = false;
    }).catch(() => {});
  }
  let remember = get('tenner-keep') !== '0', me = null, f = { mode: 'in', email: '' };
  async function enter({ token, user }) {
    put('tenner-session', token); put('tenner-account', JSON.stringify(user)); put('tenner-keep', remember ? null : '0'); if (!remember) put('tenner-alive', String(Date.now())), sessionStorage.setItem('tenner-here', '1');
    dispatchEvent(new Event('tn:account')); f = { mode: 'in', email: '' }; me = null; draw(); await A.sync();
    sessionStorage.setItem('tenner-hello', '1'); if (/^\?in\b/.test(location.search)) { if (document.referrer.startsWith(location.origin + '/') && history.length > 1) history.back(); else location.replace('./'); } else dispatchEvent(new Event('tn:in'));   // back to where you were, with a welcome
  }

  // the page is drawn inside `hold`, so the posters behind it keep drifting; it fades in only when it's a different page
  main.innerHTML = '<div class="wall"></div><div class="hold"></div>'; const hold = $('.hold'); let shown = '';
  const putIn = (name, html) => { hold.classList.toggle('same', shown === name); shown = name; hold.innerHTML = html; };
  const fresh = `?v=${Math.floor(Date.now() / 6e5)}`, data = (n) => fetch(`data/${n}.json${fresh}`).then((r) => r.ok ? r.json() : null).catch(() => null);
  data('trending').then((d) => { const l = ['tv', 'movie'].flatMap((k) => d?.overall?.[k] || []).map((x) => String(x.poster || '').match(/\/[\w-]+\.(?:jpg|png|webp)$/)?.[0]).filter(Boolean).slice(0, 20); if (l.length) $('.wall').outerHTML = wall(l); });

  // ---------- signed out ----------
  const field = (id, type, auto, label, x = '') => `<input class="in" id="${id}" type="${type}" autocomplete="${auto}" placeholder="${label}" aria-label="${label}" ${x}>`;
  function out() {
    const up = f.mode === 'up', T = { in: ['Sign In', 'Your Watchlist and settings on every device.'], up: ['Create an Account', 'Free, and it keeps every device in step.'], check: ['Check Your Inbox', f.fresh ? `We’ve sent a link to ${f.email}. Tap it to confirm your email and finish making your account.` : `${f.email} isn’t confirmed yet. Tap the link we emailed you, or have it sent again.`], reset: ['Choose a New Password', 'Then you’re straight back in.'] }[f.mode];
    const form = f.mode === 'check' ? '<button type="button" class="btn" data-a="resend">Resend</button>'
      : `${f.mode === 'reset' ? '' : '<div class="gbtn"></div><p class="or dim" hidden>or</p>'}<form novalidate>${up ? field('nm', 'text', 'given-name', 'Your name', 'maxlength="40"') : ''}${field('em', 'email', up ? 'email' : 'username', 'Email', `value="${esc(f.email)}" ${f.mode === 'reset' ? 'readonly' : ''}`)}${field('pw', 'password', f.mode === 'in' ? 'current-password' : 'new-password', f.mode === 'in' ? 'Password' : 'Password (8 or more characters)')}
${f.mode === 'reset' ? '' : `<button type="button" class="li keep" role="switch" aria-checked="${remember}" data-a="remember"><span class="cp">Remember me</span><span class="sw"></span></button>`}<div class="acts"><button class="btn pri">${{ in: 'Sign In', up: 'Create', reset: 'Save' }[f.mode]}</button>${f.mode !== 'reset' && window.PublicKeyCredential ? `<button type="button" class="btn" data-a="passkey">Use Passkey</button>` : ''}</div></form>`;
    putIn(f.mode, `<main class="page acct"><section class="you"><img class="face" src="icon-192.png" alt=""><h1>${T[0]}</h1><p>${esc(T[1])}</p></section><section class="box sign">${form}<p class="msg" role="status">${esc(f.note || '')}</p><p>${f.mode === 'in' ? '<button type="button" class="link" data-a="forgot">Forgot password?</button>' : ''}<button type="button" class="link" data-a="${f.mode === 'in' ? 'up' : 'in'}">${f.mode === 'in' ? 'Create an account' : f.mode === 'up' ? 'I already have an account' : 'Back to sign in'}</button></p></section></main>`);
    f.note = ''; const g = $('.gbtn'); if (g) google(g, () => {}, (e) => msg(says(e)));
  }
  const msg = (m) => { const e = $('.msg'); if (e) e.textContent = m; else toast(m); };
  const mode = (m, x = {}) => { f = { email: $('#em')?.value.trim() || f.email, ...x, mode: m }; out(); [...document.querySelectorAll('.in:not([readonly])')].find((e) => !e.value)?.focus(); };
  main.addEventListener('submit', async (ev) => {
    ev.preventDefault(); const em = $('#em'), pw = $('#pw'), nm = $('#nm'), b = ev.target.querySelector('.pri');
    if (ev.target.id === 'pwForm') {
      const e = $('#wEm').value.trim(), p = $('#wPw').value; if (p.length < 8) { toast('Use 8 or more characters for your password'); return; }
      try { const d = await A.call('POST', '/me/password', { email: e, key: await pwKey(e, p) }); adding = false; toast(d.verify ? `Saved. Tap the link we sent to ${d.verify} to confirm it` : 'Password saved'); load(); } catch (x) { toast(says(x)); } return;
    }
    if (nm && !nm.value.trim()) { nm.focus(); msg('Add your name first'); return; } if (!em.value.trim()) { em.focus(); msg('Enter your email address'); return; }
    if (f.mode !== 'in' && pw.value.length < 8) { pw.focus(); msg('Use 8 or more characters for your password'); return; } if (!pw.value) { pw.focus(); return; }
    b.disabled = true; msg(f.mode === 'up' ? 'Making your account…' : f.mode === 'reset' ? 'Saving…' : 'Signing you in…');
    try {
      const email = em.value.trim(), key = await pwKey(email, pw.value), d = f.mode === 'up' ? await A.call('POST', '/auth/password/signup', { email, name: nm.value.trim(), key }) : f.mode === 'reset' ? await A.call('POST', '/auth/password/reset', { token: f.token, key }) : await A.call('POST', '/auth/password/login', { email, key });
      if (d.verify) { put('tenner-signup', d.verify); mode('check', { email: d.verify, fresh: true }); } else await enter(d);
    } catch (e) { if (e.data?.unverified) { put('tenner-signup', e.data.unverified); mode('check', { email: e.data.unverified }); } else { b.disabled = false; msg(says(e)); } }
  });

  // ---------- signed in ----------
  let adding = false, stats = '';
  const sw = (a, on, name, note) => `<button type="button" class="li" role="switch" aria-checked="${!!on}" data-a="${a}"><span class="cp">${name}<span class="dim nt">${note}</span></span><span class="sw"></span></button>`;
  const li = (name, note, b = '') => `<div class="li"><span class="cp">${name}${note ? `<span class="dim nt">${note}</span>` : ''}</span>${b}</div>`, bt = (a, l, v = '') => `<button type="button" class="btn" data-a="${a}" data-v="${esc(v)}">${l}</button>`;
  const box = (h, x) => `<section><div class="hd"><h3>${h}</h3></div><div class="box">${x}</div></section>`;
  function inside() {
    const u = me?.user || A.user() || {}, share = u.share_id && `${location.origin}/list.html?u=${u.share_id}`, typed = document.activeElement?.id === 'acName' ? $('#acName').value : null;
    const card = (h, x) => `<section class="box"><h2>${h}</h2>${x}</section>`, since = `With Tenner since ${new Date(u.created || Date.now()).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`;
    putIn('me', `<main class="page acct"><section class="you">${/^https:|^data:image/.test(u.picture || '') ? `<img class="av" src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer">` : `<span class="av" style="--h:${+(u.hue ?? 210) || 0}">${esc((u.name || '?').trim()[0]?.toUpperCase())}</span>`}<h1>${esc(u.name || 'You')}</h1><p>${esc(u.email || me?.password || since)}</p><p class="sync">${A.stale ? 'Not synced yet. Your changes are safe on this device' : `${I.tick}Synced on every device`}</p></section>
<div class="glance one"><section class="box mine"><h2>My Tenner</h2>${stats || '<div class="gh" style="height:72px;margin:12px 0"></div>'}</section>
<div class="cards"><div>${card('Profile', `<label class="li"><span class="cp">Name</span><input class="in" id="acName" maxlength="40" autocomplete="given-name" value="${esc(typed ?? u.name ?? '')}"></label>
${li('Photo', '', `<span class="acts">${u.picture ? bt('photoOff', 'Remove') : ''}${bt('photo', 'Choose…')}</span>`)}<div class="li col"><span class="cp">Colour</span><span class="acts hues">${Object.entries(HUES).map(([h, n]) => `<button type="button" data-a="hue" data-v="${h}" aria-pressed="${+h === u.hue}" aria-label="${n}" title="${n}" style="--h:${h}"></button>`).join('')}</span></div>`)}
${me ? card('Watchlist Link', sw('share', share, 'Share my Watchlist', share ? 'Anyone with the link can see it' : 'Only you can see it') + (share ? li(`<span class="url">${esc(share)}</span>`, '', bt('copy', 'Copy', share)) : '')) : ''}
${card('Leave', li('Sign out', 'Your Watchlist stays on this device', bt('signOut', 'Sign Out')) + li('Sign out and clear this device', 'Your account keeps everything', bt('signOutClear', 'Clear…')) + li('Delete account', 'Removes everything for good', '<button type="button" class="btn red" data-a="del">Delete…</button>'))}</div><div>
${me ? `${card('Ways to Sign In', me.passkeys.map((p) => li(esc(p.label || 'Passkey'), `Added ${day(p.created)}${p.used ? `, last used ${day(p.used)}` : ''}`, bt('pkOff', 'Remove', p.id))).join('') + (u.google ? li('Google', esc(u.email || 'Linked'), bt('gOff', 'Unlink')) : '') + (me.password ? li('Email and password', `${esc(me.password)}${me.password_ok ? '' : ', not confirmed yet'}`, `<span class="acts">${me.password_ok ? '' : bt('verify', 'Send Link')}${bt('pw', 'Change')}${bt('pwOff', 'Remove')}</span>`) : li('Password', 'Sign in with your email too', bt('pw', 'Add…')))
 + (adding ? `<form class="li pwf" id="pwForm"><input class="in" id="wEm" type="email" autocomplete="username" placeholder="Email" aria-label="Email" value="${esc(me.password || '')}"><input class="in" id="wPw" type="password" autocomplete="new-password" placeholder="New password" aria-label="New password"><button class="btn pri">Save</button></form>` : '') + li('Passkey', 'Face ID, Touch ID or a password manager', bt('pkNew', 'Add…')) + (u.google ? '' : '<div class="li"><span class="cp">Google</span><div class="gbtn"></div></div>'))}
${card('Signed In On', me.sessions.map((x) => li(esc(x.label), x.here ? 'This device' : `Last seen ${day(x.seen)}`, x.here || !x.id ? '' : bt('sesOff', 'Sign Out', x.id))).join('') + (me.sessions.length > 1 ? li('Everywhere else', '', bt('allOff', 'Sign Out All')) : ''))}` : '<div class="gh" style="height:240px"></div>'}</div></div></div></main>`);
    const g = $('.gbtn'); if (g) google(g, () => { toast('Google linked'); load(); }, (e) => toast(says(e)));
  }
  async function counted() {   // what you've watched, from the hourly data's running times: the same sums as Settings (myTenner in tenner.js)
    const [t, b] = await Promise.all(['titles', 'browse'].map(data)), T = t?.items || {}, B = new Map((b?.items || []).map((x) => [x.t[0] + x.i, x])), l = seen.list(), had = new Set(l.map((x) => x.k)), films = l.filter((x) => x.k[0] === 'm'), genres = {}, on = {}; let eps = 0, m = 0;
    const like = (k, n) => { for (const g of new Set(T[k]?.g || (B.get(k)?.g || []).map((x) => b.genres[x]).filter(Boolean))) genres[g] = (genres[g] || 0) + n; for (const v of new Set(B.get(k)?.s || [])) if (NAME[v]) on[v] = (on[v] || 0) + n; };
    for (const [k, p] of Object.entries(progress.all())) { if (!Array.isArray(p)) continue; const n = (T[k]?.sz || []).slice(0, p[0] - 1).reduce((x, y) => x + y, 0) + p[1]; eps += n; m += n * (T[k]?.rt || 45); if (!had.has(k)) like(k, 3); }
    for (const x of films) m += T[x.k]?.rt || 110;
    l.forEach((x) => like(x.k, 3)); Object.entries(stars.map()).forEach(([k, v]) => v?.[0] && like(k, 2)); saved.all().forEach((x) => like(x.k, 1));
    const top = (o) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 3);
    stats = tally({ films: films.length, eps, hours: Math.round(m / 60), saved: saved.all().filter((x) => !had.has(x.k)).length, genres: top(genres), on: top(on) }, (k) => `<img class="ico" src="svc/${k}.${k === 'free' ? 'svg' : 'webp'}" alt=""><span class="cp">${NAME[k]}</span>`);
    if (me) inside();
  }
  async function load() {
    const t = A.token(); try { const d = await A.call('GET', '/me'); if (A.token() !== t) return; const first = !me; me = d; put('tenner-account', JSON.stringify(d.user)); inside(); if (first) counted(); }
    catch (e) { if (e.status === 401) { f.note = 'You’ve been signed out on this device. Sign in again to carry on'; draw(); } else toast('Your account didn’t load. Check your connection'); }
  }
  const change = async (method, path, body, done) => { const d = await A.call(method, path, body); if (d.user) { me.user = d.user; put('tenner-account', JSON.stringify(d.user)); inside(); } else await load(); if (done) toast(done); };
  function photo() {
    const p = document.createElement('input'); p.type = 'file'; p.accept = 'image/*'; p.onchange = async () => {
      const x = p.files[0]; if (!x) return; if (x.size > 4e7) { toast('That photo is too big. Try one under 40 MB'); return; }
      try {   // the middle square, small enough to keep
        const b = await createImageBitmap(x).catch(() => { throw new Error('That photo couldn’t be opened here. Try a JPEG or PNG'); }), n = Math.min(b.width, b.height); let d = '';
        for (const [z, q] of [[512, .86], [512, .72], [384, .7], [256, .7]]) { const c = document.createElement('canvas'); c.width = c.height = z; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, z, z); g.imageSmoothingQuality = 'high'; g.drawImage(b, (b.width - n) / 2, (b.height - n) / 2, n, n, 0, 0, z, z); d = c.toDataURL('image/jpeg', q); if (d.length < 19e4) break; }
        await change('POST', '/me/photo', { image: d }, 'Photo saved');
      } catch (e) { toast(says(e)); }
    }; p.click();
  }
  async function signOut(clear) {
    if (clear && !await A.sync()) { toast('Your latest changes couldn’t be saved to your account, so nothing was removed. Try again in a moment'); return; }
    A.call('POST', '/auth/logout').catch(() => {}); A.forget(); if (clear) A.wipe(); dispatchEvent(new Event('tn:out'));
  }
  const act = {
    in: () => mode('in'), up: () => mode('up'), remember(_, b) { remember = !remember; b.setAttribute('aria-checked', remember); },
    async forgot() { const e = $('#em').value.trim(); if (!e) { $('#em').focus(); msg('Enter your email above, then press Forgot password again'); return; } await A.call('POST', '/auth/password/forgot', { email: e }); msg(`If there’s an account for ${e}, we’ve emailed it a link to choose a new password. Check your inbox (and junk).`); },
    async resend() { await A.call('POST', '/auth/password/resend', { email: f.email }); msg('Sent. It can take a minute to arrive'); },
    async passkey() { if (f.mode === 'up') { const n = $('#nm').value.trim(); if (!n) { $('#nm').focus(); msg('Add your name first'); return; } await passkeyNew(n); } else await passkeyIn().catch((e) => { throw e.status === 404 ? new Error('That passkey isn’t linked to an account. Create one instead') : e; }); },
    hue: (v) => change('PATCH', '/me', { hue: +v }), photo, photoOff: () => change('DELETE', '/me/photo', undefined, 'Photo removed'),
    async share(_, b) { const { share_id: id } = await A.call('POST', '/me/share', { on: b.getAttribute('aria-checked') !== 'true' }); me.user.share_id = id; put('tenner-account', JSON.stringify(me.user)); inside(); },
    async copy(v) { await navigator.clipboard.writeText(v); toast('Link copied'); },
    pkOff: (v) => confirm('Remove this passkey? You won’t be able to sign in with it any more.') && change('DELETE', `/me/passkeys/${encodeURIComponent(v)}`, undefined, 'Passkey removed'), async pkNew() { await passkeyNew(); await load(); toast('Passkey added'); },
    gOff: () => change('DELETE', '/me/google', undefined, 'Google unlinked'), verify: () => change('POST', '/me/verify', {}, `Sent. Check ${me.password}`),
    pw() { adding = !adding; inside(); if (adding) $(me.password ? '#wPw' : '#wEm').focus(); }, pwOff: () => confirm('Remove your password? You’ll sign in another way.') && change('DELETE', '/me/password', undefined, 'Password removed'),
    sesOff: (v) => change('DELETE', `/me/sessions/${+v}`, undefined, 'Signed out on that device'), allOff: () => change('DELETE', '/me/sessions', undefined, 'Signed out everywhere else'),
    signOut: () => signOut(false), signOutClear: () => signOut(true),
    async del() {
      if (me?.user.google) { toast('Unlink Google first, then you can delete your account'); return; }
      const n = saved.all().length; if (!confirm(`Delete your account? This removes ${n ? `your Watchlist of ${many(n, 'title')}` : 'your Watchlist'}, where you’re up to and your settings from Tenner and this device for good. It can’t be undone.`)) return;
      await A.call('DELETE', '/me'); A.forget(); A.wipe(); f.note = 'Your account has been deleted'; draw();
    },
  };
  main.addEventListener('click', async (e) => { const b = e.target.closest('[data-a]'); if (!b) return; try { await act[b.dataset.a]?.(b.dataset.v, b); } catch (x) { msg(says(x)); } });
  main.addEventListener('change', async (e) => { if (e.target.id !== 'acName') return; const name = e.target.value.trim(); if (!name) { e.target.value = me?.user.name || ''; return; } try { await change('PATCH', '/me', { name }, 'Saved'); } catch (x) { toast(says(x)); } });
  addEventListener('tn:out', () => draw());
  addEventListener('storage', (e) => { if (e.key === 'tenner-session') { me = null; draw(); } });

  const draw = () => { if (A.token() && f.mode !== 'reset') { inside(); if (!me) load(); } else { me = null; stats = ''; out(); } };
  // the links in Tenner's emails: #reset=…&e=… and #verify=…
  const h = new URLSearchParams(location.hash.slice(1)); if (h.has('reset') || h.has('verify')) history.replaceState(null, '', location.pathname);
  if (h.has('reset')) f = { mode: 'reset', token: h.get('reset'), email: h.get('e') || '' };
  addEventListener('hashchange', () => { if (/^#(reset|verify)=/.test(location.hash)) location.reload(); });
  draw();
  if (h.has('verify')) A.call('POST', '/auth/password/verify', { token: h.get('verify') }).then(async (d) => {
    // a link someone else sent could be to their account, not yours: unless this device asked for it, check before signing in
    const u = A.user(), who = d.verified || d.user.name, asked = !!d.verified && get('tenner-signup') === d.verified;
    if ((u ? u.created !== d.user.created : !asked) && !confirm(`This link signs you in as ${who}${u ? `, in place of ${u.name || 'your account'},` : ''} and adds what’s on this device to that account. Carry on?`)) {
      fetch(`${API}/auth/logout`, { method: 'POST', headers: { authorization: `Bearer ${d.token}` } }).catch(() => {}); return;
    }
    put('tenner-signup', null);
    await enter(d);
  }).catch((e) => msg(A.token() && e.status === 400 ? 'That link has expired. Send a new one below' : says(e)));
})();
