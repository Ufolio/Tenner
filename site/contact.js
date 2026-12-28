// Contact: the form's message goes to our inbox through the accounts service (the same way as Send Feedback on Tenner TV). Nothing is kept.
(() => {
  const { esc } = window.tnFrame, { API } = window.tnStore, MAIL = 'support@tenner.stream';
  const $ = (q) => document.querySelector(q), form = $('#ctc'), say = form.querySelector('[role=status]'), b = form.querySelector('.pri'), box = $('#cText'), left = form.querySelector('.left'), calm = say.textContent;
  // what each subject asks for, in the space you write in
  const ASK = { Question: 'What would you like to know?', Idea: 'What would make Tenner better?', Problem: 'What went wrong? The title or page, and whether you’re on a phone or a computer, helps us find it.', Account: 'What do you need help with? Never send us your password.' };
  let about = 'Question'; box.placeholder = ASK[about];
  form.querySelector('.seg').addEventListener('click', (e) => { const t = e.target.closest('button'); if (!t) return; about = t.textContent; for (const x of t.parentNode.children) x.setAttribute('aria-pressed', x === t); box.placeholder = ASK[about]; });
  $('#cName').value = window.tnStore.account.user()?.name || '';
  try { const pic = localStorage.getItem('tenner-behind') || ''; if (/^\/[\w-]+\.(jpg|png)$/.test(pic)) $('.fcs>i').style.backgroundImage = `url(https://image.tmdb.org/t/p/w300${pic})`; } catch { /* storage off */ }
  // a line that needs something says so, until it's put right
  const wrong = (el, t) => { el.setAttribute('aria-invalid', 'true'); say.textContent = t; el.focus(); };
  form.addEventListener('input', (e) => { if (e.target.getAttribute('aria-invalid')) { e.target.removeAttribute('aria-invalid'); say.textContent = calm; } const n = 750 - box.value.length; left.textContent = n < 150 ? `${n} left` : ''; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); if (b.disabled) return;
    const [name, mail, text] = ['#cName', '#cMail', '#cText'].map((q) => $(q).value.trim());
    if (!name) return wrong($('#cName'), 'Add your name first.');
    if (!/^\S+@\S+\.\S+$/.test(mail)) return wrong($('#cMail'), mail ? 'Check your email address.' : 'Add your email so we can reply.');
    if (!text) return wrong(box, 'Write your message first.');
    b.disabled = true; say.textContent = 'Sending…';
    const all = `Contact form\nName: ${name}\nEmail: ${mail}\nAbout: ${about}\n\n${text}`;   // the service takes 1,000 characters: the boxes' own limits keep it under
    try {
      const r = await fetch(`${API}/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: all, page: '/contact', contact: { name, email: mail, text: `About: ${about}\n\n${text}` } }), signal: AbortSignal.timeout(15000) }); if (!r.ok) throw r;
const w = $('#write'); w.classList.add('sent'); w.innerHTML = `<span class="ok" aria-hidden="true">${window.tnFrame.I.tick}</span><h2 tabindex="-1">Message Sent</h2><p class="dim">Thank you, ${esc(name)}. We’ll reply to ${esc(mail)}, usually within 24hrs.</p>`; w.querySelector('h2').focus({ preventScroll: true }); w.scrollIntoView({ block: 'center', behavior: window.tnFrame.still() ? 'auto' : 'smooth' });
    } catch (x) {
      b.disabled = false; say.innerHTML = `${x?.status === 429 ? 'That’s a lot for one day.' : 'That didn’t send.'} <a class="link" href="mailto:${MAIL}?subject=${encodeURIComponent('Tenner')}&body=${encodeURIComponent(text)}">Email us instead</a>`;
    }
  });
})();
