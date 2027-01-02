// The account page: signing in and up (Google, a passkey, or an email and password), and once you're in, your profile,
// ways to sign in, devices, sharing and deleting it all. The accounts Worker is worker/src/auth.js; what's kept in step
// is store.js's job.
(() => {
  const SET = window.tnSettle, { API, account: A, saved, seen, stars, progress, get, put } = window.tnStore, { esc, curl, I, brand, splash, dear, tally, named, wait, toast } = window.tnFrame, $ = (q) => document.querySelector(q), main = $('#main');
  const GOOGLE = '573684167951-69isfjep31v7kl8hs0083228flhbq53e.apps.googleusercontent.com';
  const HUES = { 210: 'Blue', 265: 'Purple', 330: 'Pink', 5: 'Red', 30: 'Orange', 145: 'Green', 175: 'Teal' };
  const enc = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), { bytes: dec, many } = window.tnFrame;
  const day = (t) => { const at = (x) => new Date(x).setHours(12, 0, 0, 0), d = Math.round((at(Date.now()) - at(t)) / 864e5); return isNaN(d) ? 'a while ago' : d < 1 ? 'today' : d < 2 ? 'yesterday' : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(d > 300 ? { year: 'numeric' } : {}) }); };
  const says = (e) => e?.name === 'NotAllowedError' ? 'Cancelled' : e?.name === 'InvalidStateError' ? 'This device already has a passkey for your account' : e instanceof TypeError ? (navigator.onLine ? 'Couldn’t reach Tenner. Check your connection, then try again' : 'You’re offline. Try again when you’re back online') : e?.message || 'Something went wrong';
  const isMail = (x) => /^\S+@\S+\.\S+$/.test(x);
  const fail = (e, say = toast) => { if (e?.status !== 401 && e?.status !== 423) say(says(e)); };   // (signed out from elsewhere, or locked: the page has changed to say so already)
  const NAME = Object.fromEntries(window.tnFrame.SERVICES);

  // ---------- the ways in ----------
  // the password never leaves the device: only a key stretched from it does
  async function pwKey(email, pw) {
    const u = new TextEncoder(), k = await crypto.subtle.importKey('raw', u.encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    return enc(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: u.encode(`tenner.stream:${email.trim().toLowerCase()}`), iterations: 310000 }, k, 256));
  }
  async function passkeyUsed() {
    const { id, options: o } = await A.call('POST', '/auth/login/start');
    const c = await navigator.credentials.get({ publicKey: { ...o, challenge: dec(o.challenge), allowCredentials: [] } }), r = c.response;
    return { id, credential: { id: c.id, type: c.type, response: { clientDataJSON: enc(r.clientDataJSON), authenticatorData: enc(r.authenticatorData), signature: enc(r.signature), userHandle: r.userHandle ? enc(r.userHandle) : null } } };
  }
  const passkeyIn = async () => enter(await A.call('POST', '/auth/login/finish', await passkeyUsed()));
  async function passkeyNew(name) {
    const { id, options: o } = await A.call('POST', '/auth/passkey/start', name ? { name } : {});
    const c = await navigator.credentials.create({ publicKey: { ...o, challenge: dec(o.challenge), user: { ...o.user, id: dec(o.user.id) }, excludeCredentials: (o.excludeCredentials || []).map((x) => ({ ...x, id: dec(x.id) })) } });
    const d = await A.call('POST', '/auth/passkey/finish', { id, credential: { id: c.id, type: c.type, response: { clientDataJSON: enc(c.response.clientDataJSON), attestationObject: enc(c.response.attestationObject) } } });
    if (d.token) await enter(d);
  }
  // nothing's asked of the server until this browser can keep the sign-in: otherwise it makes an account nobody can use
  const room = () => { if (!put('tenner-try', '1')) throw new Error('Tenner needs this browser’s storage to sign you in. Turn it on, or make some room, then try again'); put('tenner-try', null); };
  let gsi = null;
  function google(el, done, bad, use) {   // use: what to do with it, when it isn't signing in or linking
    gsi ||= new Promise((y, n) => { const e = document.createElement('script'); e.src = 'https://accounts.google.com/gsi/client'; e.async = true; e.onload = y; e.onerror = () => { gsi = null; e.remove(); n(); }; document.head.append(e); });
    gsi.then(() => {
      if (!window.google?.accounts?.id || !el.isConnected) return;
      window.google.accounts.id.initialize({ client_id: GOOGLE, ux_mode: 'popup', callback: async ({ credential }) => {
        if (use) { try { await use(credential); done(); } catch (e) { bad(e); } return; }
        const go = async (replace) => { if (A.token()) await A.call('GET', '/me'); const d = await A.call('POST', '/auth/google', { credential, ...(replace ? { replace: true } : {}) }); if (d.token) await enter(d); else done(); };   // (linking: signed out from elsewhere since, it would sign in to another account instead, so that's asked first)
        try { room(); await go(false); } catch (e) {
          const o = e.data?.other; if (!o) { bad(e); return; }
          if (confirm(`That Google account is linked to ${o.name ? `“${o.name}”` : 'another Tenner account'}, made ${day(o.created)}${+o.titles ? `, with ${many(+o.titles, 'title')} on its Watchlist` : ''}. Delete that account and link Google to this one instead? This can’t be undone.`)) go(true).catch(bad);
        }
      } });
      el.innerHTML = ''; window.google.accounts.id.renderButton(el, { type: 'standard', theme: 'filled_black', size: 'large', shape: 'rectangular', text: 'continue_with', width: Math.min(400, Math.floor((el.clientWidth || 300) / 1.1)) });   // (Google's is 40 tall: the styles bring it up to 44, like the rest)
      const or = $('.or'); if (or) or.hidden = false;
    }).catch(() => (el.closest('.li') || el).remove());   // (Google can't be reached: no gap, or name with nothing beside it, where its button would be)
  }
  // Changing how you sign in, or deleting your account, needs a sign-in from the last few minutes. The accounts service says when it
  // isn't sure it's you, and what would do (store.js's call()): your password, a passkey or Google again, without signing out
  A.prove = ({ password, passkey, google: goog, from }, path) => new Promise((done) => {
    const del = path.startsWith('/me/prove') || path === '/me', on = (t) => new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), it = [password && 'password', passkey && 'passkey', goog && 'Google account'].filter(Boolean).join(' or ');
    let ok = false, busy = false; const [d, shut] = window.tnFrame.note(`<h2 id="noteH">Confirm It’s You</h2><p class="dim" id="noteP">${del ? 'Before your account is deleted' : 'Before you change how you sign in'}, ${password ? `enter the password for ${esc(password)}` : `use your ${it}`}.</p><form novalidate>${password ? `<input type="email" autocomplete="username" value="${esc(password)}" readonly hidden><input class="in" type="password" autocomplete="current-password" placeholder="Current password" aria-label="Current password" autocapitalize="none" autocorrect="off" spellcheck="false">` : ''}<p class="dim" role="status">${from ? `Can’t? You can do this on this device without it from ${on(from)}.` : ''}</p><div class="both">${password ? '<button class="btn pri">Continue</button>' : ''}${passkey ? `<button type="button" class="btn${password ? '' : ' pri'}" data-p="key">${I.key}Use a Passkey</button>` : ''}${goog ? '<div class="gbtn"></div>' : ''}<button type="button" class="btn" data-p="no">Cancel</button></div>${password ? '<button type="button" class="link" data-p="forgot">Forgot password?</button>' : from ? '' : `<button type="button" class="link" data-p="later">I can’t use my ${it}</button>`}</form>`);
    d.className = 'ask part sure'; d.setAttribute('aria-describedby', 'noteP'); const pw = d.querySelector('.in'), say = (m) => { d.querySelector('[role=status]').textContent = m; }; pw?.focus();
    const off = () => { if (!A.token()) shut(); }; addEventListener('tn:account', off); d.addEventListener('close', () => { removeEventListener('tn:account', off); done(ok); });
    // a new passkey is made with a press of its own: browsers won't go straight from one to another
    const yes = () => { if (path !== '/auth/passkey/start') { ok = true; shut(); return; } d.innerHTML = '<h2 id="noteH">Now Add Your Passkey</h2><p class="dim" id="noteP">Your device will ask how you’d like to keep it.</p><div class="both"><button type="button" class="btn pri" data-p="yes">Continue</button><button type="button" class="btn" data-p="no">Cancel</button></div>'; d.focus(); };
    const run = async (job) => { if (busy) return; busy = true; say('One moment…'); try { await job(); } catch (e) { say(e?.status === 401 || e?.status === 423 ? '' : says(e)); if (e?.status === 423) shut(); } finally { busy = false; } }, prove = async (b) => { await A.call('POST', '/me/prove', b); yes(); };
    d.addEventListener('submit', (e) => { e.preventDefault(); if (!pw.value) { say('Enter your password'); pw.focus(); return; } run(async () => { try { await prove({ key: await pwKey(password, pw.value) }); } catch (x) { pw.select(); throw x; } }); });
    d.addEventListener('click', (e) => {
      const p = e.target.closest('[data-p]'), k = p?.dataset.p; if (k === 'no') shut(); else if (k === 'yes') { ok = true; shut(); } else if (k === 'key') run(async () => prove(await passkeyUsed()));
      else if (k === 'forgot') run(async () => { await A.call('POST', '/auth/password/forgot', { email: password }); put('tenner-forgot', password); say('We’ve emailed you a link to choose a new one. Open it on this device, then try again.'); });
      else if (k === 'later') run(async () => { const r = await A.call('POST', '/me/prove', { later: true }); if (!r.from) { yes(); return; } p.remove(); say(`OK. Stay signed in on this device, and from ${on(r.from)} you can do this without it.`); });
    });
    const g = d.querySelector('.gbtn'); if (g) google(g, yes, (e) => say(says(e)), (credential) => A.call('POST', '/me/prove', { google: credential }));
  });
  const halfway = () => { try { return sessionStorage.getItem('tenner-settling'); } catch { return null; } };   // still settling in
  // the Watchlist's own link sent you here (?to=watchlist): that's where signing in ends, by an emailed link too
  const asked = () => { try { return JSON.parse(sessionStorage.getItem('tenner-want')); } catch { return null; } };
  if (new URLSearchParams(location.search).get('to') === 'watchlist') { if (A.token() && !halfway()) { location.replace('./#watchlist'); return; } try { sessionStorage.setItem('tenner-want', '{"list":1}'); } catch {} } else if (/^\?in\b/.test(location.search) && asked()?.list) sessionStorage.removeItem('tenner-want');
  // while somebody's settling in, the page underneath can't be reached; and a reload part way through comes back to it
  const still = (on) => { hold.inert = on; document.querySelectorAll('.mob,.tool').forEach((e) => { e.inert = on; }); };
  const settling = (v) => { try { if (v) sessionStorage.setItem('tenner-settling', v); else sessionStorage.removeItem('tenner-settling'); } catch {} };
  // beta.tenner.stream is for people who already have an account: nobody can make one there (the accounts service says so too), and every page of it sends you here first (its gate, added when the beta's put together)
  const BETA = /^beta\./.test(location.hostname), gate = () => { let to = ''; try { to = sessionStorage.getItem('tenner-gate') || ''; sessionStorage.removeItem('tenner-gate'); } catch {} return /^\/(?!\/)/.test(to) ? to : ''; };
  // the ones tried first by anybody guessing. (Tenner's sent a scrambled copy, so only this page can tell)
  const weak = (p, email) => { const x = p.toLowerCase(); return /^(.)\1+$|^(0?1234567\d*|9?87654321\d?|qwerty\w*|asdfgh\w*|abcd1234|abc12345|iloveyou\d*|letmein\d*|welcome\d*|pass?w[o0]rd\W?\d*\W?|football\d*|liverpool\d*|sunshine\d*|princess\d*|superman\d*|tenner\w*)$/.test(x) || x === email.toLowerCase() || x === email.split('@')[0].toLowerCase(); }, WEAK = 'That one’s easy to guess. Try three words together';
  let choosing = false, remember = get('tenner-keep') !== '0', me = null, f = { mode: 'in', email: '' };
  // somebody else is signed in on this device: their changes go to their own account and they're signed out first, so the two never mix. False: they stay
  const alone = async ({ token, user }) => {
    const u = A.user(); if (!u || u.created === user.created) return true;
    const out = await A.leave(); f.note = ''; if (!out) { fetch(`${API}/auth/logout`, { method: 'POST', headers: { authorization: `Bearer ${token}` } }).catch(() => {}); const was = f.mode; f = { mode: 'in', email: '' }; draw(); if (was === 'reset') toast('Your new password is saved. Sign in with it when you’re ready'); }   // (the link's been used, so its form goes too)
    return out;
  };
  async function enter(d) {
    if (!await alone(d)) return; const { token, user } = d;
    ['tenner-signup', 'tenner-ticket', 'tenner-forgot', 'tenner-want'].forEach((k) => put(k, null)); put('tenner-session', token); put('tenner-account', JSON.stringify(user)); put('tenner-keep', remember ? null : '0'); if (!remember) put('tenner-alive', String(Date.now()));
    dispatchEvent(new Event('tn:account')); await A.sync(); if (!A.token()) return;
    // somebody new settles in before anything else, where they are: the card they've just filled in melts, and the wall behind it is theirs to pick from (settle.js)
    const fresh = SET.wanted();   // (asked before anything's saved: somebody with a title on their Watchlist has settled in already)
    { const w = asked(); for (const x of [...(w?.saves || []), w?.save]) if (x?.k && String(w.n) !== get('tenner-had') && !window.tnStore.saved.has(x.k)) window.tnStore.saved.toggle(x); }   // what you signed up to save is on your Watchlist before anything else, so shutting the page halfway can't lose it
    let built = false; if (fresh) { settling('1'); still(true); built = await SET.run($('.app'), $('.enter')).catch(() => null); still(false); settling(null); }
    if (!A.token()) { SET.gone(); shown = ''; f = { mode: 'in', email: '', note: 'You’ve been signed out on this device' }; draw(); return; } f = { mode: 'in', email: '' }; me = null;
    try { sessionStorage.length; } catch { location.replace(asked()?.list ? './#watchlist' : './'); return; } if (asked()?.list) { sessionStorage.removeItem('tenner-want'); location.replace('./#watchlist'); return; }
    if (asked()?.take || (built && !asked()) || (fresh && !/^\?in\b/.test(location.search))) { const k = asked()?.save?.k; location.replace(/^[mt]\d+$/.test(k) ? './?t=' + k : './'); return; }   // back to what you were saving, which says it's saved
    if (!/^\?in\b/.test(location.search)) { const w = asked(); const l = (w?.saves || [w?.save]).filter((x) => x?.k); if (l.length) { sessionStorage.removeItem('tenner-want'); if (w.n) put('tenner-had', String(w.n)); for (const x of l) if (!window.tnStore.saved.has(x.k)) { window.tnStore.saved.toggle(x); me = null; } } draw(); dispatchEvent(new Event('tn:in')); return; }
    const to = gate(); if (to) { location.replace(to); return; }
    // back to where you were. A move link came straight here, so there's no page of Tenner's behind it
    if (document.referrer.startsWith(location.origin + '/') && history.length > 1 && !/^{"take/.test(sessionStorage.getItem('tenner-want'))) history.back(); else location.replace('./');
  }

  { const w = asked(); if (w && !A.token()) { if (innerWidth > 760) f.note = `Sign in to ${w.list ? 'see your Watchlist' : w.take ? 'bring your Watchlist to this device' : w.weekly ? 'be told what’s new every Monday' : w.saves ? `add ${w.saves.length === 1 ? curl(w.saves[0].title || 'this') : w.saves.length === 2 ? 'both' : `all ${w.saves.length}`} to your Watchlist` : `add ${curl(w.save?.title || 'this')} to your Watchlist`}`; else nudge(w.save || w.saves ? 'Add to Watchlist' : w.weekly ? 'Weekly Reminder' : 'Watchlist', w.list ? 'access it' : w.take ? 'bring it here' : w.weekly ? 'turn it on' : w.saves ? 'save these' : 'save this'); } }
  // the page is drawn inside `hold`, so the posters behind it keep drifting; it fades in only when it's a different page
  main.innerHTML = '<div class="wall"></div><div class="hold"></div>'; const hold = $('.hold'); let shown = '';
  const putIn = (name, html) => {   // drawn again after every change: where you were, and a new password half typed, stay put
    const e = hold.contains(document.activeElement) ? document.activeElement : null, at = e?.id ? '#' + e.id : e?.dataset.a ? `[data-a="${e.dataset.a}"]${e.dataset.v ? `[data-v="${CSS.escape(e.dataset.v)}"]` : ''}` : '', typed = shown === name ? ['wEm', 'wPw'].map((id) => [id, $('#' + id)?.value]) : [];
    hold.classList.toggle('same', shown === name); hold.classList.toggle('turn', shown !== name && name !== 'me' && !!hold.querySelector('.way')); const same = shown === name; shown = name; hold.innerHTML = html;
    for (const [id, v] of typed) if (v && $('#' + id)) $('#' + id).value = v; if (same && at) (hold.querySelector(at) || main).focus({ preventScroll: true });
  };
  window.tnFrame.chartWall();

  // ---------- signed out ----------
  // on phones, a note over the picture names the page you were after, and says it needs signing in (the
  // owner's idea). It goes by itself, or at a tap
  function nudge(name, why) {
    const e = document.createElement('button'), bye = () => { e.classList.remove('up'); setTimeout(() => e.remove(), 400); };
    e.type = 'button'; e.className = 'nudge'; e.innerHTML = `<i>${window.tnFrame.ico('watchlist', 1)}</i><span role="status"></span>`; $('.app').append(e); if (innerHeight < 840) $('.app').classList.add('noted'); e.addEventListener('click', bye); addEventListener('tn:in', bye); addEventListener('tn:account', bye);
    setTimeout(() => { e.lastChild.innerHTML = `<b>${name}</b> You’ll need to sign\u00a0in to ${why}.`; e.classList.add('up'); setTimeout(bye, 7000); }, 400);
  }
  const field = (id, type, auto, label, x = '') => `<div class="fl"><input class="in" id="${id}" type="${type}" autocomplete="${auto}" placeholder=" " ${x}><label for="${id}">${label}</label>${id === 'pw' ? `<button type="button" class="eye" data-a="peek" aria-pressed="false" aria-label="Show password" title="Show password">${I.eye}</button>` : ''}</div>`;
  function out() {
    const up = f.mode === 'up', set = f.mode === 'reset' || f.mode === 'confirm', now = f.mode === 'in' || f.mode === 'confirm', T = { in: BETA ? ['Tenner 4.0 Beta', 'Sign in with your Tenner account to try it.'] : asked() ? [asked().list ? 'Sign In to See Your Watchlist' : 'Sign In to Save It', 'New to Tenner? Making an account is free, and takes a minute.'] : ['Welcome back', 'Your Watchlist and settings, on every device.'], up: ['Come on in', 'Free, with no adverts. It takes a minute.'], check: ['Check Your Inbox', f.fresh ? `We’ve sent a link to ${f.email}. Tap it to confirm your email and finish making your account.` : `${f.email} isn’t confirmed yet. Tap the link we emailed you, or have it sent again.`], confirm: ['Confirm Your Email', `Enter your Tenner password to confirm ${f.email}. If you didn’t ask for this, close this page and nothing changes.`], reset: ['Choose a New Password', 'Then you’re straight back in.'] }[f.mode];
    const go = (b) => `<button class="btn pri">${b}</button>`, to = (a, l, ask) => `<p class="alt">${ask ? `${ask} ` : ''}<button type="button" class="link" data-a="${a}">${l}</button></p>`, key = !!window.PublicKeyCredential;
    const form = f.mode === 'check' ? '<button type="button" class="btn pri" data-a="resend">Resend the Email</button><p class="msg" role="status"></p>'
      : `<form novalidate><div class="fls">${up ? field('nm', 'text', 'given-name', 'Your name', 'maxlength="40"') : ''}${field('em', 'email', up ? 'email' : 'username', 'Email', `value="${esc(f.email)}" ${set ? 'readonly' : ''}`)}${field('pw', 'password', now ? 'current-password' : 'new-password', now ? 'Password' : 'Password (8 or more)', 'autocapitalize="none" autocorrect="off" spellcheck="false"')}</div>
${set ? '' : `<div class="opts"><button type="button" class="keep" role="switch" aria-checked="${remember}" data-a="remember"><span class="sw"></span>Remember me</button>${up ? '' : '<button type="button" class="link" data-a="forgot">Forgot password?</button>'}</div>`}${go({ in: 'Sign In', up: 'Create Account', reset: 'Save Password', confirm: 'Confirm Email' }[f.mode])}<p class="msg" id="msg" role="status"></p></form>${set ? '' : `<p class="or"${key ? '' : ' hidden'}>or</p>${key ? `<button type="button" class="btn" data-a="passkey">${I.key}Use a Passkey</button>` : ''}<div class="gbtn"></div>${BETA ? '' : `<p class="agree">By making an account you agree to our <a class="link" href="legal.html#terms" target="_blank" rel="noopener">Terms</a> and <a class="link" href="legal.html#privacy" target="_blank" rel="noopener">Privacy Policy</a>. You need to be 13 or over.</p>`}`}`;
    // a full page of its own: frosted glass over a wall of posters, with nothing else to press but the way back
    $('.app').classList.add('way-in'); SET.behind($('.app'));
    putIn(f.mode, `<main class="way"><header>${brand}<button type="button" class="btn sq" data-a="shut" aria-label="Close" title="Close">${I.x}</button></header><section class="enter${set || f.mode === 'check' ? ' few' : ''}"><h1 tabindex="-1"${f.mode === 'check' ? ' aria-describedby="say"' : ''}>${T[0]}</h1><p class="say" id="say">${esc(f.note || T[1])}</p>${form}${f.mode === 'in' && BETA ? '<p class="alt">Existing accounts only. <a class="link" href="https://tenner.stream/">Go to Tenner</a></p>' : f.mode === 'in' ? to('up', 'Create an Account', 'New to Tenner?') : up ? to('in', 'Sign In', 'Been here before?') : to('in', f.mode === 'check' && !BETA ? 'Use a Different Email' : 'Back to Sign In')}</section></main>`);
    f.note = ''; const g = $('.gbtn'); if (g) google(g, () => {}, (e) => msg(says(e)));
  }
  const wrong = (e, m) => { e.setAttribute('aria-invalid', 'true'); e.setAttribute('aria-describedby', 'msg'); msg(m); e.focus(); $('.msg')?.scrollIntoView({ block: 'nearest' }); };   // marked till you type in it
  main.addEventListener('input', (e) => { if (e.target.ariaInvalid) { e.target.removeAttribute('aria-invalid'); e.target.removeAttribute('aria-describedby'); msg(''); } });
  main.addEventListener('mousedown', (e) => { if (e.target.closest('.eye')) e.preventDefault(); });   // you stay in the box, at the letter you were on
  const msg = (m) => { const e = $('.msg'); if (e) e.textContent = m; else toast(m); };
  const mode = (m, x = {}) => { if (BETA && m === 'up') m = 'in'; if (A.token() && (m === 'in' || m === 'up')) { f = { mode: 'in', email: '' }; draw(); return; } f = { email: $('#em')?.value.trim() || f.email, ...x, mode: m }; $('.nudge')?.remove(); out(); $('.body').scrollTop = 0; ([...document.querySelectorAll('.in:not([readonly])')].find((e) => !e.value) || $('.enter h1') || main).focus({ preventScroll: true }); };
  main.addEventListener('submit', async (ev) => {
    ev.preventDefault(); const em = $('#em'), pw = $('#pw'), nm = $('#nm'), b = ev.target.querySelector('.pri');
    if (ev.target.id === 'pwForm') {
      const e = $('#wEm').value.trim(), p = $('#wPw').value; if (p.length < 8) { toast(!p && e !== (me.password || '') ? 'Type your password as well to change your email' : 'Use 8 or more characters for your password'); return; } if (weak(p, e)) { toast(WEAK); return; }
      if (b.disabled) return; b.disabled = true; try { const d = await A.call('POST', '/me/password', { email: e, key: await pwKey(e, p) }); adding = false; toast(d.verify ? `Tap the link we sent to ${d.verify} to finish. Your other devices will be signed out` : d.out ? 'Password saved. Your other devices have been signed out' : 'Password saved'); await load(); if (document.activeElement === document.body) $('[data-a=pw]')?.focus({ preventScroll: true }); } catch (x) { b.disabled = false; fail(x); } return;
    }
    try { room(); } catch (x) { msg(x.message); return; }
    if (nm && !nm.value.trim()) { wrong(nm, 'Add your name first'); return; } if (!isMail(em.value.trim())) { wrong(em, em.value.trim() ? 'That email address doesn’t look right' : 'Enter your email address'); return; }
    if (f.mode !== 'in' && f.mode !== 'confirm' && pw.value.length < 8) { wrong(pw, 'Use 8 or more characters for your password'); return; } if (f.mode !== 'in' && f.mode !== 'confirm' && weak(pw.value, em?.value || f.email)) { wrong(pw, WEAK); return; } if (!pw.value) { wrong(pw, 'Enter your password'); return; }
    if (pw.type !== 'password') $('.eye').click();   // (hidden again first, so it's saved as a password)
    b.disabled = true; msg(f.mode === 'up' ? 'Making your account…' : f.mode === 'reset' ? 'Saving…' : f.mode === 'confirm' ? 'Confirming…' : 'Signing you in…');
    try {
      const email = em.value.trim(), key = await pwKey(email, pw.value), d = f.mode === 'up' ? await A.call('POST', '/auth/password/signup', { email, name: nm.value.trim(), key }) : f.mode === 'reset' ? await A.call('POST', '/auth/password/reset', { token: f.token, key }) : f.mode === 'confirm' ? await A.call('POST', '/auth/password/verify', { token: f.token, key }) : await A.call('POST', '/auth/password/login', { email, key });
      // a link someone else sent opens their account, not yours: unless this device asked for it, check before anything goes in. Nor does what's here join another account without asking
      if (f.mode === 'reset' && d.reset && d.reset !== email.toLowerCase()) { fetch(`${API}/auth/logout`, { method: 'POST', headers: { authorization: `Bearer ${d.token}` } }).catch(() => {}); mode('in', { email: '' }); msg('That link is for a different email address'); return; }
      if ((f.mode === 'confirm' ? A.user() : f.mode === 'reset' && !(d.reset && d.reset === get('tenner-forgot'))) && !theirs(d, d.reset || d.user.name || 'another account')) { mode('in', { email: '' }); return; }
      if (d.verify) { try { put('tenner-want', sessionStorage.getItem('tenner-want')); } catch {} put('tenner-signup', d.verify); put('tenner-ticket', d.ticket || null); mode('check', { email: d.verify, fresh: true, sent: Date.now() }); } else await enter(d);
    } catch (e) { if (e.data?.unverified) { put('tenner-signup', e.data.unverified); put('tenner-ticket', e.data.ticket || null); mode('check', { email: e.data.unverified }); } else { b.disabled = false; msg(says(e)); if (document.activeElement === document.body) b.focus({ preventScroll: true }); } }
  });

  // ---------- signed in ----------
  let adding = false, stats = '', loves = null;   // loves: the titles you love, the newest three, with a picture from one of them for the top of the page
  const sw = (a, on, name, note) => `<button type="button" class="li" role="switch" aria-checked="${!!on}" data-a="${a}"><span class="cp">${name}<span class="dim nt">${note}</span></span><span class="sw"></span></button>`;
  const li = (name, note, b = '') => `<div class="li"><span class="cp">${name}${note ? `<span class="dim nt">${note}</span>` : ''}</span>${named(name, b)}</div>`, bt = (a, l, v = '') => `<button type="button" class="btn" data-a="${a}" data-v="${esc(v)}">${l}</button>`;
  // the devices you're signed in on, beside the pointer when it's over "Synced on every device" (a tap on phones). The server notes each one once a day, so it's a day and never a time
  const devices = () => {
    const l = [...me.sessions].sort((a, b) => !!b.here - !!a.here || b.seen - a.seen), n = l.length - 5;
    return `<div class="tip" id="devs" role="tooltip" popover="manual"><ul>${l.slice(0, n > 1 ? 5 : 6).map((x) => `<li>${/iPhone|Android/.test(x.label) ? I.phone : /iPad/.test(x.label) ? I.tablet : I.laptop}<b>${esc(x.label)}</b><span class="dim">${x.here ? 'In use now' : `Last used ${day(x.seen)}`}</span></li>`).join('')}</ul>${n > 1 ? `<p class="dim">And ${n} more</p>` : ''}</div>`;
  };
  const tip = (on) => {
    const t = $('#devs'); if (!t?.showPopover || t.matches(':popover-open') === on) return; if (!on) { t.hidePopover(); return; }
    t.showPopover(); const r = t.previousElementSibling.getBoundingClientRect(), w = t.offsetWidth; t.style.left = `${Math.max(16, Math.min(innerWidth - w - 16, r.left + (r.width - w) / 2))}px`; t.style.top = `${r.bottom + 8}px`;
  };
  // on computers, what you've watched is a strip of facts under your name, like a title's. Genres and services only once there are some
  const small = matchMedia('(max-width:760px)'), icon = (k) => `<img class="ico" src="svc/${k}.${k === 'free' ? 'svg' : 'webp'}" alt="">`; let editing = false;
  const facts = () => {
    const n = (x) => (+x || 0).toLocaleString('en-GB'), d = Math.round(stats.hours / 24), g = stats.genres[0]?.[0].replace(' & ', ' and '), s = stats.on[0]?.[0];
    const l = [['Films', n(stats.films), 'Watched'], ['Episodes', n(stats.eps), 'Watched'], ['Hours', n(stats.hours), d > 1 ? `About ${many(d, 'day')}` : 'Watched'], ['Watchlist', n(stats.saved), 'To watch'], g && ['Genre', esc(g), 'Your favourite', g.length > 12 ? 'long' : g.length > 7 ? 'mid' : ''], s && ['Watched Most On', icon(s), NAME[s]]].filter(Boolean);
    return `<section class="fcs" aria-label="What you’ve watched"${loves?.pic ? ` style="--wash:url(https://image.tmdb.org/t/p/w300${esc(loves.pic)})"` : ''}>${l.map(([a, b, c, k], i) => `<div class="fc" style="--i:${i}"><span class="dim">${a}</span><b${k ? ` class="${k}"` : ''}>${b}</b><span class="dim"><span>${c}</span></span></div>`).join('')}</section>`;
  };
  small.addEventListener('change', () => { if (shown === 'me' && A.token()) { inside(); if (me && !loves) adored(); } });
  // (not while a button's held down: drawn again, it would lose the press)
  let down = false, late = false; addEventListener('pointerdown', () => { down = true; }, true); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { down = false; if (late) setTimeout(() => { late = false; if (shown === 'me' && A.token()) inside(); }, 50); }, true);
  function inside() {
    if (down && shown === 'me') { late = true; return; }
    if (f.mode === 'confirm' || SET.on()) return;   // someone else's link, waiting for their password: your own page, loading behind it, doesn't take its place
    $('.app').classList.remove('way-in'); SET.gone();
    const box = document.activeElement;
    if (shown === 'me' && box?.id === 'acName' && document.hasFocus() && box.value !== (me?.user || A.user() || {}).name) { if (!box.held) { box.held = 1; box.addEventListener('blur', () => setTimeout(() => { if (shown === 'me') inside(); }, 300), { once: true }); } return; }
    const at = box?.id === 'acName' ? [box.selectionStart, box.selectionEnd] : null;
    const lost = !me && load.said, u = me?.user || A.user() || {}, share = u.share_id && `${BETA ? 'https://tenner.stream' : location.origin}/list.html?u=${u.share_id}`, typed = document.activeElement?.id === 'acName' ? $('#acName').value : null;
    const card = (h, x) => `<section class="box"><h2>${h}</h2>${x}</section>`, joined = new Date(u.created || NaN), since = isNaN(joined) ? 'Signed in' : `With Tenner since ${joined.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`;
    const face = /^https:|^data:image/.test(u.picture || '') ? `<img class="av" src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer">` : `<span class="av" aria-hidden="true" style="--h:${+(u.hue ?? 210) || 0}">${esc([...(u.name || '?').trim()][0]?.toUpperCase())}</span>`, name = `<h1>${esc(u.name || 'You')}</h1>`, mail = esc(u.email || me?.password || '');
    const synced = `<div class="sync">${A.full ? 'That’s a lot for a new account. It’ll finish saving tomorrow. Stay signed in on this device until then' : A.stale ? 'Not synced yet. Your changes are safe on this device' : me?.sessions.length ? `<button type="button" data-a="devs" aria-describedby="devs">${I.tick}Synced on every device</button>${devices()}` : `${I.tick}Synced on every device`}</div>`;
    const oops = lost ? `<section class="box"><div class="none" role="alert"><h2>Your Account Didn’t Load</h2><p class="dim">Tenner couldn’t reach it just now. Nothing’s lost: check your connection, or try again in a little while.</p>${bt('again', 'Try Again').replace('"btn"', '"btn pri"')}</div></section>` : '';
    const profile = card('Profile', `<label class="li"><span class="cp">Name</span><input class="in" id="acName" maxlength="40" autocomplete="given-name" value="${esc(typed ?? u.name ?? '')}"></label>
${li('Photo', '', `<span class="acts">${u.picture ? bt('photoOff', 'Remove') : ''}${bt('photo', 'Choose…')}</span>`)}<div class="li col"><span class="cp">Colour</span><span class="acts hues" role="group" aria-label="Colour">${Object.entries(HUES).map(([h, n]) => `<button type="button" data-a="hue" data-v="${h}" aria-pressed="${+h === u.hue}" aria-label="${n}" title="${n}" style="--h:${h}"></button>`).join('')}</span></div>${small.matches ? li('Three You Love', 'Home is built around them', bt('settle', 'Choose…')) : ''}`);
    const ways = me ? card('Ways to Sign In', me.passkeys.map((p) => li(esc(p.label || 'Passkey'), `Added ${day(p.created)}${p.used ? `, last used ${day(p.used)}` : ''}`, bt('pkOff', 'Remove', p.id))).join('') + (u.google ? li('Google', esc(u.email || 'Linked'), bt('gOff', 'Unlink')) : '') + (me.password || me.waiting ? li('Email and password', me.password ? `${esc(me.password)}${me.waiting && me.waiting !== me.password ? `, changing to ${esc(me.waiting)} once you tap the link` : me.password_ok ? '' : ', not confirmed yet'}` : `${esc(me.waiting)}, not confirmed yet`, `<span class="acts">${me.password_ok && !me.waiting ? '' : bt('verify', 'Send Link')}${bt('pw', 'Change')}${me.password ? bt('pwOff', 'Remove') : ''}</span>`) : li('Password', 'Sign in with your email too', bt('pw', 'Add…')))
 + (adding ? `<form class="li pwf" id="pwForm"><input class="in" id="wEm" type="email" autocomplete="username" placeholder="Email" aria-label="Email" value="${esc(me.password || '')}"><input class="in" id="wPw" type="password" autocomplete="new-password" placeholder="Password, new or the same" aria-label="Password, new or the same"><button class="btn pri">Save</button></form>` : '') + li('Passkey', 'Face ID, Touch ID or a password manager', bt('pkNew', 'Add…')) + (u.google ? '' : '<div class="li"><span class="cp">Google</span><div class="gbtn"></div></div>')) : '';
    const on = me ? card('Signed In On', me.sessions.map((x) => li(esc(x.label), x.here ? 'This device' : `Last used ${day(x.seen)}`, x.here || !x.id ? '' : bt('sesOff', 'Sign Out', x.id))).join('') + (me.sessions.length > 1 ? li('Everywhere else', '', bt('allOff', 'Sign Out All')) : '')) : '';
    const link = me ? card('Watchlist Link', sw('share', share, 'Activate your Watchlist link', share ? 'Anyone with the link can see it' : 'Only you can see it') + (share ? li(esc(share.replace('https://', '')).replace('?', '<wbr>?'), '', bt('copy', 'Copy', share)) : '')) : '';
    const out = '<button type="button" class="btn" data-out>Sign Out</button>', gone = li('Delete account', 'Removes everything for good', '<button type="button" class="btn red" data-a="del">Delete…</button>'), ghost = '<div class="gh"></div>';
    putIn('me', small.matches ? `<main class="page acct"><section class="you">${face}${name}<p>${mail || since}</p>${synced}</section>
<div class="glance">${stats || !lost ? `<section class="box mine"><h2>What You’ve Watched</h2>${stats ? tally(stats, (k) => `${icon(k)}<span class="cp">${NAME[k]}</span>`) : '<div class="gh" style="height:72px;margin:12px 0"></div>'}</section>` : ''}
<div class="cards">${oops && `<div>${oops}</div>`}<div>${profile}</div>${lost ? '' : `<div>${me ? ways + on : '<div class="gh" style="height:240px"></div>'}</div>`}<div>${link}${card('Leave', li('Sign out', 'Your account keeps your Watchlist. This device won’t', out) + gone)}</div></div></div></main>`
      : `<main class="page glc">${splash(loves?.pic)}<section class="glh"><div>${face}${name}</div><div class="meta">${mail ? `<span>${mail}</span>` : ''}<span>${since}</span>${synced}</div><div class="acts"><button type="button" class="btn pri" data-a="edit" aria-expanded="${editing}">${editing ? 'Done' : 'Edit Profile'}</button><a class="btn" href="./#settings">Settings</a>${out}</div></section>
${stats ? facts() : lost ? '' : ghost}
<div class="bento"><div>${oops}${editing ? profile : ''}${me ? ways + on : lost ? '' : ghost}</div><div>${me ? `<section class="box dear"><div class="hd"><h2>Three You Love</h2>${bt('settle', dear().length ? 'Change' : 'Choose').replace('>', ' aria-label="Change the three you love">')}</div>${!loves ? `<div class="trio">${'<span class="ps gh"></span>'.repeat(3)}</div>` : loves.l.length ? `<div class="trio">${loves.l.map((x) => `<a href="./?t=${x.k}"><img src="https://image.tmdb.org/t/p/w342${esc(x.img)}" alt="${esc(x.title)}" loading="lazy" decoding="async"></a>`).join('')}</div>` : `<p class="dim">${loves.why}</p>`}</section>` : ''}${link}${me || lost ? `<section class="box">${gone}</section>` : ghost}</div></div></main>`);
    if (at && document.activeElement?.id === 'acName') document.activeElement.setSelectionRange(...at);
    const g = hold.querySelector('.gbtn'); if (g) google(g, () => { toast('Google linked'); load(); }, fail);
  }
  let nth = 0;
  async function adored() { if (small.matches) return;   // (Family Mode and Hide Titles Rated 18 count here too)
    const now = ++nth, mine3 = dear().slice(0, 3); let missed = 0;
    const was = me, p = window.tnStore.prefs.get(), fits = (c) => get('tenner-lock') === '1' ? /^(U|PG)$/.test(c) : !p.no18 || (c && c !== '18'), bare = (x) => String(x || '').match(/\/[\w-]+\.(?:jpg|png|webp)$/)?.[0];
    const l = (await Promise.all(mine3.map((k) => fetch(`${API}/title/${k}`).then((r) => r.json()).then((d) => ({ k, title: d.info.title, img: bare(d.info.poster), pic: bare(d.info.backdrop), c: d.items?.[k]?.c })).catch(() => { missed++; return null; })))).filter((x) => x?.img && fits(x.c));
    if (now !== nth || (missed && loves)) return;   // a newer look is on its way, or this one lost its connection: what's up stays up
    const own = l.find((x) => x.pic)?.pic, [c, t] = own ? [] : await Promise.all([window.tnFrame.charts().catch(() => null), data('titles')]), pic = own || bare(['tv', 'movie'].flatMap((w) => c?.overall?.[w] || []).find((x) => x.backdrop && fits(t?.items?.[x.type[0] + x.id]?.c))?.backdrop);
    if (now === nth && A.token() && (me && was ? was.user.created === me.user.created : !me && !was && load.said)) {   // (an account that didn't load still gets a picture: the chart's)
       loves = { l, pic, why: !mine3.length ? 'Pick three, and Home is built around them.' : missed ? 'These didn’t load. Check your connection.' : 'Yours are hidden by your age settings.' }; inside(); }
  }
  addEventListener('tn:lock', () => { loves = null; if (me) adored(); });   // Family Mode, from the menu or another tab
  let sum = 0, later = 0; const data = (n) => fetch(`data/${n}.json`).then((r) => r.ok ? r.json() : null).catch(() => null);
  const WHO = [['netflix', /^netflix/i], ['disney', /^disney/i], ['prime', /^amazon prime/i], ['hbomax', /^hbo max/i], ['paramount', /^paramount/i], ['appletv', /^apple tv/i], ['now', /^now\b/i], ['discovery', /^discovery/i]];
  const asking = new Map(), provs = {}, found = new Map();   // what's been asked about already, so each is asked once
  async function counted() {   // what you've watched, from the hourly data's running times: the same sums as Settings (myTenner in tenner.js)
    const now = ++sum, [t, b] = await Promise.all(['titles', 'browse'].map(data)), T = t?.items || {}, B = new Map((b?.items || []).map((x) => [x.t[0] + x.i, x])), l = seen.list(), had = new Set(l.map((x) => x.k)), films = l.filter((x) => x.k[0] === 'm'), genres = {}, on = {}, names = { ...t?.providers }, mine = new Set(window.tnStore.services.get()); let eps = 0, m = 0;
    // the hourly data doesn't have every show: twenty are asked about, as in Settings, and never the same one twice
    const lack = [...Object.keys(progress.all()).filter((k) => !T[k]?.sz), ...films.map((x) => x.k).filter((k) => !T[k]?.rt)];
    for (const k of lack) if (asking.size < 20 && !asking.has(k)) asking.set(k, fetch(`${API}/title/${k}`).then((r) => r.json()).then((d) => { found.set(k, d.items?.[k]); Object.assign(provs, d.providers); }).catch(() => {}));
    await Promise.all(asking.values()); Object.assign(names, provs); for (const [k, x] of found) if (x) T[k] ||= x;
    const long = (k) => { const t = T[k]; if (k[0] === 'm') return t?.rt || 110; const sz = t?.sz || [], p = progress.all()[k]; return (Array.isArray(p) ? sz.slice(0, p[0] - 1).reduce((x, y) => x + y, 0) + p[1] : sz.reduce((x, y) => x + y, 0) || 1) * (t?.rt || 45); };
    const like = (k, n) => { for (const g of new Set(B.has(k) ? (B.get(k).g || []).map((x) => b.genres[x]).filter(Boolean) : T[k]?.g || [])) genres[g] = (genres[g] || 0) + n; if (n === 3) { const s = [...new Set(B.get(k)?.s || (T[k]?.f || []).map((id) => WHO.find(([, w]) => w.test(names[id]?.[0]))?.[0]))].filter((v) => NAME[v]), own = s.filter((v) => mine.has(v)), at = own.length ? own : s; for (const v of at) on[v] = (on[v] || 0) + long(k) / at.length; } };   // by time. On several: your own first, and shared between them
    for (const [k, p] of Object.entries(progress.all())) { if (!Array.isArray(p)) continue; const n = (T[k]?.sz || []).slice(0, p[0] - 1).reduce((x, y) => x + y, 0) + p[1]; eps += n; m += n * (T[k]?.rt || 45); if (!had.has(k)) like(k, 3); }
    for (const x of films) m += T[x.k]?.rt || 110;
    l.forEach((x) => like(x.k, 3)); Object.entries(stars.map()).forEach(([k, v]) => v?.[0] && like(k, 2)); saved.all().forEach((x) => like(x.k, 1));
    const top = (o) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 5);
    if (now !== sum || !me) return; stats = { films: films.length, eps, hours: Math.round(m / 60), saved: saved.due().length, genres: top(genres), on: top(on) };
    if (me) inside();
  }
  // on a new device the account's own things arrive after the page has drawn, so it's counted again when they do
  for (const n of ['tn:saved', 'tn:marks']) addEventListener(n, () => { clearTimeout(later); later = setTimeout(() => { if (me) { counted(); adored(); } }, 300); });
  async function load(again) {
    const t = A.token(); try { const d = await A.call('GET', '/me'); if (A.token() !== t) return; if (!d?.user) throw new Error(); load.said = load.gap = 0; const first = !me, some = (l) => (Array.isArray(l) ? l : []).filter((x) => x && typeof x === 'object'); me = { ...d, passkeys: some(d.passkeys), sessions: some(d.sessions) }; const old = get('tenner-account') !== JSON.stringify(d.user); put('tenner-account', JSON.stringify(d.user)); if (old) dispatchEvent(new Event('tn:account')); inside(); if (first) { counted(); adored(); } if (A.stale) A.sync().then(() => me && inside()); }
    catch (e) { if (e.status === 401) { if (!e.data.deleted) f.note = 'You’ve been signed out on this device. Sign in again to carry on'; draw(); } else { A.stale = true; const told = load.said; load.said = 1; if (me || !told) inside(); if (!me && !loves && e.status !== 423) adored(); if (e.status === 423) return; if (me || again) toast(`Your account ${again ? 'still ' : ''}didn’t load. Check your connection`); clearTimeout(load.next); load.gap = Math.min((load.gap || 7500) * 2, 3e5); load.next = setTimeout(() => { if (A.token() === t && !me) load(); }, load.gap); } }
  }
  let asks = 0; const change = async (method, path, body, done) => { const n = ++asks, d = await A.call(method, path, body); if (d.user && n < asks) return; if (d.user && me) { me.user = d.user; put('tenner-account', JSON.stringify(d.user)); dispatchEvent(new Event('tn:account')); inside(); } else await load(); if (done) toast(done); };
  function photo() {
    const p = document.createElement('input'); p.type = 'file'; p.hidden = true; p.className = 'pick-f'; document.querySelector('.pick-f')?.remove(); document.body.append(p);   // (Safari can lose one that isn't on the page)
    p.accept = 'image/*'; p.onchange = async () => {
      const x = p.files[0]; if (!x) return; if (x.size > 4e7) { toast('That photo is too big. Try one under 40 MB'); return; }
      try {   // the middle square, small enough to keep
        const b = await createImageBitmap(x).catch(() => { throw new Error('That photo couldn’t be opened here. Try a JPEG or PNG'); }), n = Math.min(b.width, b.height); let d = '';
        for (const [z, q] of [[512, .86], [512, .72], [384, .7], [256, .7]]) { const c = document.createElement('canvas'); c.width = c.height = z; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, z, z); g.imageSmoothingQuality = 'high'; g.drawImage(b, (b.width - n) / 2, (b.height - n) / 2, n, n, 0, 0, z, z); d = c.toDataURL('image/jpeg', q); if (d.length < 19e4) break; }
        await change('POST', '/me/photo', { image: d }, 'Photo saved');
      } catch (e) { fail(e); }
    }; p.click();
  }
  const act = {
    devs: () => tip(matchMedia('(hover:hover)').matches || !$('#devs').matches(':popover-open')),
    peek(_, b) { const i = $('#pw'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.setAttribute('aria-pressed', on); b.title = on ? 'Hide password' : 'Show password'; b.innerHTML = on ? I.shut : I.eye; },
    shut() { try { sessionStorage.removeItem('tenner-want'); } catch {} if (BETA && !A.token()) { location.href = 'https://tenner.stream/'; return; } if (document.referrer.startsWith(location.origin + '/') && history.length > 1) history.back(); else location.href = './'; },
    in: () => mode('in'), up: () => mode('up'), remember(_, b) { remember = !remember; put('tenner-keep', remember ? null : '0'); b.setAttribute('aria-checked', remember); msg(remember ? '' : 'You’ll be signed out a few minutes after you close Tenner'); },
    async forgot() { const e = $('#em').value.trim(); if (!isMail(e)) { wrong($('#em'), 'Enter your email first, then press it again'); return; } await A.call('POST', '/auth/password/forgot', { email: e }); put('tenner-forgot', e.toLowerCase()); msg(`If there’s an account for ${e}, we’ve emailed it a link to choose a new password. Check your inbox (and junk). If you’ve asked a few times, use the newest one: we only send three an hour.`); },
    async resend() { if (Date.now() - (f.sent || 0) < 6e4) { msg('We’ve only just sent one. Give it a minute, and check your junk folder'); return; } await A.call('POST', '/auth/password/resend', { email: f.email }); f.sent = Date.now(); msg('Sent. It can take a minute to arrive'); },
    async passkey() { room(); if (f.mode === 'up') { const n = $('#nm').value.trim(); if (!n) { wrong($('#nm'), 'Add your name first'); return; } await passkeyNew(n); } else await passkeyIn().catch((e) => { throw e.status === 404 ? new Error(`That passkey isn’t linked to an account${BETA ? '' : '. Create one instead'}`) : e; }); },
    hue: (v) => change('PATCH', '/me', { hue: +v }), photo, photoOff: () => change('DELETE', '/me/photo', undefined, 'Photo removed'),
    async share(_, b) {
      const on = b.getAttribute('aria-checked') !== 'true', job = A.call('POST', '/me/share', { on }), { share_id: id } = await (on ? wait(I.watchlist, 'Please wait, activating your Watchlist link', job) : job);
      if (!me) return; me.user.share_id = id; put('tenner-account', JSON.stringify(me.user)); inside();
    },
    async copy(v) { toast(await navigator.clipboard.writeText(v).then(() => 'Link copied', () => 'Couldn’t copy the link')); },
    pkOff: (v) => confirm('Remove this passkey? You won’t be able to sign in with it any more.') && change('DELETE', `/me/passkeys/${encodeURIComponent(v)}`, undefined, 'Passkey removed'), async pkNew() { await passkeyNew().catch(async (e) => { if (e.status === 400) await A.call('GET', '/me'); throw e; }); await load(); toast('Passkey added'); },
    gOff: () => change('DELETE', '/me/google', undefined, 'Google unlinked'), verify: () => change('POST', '/me/verify', {}, `Sent. Check ${me.waiting || me.password}`),
    pw() { adding = !adding; inside(); if (adding) $(me.password ? '#wPw' : '#wEm').focus(); }, pwOff: () => confirm('Remove your password? You’ll sign in another way.') && change('DELETE', '/me/password', undefined, 'Password removed'),
    edit() { editing = !editing; inside(); if (editing) $('#acName').focus(); },
    again: () => load(true), sesOff: (v) => change('DELETE', `/me/sessions/${+v}`, undefined, 'Signed out on that device'), allOff: () => change('DELETE', '/me/sessions', undefined, 'Signed out everywhere else'),
    async settle(again) {   // again: taken up where a reload left it, so it ends where signing in would have
      if (choosing) return; choosing = true; const sorry = () => toast('The posters didn’t load. Check your connection');
      try {
        if (!await SET.ready()) { sorry(); return; }
        $('.app').classList.add('way-in'); still(true);
        // opened to change them: Back and Escape put it away, as Cancel does
        const change = again !== true; let back = false; const away = (e) => { if (e.type === 'keydown' && e.key !== 'Escape') return; back ||= e.type === 'popstate'; $('.jn-skip')?.click(); };
        if (change) { history.pushState({ pick: 1 }, ''); for (const n of ['popstate', 'keydown']) addEventListener(n, away); }
        const how = await SET.run($('.app'), hold.firstChild, change).catch(() => null); settling(null);
        if (change) { for (const n of ['popstate', 'keydown']) removeEventListener(n, away); if (!how && !back) history.back(); }
        if (again === true && A.token()) { const w = asked(), k = w?.save?.k; if (w) sessionStorage.removeItem('tenner-want'); location.replace(w?.list ? './#watchlist' : /^[mt]\d+$/.test(k) ? './?t=' + k : './'); return; }
        if (how) { location.href = './'; return; }
        $('.app').classList.remove('way-in'); SET.gone(); shown = ''; still(false);
        if (!A.token()) { f.note ||= 'You’ve been signed out on this device'; draw(); return; }
        if (how === null) sorry(); inside(); $('[data-a=settle]')?.focus({ preventScroll: true });
      } finally { choosing = false; still(false); }
    },
    del: () => window.tnFrame.part(),
  };
  const going = new Set();   // pressed again before it's been answered, a button does nothing: two presses were two emails
  main.addEventListener('click', async (e) => { const b = e.target.closest('[data-a]'), k = b && `${b.dataset.a} ${b.dataset.v}`; if (!b || going.has(k)) return; going.add(k); try { await act[b.dataset.a]?.(b.dataset.v, b); } catch (x) { fail(x, msg); } finally { going.delete(k); } });
  main.addEventListener('change', async (e) => { if (e.target.id !== 'acName') return; const name = e.target.value.trim(); if (!name) { e.target.value = me?.user.name || ''; return; } try { await change('PATCH', '/me', { name }, 'Saved'); } catch (x) { if (me && e.target.value.trim() === name) e.target.value = me.user.name || ''; fail(x); } });
  main.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') tip(!!e.target.closest('.sync')); }); main.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') tip(false); });
  main.addEventListener('focusin', (e) => { if (e.target.matches('.sync button:focus-visible')) tip(true); }); main.addEventListener('focusout', (e) => { if (e.target.matches('.sync button')) tip(false); }); main.addEventListener('scroll', () => tip(false), { passive: true });
  addEventListener('click', (e) => { if (!e.target.closest?.('.sync')) tip(false); }); addEventListener('keydown', (e) => { if (e.key === 'Escape') tip(false); });
  addEventListener('tn:locked', () => { if (!me && A.token() && !A.locked() && shown === 'me') load(); });
  for (const n of ['tn:out', 'tn:gone']) addEventListener(n, () => draw());   // (deleted on another device: the card says so, so the page needn't say you're signed out)
  addEventListener('tn:account', () => {
    if ((me || shown === 'me') && !A.token()) { f.note ||= 'You’ve been signed out on this device'; draw(); }   // ended on another device, or in another window
    else if (me && A.user() && A.user().created !== me.user.created) fresh();   // Back to this page, kept as it was, with somebody else signed in since
  });
  addEventListener('storage', (e) => { if (e.key === 'tenner-session' && (A.token() || shown === 'me')) fresh(); });

  const draw = () => { if (A.token() && f.mode !== 'reset' && f.mode !== 'confirm') { inside(); if (!me) load(); } else { me = null; load.said = 0; stats = ''; loves = null; adding = false; out(); } };
  const fresh = () => { me = null; stats = ''; loves = null; adding = false; draw(); };   // somebody else may be signed in now
  // an account you didn't ask for: someone else's link, or a family's shared computer. Yes, or straight back out of it
  const theirs = (d, who) => {
    const u = A.user(); if (u && u.created === d.user.created) return true;
    if (confirm(`This signs you in as ${who}${u ? `, in place of ${u.name || 'your account'}` : ' and adds what’s on this device to that account'}. Carry on?`)) return true;
    fetch(`${API}/auth/logout`, { method: 'POST', headers: { authorization: `Bearer ${d.token}` } }).catch(() => {}); return false;
  };
  // the links in Tenner's emails: #reset=…&e=… and #verify=…
  const h = new URLSearchParams(location.hash.slice(1)); if (h.has('reset') || h.has('verify')) history.replaceState(null, '', location.pathname);
  if (h.has('reset')) f = { mode: 'reset', token: h.get('reset'), email: h.get('e') || '' };
  // a reset link that's been used, or is over an hour old, says so before you've thought of a password
  if (h.has('reset')) A.call('POST', '/auth/password/reset', { token: h.get('reset') }).catch((e) => { if (/expired/.test(e.message) && f.mode === 'reset') { mode('in', { email: h.get('e') || '' }); msg('That link has been used or has expired. Press Forgot Password for a new one'); } });
  addEventListener('hashchange', () => { if (/^#(reset|verify)=/.test(location.hash)) location.reload(); });
  draw();
  if (halfway() && A.token()) A.sync().then(() => { if (A.token() && !window.tnStore.prefs.get().settled) act.settle(true); else { settling(null); if (asked()?.list) location.replace('./#watchlist'); } });
  if (location.hash === '#delete') { history.replaceState(null, '', location.pathname); if (A.token()) window.tnFrame.part(true); }   // from Settings (frame.js)
  if (h.has('verify')) A.call('POST', '/auth/password/verify', { token: h.get('verify'), ticket: get('tenner-ticket') }).then(async (d) => {
    const asked = !A.user() && !!d.verified && get('tenner-signup') === d.verified;
    if (asked) try { if (get('tenner-want')) sessionStorage.setItem('tenner-want', get('tenner-want')); } catch {}
    if ((asked || theirs(d, d.verified || d.user.name)) && await alone(d)) { window.tnFrame.toast('That’s your email confirmed'); await enter(d); }
  }).catch((e) => e.data?.needKey ? mode('confirm', { token: h.get('verify'), email: e.data.needKey }) : A.token() && e.status === 400 ? A.call('GET', '/me').then((d) => msg(d.password && d.password_ok && !d.waiting ? 'Your email is already confirmed' : 'That link has expired. Send a new one below'), (x) => msg(says(x))) : msg(says(e)));
})();
