// Writes each page's rules into site/_headers, as pages go out without the Worker (see wrangler.jsonc). Run before every publish, as the rules hold
// a fingerprint of each script written into a page: one that's changed since wouldn't run. node scripts/headers.mjs [check]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { EVERY, PAGE, prints, rules } from '../site-worker/rules.js';
import { CHARTS } from '../site-worker/pages.js';
const at = new URL('../site/', import.meta.url), file = new URL('_headers', at), MARK = '# --- the pages: written by scripts/headers.mjs, not by hand ---', now = readFileSync(file, 'utf8'), out = [];
const name = (k) => k.replace(/(^|-)\w/g, (c) => c.toUpperCase()), add = (path, l) => { const lines = Object.entries(l).map(([k, v]) => `  ${name(k)}: ${v}`), long = lines.find((x) => x.length > 2000); if (long) throw new Error(`${path}: Cloudflare takes 2,000 characters a line at most`); out.push(path, ...lines); };
for (const f of readdirSync(at).filter((x) => x.endsWith('.html')).sort()) {
  const k = f.slice(0, -5); if (k === '404' || CHARTS[k] !== undefined || k.startsWith('new-on-')) continue;   // (its rules are in the page itself: a missing address matches none of these)
  const l = { ...EVERY, ...PAGE, 'content-security-policy': await rules(readFileSync(new URL(f, at), 'utf8'), k === 'account'), 'cache-control': 'public, max-age=0, must-revalidate, no-transform', ...(k === 'staff' ? { 'x-robots-tag': 'noindex, nofollow' } : {}) };
  add(k === 'index' ? '/' : `/${k}`, l); if (/^(about|account|contact|legal|list)$/.test(k)) add(`/${k}.html`, l);   // (site/_redirects answers those in place)
  if (k === 'index') for (const c of [...Object.keys(CHARTS), 'new-on-*']) add(`/${c}`, l);   // (scripts/pages.mjs writes these from Home as the site is published)
}
add('/cal/*', { ...EVERY, 'content-disposition': 'inline', 'x-robots-tag': 'noindex', 'cache-control': 'public, max-age=0, must-revalidate' });
const version = readFileSync(new URL('tenner.js', at), 'utf8').match(/VER = '([\d.]+)'/)[1];   // (so that a copy from another version is never kept: sw.js)
for (const p of ['/*.js', '/*.css']) add(p, { ...EVERY, 'x-version': version }); for (const p of ['/*.txt', '/*.xml']) add(p, EVERY);
const lost = new URL('404.html', at), gone = readFileSync(lost, 'utf8'), LOCK = /(<meta http-equiv="Content-Security-Policy" content=")[^"]*/; if (!LOCK.test(gone)) throw new Error('404.html has lost its rules');
const safe = gone.replace(LOCK, `$1default-src 'none'; style-src 'unsafe-inline'; script-src ${await prints(gone)}; base-uri 'none'; form-action 'none'`);
const text = `${now.split(MARK)[0].trimEnd()}\n${MARK}\n${out.join('\n')}\n`, rulesCount = text.split('\n').filter((l) => l.startsWith('/')).length;
if (rulesCount > 100) throw new Error(`${rulesCount} rules: Cloudflare takes 100 at most`);
if (process.argv[2] === 'check') { if (text !== now || safe !== gone) { console.log('FAIL  site/_headers or 404.html is out of date: run node scripts/headers.mjs'); process.exit(1); } } else { writeFileSync(file, text); writeFileSync(lost, safe); }
console.log(`${rulesCount} rules`);
