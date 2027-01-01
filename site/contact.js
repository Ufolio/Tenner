// Contact: the form's message goes to our inbox through the accounts service.
// Unless you're signed in with that address, the service emails a link to it first, and the message comes to us once it's tapped (a day at most).
(() => {
  const { esc } = window.tnFrame, { API } = window.tnStore, MAIL = 'support@tenner.stream';
  const $ = (q) => document.querySelector(q), form = $('#ctc'), say = form.querySelector('[role=status]'), b = form.querySelector('.pri'), box = $('#cText'), left = form.querySelector('.left'), calm = say.textContent;
  // what each subject asks for, in the space you write in
  const ASK = { Question: 'What would you like to know?', Idea: 'What would make Tenner better?', Problem: 'What went wrong? The title or page, and whether you’re on a phone or a computer, helps us find it.', Account: 'What do you need help with? Never send us your password.' };
  let about = 'Question'; box.placeholder = ASK[about];
  form.querySelector('.seg').addEventListener('click', (e) => { const t = e.target.closest('button'); if (!t) return; about = t.textContent; history.replaceState({ about }, ''); for (const x of t.parentNode.children) x.setAttribute('aria-pressed', x === t); box.placeholder = ASK[about]; });
  [...form.querySelectorAll('.seg button')].find((x) => x.textContent === history.state?.about)?.click();   // back here: the boxes keep their words, and this its choice
  const me = window.tnStore.account.user()?.name || ''; $('#cName').value = me; addEventListener('tn:account', () => { if (me && !window.tnStore.account.user() && $('#cName').value === me) $('#cName').value = ''; });
  // what's half written is kept in this tab until it's sent, so a reload loses nothing
  const KEPT = 'tenner-draft', draft = (gone) => { try { if (gone || !box.value.trim()) sessionStorage.removeItem(KEPT); else sessionStorage.setItem(KEPT, box.value); } catch { /* storage off */ } }; try { box.value ||= sessionStorage.getItem(KEPT) || ''; } catch { /* storage off */ }
  // a line that needs something says so, until it's put right
  const wrong = (el, t) => { el.setAttribute('aria-invalid', 'true'); say.textContent = t; el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }); say.scrollIntoView({ block: 'nearest' }); };   // (what's wrong is read where you're looking, even in a short window)
  form.addEventListener('input', (e) => { if (e.target.getAttribute('aria-invalid')) { e.target.removeAttribute('aria-invalid'); say.textContent = calm; } const n = 750 - box.value.length; left.textContent = n < 150 ? `${n} left` : ''; draft(); });
  // what the sheet turns into: it stays the size it was, so nothing below it moves
  const done = (h, p, icon = 'tick', more = '') => { const w = $('#write'), I = window.tnFrame.I; w.style.minHeight = `${w.offsetHeight}px`; w.classList.add('sent'); w.innerHTML = `<span class="ok ${icon}" aria-hidden="true">${icon === 'tick' ? I.tick : $('.you .av').innerHTML}</span><h2 tabindex="-1">${h}</h2><p class="dim">${p}</p>${more}`; w.querySelector('h2').focus({ preventScroll: true }); w.scrollIntoView({ block: 'nearest', behavior: window.tnFrame.still() ? 'auto' : 'smooth' }); };
  // the link in the email we send to check an address: opening it sends the message that's been waiting
  const confirmed = async () => {
    const token = new URLSearchParams(location.hash.slice(1)).get('confirm'); if (!token) return; history.replaceState(null, '', location.pathname);
    done('Sending Your Message', 'One moment…', 'mail');
    const r = await fetch(`${API}/contact/confirm`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }), signal: AbortSignal.timeout?.(15000) }).catch(() => null);
    if (r?.ok && (await r.json().catch(() => null))?.ok) return done('Message Sent', 'Thank you. Your email is confirmed and we’ve got your message. We’ll reply, usually within 24 hours.');
    if (r?.status === 410) return done('That Link Doesn’t Work Any More', 'It may have run out, or your message has already reached us. If you haven’t heard back in a day or two, write to us again.', 'mail', '<a class="btn" href="contact.html">Write Again</a>');
    done('That Didn’t Send', 'Your message is still waiting. Check your connection, then try again.', 'mail', '<button type="button" class="btn pri">Try Again</button>'); $('#write .btn').onclick = () => { location.hash = `confirm=${token}`; };
  };
  addEventListener('hashchange', confirmed); confirmed();
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); if (b.disabled) return;
    const [name, mail, text] = ['#cName', '#cMail', '#cText'].map((q) => $(q).value.trim());
    if (!name) return wrong($('#cName'), 'Add your name first.');
    if (!/^\S+@\S+\.\S+$/.test(mail)) return wrong($('#cMail'), mail ? 'Check your email address.' : 'Add your email so we can reply.');
    if (!text) return wrong(box, 'Write your message first.');
    b.disabled = true; say.textContent = 'Sending…';
    const all = `Contact form\nName: ${name}\nEmail: ${mail}\nAbout: ${about}\n\n${text}`;   // the service takes 1,000 characters: the boxes' own limits keep it under
    try {
      const t = window.tnStore.account.token?.(), r = await fetch(`${API}/feedback`, { method: 'POST', headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: JSON.stringify({ text: all, page: '/contact', contact: { name, email: mail, text: `About: ${about}\n\n${text}` } }), signal: AbortSignal.timeout?.(15000) }); if (!r.ok) throw r;
      const d = await r.json(); if (!d.ok) throw 0;   // (not our service's own answer: it can't be said to have gone)
      draft(1);
      if (d.check) done('Check Your Inbox', `We’ve emailed ${esc(mail)}. Tap the link within a day to confirm it’s you and send your message. We’ll reply to that address.`, 'mail');
      else done('Message Sent', `Thank you, ${esc(name)}. We’ll reply to ${esc(mail)}, usually within 24 hours.`);
    } catch (x) {
      b.disabled = false; if (x?.status === 400) return wrong($('#cMail'), 'Check your email address.'); if (document.activeElement === document.body) b.focus({ preventScroll: true });
      say.innerHTML = `${x?.status === 429 ? 'That’s a lot for one day.' : 'That didn’t send.'} <a class="link" href="mailto:${MAIL}?subject=${encodeURIComponent('Tenner')}&body=${encodeURIComponent(text)}">Email us instead</a>`;
    }
  });
})();
