// Privacy and Terms: the posters behind its heading, and a link to a part of the page (#terms, #takedown) opens that part
(() => {
  const open = () => {
    const el = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (!el || !el.closest('.small-print')) return;
    const d = el.matches('details') ? el : el.querySelector('details'); if (d) d.open = true;
    el.scrollIntoView({ block: 'start' });
  };
  open(); addEventListener('hashchange', open);
  // the same link again doesn't change the address, so it's opened here
  addEventListener('click', (e) => { const a = e.target.closest?.('.legal a[href^="#"]'); if (a && a.hash === location.hash) { e.preventDefault(); open(); } });
  // printed, the whole of it is on the page
  let shut = []; addEventListener('beforeprint', () => { shut = [...document.querySelectorAll('.legal details:not([open])')]; shut.forEach((d) => { d.open = true; }); }); addEventListener('afterprint', () => shut.forEach((d) => { d.open = false; }));
  window.tnFrame.chartWall();
})();
