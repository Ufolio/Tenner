// The Chart Bulletin's words and the Instagram post's, written afresh each day about that day's charts (the owner's, 2 January 2027: never
// the same saved lines over and over). A scheduled Claude session writes them; this gives it the facts, and checks what it wrote before it's saved.
//   node scripts/words.mjs --facts              what the charts say now, and everything said lately, so nothing's said twice
//   node scripts/words.mjs --save draft.json    { "lines": ["*Show* …", …], "post": "…" } → site/data/words.json, or a list of what's wrong
// Titles go between asterisks, as in the facts. Each line is kept with the places it was written about, and the site shows it only while they
// still hold (written() in tenner.js); saved lines fill in for the rest.
import { readFileSync, writeFileSync } from 'node:fs';
const at = (p) => new URL(`../${p}`, import.meta.url), json = (n, or) => { try { return JSON.parse(readFileSync(at(`site/data/${n}.json`), 'utf8')); } catch { if (or) return or; throw new Error(`${n}.json can’t be read`); } };
const curl = (s) => String(s || '').replace(/'/g, '’').replace(/"([^"]*)"/g, '“$1”');
const calmly = (x) => x.length < 12 || x !== x.toUpperCase() ? x : x.toLowerCase().replace(/(^|[^\p{L}’])(\p{L}+)/gu, (m, a, w, i) => i && /^(a|an|and|at|for|in|of|on|or|the|to)$/.test(w) ? m : a + w[0].toUpperCase() + w.slice(1));   // (as in tenner.js)
const plain = (s) => curl(s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
const trending = json('trending'), titles = json('titles').items, past = json('words-past', { said: [] }).said, now = new Date(), uk = (o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', ...o }).format(now), today = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/London' });
const source = readFileSync(at('site/tenner.js'), 'utf8'), GRIM = new RegExp(source.match(/const GRIM = \/(.+)\/i;/)[1], 'i');
const rows = ['tv', 'movie'].flatMap((w) => trending.overall[w].slice(0, 10).map((x, i) => { const k = `${w === 'tv' ? 't' : 'm'}${x.id}`, g = titles[k]?.g || [];
  return { k, w, n: i + 1, title: calmly(curl(x.title)), mv: x.mv, top: x.top, year: x.year, on: x.on, story: curl(x.overview), genres: g, grave: GRIM.test(`${x.title} ${x.overview || ''}`) && !g.some((v) => /Comedy|Sci-Fi|Fantasy/.test(v)) }; }));
// what's been said before: lately, and the saved lines in tenner.js
const stock = [...source.slice(source.indexOf('function bulletin()'), source.indexOf('const midway')).matchAll(/`((?:[^`$]|\$\{[^}]*\}|\$)*)`/g)].map((m) => m[1].replace(/\$\{[^}]*\}/g, ' * ')).filter((x) => x.split(' ').length > 4 && !/[<=\n]/.test(x) && /\p{L}+ \p{L}+ \p{L}+/u.test(x));
if (process.argv.includes('--facts')) {
  const move = (x) => x.mv === 'new' ? 'new to the ten' : x.mv > 0 ? `up ${x.mv}, from ${x.n + x.mv}` : x.mv < 0 ? `down ${-x.mv}, from ${x.n + x.mv}` : x.mv === 0 ? 'hasn’t moved' : 'no word on where it was';
  console.log(`${uk({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })} in the UK. Charts made ${trending.generatedAt}`);
  for (const w of ['tv', 'movie']) { console.log(`\nTHE TOP 10 ${w === 'tv' ? 'SHOWS' : 'FILMS'} IN THE UK (moves are since yesterday)`); for (const x of rows.filter((r) => r.w === w)) console.log(`${x.n}. *${x.title}* (${x.year}; ${x.on.join(', ')}; ${x.genres.join(', ')}) ${move(x)}${x.top > 1 ? `; ${x.top} days at No. 1` : ''}${x.grave ? '\n   SENSITIVE: leave it out, or only mention its place' : ''}\n   ${x.story}`); }
  console.log(`\nHOW TO WRITE IT
