// The pages that are written from the charts as the site is published (scripts/pages.mjs), so they go out as plain files and count for nothing
// against Cloudflare's daily allowance
// each chart has an address of its own, so that it can be found: tenner.stream/netflix is Home's page with that chart's name and today's ten
// written into it, from the same file the page itself reads. With scripts, the page opens on that chart in the usual way (urlOf in tenner.js)
export const CHARTS = { top10: '', netflix: 'Netflix', disney: 'Disney+', prime: 'Prime Video', hbomax: 'HBO Max', paramount: 'Paramount+', appletv: 'Apple TV', now: 'NOW', discovery: 'Discovery+', free: 'Free TV' };
const FLIX = { netflix: 'netflix', disney: 'disney', prime: 'amazon-prime', hbomax: 'hbo-max', paramount: 'paramount-plus' };   // (as in tenner.js: their charts are shown with a credit and a link)
const calm = (x) => x.length < 12 || !/ /.test(x) || x !== x.toUpperCase() || x === x.toLowerCase() ? x : x.toLowerCase().replace(/(^|[^\p{L}’'])(\p{L}+)/gu, (m, a, w, i) => /^(bts|lego|tv|uk|usa?|ufc|wwe|bbc|nba|nfl|dc|fbi|cia|ii|iii|iv|vi|vii|viii)$/.test(w) ? a + w.toUpperCase() : i && a === ' ' && /^(a|an|and|at|for|in|of|on|or|the|to)$/.test(w) ? m : a + w[0].toUpperCase() + w.slice(1));   // (as in tenner.js)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function chartPage(html, k, d) {
  const n = CHARTS[k || 'top10'], on = k === 'free' ? 'free to watch in the UK' : n ? `on ${n} in the UK` : 'in the UK', from = n ? d?.services?.find((s) => s.key === k) : d?.overall, day = new Date(d?.generatedAt || NaN);
  const ten = (l, t) => { const had = new Set(); return (Array.isArray(l) ? l : []).filter((x) => x?.id && x.title && !had.has(x.id) && had.add(x.id)).slice(0, 10).map((x) => `<li><a href="/?t=${t}${+x.id}">${esc(calm(String(x.title)))}</a>${+x.year ? ` (${+x.year})` : ''}${k && x.overview ? `<br>${esc(x.overview)}` : ''}</li>`).join(''); };
  const tv = ten(from?.tv, 't'), films = ten(from?.movie, 'm'), url = `https://tenner.stream/${k}`, title = `${k === 'free' ? 'Free TV and Films: the UK Top 10' : `${n ? `${n} ` : ''}UK Top 10`} Today${k === 'free' ? '' : tv && films ? ': Shows and Films' : films ? ': Films' : ': Shows'} · Tenner`;
  const about = `What’s most popular ${on} today: ${[tv && 'the Top 10 shows', films && 'the Top 10 films'].filter(Boolean).join(' and ')}${from?.tv?.[0]?.title ? `, with ${calm(String(from.tv[0].title))} at No. 1` : ''}. Updated through the day.`;
  const body = `<div class="plain"><h1>${k ? '' : 'Tenner: '}The Top 10 ${[tv && 'Shows', films && 'Films'].filter(Boolean).join(' and ') || 'Shows and Films'} ${esc(on)}</h1>${isNaN(day) ? '' : `<p>${day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' })}</p>`}${tv && `<h2>Shows</h2><ol>${tv}</ol>`}${films && `<h2>Films</h2><ol>${films}</ol>`}${d?.services?.some((s) => s.flix) ? `<p>${from?.flix ? 'Chart from' : 'Worked out by Tenner, with'} <a href="https://flixpatrol.com/top10/${from?.flix && FLIX[k] || 'streaming'}/united-kingdom/">FlixPatrol</a></p>` : ''}<nav aria-label="Charts">${Object.entries(CHARTS).filter(([c]) => c !== k).map(([c, name]) => `<a href="/${c}">${esc(name || 'The UK')}</a>`).join('')}</nav></div>`;
  const put = (h) => h.replace(/(<div class="body" id="main"[^>]*>)/, (m) => m + body);
  if (!k) return put(html);   // Home keeps its own name and words, and has the UK's chart for anything that doesn't run scripts
  if (!tv && !films) return put(html).replace('<head>', '<head><meta name="robots" content="noindex">');   // the charts couldn't be read
  return headed(put(html), title, url, about);
}

// what's new on one service (tenner.stream/new-on-netflix), for Google and anyone without scripts. tenner.js draws the real page
const ukDay = (t = Date.now()) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/London' }), DAY = 864e5, nice = (d, o) => new Date(`${d}T12:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', ...o });
export const listed = (d, k) => (Array.isArray(d?.items) ? d.items : []).filter((x) => x?.title && !x.un && !(x.gu && x.date <= ukDay()) && /^\d{4}-\d\d-\d\d$/.test(x.date) && Date.parse(`${x.date}T12:00Z`) && (!k || x.service === k));
const part = (x) => x.type === 'movie' ? 'Film' : x.season > 1 ? `Season ${x.season}` : x.season === 1 ? 'New series' : 'Show';
export function newPage(html, k, d) {
  const n = k === 'free' ? 'New and Free to Watch' : `New on ${CHARTS[k]} UK`, today = ukDay(), noon = Date.parse(`${today}T12:00Z`), mon = ukDay(noon - (new Date(noon).getUTCDay() + 6) % 7 * DAY), at = Date.parse(`${mon}T12:00Z`), l = listed(d, k).sort((a, b) => a.date < b.date ? -1 : 1), url = `https://tenner.stream/new-on-${k}`;
  const weeks = [['This Week', 0, 7], ['Last Week', -7, 0], ['Next Week', 7, 14], ['Coming Soon', 14, 400]].map(([h, a, b]) => [h, l.filter((x) => { const z = Date.parse(`${x.date}T12:00Z`); return z >= at + a * DAY && z < at + b * DAY; })]).filter((x) => x[1].length);
  const title = `${n}: This Week and Next · Tenner`, about = `${k === 'free' ? 'What’s new and free to watch in the UK' : `What’s new on ${CHARTS[k]} in the UK`} this week, next week and after${l.length ? `, day by day: ${weeks.flatMap((x) => x[1]).slice(0, 3).map((x) => calm(String(x.title))).join(', ')} and more` : ''}.`;
  const body = `<div class="plain"><h1>${esc(n)}</h1>${weeks.map(([h, v]) => `<h2>${h}</h2><ul>${v.map((x) => `<li><a href="/?t=${x.type === 'movie' ? 'm' : 't'}${+x.id}">${esc(calm(String(x.title)))}</a>: ${esc(part(x))}, ${nice(x.date, { weekday: 'long' })}</li>`).join('')}</ul>`).join('') || '<p>Nothing has a date yet.</p>'}<nav aria-label="Charts and what’s new"><a href="/${k}">${k === 'free' ? 'Free' : esc(CHARTS[k])} Top 10</a>${Object.entries(CHARTS).filter(([c, name]) => name && c !== k).map(([c, name]) => `<a href="/new-on-${c}">New on ${esc(name)}</a>`).join('')}</nav></div>`;
  const page = headed(html.replace(/(<div class="body" id="main"[^>]*>)/, (m) => m + body), title, url, about);
  return weeks.length ? page : page.replace('<head>', '<head><meta name="robots" content="noindex">');   // (nothing to list: not a page to be found by)
}
const headed = (html, title, url, about) => html.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`).replace(/(<meta (?:name|property)="(?:og:)?(title|description|url)" content=")[^"]*/g, (m, a, w) => a + esc(w === 'title' ? title : w === 'url' ? url : about)).replace(/(<link rel="canonical" href=")[^"]*/, (m, a) => a + url);

// Add to Calendar (tenner.stream/cal/t123-2.ics): one arrival as a calendar entry, all day, with a nudge at 6 that evening
export function calFile(d, k, season, origin) {
  const x = listed(d).find((v) => `${v.type === 'movie' ? 'm' : 't'}${v.id}` === k && (v.season || '') === season); if (!x) return null;
  const on = x.service === 'free' ? 'free to watch' : CHARTS[x.service] ? `on ${CHARTS[x.service]}` : 'on streaming', day = x.date.replaceAll('-', ''), next = new Date(Date.parse(`${x.date}T12:00Z`) + DAY).toISOString().slice(0, 10).replaceAll('-', ''), url = `${origin}/?t=${k}`;
  const say = (t) => String(t).replace(/[\\;,]/g, '\\$&').replace(/\s+/g, ' '), fold = (t) => { const out = []; let line = '', n = 0; for (const c of t) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { out.push(line); line = ' '; n = 1; } line += c; n += b; } return [...out, line].join('\r\n'); };   // (a line may be 75 bytes at most)
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tenner//Release Calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${k}-${season || 0}@tenner.stream`, `DTSTAMP:${day}T000000Z`, `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`,
    `SUMMARY:${say(`${calm(String(x.title))}${x.season > 1 ? `, Season ${x.season}` : ''} ${on}`)}`, `DESCRIPTION:${say(`${part(x)} ${on}. ${url}`)}`, `URL:${url}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${say(`${calm(String(x.title))} is out ${on}`)}`, 'TRIGGER:PT18H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
