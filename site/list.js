// Someone's shared Watchlist (list.html?u=…): anyone with the link can see it
(() => {
  const { esc } = window.tnFrame, $ = (q) => document.querySelector(q), u = new URLSearchParams(location.search).get('u') || '', say = (t) => { $('#lsSub').textContent = t; };
  if (!/^[\w-]{8,24}$/.test(u)) { say('This link doesn’t look right.'); return; }
  fetch(`${window.tnStore.API}/share/${u}`).then(async (r) => {
    const d = await r.json(); if (!r.ok) { say(d.error || 'This list isn’t shared any more.'); return; }
    const l = d.list || [], n = d.name || 'Someone'; document.title = `${n}’s Watchlist · Tenner`; $('#lsH').textContent = `${n}’s Watchlist`; say(l.length ? `${l.length} title${l.length === 1 ? '' : 's'}` : 'Nothing on it yet.');
    $('#lsGrid').innerHTML = l.filter((x) => /^[mt]\d{1,9}$/.test(x.k)).map((x) => `<a class="card" href="./?t=${x.k}"><span class="ps">${/^https:\/\//.test(x.poster || '') ? `<img src="${esc(x.poster)}" alt="" loading="lazy" data-ok>` : `<b>${esc(x.title)}</b>`}</span><span class="cap"><span class="cp"><span class="nm">${esc(x.title)}</span><span class="sb">${esc([x.type === 'movie' ? 'Film' : 'Show', x.year].filter(Boolean).join(', '))}</span></span></span></a>`).join('');
  }).catch(() => say('The list didn’t load. Check your connection.'));
})();
