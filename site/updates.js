// What's New: the release notes in updates.json, newest first
(async () => {
  const { esc } = window.tnFrame, log = document.getElementById('uLog'), day = (d) => { const x = new Date(`${d}T12:00:00Z`); return isNaN(x) ? '' : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); };
  try {
    const l = await (await fetch(`updates.json?v=${Date.now()}`)).json();
    log.innerHTML = l.map((u) => `<section id="v${esc(u.version)}"><div class="hd"><h2>${esc(u.title)}</h2><span class="r dim">${esc(u.version)}, ${esc(day(u.date))}</span></div>${u.changes?.length ? `<ul>${u.changes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}${u.notes ? `<p>${esc(u.notes)}</p>` : ''}</section>`).join('');
  } catch { log.innerHTML = '<p class="dim">The list couldn’t load. Check your connection and try again.</p>'; }
})();
