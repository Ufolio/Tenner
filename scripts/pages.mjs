// Writes the pages made from the day's charts: each chart's own address, what's new on each service, Add to Calendar's files, and the UK's chart into Home
// for anything that doesn't run scripts. Cloudflare runs this each time it publishes the site (build in wrangler.jsonc), so the hourly charts
// bring them up to date. They aren't kept in the repository. If a file can't be read the site still goes out, with Home's page at those addresses
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { CHARTS, calFile, chartPage, listed, newPage } from '../site-worker/pages.js';
const at = (p) => new URL(`../site/${p}`, import.meta.url), json = (n) => { try { return JSON.parse(readFileSync(at(`data/${n}.json`), 'utf8')); } catch (e) { console.warn(`${n}.json: ${e.message}`); return null; } };
const home = readFileSync(at('index.html'), 'utf8').replace(/<div class="plain">[\s\S]*?<\/nav><\/div>/, ''), trending = json('trending'), fresh = json('new'), sure = (f) => { try { return f(); } catch (e) { console.warn(e.message); return home; } };
for (const k of Object.keys(CHARTS)) { writeFileSync(at(`${k}.html`), sure(() => chartPage(home, k, trending))); if (k !== 'top10') writeFileSync(at(`new-on-${k}.html`), sure(() => newPage(home, k, fresh))); }
writeFileSync(at('index.html'), sure(() => chartPage(home, '', trending)));
rmSync(at('cal'), { recursive: true, force: true }); mkdirSync(at('cal')); let n = 0;
for (const x of listed(fresh)) try { const k = `${x.type === 'movie' ? 'm' : 't'}${+x.id}`, s = x.season || '', f = calFile(fresh, k, s, 'https://tenner.stream'); if (f) { writeFileSync(at(`cal/${k}${s ? `-${s}` : ''}.ics`), f); n++; } } catch (e) { console.warn(e.message); }
console.log(`${Object.keys(CHARTS).length} charts, ${Object.keys(CHARTS).length - 1} pages of what's new, ${n} calendar files`);
