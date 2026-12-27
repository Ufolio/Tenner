// Contact: the form's message goes to our inbox through the accounts service (the same way as Send Feedback on Tenner TV). Nothing is kept.
(() => {
  const { esc } = window.tnFrame, API = 'https://tenner-api.danseacroft.workers.dev', MAIL = 'support@tenner.stream';
  const $ = (q) => document.querySelector(q), form = $('#ctc'), say = form.querySelector('[role=status]'), b = form.querySelector('button');
  $('#cName').value = window.tnStore.account.user()?.name || '';
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); if (b.disabled) return;
    const [name, mail, text] = ['#cName', '#cMail', '#cText'].map((q) => $(q).value.trim());
    if (!name || !text) { say.textContent = 'Fill in your name and a message first.'; return; }
    b.disabled = true; say.textContent = 'Sending…';
    const all = `Contact form\nName: ${name}\nEmail: ${mail}\n\n${text}`;   // the service takes 1,000 characters: the boxes' own limits keep it under
    try {
      const r = await fetch(`${API}/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: all, page: '/contact', contact: { name, email: mail, text } }), signal: AbortSignal.timeout(15000) }); if (!r.ok) throw r;
      const box = $('#write'); box.innerHTML = `<h2 tabindex="-1">Message Sent</h2><p class="dim">Thank you, ${esc(name)}. We’ll reply to ${esc(mail)}, usually within a day.</p>`; box.firstChild.focus();
    } catch (x) {
      b.disabled = false; say.innerHTML = `${x?.status === 429 ? 'That’s a lot for one day.' : 'That didn’t send.'} <a class="link" href="mailto:${MAIL}?subject=${encodeURIComponent('Tenner')}&body=${encodeURIComponent(text)}">Email us instead</a>`;
    }
  });
})();
