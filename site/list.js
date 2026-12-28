// Someone's shared Watchlist (list.html?u=…): anyone with the link can see it
(() => {
  const { esc, curl } = window.tnFrame, $ = (q) => document.querySelector(q), u = new URLSearchParams(location.search).get('u') || '', say = (t) => { $('#lsSub').textContent = t; };
  const none = (h, p, btn = '<a class="btn pri" href="./#browse">Browse</a>') => { say(''); $('#lsGrid').className = ''; $('#lsGrid').innerHTML = `<div class="none" role="alert"><h2>${h}</h2><p class="dim">${esc(p)}</p>${btn}</div>`; };
  if (!/^[\w-]{8,24}$/.test(u)) { none('Link Not Found', 'Check it’s the whole link, or ask for it again.'); return; }
  fetch(`${window.tnStore.API}/share/${u}`, { signal: AbortSignal.timeout?.(15e3) }).then(async (r) => {
    const lock = window.tnStore.get('tenner-lock') === '1', known = lock ? (await fetch('data/titles.json').then((x) => x.json())).items : {};   // (locked to U and PG, here too: a title with no rating to go by stays off)
    if (!r.ok && r.status !== 404) throw 0; const d = await r.json(); if (!r.ok) { none('No List Here', 'This list isn’t shared any more.'); return; }
    const l = d.list.filter((x) => /^[mt]\d{1,9}$/.test(x.k) && (!lock || ['U', 'PG'].includes(known[x.k]?.c))), n = d.name || 'Someone'; document.title = `${n}’s Watchlist · Tenner`; $('#lsH').textContent = `${n}’s Watchlist`; if (!l.length) { none('No Titles', lock && d.list.length ? 'Family Mode only shows titles rated U or PG, and there are none on this list.' : 'Nothing on it yet.'); return; } say(`${l.length} title${l.length === 1 ? '' : 's'}`);
    $('#lsGrid').innerHTML = l.map((x) => `<a class="card" href="./?t=${x.k}"><span class="ps">${/^https:\/\/image\.tmdb\.org\//.test(x.poster || '') ? `<img src="${esc(x.poster)}" alt="" loading="lazy" data-ok>` : `<b>${esc(curl(String(x.title || '')))}</b>`}</span><span class="cap"><span class="cp"><span class="nm">${esc(curl(String(x.title || '')))}</span><span class="sb">${esc([x.type === 'movie' ? 'Film' : 'Show', x.year].filter(Boolean).join(', '))}</span></span></span></a>`).join('');
  }).catch(() => { none('This List Didn’t Load', 'Check your connection, then try again.', '<a class="btn" href="">Try Again</a>'); addEventListener('online', () => location.reload()); });
})();
