// The frame round every page: icons, the sidebar and the phone's tabs. tenner.js draws the main site inside it; the
// account, About, Privacy and shared-list pages carry <body data-page> and have it put round them here.
(() => {
  'inert' in HTMLElement.prototype || Object.defineProperty(HTMLElement.prototype, 'inert', { configurable: true, get() { return this.hasAttribute('inert'); }, set(v) { this.toggleAttribute('inert', !!v); } });   // (Safari 15.4)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // outside words in the site's own quotes and apostrophes: ’90s, ‘’Allo ’Allo!’, 5′11″
  const curl = (s) => /['"]/.test(s) ? s.replace(/''/g, '"').replace(/(\d)'(\s?\d{1,2})"/g, '$1′$2″').replace(/(^|[\s([{—–/‘'-])"/g, '$1“').replace(/"/g, '”').replace(/(^|[^\p{L}\d])'(?=(\d0s|til|tis|twas|em|cause|allo|ave|bout|n)(?![\p{L}\d])|\d\d(?!['\p{L}\d]|[^']*\S'(?![\p{L}\d])))/giu, '$1’').replace(/(^|[\s([{—–/“-])'(?=\S)/g, '$1‘').replace(/'/g, '’') : s;
  // a long name that comes in capitals is written like the rest (site-worker/index.js and scripts/title.mjs do the same)
  const unshout = (x) => x.length < 12 || !/ /.test(x) || x !== x.toUpperCase() || x === x.toLowerCase() ? x : x.toLowerCase().replace(/(^|[^\p{L}’'])(\p{L}+)/gu, (m, a, w, i) => /^(bts|lego|tv|uk|usa?|ufc|wwe|bbc|nba|nfl|dc|fbi|cia|ii|iii|iv|vi|vii|viii)$/.test(w) ? a + w.toUpperCase() : i && a === ' ' && /^(a|an|and|at|for|in|of|on|or|the|to)$/.test(w) ? m : a + w[0].toUpperCase() + w.slice(1));
  let xAt, xmas;   // (worked out once a minute)
  // the day it is in the UK, 2026-12-25: an hour on from Greenwich between the last Sundays of March and October. (The browser's own date tools take
  // a slower computer a tenth of a second to get ready, so nothing on the way to the first page asks for them)
  const ukDate = (d) => { const t = +new Date(d), y = new Date(t).getUTCFullYear(), last = (m) => { const e = Date.UTC(y, m, 31, 1); return e - new Date(e).getUTCDay() * 864e5; }; return new Date(t >= last(2) && t < last(9) ? t + 36e5 : t).toISOString().slice(0, 10); };
  const XMAS = () => { const t = Math.floor(Date.now() / 6e4); if (t !== xAt) { const [, m, d] = ukDate((t + 1) * 6e4).split('-').map(Number); xAt = t; xmas = m === 12 && d <= 26; } return xmas; };   // Christmas goes at 23:59 on Boxing Day, UK time, and is back on 1 December
  const svg = (p, z = 18) => `<svg width="${z}" height="${z}" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const GRID = '<rect x="2.5" y="2.5" width="5.5" height="5.5" rx="1.500"/><rect x="10" y="2.500" width="5.500" height="5.500" rx="1.500"/><rect x="2.500" y="10" width="5.500" height="5.500" rx="1.500"/><rect x="10" y="10" width="5.500" height="5.500" rx="1.500"/>';
  const I = {
    christmas: svg('<path d="M9 1.800l3.200 4.400h-1.700l3.300 4.300h-1.900l3.100 3.700H3l3.100-3.700H4.200l3.300-4.300H5.800zM9 14.200v2"/>'),
    about: svg('<circle cx="9" cy="9" r="6.500"/><path d="M9 8.500v3.800M9 5.700v.1"/>'), gear: svg('<path d="M2.500 5.500h6M13 5.500h2.500M2.500 12.500H5M9.500 12.500h6"/><circle cx="10.800" cy="5.500" r="2.200"/><circle cx="7.200" cy="12.500" r="2.200"/>'), find: svg('<circle cx="8" cy="8" r="5"/><path d="M11.800 11.800L15.500 15.500"/>', 16),
    filter: svg('<path d="M2.500 5h13M5 9h8M7.500 13h3"/>'), all: svg(GRID, 20), prev: svg('<path d="M11 4L6 9l5 5"/>', 16), next: svg('<path d="M7 4l5 5-5 5"/>', 16), grip: svg('<path d="M2 5.500h14M2 9h14M2 12.500h14"/>', 18), phone: svg('<rect x="5" y="1.800" width="8" height="14.400" rx="2"/><path d="M8 13.800h2"/>'), tablet: svg('<rect x="3.200" y="1.800" width="11.600" height="14.400" rx="2"/><path d="M7.500 13.800h3"/>'), laptop: svg('<rect x="3.200" y="3.500" width="11.600" height="8" rx="1.500"/><path d="M1.500 14.300h15"/>'), share: svg('<path d="M9 11V2.500M6 5l3-3 3 3M5.500 8h-2v7.500h11V8h-2"/>', 16),
    user: svg('<circle cx="9" cy="6.200" r="3"/><path d="M3.200 15.200c.7-3 2.900-4.400 5.800-4.400s5.100 1.400 5.800 4.400"/>'), tv: svg('<rect x="1.900" y="5.700" width="14.200" height="9.800" rx="2.200"/><path d="M5.700 1.900L9 5.500l3.300-3.600"/>'), film: svg('<path d="M2 8.400h14v5.100a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 8.400l-.6-2.900 13-3.400.7 2.700zM6 4.300l2 2.300M10.300 3.200l2 2.300"/>'),
    out: svg('<path d="M11 5.500V4a1.500 1.500 0 0 0-1.500-1.500h-5A1.500 1.500 0 0 0 3 4v10a1.500 1.500 0 0 0 1.500 1.500h5A1.500 1.500 0 0 0 11 14v-1.500M7.500 9H16M13.500 6.500 16 9l-2.500 2.500"/>'),
    shield: svg('<path d="M9 2.500l5.500 2v4c0 3.600-2.300 6-5.500 7.200C5.800 14.500 3.500 12.100 3.500 8.500v-4z"/><path d="M9 6.300v3M9 11.600v.1"/>'), bell: svg('<path d="M9 2.500c2.700 0 4.200 2 4.200 4.600 0 2.800 1.300 3.500 1.300 5.200h-11c0-1.700 1.300-2.400 1.300-5.200C4.800 4.500 6.300 2.500 9 2.500zM7.500 15h3"/>'), data: svg('<path d="M9 2.500v8M5.800 7.500L9 10.700l3.200-3.200M3 12v3h12v-3"/>'), key: svg('<circle cx="7" cy="5.200" r="2.800"/><path d="M1.800 15c.3-3 2.400-4.800 5.200-4.800 1 0 1.900.2 2.700.7"/><circle cx="13.500" cy="9.800" r="2"/><path d="M13.500 11.800v4.400M13.500 14.300h1.600"/>'), x: svg('<path d="M5 5l8 8M13 5l-8 8"/>', 16),
    down: svg('<path d="M5.500 10V3h7a1.600 1.600 0 0 1 1.600 1.300l.9 4A1.600 1.600 0 0 1 13.400 10.200H10l.5 3.100c.2 1-.4 1.700-1.200 1.700L5.500 10zM5.500 3h-3v7h3"/>', 16), loved: svg('<path fill="currentColor" d="M9 15S2.500 11.300 2.500 6.900A3.400 3.400 0 0 1 9 5.500a3.400 3.400 0 0 1 6.500 1.400C15.500 11.300 9 15 9 15z"/>', 16),
    star: svg('<path fill="currentColor" d="M9 1.900l2.150 4.450 4.900.65-3.580 3.400.89 4.860L9 12.900l-4.360 2.360.89-4.860L1.950 7l4.900-.65z"/>', 18), heart: svg('<path d="M9 15S2.500 11.300 2.500 6.900A3.400 3.400 0 0 1 9 5.500a3.400 3.400 0 0 1 6.500 1.400C15.500 11.300 9 15 9 15z"/>', 16), cup: svg('<path d="M5.500 2.500h7v5a3.500 3.500 0 0 1-7 0zM5.500 4H3v1.200a2.500 2.500 0 0 0 2.700 2.500M12.500 4H15v1.200a2.500 2.500 0 0 1-2.700 2.500M9 11v4M6 15.500h6"/>', 20),
    family: svg('<circle cx="6.500" cy="5.300" r="2.600"/><path d="M1.800 15.200c.2-3.600 1.900-5.300 4.700-5.300 1.200 0 2.200.3 3 .9"/><circle cx="12.900" cy="9.600" r="1.800"/><path d="M9.600 15.200c.2-2.100 1.400-3.200 3.300-3.200s3.100 1.100 3.300 3.200"/>'),
    insta: svg('<rect x="2.500" y="2.500" width="13" height="13" rx="3.800"/><circle cx="9" cy="9" r="3.100"/><path d="M12.600 5.400v.01"/>'),
    eye: svg('<path d="M1.800 9S4.400 4 9 4s7.200 5 7.200 5-2.600 5-7.200 5S1.800 9 1.800 9z"/><circle cx="9" cy="9" r="2.200"/>'), shut: svg('<path d="M1.800 9S4.400 4 9 4s7.200 5 7.200 5-2.600 5-7.200 5S1.800 9 1.800 9z"/><circle cx="9" cy="9" r="2.200"/><path d="M3 15.500L15 2.500"/>'),
    tick: svg('<path d="M4 9.500l3.500 3.500L14 5.500"/>', 14), plus: svg('<path d="M9 3.500v11M3.500 9h11"/>', 14),
    dots: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg>',
    more: '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3" cy="8" r="1.400"/><circle cx="8" cy="8" r="1.400"/><circle cx="13" cy="8" r="1.400"/></svg>',
    play: '<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M3 1.200v9.600L10.500 6z"/></svg>', pause: '<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2.500 1.500h2.500v9H2.500zM7 1.500h2.500v9H7z"/></svg>',
  };
  // each page's own icon, the same in the menu and the phone's bar: an outline, and a solid one for the page you're on
  const TI = {
    home: ['<path d="M3.9 11.1c0-.7.3-1.3.8-1.7l6-5.1a2 2 0 0 1 2.6 0l6 5.1c.5.4.8 1 .8 1.7v6.6a2.4 2.4 0 0 1-2.4 2.4H6.3a2.4 2.4 0 0 1-2.4-2.4z"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M9.85 11.2c0-.78.84-1.25 1.5-.85l3.9 2.35c.65.39.65 1.31 0 1.7l-3.9 2.35c-.66.4-1.5-.07-1.5-.85z"/>',
      '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M3.05 11.1c0-.93.4-1.75 1.1-2.35l6-5.1a2.85 2.85 0 0 1 3.7 0l6 5.1c.7.6 1.1 1.42 1.1 2.35v6.6a3.25 3.25 0 0 1-3.25 3.25H6.3a3.25 3.25 0 0 1-3.25-3.25zM9.85 11.2c0-.78.84-1.25 1.5-.85l3.9 2.35c.65.39.65 1.31 0 1.7l-3.9 2.35c-.66.4-1.5-.07-1.5-.85z"/>'],
    top10: ['<path d="M8.4 20.1V5.9a2 2 0 0 1 2-2h3.2a2 2 0 0 1 2 2v14.2M8.4 10.4H5.7a1.8 1.8 0 0 0-1.8 1.8v6.1a1.8 1.8 0 0 0 1.8 1.8h12.6a1.8 1.8 0 0 0 1.8-1.8v-3.1a1.8 1.8 0 0 0-1.8-1.8h-2.7"/><path d="M11.3 8.6l1.2-.9v5.2"/>',
      '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M7.95 5.9a2.85 2.85 0 0 1 2.85-2.85h2.4a2.85 2.85 0 0 1 2.85 2.85v15.05h-8.1zM13.4 7.4a.9.9 0 0 0-1.44-.72l-1.3.98a.9.9 0 0 0 .94 1.52v4.2a.9.9 0 0 0 1.8 0z"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M6.65 9.55v11.4H5.6a2.55 2.55 0 0 1-2.55-2.55v-6.3A2.55 2.55 0 0 1 5.6 9.55zM17.35 12.55h1.05a2.55 2.55 0 0 1 2.55 2.55v3.3a2.55 2.55 0 0 1-2.55 2.55h-1.05z"/>'],
    new: ['<path d="M6.7 5.3h10.6a2.8 2.8 0 0 1 2.8 2.8v9.2a2.8 2.8 0 0 1-2.8 2.8H6.7a2.8 2.8 0 0 1-2.8-2.8V8.1a2.8 2.8 0 0 1 2.8-2.8zM8.2 3.85v2.9M15.8 3.85v2.9"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 9.2q0.84 3.36 4.2 4.2q-3.36 0.84 -4.2 4.2q-0.84 -3.36 -4.2 -4.2q3.36 -0.84 4.2 -4.2z"/>',
      '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M8.2 3a.85.85 0 0 1 .85.85v.6h5.9v-.6a.85.85 0 0 1 1.7 0v.6h.65a3.65 3.65 0 0 1 3.65 3.65v9.2a3.65 3.65 0 0 1-3.65 3.65H6.7a3.65 3.65 0 0 1-3.65-3.65V8.1A3.65 3.65 0 0 1 6.7 4.45h.65v-.6A.85.85 0 0 1 8.2 3zM12 8.3q0.94 3.76 4.7 4.7q-3.76 0.94 -4.7 4.7q-0.94 -3.76 -4.7 -4.7q3.76 -0.94 4.7 -4.7z"/>'],
    calendar: ['<path d="M6.7 5.3h10.6a2.8 2.8 0 0 1 2.8 2.8v9.2a2.8 2.8 0 0 1-2.8 2.8H6.7a2.8 2.8 0 0 1-2.8-2.8V8.1a2.8 2.8 0 0 1 2.8-2.8zM8.2 3.85v2.9M15.8 3.85v2.9M3.9 9.7h16.2"/><path fill="currentColor" stroke="none" d="M7.4 13.1a1 1 0 1 0 2 0a1 1 0 1 0 -2 0zM11 13.1a1 1 0 1 0 2 0a1 1 0 1 0 -2 0zM14.6 13.1a1 1 0 1 0 2 0a1 1 0 1 0 -2 0zM7.4 16.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0zM11 16.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0z"/>',
      '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M8.2 3a.85.85 0 0 1 .85.85v.6h5.9v-.6a.85.85 0 0 1 1.7 0v.6h.65a3.65 3.65 0 0 1 3.65 3.65v.5H3.05v-.5A3.65 3.65 0 0 1 6.7 4.45h.65v-.6A.85.85 0 0 1 8.2 3zM3.05 10.1h17.9v7.2a3.65 3.65 0 0 1-3.65 3.65H6.7a3.65 3.65 0 0 1-3.65-3.65zM7.3500000000000005 13.1a1.05 1.05 0 1 0 2.1 0a1.05 1.05 0 1 0 -2.1 0zM10.95 13.1a1.05 1.05 0 1 0 2.1 0a1.05 1.05 0 1 0 -2.1 0zM14.549999999999999 13.1a1.05 1.05 0 1 0 2.1 0a1.05 1.05 0 1 0 -2.1 0zM7.3500000000000005 16.5a1.05 1.05 0 1 0 2.1 0a1.05 1.05 0 1 0 -2.1 0zM10.95 16.5a1.05 1.05 0 1 0 2.1 0a1.05 1.05 0 1 0 -2.1 0z"/>'],
    tonight: ['<path d="M6.7 3.9h10.6a2.8 2.8 0 0 1 2.8 2.8v7.6a2.8 2.8 0 0 1-2.8 2.8H6.7a2.8 2.8 0 0 1-2.8-2.8V6.7a2.8 2.8 0 0 1 2.8-2.8zM8.4 20.1h7.2"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M11.2 6.3a3.9 3.9 0 1 0 4.37 5.15a3.35 3.35 0 0 1 -4.37 -5.15z"/>',
      '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M6.7 3.05h10.6a3.65 3.65 0 0 1 3.65 3.65v7.4a3.65 3.65 0 0 1-3.65 3.65H6.7a3.65 3.65 0 0 1-3.65-3.65V6.7A3.65 3.65 0 0 1 6.7 3.05zM11.2 6a4 4 0 1 0 4.48 5.28a3.44 3.44 0 0 1 -4.48 -5.28z"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M8.4 19.25h7.2a.85.85 0 0 1 0 1.7H8.4a.85.85 0 0 1 0-1.7z"/>'],
    browse: ['<rect x="3.9" y="3.9" width="6.3" height="6.3" rx="1.7"/><rect x="3.9" y="13.8" width="6.3" height="6.3" rx="1.7"/><rect x="13.8" y="13.8" width="6.3" height="6.3" rx="1.7"/><rect x="14.15" y="4.35" width="5.5" height="5.5" rx="1.7" transform="rotate(45 16.9 7.1)"/>',
      '<rect x="3.05" y="3.05" width="7.95" height="7.95" rx="2.4" fill="currentColor" stroke="none"/><rect x="3.05" y="13" width="7.95" height="7.95" rx="2.4" fill="currentColor" stroke="none"/><rect x="13" y="13" width="7.95" height="7.95" rx="2.4" fill="currentColor" stroke="none"/><rect x="13.3" y="3.5" width="7.2" height="7.2" rx="2.5" transform="rotate(45 16.9 7.1)" fill="currentColor" stroke="none"/>'],
    collections: ['<rect x="3.9" y="7.6" width="11.4" height="12.5" rx="2.6"/><path d="M8.3 4.7c.5-.5 1.200-.8 2-.8h7a2.800 2.800 0 0 1 2.800 2.800v7.600c0 1.100-.6 2-1.500 2.500"/>',
      '<rect x="3.05" y="7" width="12.700" height="13.950" rx="3.200" fill="currentColor" stroke="none"/><path d="M8.3 4.7c.5-.5 1.200-.8 2-.8h7a2.800 2.800 0 0 1 2.800 2.800v7.600c0 1.100-.6 2-1.500 2.500"/>'],
    watchlist: ['<path d="M5.2 6.7a2.8 2.8 0 0 1 2.8-2.8h8a2.8 2.8 0 0 1 2.8 2.8v12.2c0 1-1.1 1.55-1.9.95L12 16.3l-4.9 3.55c-.8.6-1.9.05-1.9-.95z"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M9.85 7.9c0-.78.84-1.25 1.5-.85l3.9 2.35c.65.39.65 1.31 0 1.7l-3.9 2.35c-.66.4-1.5-.07-1.5-.85z"/>',
      '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M4.35 6.7A3.65 3.65 0 0 1 8 3.05h8a3.65 3.65 0 0 1 3.65 3.65v12.2c0 1.7-1.9 2.65-3.25 1.65L12 17.35l-4.4 3.2c-1.35 1-3.25.05-3.25-1.65zM9.85 7.9c0-.78.84-1.25 1.5-.85l3.9 2.35c.65.39.65 1.31 0 1.7l-3.9 2.35c-.66.4-1.5-.07-1.5-.85z"/>'],
  };
  const ico = (k, on = 0, z = 22) => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${TI[k][+on]}</svg>`;
  for (const k in TI) I[k] = ico(k, 0, 20);

  const NAV = [['home', 'Home'], ['top10', 'Top 10'], ['new', 'New'], ['tonight', 'Tonight'], ['browse', 'Browse'], ['watchlist', 'Watchlist']];
  const pages = () => XMAS() ? [...NAV, ['christmas', 'Christmas']] : NAV;
  const to = (k) => k === 'home' ? '' : `#${k}`, count = () => window.tnStore?.get('tenner-lock') === '1' ? 0 : window.tnStore?.saved.due().length || 0;
  // signed out, Watchlist goes by way of Sign In, and signing in ends there (see account.js)
  const link = (k, n, now) => k === 'watchlist' && window.tnStore && !window.tnStore.account.token() ? `<a href="account.html?in&amp;to=watchlist" ${now === k ? 'aria-current="page"' : ''}>${ico(k, now === k)}${n}</a>` : `<a href="./${to(k)}" data-a="go" data-v="${to(k)}" ${now === k ? 'aria-current="page"' : ''}>${TI[k] ? ico(k, now === k) : I[k] || I.gear}${n}</a>`;
  const brand = '<a class="brand" href="./" data-a="go" data-v=""><img src="icon-96.png" alt="">Tenner</a>';
  // the bell (bell.js), for everybody
  const bell = (l = window.tnFrame.bells?.()) => { return l ? `<button type="button" class="btn sq" data-bell aria-haspopup="dialog" aria-expanded="false" aria-label="${l}" title="Notifications">${I.bell}</button>` : ''; };
  // your account, at the top right beside the bell on every page: Sign In, then your picture, which opens the panel below (small: in the phone's header)
  const face = (u, c) => /^https:|^data:image/.test(u.picture || '') ? `<img class="av ${c}" src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer">` : `<span class="av ${c}" aria-hidden="true" style="--h:${+(u.hue ?? 210) || 0}">${esc([...String(u.name || 'Account').trim()][0]?.toUpperCase() || '?')}</span>`;
  const me = (small, now) => {
    const u = window.tnStore?.account.user(), b = small ? bell() : ''; if (!u) return now === 'account' ? '' : `${b}<a class="btn pri in-now" href="account.html?in">Sign In</a>`;
    return `${b}<button type="button" class="btn sq" data-me aria-haspopup="dialog" aria-expanded="false" aria-label="Your account" title="Your Account">${I.user}</button>`;
  };
  // two rows of posters that drift behind the top of Settings and the account page. Repeated, so they never run out
  const wall = (l) => { const n = Math.ceil(l.length / 2), row = (x) => x.length > 5 ? `<div>${[...x, ...x, ...x, ...x].map((p) => `<img src="https://image.tmdb.org/t/p/w342${esc(p)}" alt="" loading="lazy" decoding="async">`).join('')}</div>` : ''; return `<div class="wall" aria-hidden="true">${row(l.slice(0, n))}${row(l.slice(n))}</div>`; };
  // the picture across the top of Settings and the account page on computers (the owner's): one of the titles you love. dear: the newest of them first
  const splash = (bd) => `<div class="splash" aria-hidden="true">${bd ? `<img src="https://image.tmdb.org/t/p/w1280${esc(bd)}" alt="" loading="lazy" decoding="async">` : ''}</div>`;
  const dear = () => Object.entries(window.tnStore.stars.map()).filter(([, v]) => v?.[0]).sort((a, b) => b[1][1] - a[1][1]).map(([k]) => k);
  // What You've Watched: { films, eps, hours, saved, genres: [[name, score]], on: [[service, score]] }
  const tally = (m, service) => {
    const bars = (h, l, name) => l.length ? `<div><h3>${h}</h3>${l.map(([k, n]) => `<div class="li" data-k="${esc(k)}">${name(k)}<span class="bar"><i style="transform:scaleX(${(n / l[0][1]).toFixed(3)})"></i></span></div>`).join('')}</div>` : '';
    return `<div class="sums">${[[m.films, m.films === 1 ? 'film watched' : 'films watched'], [m.eps, m.eps === 1 ? 'episode watched' : 'episodes watched'], [m.hours, m.hours === 1 ? 'hour watched' : 'hours watched'], [m.saved, 'on your Watchlist']].map(([n, w]) => `<div><b>${(+n || 0).toLocaleString('en-GB')}</b><span class="dim">${w}</span></div>`).join('')}</div>${m.genres.length ? `<div class="favs">${bars('Favourite Genres', m.genres, (g) => `<span class="cp">${esc(g.replace(' & ', ' and '))}</span>`)}${bars('Where You Watch Most', m.on, service)}</div>` : '<p class="dim">Mark what you’ve watched, or tick off episodes, and your favourites build up here.</p>'}`;
  };
  const family = () => { const on = window.tnStore?.get('tenner-lock') === '1'; return `<button type="button" class="fam-m" role="switch" aria-checked="${on}" data-a="lock" data-v="" aria-describedby="fam-tip">${I.family}<span>Family Mode</span><span class="sw"></span></button>`; };
  const NAMES = { m81: 'Nausicaä of the Valley of the Wind' };   // what a title's known as here, where the film database has it under another name
  const INSTA = 'https://www.instagram.com/tenner.stream/';   // Tenner's own account: in the left menu, and on phones at the top beside Search
  const insta = `<a class="btn sq" href="${INSTA}" target="_blank" rel="noopener" aria-label="Tenner on Instagram" title="Instagram">${I.insta}</a>`;
  const foot = (now) => `${link('settings', 'Settings', now)}<a href="about.html"${/^(about|contact)$/.test(now) ? ' aria-current="page"' : ''}>${I.about}About</a><a href="${INSTA}" target="_blank" rel="noopener">${I.insta}Instagram</a>${family()}`;
  const nav = (now) => pages().map(([k, n]) => link(k, n, now)).join('');   // (the Calendar and Collections are in your picture's panel, the owner's. The Watchlist is in both: visitors couldn't find it there alone)
  // the buttons at the end of a named line say what they're for: Remove isn't enough when it's one of three. n is the line's name, b its buttons
  const named = (n, b) => b.replace(/>([^<>]+)<\/button>/g, (m, l) => { const w = l.replace('…', ''); n = n.replace(/<[^>]*>/g, ''); return ` aria-label="${n.toLowerCase().startsWith(w.toLowerCase()) ? n : `${w}: ${n}`}"${m}`; });
  // the search box's last word changes every few seconds: not while you're in it, out of sight, or with animations off
  const HINTS = ['cast member', 'series', 'film'], html = document.documentElement; let hint = 0; html.dataset.hint = 0;
  setInterval(() => { if (!document.hidden && !still() && [...document.querySelectorAll('.hint')].some((x) => x.offsetWidth)) html.dataset.hint = hint = (hint + 1) % HINTS.length; }, 3000);
  const HINT = `<span class="hint" aria-hidden="true">Search for a <span>${HINTS.map((x) => `<i class="hw">${x}</i>`).join('')}</span></span>`;
  // what's in a panel arrives a moment after it, one after another from the top, on a spring
  const GLIDE = CSS.supports('transition-timing-function', 'linear(0,1)') ? 'linear(0,.23 9%,.62 20%,.88 30%,1.01 41%,1.035 52%,1.02 68%,1)' : 'cubic-bezier(.3,1.25,.4,1)';
  const flow = (l) => { if (still()) return; const low = innerWidth < 761;   /* (a sheet comes up, so what's in it does too) */ [...l].slice(0, 12).forEach((e, i) => { e.animate([{ opacity: 0, transform: `translateY(${low ? 22 : -14}px) scale(.97)` }, { opacity: 1, transform: 'none' }], { duration: 620, delay: 60 + i * 32, easing: GLIDE, fill: 'backwards' }); const p = e.querySelector('.pc'); if (p) p.animate([{ transform: 'scale(.6)' }, { transform: 'none' }], { duration: 700, delay: 110 + i * 32, easing: GLIDE, fill: 'backwards' }); }); };
  // a panel that's a sheet on phones: dragged down by its top it follows the finger, and shuts if it's thrown or pulled far enough. A tap beside it only shuts it
  const sheet = (box, top) => {
    let g = null, ate = 0, shut = -1e4; const low = () => innerWidth < 761, open = () => box.matches(':popover-open');
    box.addEventListener('pointerdown', (e) => { g = low() && e.isPrimary && e.target.closest(top) && !e.target.closest('button,a') ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, d: 0 } : null; });
    box.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id) return; const dy = e.clientY - g.y;
      if (!g.on) { if (Math.abs(e.clientX - g.x) > 10 || dy < -10) { g = null; return; } if (dy < 5) return; g.on = true; g.from = new DOMMatrix(getComputedStyle(box).transform).m42; box.style.transition = 'none'; try { box.setPointerCapture(g.id); } catch { /* already lifted */ } }
      const ms = Math.max(1, e.timeStamp - (g.at || g.t)); g.v = (g.v || 0) * .4 + (dy - (g.last || 0)) / ms * .6; g.last = dy; g.at = e.timeStamp; g.d = Math.max(0, g.from + dy); box.style.transform = `translateY(${g.d}px)`;
    });
    const lift = (e) => { const w = g; if (!w || e.pointerId !== w.id) return; g = null; if (!w.on) return; box.style.transition = box.style.transform = ''; const v = e.timeStamp - w.at > 90 ? 0 : w.v; if (e.type === 'pointerup' && (v > .5 || (w.last > 110 && v > -.3)) && open()) box.hidePopover(); };
    box.addEventListener('pointerup', lift); box.addEventListener('pointercancel', lift); box.addEventListener('toggle', (e) => { if (e.newState === 'closed') { g = null; shut = performance.now(); box.style.transition = box.style.transform = ''; } });
    // the page behind it is out of reach of VoiceOver and the Tab key too, until it starts to go
    const pane = document.querySelector('.pane'); box.addEventListener('toggle', (e) => { if (e.newState === 'open' && low()) pane.inert = true; }); box.addEventListener('beforetoggle', (e) => { if (e.newState === 'closed') pane.inert = false; }); addEventListener('resize', () => { if (open()) pane.inert = low(); });
    addEventListener('pointerdown', (e) => { ate = low() && !box.contains(e.target) && (open() || (performance.now() - shut < 400 && !e.target.closest('[data-bell],[data-me]'))) ? e.timeStamp : 0; }, true);
    addEventListener('click', (e) => { if (ate && e.detail && e.timeStamp - ate < 900) { e.preventDefault(); e.stopPropagation(); } ate = 0; }, true);
  };
  const back = `<button type="button" class="btn bk" data-k="bk" data-a="back" data-v="">${I.prev}<span>Back</span></button>`;
  const side = (now, inside) => `${inside ? back : ''}${brand}<button type="button" class="find" data-find aria-label="Search shows, films and people">${I.find}<span class="fw">Search</span>${HINT}</button><nav class="nav" aria-label="Pages">${nav(now)}</nav><div class="nav foot">${foot(now)}</div>`;
  // the phone's bar: an icon with its word under it (the owner's: people asked for the words back)
  const tabs = (now) => NAV.map(([k, n]) => `${link(k, '', now).split('>')[0]}>${ico(k, k === now, 24)}<span>${n}</span></a>`).join('');
  const still = () => { try { if (localStorage.getItem('tenner-motion') === '0') return true; } catch { /* storage off */ } return matchMedia('(prefers-reduced-motion: reduce)').matches; };
  const lite = () => { const c = navigator.connection; return !!c && (c.saveData || /2g|3g/.test(c.effectiveType)); };
  // About's pictures: the No. 1 for the top, one for each box from nine to one, ten posters, and more for the wall
  function aboutPics(d = {}) {
    const art = (u, size) => { const m = /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+(\/[\w-]+\.(?:jpg|png|webp))$/.exec(u || ''); return m && `https://image.tmdb.org/t/p/${size}${m[1]}`; };
    const shows = d.overall?.tv || [];
    const one = shows.find((x) => art(x.backdrop, 'w300')), phone = matchMedia('(max-width: 760px)').matches, had = new Set(one && [one.backdrop]);   // a phone's boxes stand tall, so theirs are cropped round whoever's in them
    const wides = [d.overall?.movie, shows, ...(d.services || []).flatMap((c) => [c.movie, c.tv])].flatMap((l) => l || []).filter((x) => x.backdrop && !had.has(x.backdrop) && had.add(x.backdrop)).map((x) => ({ k: x.type[0] + x.id, src: art(x.backdrop, phone ? 'w600_and_h900_face' : 'w1280') })).filter((x) => x.src);
    const top = d.first || shows[0];   // the UK's No. 1 show, inside About's big 1
    return { one: one?.id === top?.id ? one : null, screen: one && art(one.backdrop, 'w600_and_h900_face'), haze: one && `${art(one.backdrop, 'w300')}?haze`,   // an address of its own: the plain one may be kept in a form that can't be read
      posters: shows.map((x) => art(x.poster, 'w342')).filter(Boolean).slice(0, 10), many: [...new Set((d.services || []).flatMap((c) => [...(c.tv || []), ...(c.movie || [])]).map((x) => art(x.poster, 'w342')?.split('w342')[1]).filter(Boolean))].slice(10, 34), wides };
  }
  // titles like this one, best first, out of pool: the ones TMDB's members liked as well (also: their keys), then the closest in kind, of the same sort and about the same age
  const kindOf = new WeakMap(), kinds = (t) => { let k = kindOf.get(t.g); if (!k) kindOf.set(t.g, k = new Set(t.g.flatMap((g) => g.split(/ & | and /)).map((g) => g === 'Science Fiction' ? 'Sci-Fi' : g))); return k; };   // (worked out once for each list of genres)
  // (said: what else is known of each, added to its score)
  function alike(me, pool, also = [], said = () => 0) {
    const mine = kinds(me), at = new Map(also.map((k, i) => [k, i])), need = Math.min(2, mine.size), out = [];
    for (const t of pool) { if (t.k === me.k) continue; const g = kinds(t), n = [...g].filter((x) => mine.has(x)).length, i = at.get(t.k); if (i === undefined && (n < need || !(t.r >= 6.5))) continue; out.push([t, (i === undefined ? 0 : 60 - i) + n * 14 / (mine.size + g.size - n) + (t.type === me.type ? 2 : 0) + (+t.r || 5) + said(t.k) - Math.min(3, Math.abs((t.year || 2000) - (me.year || 2000)) / 12)]); }
    return out.sort((a, b) => b[1] - a[1]).map(([t]) => t);
  }
  // the charts, for the pages of their own: with Family Mode on, only what's rated U or PG
  const locked = () => window.tnStore?.get('tenner-lock') === '1';
  async function charts(o) {
    const get = (n) => fetch(`data/${n}.json`, o).then((r) => { if (!r.ok) throw 0; return r.json(); }), d = await get('trending'); if (!locked()) return d;
    const c = (await get('titles')).items || {}, only = (x) => ({ ...x, ...Object.fromEntries(['tv', 'movie'].map((k) => [k, (x?.[k] || []).filter((t) => /^(U|PG)$/.test(c[k[0] + t.id]?.c))])) });
    const on = (d.services || []).map(only), all = (k) => [...new Map([only(d.overall), ...on].flatMap((x) => x[k]).map((x) => [x.id, x])).values()];   // (few of the ten are: each service's own fill it up)
    return { ...d, first: d.overall?.tv?.[0], overall: { tv: all('tv'), movie: all('movie') }, services: on };
  }
  // said once, for every page: the services in their usual order, a count with its word, what Base64 from a link or a passkey holds, and the UK chart's posters
  const SERVICES = [['netflix', 'Netflix'], ['disney', 'Disney+'], ['prime', 'Prime Video'], ['hbomax', 'HBO Max'], ['paramount', 'Paramount+'], ['appletv', 'Apple TV'], ['now', 'NOW'], ['discovery', 'Discovery+'], ['free', 'Free to Watch']];
  const num = (n) => n >= 0 && n < 1000 && n % 1 === 0 ? `${n}` : n.toLocaleString('en-GB'), many = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
  const chartWall = () => charts().catch(() => null).then((d) => { const l = ['tv', 'movie'].flatMap((k) => d?.overall?.[k] || []).map((x) => String(x.poster || '').match(/\/[\w-]+\.(?:jpg|png|webp)$/)?.[0]).filter(Boolean).slice(0, 20), w = document.querySelector('.wall'); if (l.length && w) w.outerHTML = wall(l); });   // (no connection: the page does without them)
  window.tnFrame = { SERVICES, num, many, bytes, chartWall, flow, sheet, back, ico, esc, curl, unshout, I, hint: HINT, NAMES, insta, pages, XMAS, ukDate, side, tabs, brand, bell, me, face, wall, splash, dear, tally, named, still, aboutPics, alike, charts };
  // once this page has loaded and gone quiet, About's script and pictures are fetched, so it's ready to go. Not on a slow connection or with data saver on
  // resolves once every picture on the screen is in (looked at ten times a second), or after so long
  const quiet = window.tnFrame.quiet = (most) => new Promise((done) => { const end = Date.now() + most, look = () => { if (Date.now() > end || ![...document.images].some((i) => { if (i.complete || (i.checkVisibility && !i.checkVisibility({ contentVisibilityAuto: true }))) return false; const r = i.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; })) done(); else setTimeout(look, 100); }; look(); });
  const src = document.currentScript.src;
  if (!document.querySelector('.ab')) addEventListener('load', () => setTimeout(async () => {
    await quiet(2e4); if (lite() || document.hidden) return;
    try {
      const p = aboutPics(await charts({ cache: 'force-cache' }));
      fetch(src.replace('frame.js', 'about.js'), { priority: 'low' }).catch(() => {});
      const todo = [p.screen, p.haze, ...p.posters, p.wides[0]?.src].filter(Boolean);
      const next = () => { const u = todo.shift(); if (!u) return; const i = new Image(); i.fetchPriority = 'low'; if (u === p.haze) i.crossOrigin = 'anonymous'; i.onload = i.onerror = next; i.src = u; };
      next(); next();   // two at a time, behind anything the page itself wants
    } catch { /* no connection: About fetches its own */ }
  }, 3000));
  // a touch opens something only if it was meant as a tap: the finger stayed put, the page wasn't moving, and what it lifts from is what it
  // pressed. Phones allow a slip of 15 pixels or so, which made the start of a scroll open whatever was under it
  let tap = null, rolled = [], opened = null;
  const what = (x) => { const l = x?.closest?.('a[href],[data-a]'); return l ? [l.getAttribute('href'), l.dataset.a, l.dataset.v].join('|') : ''; };
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') { tap = null; return; } if (!e.isPrimary) { if (tap) tap.no = true; return; }
    const now = Date.now(); tap = { x: e.clientX, y: e.clientY, on: e.target, what: what(e.target), no: rolled.some(([el, t]) => now - t < 100 && el.contains(e.target)) || (!!opened && now - opened.t < 400 && Math.hypot(e.clientX - opened.x, e.clientY - opened.y) < 30 && (opened.from !== location.href || (opened.what !== what(e.target) && !e.target.closest('[data-a=skip]')))) };   // (the second of a double tap, on what the first one brought under the finger)
  }, { capture: true, passive: true });
  addEventListener('pointermove', (e) => { if (tap && e.isPrimary && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) tap.no = true; }, { capture: true, passive: true });
  addEventListener('scroll', (e) => { const now = Date.now(); rolled = [...rolled.filter(([el, t]) => el !== e.target && now - t < 100), [e.target, now]]; }, { capture: true, passive: true });
  // the second click of a double click is for what was there at the first: never for something that's only just come up in its place
  let first = null, face1 = ''; const ctl = 'button,a,summary,label,input,select,textarea';
  addEventListener('click', (e) => {
    if (!e.isTrusted) return; const b = e.target.closest?.(ctl) || null; if (e.detail < 2) { first = b; face1 = b?.innerHTML; return; }
    if (b && !b.matches('[data-do=step]') && (b !== first || b.innerHTML !== face1)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  addEventListener('click', (e) => {
    const g = tap; tap = null; if (!g || !e.isTrusted || !e.detail) return;   // a mouse, a key, or our own code
    if (g.no || g.what !== what(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); } else opened = { t: Date.now(), from: location.href, x: g.x, y: g.y, what: g.what };
  }, true);
  // Sign Out, on every page: it asks first. Your Watchlist and the rest go with you (leave() in store.js)
  addEventListener('click', (e) => {
    const u = e.target.closest?.('[data-out]') && window.tnStore.account.user(); if (!u) return;
    const [d, shut] = window.tnFrame.note(`${face(u, 'big')}<h2 id="noteH">Sign Out of Tenner?</h2><p class="dim" id="noteP">Everything’s saved to your account, ready for when you’re back.</p><div class="both"><button type="button" class="btn" data-p="stay">Stay</button><button type="button" class="btn pri" data-p="go">Sign Out</button></div>`);
    d.classList.add('outs'); d.setAttribute('aria-describedby', 'noteP'); d.addEventListener('click', (x) => { const b = x.target.closest('[data-p]'); if (!b) return; shut(); if (b.dataset.p === 'go') window.tnStore.account.leave(); });
  });
  // the picture behind a computer's frosted sidebar: the splash on Home now, and every other page keeps the last one
  let want = '';
  const wash = window.tnFrame.wash = (p) => {
    const a = document.querySelector('.glows'), src = /^\/[\w-]+\.(jpg|png)$/.test(p || '') && `https://image.tmdb.org/t/p/w300${p}`, to = `url("${src}")`, had = () => a.style.getPropertyValue('--wash');
    if (!src || to === (want || had())) return; want = to;
    const put = () => {
      if (want !== to) return; const old = had(); a.style.setProperty('--wash', to); a.classList.add('on'); if (!old || still() || innerWidth < 761) return;
      const x = document.createElement('i'); x.className = 'was'; x.style.setProperty('--wash', old); a.append(x);   // the old colour fades out over the new: only its opacity changes, so nothing is blurred again on the way
      const f = x.animate({ opacity: [1, 0] }, { duration: 800, easing: 'ease' }); f.onfinish = f.oncancel = () => x.remove();
    };
    if (!had()) put(); else { const i = new Image(); i.src = src; i.decode().then(put, put); }
    try { sessionStorage.setItem('tenner-wash', p); } catch { /* storage off */ }
  };
  try { wash(sessionStorage.getItem('tenner-wash')); } catch { /* storage off */ }
  // the lit button's pill flows to the one you pick, wherever buttons stand in a group: it reaches for its new place before it lets go of the old one, then
  // springs back to size. The pill is the button's own :before, so at rest there's nothing to keep in step. Between two lines of buttons it goes straight over
  const SPRING = window.tnFrame.SPRING = /* past its place by a little, and back */ !window.CSS?.supports?.('transition-timing-function', 'linear(0,1)') ? 'cubic-bezier(.2,1.1,.3,1)' : 'linear(0,.014,.053,.111,.184,.266,.354,.443,.53,.612,.688,.757,.817,.868,.911,.945,.973,.993,1.008,1.018,1.025,1.028,1.028,1.027,1.024,1.021,1.017,1.014,1.01,1.008,1.005,1.003,1.001,1)';
  const GROUPS = '.sh-n,.gens,.tabs,.bl-o', LIT = '[aria-pressed=true],[aria-current=page]', SIDES = ['left', 'top', 'width', 'height'];
  const pill = (b, by) => { const c = getComputedStyle(b, ':before'), r = b.getBoundingClientRect(), [x, y, w, h] = SIDES.map((k) => parseFloat(c[k])); return [x + r.left - by.left, y + r.top - by.top, w, h]; };
  const calmly = (b) => b.getAnimations({ subtree: true }).forEach((a) => { if (a.id === 'pill') a.cancel(); });
  new MutationObserver((l) => {
    const was = new Map(); for (const { target: b, oldValue: v } of l) { const g = /^(true|page)$/.test(v) && !b.matches(LIT) && b.closest(GROUPS + ',.seg'); if (g) was.set(g, b); }
    for (const [g, a] of was) {
      const b = g.querySelector(LIT); if (!b) { calmly(a); continue; } if (g.matches('.seg')) { unfold(g, a, b); continue; }
      const by = b.getBoundingClientRect(), p = pill(a, by); calmly(a); calmly(b); if (still() || !p[2]) continue;   // (from wherever it had got to, if you're quick)
      const q = pill(b, by), at = (z, o) => ({ ...Object.fromEntries(SIDES.map((k, i) => [k, `${z[i]}px`])), ...o }), n = [0, 1].map((i) => Math.min(p[i], q[i])), both = [0, 1].map((i) => Math.max(p[i] + p[i + 2], q[i] + q[i + 2]) - n[i]);
      const over = Math.abs(p[0] - q[0]) > 9 && Math.abs(p[1] - q[1]) > 9; if (p.every((v, i) => Math.abs(v - q[i]) < 1)) continue;
      b.animate(over ? [at(p), at(q)] : [at(p, { easing: 'cubic-bezier(.3,0,.4,1)' }), at([...n, ...both], { offset: .38, easing: SPRING }), at(q)], { id: 'pill', duration: 520, easing: over ? SPRING : 'linear', pseudoElement: '::before' });
    }
  }).observe(document.body, { subtree: true, attributeFilter: ['aria-pressed', 'aria-current'], attributeOldValue: true });
  // a switch (.seg): the name of what you pick unfolds as the last one's folds away, and one lit piece flows across from the old to the new, its front edge
  // quicker than its back, so it stretches and gathers itself. (SOFT: the room past a name where it fades out as it opens.) All of it hangs on where the buttons are at that moment, and a second tap carries on from there
  const LAST = 760, spring = (z, w) => { const d = w * Math.sqrt(1 - z * z); return (t) => 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + z * w / d * Math.sin(d * t)); }, OPEN = spring(.8, 13), FRONT = spring(.72, 17), BACK = spring(.84, 11.5), mix = (a, b, k) => a + (b - a) * k;
  const flows = new WeakMap(), unfold = (g, a, b) => {
    const B = [...g.children], L = B.map((x) => x.querySelector('.sl')), SOFT = 8, W = L.map((l) => l.firstElementChild.offsetWidth - SOFT), to = B.indexOf(b), from = B.indexOf(a), was = flows.get(g), at = was && was.run[0].currentTime, mid = at < LAST && was.run[0].playState === 'running' ? was.look(at) : null;
    was?.run.forEach((x) => x.cancel()); flows.delete(g); if (still() || !b.offsetWidth) return;
    const bare = b.offsetWidth - W[to], gap = parseFloat(getComputedStyle(g).columnGap) || 0, w0 = mid ? mid.w : W.map((w, i) => i === from ? w : 0), edge = (w, i) => { let x = 0; for (let n = 0; n < i; n++) x += bare + w[n] + gap; return [x, x + bare + w[i]]; };
    const right = mid ? edge(w0, to)[0] > mid.lit[0] : to > from;
    const look = (ms) => { const t = ms / 1000, w = w0.map((v, i) => Math.max(0, mix(v, i === to ? W[i] : 0, OPEN(t)))), o = mid ? mid.lit : edge(w, from), n = edge(w, to); return { w, lit: [mix(o[0], n[0], (right ? BACK : FRONT)(t)), mix(o[1], n[1], (right ? FRONT : BACK)(t))] }; };
    const all = Array.from({ length: LAST / 20 + 1 }, (_, i) => look(i * 20)), run = [g.animate(all.map(({ lit: [l, r] }) => ({ left: `${l}px`, width: `${r - l}px`, opacity: 1 })), { duration: LAST, pseudoElement: '::after' }), b.animate([{ opacity: 0 }, { opacity: 0 }], { duration: LAST, pseudoElement: '::before' })];
    L.forEach((l, i) => { if (i !== to && !w0[i]) return; run.push(l.animate(all.map(({ w }) => ({ width: `${w[i] * (1 + SOFT / W[i])}px`, marginRight: `${-SOFT * w[i] / W[i]}px` })), { duration: LAST }));
      const o = Math.min(1, w0[i] / W[i]); run.push(l.animate(i === to ? [{ opacity: o }, { opacity: 1 }] : [{ opacity: o }, { opacity: 0 }], i === to ? { duration: 280, delay: 50, fill: 'backwards', easing: 'ease-out' } : { duration: 240, easing: 'ease-out' })); });
    flows.set(g, { look, run });
  };
  // where picking a choice draws a whole new page, its switch is a new one too: that starts as the old one stood, and unfolds from there
  let flip = null; addEventListener('click', (e) => { const b = !still() && e.target.closest?.('.seg button[aria-pressed=false]'), g = b && b.parentNode; flip = b && { g, was: [...g.children].findIndex((x) => x.matches(LIT)), ...b.dataset }; }, true);
  addEventListener('click', () => {   // (after everything else has heard it, so this comes straight after the page is drawn)
    if (!flip) return; const { g, was, a, v } = flip; flip = null;
    requestAnimationFrame(() => {
      if (!a || g.isConnected) return; const n = [...document.querySelectorAll('.seg button[aria-pressed=true]')].find((x) => x.dataset.a === a && x.dataset.v === v && x.offsetWidth), o = n?.parentNode.children[was]; if (o && o !== n) unfold(n.parentNode, o, n);
    });
  });
  // something folding away: what's below it glides to its new place, from wherever it is now, while what's opened fades in. `at` is the
  // part that folds, `turn` opens or shuts it, and what it returns is what's just been shown
  window.tnFrame.fold = (at, turn) => {
    if (still()) { turn(); return; }
    const below = []; for (let n = at; n && !n.matches('main'); n = n.parentElement) for (let x = n.nextElementSibling; x; x = x.nextElementSibling) below.push([x, x.getBoundingClientRect().top]);
    const shown = turn(); for (const [x] of below) x.getAnimations().forEach((a) => { if (a.id === 'fold') a.cancel(); });
    const now = below.map(([x]) => x.getBoundingClientRect().top);
    below.forEach(([x, was], i) => { const d = Math.max(-innerHeight, Math.min(innerHeight, was - now[i])); if (Math.abs(d) > 1 && Math.min(was, now[i]) < innerHeight) x.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { id: 'fold', duration: shown ? 300 : 240, easing: shown ? 'cubic-bezier(.4,0,.2,1)' : 'cubic-bezier(.3,.8,.3,1)' }); });
    if (shown) shown.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 100, fill: 'backwards', easing: 'ease-out' });
  };
  addEventListener('click', (e) => { const d = !e.defaultPrevented && e.target.closest?.('summary')?.parentElement; if (!d) return; e.preventDefault(); window.tnFrame.fold(d, () => { d.open = !d.open; return d.open && d.querySelector(':scope>:not(summary)'); }); });
  // a dialog goes as softly as it came (.bye in the styles), by its buttons, a click outside or Escape
  // closed while it's still arriving, it turns round from where it's got to: its entrance is held there first. `box` is the part that moves
  const bye = window.tnFrame.bye = (d, box = d) => {
    const { transform, opacity } = getComputedStyle(box); Object.assign(box.style, { animation: 'none', transition: 'none', transform, opacity }); box.getAnimations().forEach((a) => a.cancel()); box.getBoundingClientRect();
    box.style.transition = box.style.transform = box.style.opacity = ''; d.classList.add('bye');
  };
  // `may` says whether a click outside closes it. Its own margins aren't outside it, nor is letting go there, nor the second of the two clicks that opened it
  const soft = window.tnFrame.soft = (d, may = () => true) => {
    d.shut = () => { if (d.classList.contains('bye')) return; bye(d); setTimeout(() => d.close(), still() ? 0 : 200); };
    let out = false; d.addEventListener('pointerdown', (e) => { const r = d.getBoundingClientRect(); out = e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); });
    d.addEventListener('click', (e) => { if (e.target === d && out && e.detail < 2 && may()) d.shut(); });
    d.addEventListener('cancel', (e) => { if (e.target === d) { e.preventDefault(); d.shut(); } }); return d.shut;
  };
  // a line that says what's just been done, on the pages tenner.js doesn't draw
  let said = 0; window.tnFrame.toast = (m) => {
    const l = document.querySelector('.live'); clearTimeout(said); l.innerHTML = `<div class="toast">${esc(m)}</div>`;
    said = setTimeout(() => { l.firstChild.classList.add('bye'); said = setTimeout(() => { l.innerHTML = ''; }, still() ? 0 : 240); }, 4000);
  };
  // turning Family Mode off takes a sum, so it takes a grown-up. Resolves with whether they got it right
  window.tnFrame.grown = () => new Promise((done) => {
    const a = 6 + Math.floor(Math.random() * 4), b = 6 + Math.floor(Math.random() * 7); let ok = false;
    const [d, shut] = note(`<h2 id="noteH">Ask a Grown-Up</h2><p class="dim" id="noteP">To turn Family Mode off, what’s ${a} times ${b}?</p><form novalidate><input class="in" inputmode="numeric" autocomplete="off" maxlength="3" aria-label="${a} times ${b}"><p class="dim" role="status"></p><div class="both"><button class="btn pri">Turn Off</button><button type="button" class="btn" data-p="no">Cancel</button></div></form>`);
    d.className = 'ask part sure'; d.setAttribute('aria-describedby', 'noteP'); const i = d.querySelector('input'); i.focus(); d.addEventListener('close', () => done(ok));
    d.addEventListener('click', (e) => { if (e.target.closest('[data-p]')) shut(); });
    d.addEventListener('submit', (e) => { e.preventDefault(); if (+i.value === a * b) { ok = true; shut(); } else { d.querySelector('[role=status]').textContent = i.value ? 'Not quite. Have another go' : 'Type the answer'; i.select(); } });
  });
  // a phone's bar holds a different set of buttons on each page: whatever doesn't fit gives way, the least needed first, until the rest does (the rules are beside .in-now in tenner.css)
  const GIVES = ['word', 'xmas', 'ig', 'back', 'bell'];
  window.tnFrame.fit = (top) => {
    const m = top.querySelector('.mob'); if (!m?.offsetWidth) return;
    const id = [innerWidth, document.fonts?.status, ...[...m.children].map((x) => x.className + (x.getAttribute('href') || '') + x.textContent)].join('|'); if (top.fitFor === id) return; top.fitFor = id;
    const last = [...m.children].filter((x) => !x.matches('.tt')).at(-1), over = () => last.offsetLeft + last.offsetWidth > m.offsetWidth - 7; let n = 0;   // (8px is the bar's own margin)
    top.dataset.tight = ''; while (n < GIVES.length && over()) top.dataset.tight = GIVES.slice(0, ++n).join(' ');
  };
  // every popup opens the same way: over the page, with the focus on the popup itself, so no button's outlined until Tab is pressed
  const show = window.tnFrame.show = (d) => { document.querySelector('.app').append(d); d.tabIndex = -1; d.showModal(); d.focus(); };
  const note = window.tnFrame.note = (html, may) => {
    document.querySelector('.note-card')?.remove(); const d = document.createElement('dialog'); d.className = 'ask note-card'; d.dataset.q = ''; d.setAttribute('aria-labelledby', 'noteH'); d.innerHTML = html;
    const shut = soft(d, may), away = () => { if (may?.() ?? true) shut(); }; addEventListener('popstate', away);   // (Back: a question never stays up over another page)
    d.addEventListener('close', () => { removeEventListener('popstate', away); d.remove(); }); show(d); return [d, shut];
  };
  // the card that says you're signed in or out, on whichever page you're on. The ring round its X runs down as its five seconds do
  const card = (h, t) => {
    const [d, shut] = note(`<button type="button" class="btn sq" aria-label="Close" title="Close">${I.x}<svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16.500" pathLength="100"/></svg></button><span class="ok" aria-hidden="true">${I.tick}</span><h2 id="noteH">${esc(h)}</h2><p class="dim" id="noteP">${esc(t)}</p>`), end = setTimeout(shut, 5000);
    d.setAttribute('aria-describedby', 'noteP'); d.addEventListener('close', () => clearTimeout(end)); d.addEventListener('click', (e) => { if (e.target.closest('.btn')) shut(); });
  };
  // the same card while something is switched on: it stays for three seconds, or until it's done if that's longer, and goes at once if it fails
  window.tnFrame.wait = async (icon, h, job) => {
    const [d, shut] = note(`<span class="ok go" aria-hidden="true">${icon}<svg class="ring" viewBox="0 0 68 68"><circle cx="34" cy="34" r="32.500" pathLength="100"/></svg></span><h2 id="noteH">${esc(h)}</h2>`), gone = new Promise((r) => d.addEventListener('close', r));
    try { await Promise.all([job, new Promise((r) => setTimeout(r, 3000))]); } finally { shut(); await gone; }
    return job;
  };
  // Delete Account, from Settings or the Account page: first what you'd be giving up, then the device's own question, then it's gone and you're back on Home
  // (it has to be sure it's you first, which only the Account page can ask: from Settings you're taken there, to `go` on with it)
  window.tnFrame.part = (go) => {
    const st = window.tnStore, A = st.account, n = st.saved.due().length, far = Object.keys(st.progress.all()).length;
    let busy = false; const [d, shut] = note(`<h2 id="noteH">Are You Sure You Want to Go?</h2><p class="dim" id="noteP">Your account is free, with no adverts. Here’s what you’d be giving up. You can save a backup first, under Your Data in Settings.</p><ul>${[
      [I.watchlist, 'Your Watchlist', n ? `${many(n, 'title')}, on every device` : 'Save anything, and see it on every device'],
      [I.tv, 'Your place in every show', far ? `You’re following ${many(far, 'show')}` : 'Pick up where you left off'],
      [I.bell, 'Alerts worth having', 'New episodes, new arrivals and what’s leaving soon'],
      [I.heart, 'Picks chosen for you', 'From what you watch and love'],
      [I.gear, 'Your hearts, notes and settings', 'Kept safe, and the same everywhere'],
    ].map(([i, h, t]) => `<li>${i}<span class="cp">${h}<span class="dim nt">${t}</span></span></li>`).join('')}</ul><p class="q">Would you like to keep your account?</p><p class="dim" role="status"></p><div class="both"><button type="button" class="btn pri" data-p="stay">Yes, Keep My Account</button><button type="button" class="btn red" data-p="go">No, I’d Still Like to Delete It</button></div>`, () => !busy);
    d.className = 'ask part'; d.setAttribute('aria-describedby', 'noteP'); const say = (m) => { d.querySelector('[role=status]').textContent = m; };
    // while it's deleting it stays put: a second Escape (or Android's Back) closes a dialog whatever 'cancel' says, so it comes straight back
    d.addEventListener('cancel', (e) => { if (busy) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    d.addEventListener('close', (e) => { if (busy) { e.stopImmediatePropagation(); d.style.animation = 'none'; d.showModal(); d.focus(); } }, true);
    const off = () => { if (!busy && !A.token()) shut(); };   // signed out in another window
    addEventListener('tn:account', off); d.addEventListener('close', () => removeEventListener('tn:account', off));
    d.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-p]'); if (busy || d.classList.contains('bye')) return; if (b?.dataset.p === 'stay') { shut(); return; } if (!b) return;
      busy = true; d.querySelectorAll('.btn').forEach((x) => { x.disabled = true; }); say('One moment…');
      try {
        await A.call('POST', '/me/prove', {}).catch((x) => { if (x.status !== 404) throw x; });   // (404: the accounts service from before it asked)
        if (!confirm('Delete your Tenner account? Everything in it goes for good, on every device. This cannot be undone.')) { busy = false; shut(); return; }
        say('Deleting your account…'); await A.drop();
      } catch (x) {
        busy = false; if (x.data?.prove && !A.prove) { location.href = 'account.html#delete'; return; }
        d.querySelectorAll('.btn').forEach((y) => { y.disabled = false; }); b.focus(); if (x.status === 423) { shut(); return; }
        say(x.data?.prove ? 'Your account hasn’t been deleted.' : x.status === 401 ? 'You’ve been signed out on this device, so nothing was deleted. Sign in again first.' : `Your account hasn’t been deleted. ${x.status ? x.message : 'Check your connection, then try again'}.`); return;
      }
      try { sessionStorage.setItem('tenner-gone', '1'); sessionStorage.removeItem('tenner-draft'); sessionStorage.removeItem('tenner-want'); } catch { /* storage off */ } location.replace('./');
    });
    if (go) d.querySelector('[data-p=go]').click();
  };
  // a locked account: this covers whatever page you're on until it's unlocked, or you sign out. It can't be closed
  let cover = null;
  window.tnFrame.held = (on, again, out) => {
    if (!on) { const d = cover; cover = null; d?.close(); return; } if (cover) return;
    const d = cover = document.createElement('dialog'); d.className = 'barred'; d.setAttribute('aria-labelledby', 'heldH'); d.setAttribute('aria-describedby', 'heldP');
    d.innerHTML = `<div>${svg('<rect x="4" y="8" width="10" height="7.500" rx="2"/><path d="M6 8V5.500a3 3 0 0 1 6 0V8"/>', 44)}<h1 id="heldH">Your Account Is Locked</h1><p class="dim" id="heldP">Tenner Support has locked your account. You’re still signed in, but you can’t use Tenner until it’s unlocked. Nothing in your account has been deleted.</p><p class="dim">If you think this is a mistake, reach out to support at <a class="link" href="mailto:support@tenner.stream">support@tenner.stream</a>.</p><div class="acts"><button type="button" class="btn" data-h="out">Sign Out</button><button type="button" class="btn pri" data-h="again">Check Again</button></div><p class="dim" role="status"></p><a class="link" href="https://tenner.stream/legal.html">Privacy and Terms</a></div>`;
    d.addEventListener('cancel', (e) => e.preventDefault()); d.addEventListener('close', () => { if (cover === d) { d.showModal(); d.focus(); } else d.remove(); });
    d.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-h]'); if (!b) return; if (b.dataset.h === 'out') return out();
      const p = d.querySelector('[role=status]'); b.disabled = true; p.textContent = ''; const ok = await again().then(() => true, (x) => x.status === 423); b.disabled = false; if (d.open && !d.contains(document.activeElement)) b.focus(); if (cover === d) p.textContent = ok ? 'It’s still locked.' : 'No connection. Try again.';
    });
    document.querySelectorAll('dialog[open]').forEach((x) => x.close()); show(d);
  };
  const lockedNow = () => { const a = window.tnStore?.account; if (a && !['legal', 'contact'].includes(document.body.dataset.page)) window.tnFrame.held(a.locked(), () => a.call('GET', '/me'), () => a.leave()); };   // (Privacy and Terms can always be read, and Contact always reached)
  addEventListener('tn:locked', lockedNow); addEventListener('pageshow', (e) => { if (e.persisted) lockedNow(); }); lockedNow();
  // the page scrolls inside .body, and a popup inside its .sh-b, so the scrolling keys need the focus there: after a click in the menu or the strip, or as a popup opens, it's given it
  addEventListener('keydown', (e) => {
    if (!/^( |PageDown|PageUp|ArrowDown|ArrowUp|Home|End)$/.test(e.key) || e.metaKey || e.ctrlKey || e.altKey) return;
    const p = HTMLElement.prototype.showPopover && [...document.querySelectorAll('[popover]:not(.tip)')].find((x) => x.matches(':popover-open'));   // a panel's open: the keys are for its own list, never the page behind it
    if (p) { const l = [p, ...p.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(x).overflowY)) || p; if (!l.contains(document.activeElement)) { l.tabIndex = -1; l.focus({ preventScroll: true }); } return; }
    const d = [...document.querySelectorAll('dialog[open]')].at(-1), box = (d || document).querySelector(d ? '.sh-b' : '.body'), a = document.activeElement;
    if (!box || box.contains(a) || a.matches('input,select,textarea') || (e.key === ' ' && a.matches('button'))) return;
    if (d) box.tabIndex = -1; box.focus({ preventScroll: true });
  }, true);
  // Tab to something half out of a row that scrolls sideways, and the row brings the rest of it in (the browser only does that for what's wholly out of sight)
  addEventListener('focusin', (e) => { const x = e.target; if (!x.matches('a:focus-visible,button:focus-visible')) return; x.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (x.getBoundingClientRect().right > innerWidth) x.scrollIntoView({ block: 'nearest', inline: 'start' }); });   // (start: where the row's own snapping would keep it)
  // signing in leaves a mark (account.js), so the page you come back to can welcome you
  const gone = () => card('Your account has been deleted.', 'Thanks for being part of Tenner.'); addEventListener('tn:gone', gone);   // (tn:gone: it was deleted on another device)
  const hello = () => { try { if (sessionStorage.getItem('tenner-gone')) { sessionStorage.removeItem('tenner-gone'); gone(); return; } } catch { /* storage off */ } };
  addEventListener('tn:in', hello); addEventListener('pageshow', (e) => { if (e.persisted) dispatchEvent(new Event('tn:account')); hello(); });
  // a page change can overtake the last one's fade, which the browser then drops: nothing to report
  for (const n of ['pageswap', 'pagereveal']) addEventListener(n, (e) => { for (const k of ['ready', 'finished']) e.viewTransition?.[k].catch(() => {}); });
  const app = document.querySelector('.app'); app.classList.toggle('still', still());   // Settings → Animations, on every page
  // what Family Mode does, in a tip beside its words
  { const tip = document.createElement('div'); let t = 0; tip.className = 'tip fam-t'; tip.id = 'fam-tip'; tip.setAttribute('role', 'tooltip'); tip.setAttribute('popover', 'manual'); tip.dataset.nosnippet = ''; tip.textContent = 'U and PG only'; app.append(tip);
    const off = () => { clearTimeout(t); if (tip.matches('[style]')) { tip.hidePopover?.(); tip.removeAttribute('style'); } }, on = (b, wait) => { clearTimeout(t); t = setTimeout(() => { if (!b.isConnected || tip.matches('[style]') || !tip.showPopover) return; tip.showPopover(); const w = b.querySelector('span').getBoundingClientRect(), r = b.getBoundingClientRect(), slim = r.width < 100; tip.style.cssText = slim ? `left:${r.right + 12}px;top:${r.top + (r.height - tip.offsetHeight) / 2}px` : `left:${w.left + (w.width - tip.offsetWidth) / 2}px;top:${r.top - tip.offsetHeight - 6}px`; }, wait); };
    app.addEventListener('pointerover', (e) => { const b = e.pointerType === 'mouse' && e.target.closest('.fam-m'); if (b) { if (!b.contains(e.relatedTarget)) on(b, 250); } else off(); });
    app.addEventListener('focusin', (e) => { if (e.target.matches('.fam-m:focus-visible')) on(e.target, 0); }); app.addEventListener('focusout', off); addEventListener('keydown', (e) => { if (e.key === 'Escape') off(); }); addEventListener('resize', off); app.addEventListener('pointerleave', off); }
  // your picture's panel: a card made of your own Watchlist's posters, then your pages and Sign Out. It grows out of the picture, as the notifications do from the bell
  if (window.tnStore && !app.classList.contains('staff')) {
    const st = window.tnStore, wide = document.createElement('div'), box = document.createElement('div'), many = (n) => n.toLocaleString('en-GB'), on = document.body.dataset.page;
    wide.className = 'me-d'; app.querySelector('.pane').prepend(wide); box.className = 'me-p'; box.setAttribute('popover', 'auto'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Your account'); box.tabIndex = -1; app.append(box);
    const art = () => locked() ? [] : [...new Set([...st.saved.due(), ...st.seen.list()].map((x) => /\/[\w-]+\.(?:jpg|png|webp)$/.exec(x.poster || '')?.[0]).filter(Boolean))].slice(0, 5).map((p) => `https://image.tmdb.org/t/p/w185${p}`);
    const fill = (u) => {
      const pics = art(), n = count(), row = (to, icon, h, c) => `<a href="${to}"${to[0] === '.' ? ` data-a="go" data-v="${to.slice(2)}"${!on && location.hash === to.slice(2) ? ' aria-current="page"' : ''}` : ''}>${icon}${h}${c && !locked() ? `<span class="ct">${many(c)}</span>` : ''}</a>`;
      box.innerHTML = `<div class="me-c${pics.length > 2 ? ' pics' : ''}">${pics.length > 2 ? `<div aria-hidden="true">${pics.map((p) => `<img src="${p}" alt="">`).join('')}</div>` : ''}${face(u, 'big')}<p><b>${esc(u.name || 'Your Account')}</b><span>${locked() ? 'Family Mode is on' : `${many(n)} saved, ${many(st.seen.list().length)} watched`}</span></p></div>
<button type="button" class="btn sq bl-q0" aria-label="Close" title="Close">${I.x}</button><nav class="nav" aria-label="Your account">${row('account.html', I.user, 'My Account')}${row('./#calendar', I.calendar, 'Calendar')}${row('./#collections', I.collections, 'Collections')}${row('./#watchlist', I.watchlist, 'Watchlist', n)}<hr><button type="button" class="out" data-out>${I.out}Sign Out</button></nav>`;
    };
    const up = () => !!box.showPopover && box.matches(':popover-open'), draw = () => { if (up()) box.hidePopover(); wide.innerHTML = me(0, on); app.classList.toggle('guest', !st.account.user()); };
    draw(); addEventListener('tn:account', draw);
    let shutAt = 0; if (box.showPopover) sheet(box, '.me-c');
    box.addEventListener('toggle', (e) => { app.querySelectorAll('[data-me]').forEach((b) => b.setAttribute('aria-expanded', e.newState === 'open')); if (e.newState === 'closed') shutAt = performance.now(); });
    app.addEventListener('pointerover', (e) => { if (e.target.closest('[data-me]')) art().forEach((p) => { new Image().src = p; }); });   // its posters are on their way before it's pressed
    app.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-me]'); if (b) b.dataset.was = up() ? '1' : ''; }, true);
    app.addEventListener('click', (e) => {
      if (e.target.closest('.me-p :is(a,button)')) { box.hidePopover(); return; }
      const b = e.target.closest('[data-me]'), u = b && st.account.user(); if (!u) return; if (!box.showPopover) { location.href = 'account.html'; return; }   /* (an iPhone from before iOS 17 has no panels) */ const was = b.dataset.was === '1'; b.dataset.was = '';
      if (was || up() || performance.now() - shutAt < 60) { if (up()) box.hidePopover(); return; }
      const r = b.getBoundingClientRect(), right = innerWidth < 761 ? 8 : innerWidth - r.right; app.querySelector('.fall')?.remove(); fill(u); box.style.cssText = `--my:${Math.round(r.bottom + 8)}px;--mx:${Math.round(right)}px;--mo:${Math.round(innerWidth - right - r.left - r.width / 2)}px`; box.showPopover(); flow(box.querySelectorAll('.me-c,.nav>:is(a,button)')); box.focus({ preventScroll: true });   // (at once: its toggle event comes after it's been seen)
    });
    app.addEventListener('focusin', (e) => { if (up() && !box.contains(e.target) && !e.target.closest('[data-me]')) box.hidePopover(); });   // (Tab past Sign Out)
    document.addEventListener('pointerdown', (e) => { if (up() && !box.contains(e.target) && !e.target.closest('[data-me]')) box.hidePopover(); }, true);   // (iPhones before iOS 18.3 leave it open)
    addEventListener('resize', () => { if (up()) box.hidePopover(); });
  }
  if (!('page' in document.body.dataset)) return;
  // a picture that won't load leaves a space, never the browser's torn one (tenner.js does the same)
  addEventListener('error', (e) => { const i = e.target; if (i.nodeName === 'IMG' && !i.src.startsWith('data:')) i.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA='; }, true);
  const on = document.body.dataset.page, page = on === 'legal' ? 'settings' : on;   // what's lit in the menu: Privacy and Terms are part of Settings, and somebody else's list is nowhere in it
  app.querySelector('.side').innerHTML = side(page); app.querySelector('.tabs').innerHTML = tabs('');
  app.querySelector('.top').innerHTML = `<div class="mob">${brand}${page === 'list' && window.tnStore.get('tenner-lock') === '1' ? `<button type="button" class="btn sq fam fam-m" aria-label="Family Mode is on. Turn off">${I.family}</button>` : ''}${insta}<button type="button" class="btn sq" data-find aria-label="Search">${I.find}</button><a class="btn sq" href="./#settings" aria-label="Settings">${I.gear}</a>${me(1, page)}</div>`;
  const fits = () => window.tnFrame.fit(app.querySelector('.top')); fits(); addEventListener('resize', fits); document.fonts?.ready.then(fits);
  const body = app.querySelector('.body'); body.addEventListener('scroll', () => app.classList.toggle('moved', body.scrollTop > 24), { passive: true });   // (the line under the header once the page has moved, as on the main site)
  addEventListener('tn:account', () => { app.querySelector('.side .foot').innerHTML = foot(page); app.querySelectorAll('.mob>:is([href^=account],[data-me],[data-bell])').forEach((x) => x.remove()); app.querySelector('.mob').insertAdjacentHTML('beforeend', me(1, page)); fits(); });
  // Family Mode's switch here too (the main site has its own: `lock` in tenner.js). A page with titles on it, and nothing you could be typing, is drawn again without what it hides
  const shows = /^(list|about|settings)$/.test(page), again = () => { if (shows) location.reload(); else dispatchEvent(new Event('tn:lock')); };   // (My Account has boxes to type in, so it only changes its pictures)
  app.addEventListener('click', async (e) => { if (!e.target.closest('.fam-m')) return; const S = window.tnStore, on = S.get('tenner-lock') !== '1'; if (!on && !await window.tnFrame.grown()) return; if (!S.put('tenner-lock', on ? '1' : null)) { S.put('tenner-lock', on ? null : '1'); window.tnFrame.toast('That wasn’t saved. This browser’s storage is full or switched off'); return; } app.querySelector('.fam-m').setAttribute('aria-checked', on); again(); });
  const was = locked(); if (shows) addEventListener('pageshow', (e) => { if (e.persisted && was !== locked()) location.reload(); });   // back here after it was changed on another page
  addEventListener('storage', (e) => { if (e.key === 'tenner-motion') app.classList.toggle('still', still()); if (e.key !== 'tenner-lock') return; app.querySelector('.fam-m').setAttribute('aria-checked', e.newValue === '1'); again(); });
  for (const n of ['tn:account', 'tn:saved', 'tn:marks', 'tn:prefs']) addEventListener(n, () => { app.querySelector('.side nav').innerHTML = nav(page); });
})();
