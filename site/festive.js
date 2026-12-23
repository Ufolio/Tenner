// The Christmas greeting: one card in the middle of the page, shown once to someone new to Tenner, 1 to 26 December.
// It waits for any other popup to close, and the privacy note waits for it (festive.css).
(() => {
  const now = new Date(), root = document.documentElement, KEY = `tenner-christmas-${now.getFullYear()}`;
  if (now.getMonth() !== 11 || now.getDate() > 26 || navigator.webdriver) return;
  try {
    // been here before: greeted already, has closed the privacy note, or is signed in
    if (['tenner-note-seen-2', 'tenner-session', KEY].some((k) => localStorage.getItem(k))) return;
  } catch { return; }   // nowhere to remember it, so it would come back on every page

  const flakes = Array.from({ length: 16 }, (_, i) =>
    `<i style="--x:${(i * 61.8) % 100}%;--s:${2 + (i % 3)}px;--d:${9 + (i * 7) % 8}s;--w:${(i * 5) % 17}s"></i>`).join('');

  function greet() {
    try { if (localStorage.getItem(KEY)) return; } catch { return; }   // shown in another tab meanwhile
    if (document.hidden || document.querySelector('dialog[open]')) { setTimeout(greet, 1500); return; }
    document.body.insertAdjacentHTML('beforeend', `<dialog class="mine-dlg yule" id="yule" aria-labelledby="yuleH" aria-describedby="yuleP" closedby="any"><form method="dialog">
      <span class="yule-snow" aria-hidden="true">${flakes}</span>
      <span class="yule-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5.2 15.7 10h-1.6l3.7 4.6h-2.1l3 3.9H5.3l3-3.9H6.2L9.9 10H8.3z" fill="currentColor"/><path d="M12 18.5v2.7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="m12 1.6.8 1.7 1.8.2-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.2z" fill="#ffd36b"/></svg></span>
      <h2 id="yuleH" tabindex="-1" autofocus>Merry Christmas</h2>
      <p id="yuleP">Wishing you a very merry Christmas from all of us at Tenner.</p>
      <button class="btn btn-tinted" value="ok">Continue</button>
    </form></dialog>`);
    const card = document.getElementById('yule');
    root.classList.add('yule-on');
    card.addEventListener('close', () => { root.classList.remove('yule-on'); card.remove(); }, { once: true });
    card.showModal();
    try { localStorage.setItem(KEY, '1'); } catch { /* shown, just not remembered */ }
  }
  setTimeout(greet, 1200);
})();