One dry, warm, observant British person who watches a lot of telly and wrote this today. Each joke belongs to that title alone: if it would work with another name dropped in, throw it away. Vary how sentences open and how long they are.
Plain British English, whole sentences. No dashes, emoji, race commentary, marketing talk or lists of three. Only what's true, and no endings given away. No jokes about real people, illness, death or victims.
lines: 5 or 6, at most 105 letters, no full stop at the end, each naming its title first between asterisks; the first is the No. 1 show, and at least one is a film and says so. post: 2 to 4 short paragraphs, 300 to 700 letters, new every time,
ending by asking people to swipe for both Top 10s and something to answer (the address and hashtags are added). Save the draft outside the repository, then --save it, commit only data/words.json and words-past.json, and push to live-site.`);
  console.log(`\nALREADY SAID (don't use these jokes again, in other words either)\n${[...past.map((x) => `${x.at}  ${x.text}`), ...stock.map((x) => `saved  ${x}`)].join('\n')}`);
  process.exit();
}
const file = process.argv[process.argv.indexOf('--save') + 1]; if (!process.argv.includes('--save') || !file) { console.error('--facts, or --save draft.json'); process.exit(1); }
const draft = JSON.parse(readFileSync(file, 'utf8')), wrong = [], bare = (s) => s.replace(/\*/g, '');
const named = (text, what) => [...text.matchAll(/\*([^*]+)\*/g)].map((m) => { const l = rows.filter((x) => plain(x.title) === plain(m[1])); if (l.length !== 1) wrong.push(`${what}: “${m[1]}” isn’t in today’s Top 10s`); return l[0]; }).filter(Boolean);
const runs = (s) => { const w = s.replace(/\*[^*]+\*/g, ' # ').replace(/\*/g, ' # ').split('#').map((p) => plain(p).split(' ').filter(Boolean)); return w.flatMap((p) => p.slice(0, Math.max(0, p.length - 4)).map((_, i) => p.slice(i, i + 5).join(' '))); };
const before = new Map(); for (const x of [...past.filter((v) => v.at !== today), ...stock.map((text) => ({ at: 'the saved lines', text }))]) for (const r of runs(x.text)) before.set(r, x.at);
const again = (text, what) => { const r = runs(text).find((v) => before.has(v)); if (r) wrong.push(`${what}: “${r}” has been said before (${before.get(r)})`); };
const style = (text, what) => { if (/[—–]/.test(text)) wrong.push(`${what}: no dashes, use a comma or a full stop`); if (/\p{Extended_Pictographic}/u.test(text)) wrong.push(`${what}: no emoji`); if (/\b(neck and neck|photo finish|finish line|front.?runner|lap|sprint|overtak\w+|race|racing|podium|gallop\w*)\b/i.test(text)) wrong.push(`${what}: never race commentary`);
  for (const [, a, b] of text.matchAll(/\b(\d+|two|three|four|five|six|seven|eight|nine|ten) (days?|weeks?)\b/gi)) { const n = +a || ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].indexOf(a.toLowerCase()) + 2, t = named(text, what).map((x) => x.top); if (/^day/i.test(b) ? !t.includes(n) : !t.includes(n * 7)) wrong.push(`${what}: “${a} ${b}” isn’t in the facts`); } };
const WHEN = /\b((mon|tues|wednes|thurs|fri|satur|sun)day|tonight|weekend|this (morning|afternoon|evening)|new year)/i, out = [];
const lines = Array.isArray(draft.lines) ? draft.lines.map((x) => curl(x).trim().replace(/\.$/, '')) : [];
if (lines.length < 4 || lines.length > 7) wrong.push('four to seven lines, please');
for (const [i, line] of lines.entries()) {
  const what = `line ${i + 1}`, l = named(line, what), x = l[0]; if (!x) { wrong.push(`${what}: name its title first, between asterisks`); continue; }
  if (!i && (x.w !== 'tv' || x.n !== 1)) wrong.push('line 1 is about the No. 1 show'); if (bare(line).length > 105) wrong.push(`${what}: ${bare(line).length} letters, and 105 is the most that fits`);
  if (out.some((o) => o.k === x.k)) wrong.push(`${what}: ${x.title} has a line already`); if (l.slice(1).some((y) => y.grave)) wrong.push(`${what}: leave the sensitive title out of somebody else’s line`);
  again(line, what); style(line, what); out.push({ k: x.k, line, at: l.map((y) => [y.k, y.n, y.mv ?? null]), ...(/\bdays?\b|\bweeks?\b/i.test(line) && x.top ? { top: x.top } : {}), ...(WHEN.test(line) ? { on: today } : {}) });
}
if (!out.some((o) => o.k[0] === 'm')) wrong.push('at least one line about a film');
const post = curl(draft.post).trim(), l = named(post, 'the post'); if (post.length < 120 || post.length > 900) wrong.push(`the post is ${post.length} letters: 120 to 900`); if (/#|https?:|tenner\.stream/i.test(post)) wrong.push('the post: the address and the hashtags are added for you'); if (l.some((y) => y.grave)) wrong.push('the post: leave sensitive titles out'); again(post, 'the post'); style(post, 'the post');
if (wrong.length) { console.error([...new Set(wrong)].join('\n')); process.exit(1); }
writeFileSync(at('site/data/words.json'), JSON.stringify({ at: now.toISOString(), day: today, lines: out, post: { text: bare(post), at: l.map((y) => [y.k, y.n]) } }));
writeFileSync(at('site/data/words-past.json'), JSON.stringify({ said: [...past.filter((x) => Date.parse(x.at) > now - 45 * 864e5), ...[...lines, post].map((text) => ({ at: today, text }))].filter((x, i, a) => a.findIndex((y) => y.text === x.text) === i) }));
console.log(`Saved: ${out.length} lines and the post`);
