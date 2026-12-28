// The weekly health email to the owner: is everything working, how fresh is it, how much of each allowance is used, and does
// anything need a person. Run by the hourly job, which carries on without it. It's made on the first run after 8am on
// Monday. This writes it to site/data/health.json, which remembers the week, so a missed run is made up for; the accounts
// service, which holds the email key, sends it.
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const SITE = 'https://tenner.stream', DATA = new URL('../site/data/', import.meta.url), H = 36e5;
const read = (n) => { try { return JSON.parse(readFileSync(new URL(`${n}.json`, DATA), 'utf8')); } catch { return {}; } };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const get = async (u, headers = {}) => { const r = await fetch(u, { headers, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`${r.status}`); return r.json(); };
const keep = async (f, n = 4) => { try { return await f(); } catch (e) { if (n < 2) throw e; await new Promise((r) => setTimeout(r, 10000)); return keep(f, n - 1); } };   // the registry often turns the first try away
const num = (n) => Number(n).toLocaleString('en-GB'), many = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
const ago = (t, now) => { const h = (now - t) / H; return h < 1 ? 'In the last hour' : h < 36 ? `${many(Math.round(h), 'hour')} ago` : `${many(Math.round(h / 24), 'day')} ago`; };
const day = (iso) => new Date(`${iso}T12:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

// The Monday of the week that's due: from 8am on Monday in the UK, whatever the clocks are doing
export function due(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  const t = Date.UTC(+p.year, p.month - 1, +p.day), back = (new Date(t).getUTCDay() + 6) % 7;
  return new Date(t - (back || +p.hour >= 8 ? back : 7) * 864e5).toISOString().slice(0, 10);
}

// f: what was found (gather, below). Every row is [name, what it gives Tenner, how it is, all right?]
export function compose(f) {
  const { now } = f, at = (t) => Date.parse(t) || 0, row = (name, what, t, max, say) => [name, what, say || (t > 0 ? ago(t, now) : 'Couldn’t be read'), now - t < max * H];
  const rows = [
    row('TMDB', 'Charts, titles and pictures', at(f.trending), 3),
    row('Wikipedia', 'What the UK is looking up', at(`${f.uk}T23:59:59Z`), 72, f.uk ? `Up to ${day(f.uk)}` : 'No figures'),
    row('Trakt', 'Trending and most anticipated', at(f.trakt), 6),
    row('Netflix', 'Its official Top 10', at(f.netflix), 16 * 24, f.netflix ? `Week to ${day(f.netflix)}` : 'No chart'),
    ...(f.flix ? [row('FlixPatrol', 'Services’ UK Top 10s', at(`${f.flix.last}T23:59:59Z`), 96, f.flix.last ? `${many(f.flix.n, 'service')}, up to ${day(f.flix.last)}` : 'No charts')] : []),
    row('Watchmode', 'New releases', at(f.fresh), 48),
    row('Wikidata', 'Awards', at(f.awards), 240),
    row('Freeview listings', 'Tenner TV', at(f.tv), 4),
    row('Full catalogue', f.titles ? `${num(f.titles)} titles` : 'Browse and search', at(f.all), 50),
    row('Accounts service', 'Sign-in, alerts and emails', at(f.accounts), 4),
  ];
  const use = [
    ...(f.flix ? [[`FlixPatrol: ${num(f.flix.calls)} of about 1,000 calls used this month`, f.flix.calls < 850, `FlixPatrol’s allowance is running low: ${num(f.flix.calls)} of about 1,000 calls used this month`]] : []),
    f.credits ? [`Watchmode: ${num(f.credits[0])} of ${num(f.credits[1])} used this month`, f.credits[0] < f.credits[1] * .8, `Watchmode’s allowance is running low: ${num(f.credits[0])} of ${num(f.credits[1])} used this month`] : ['Watchmode’s allowance couldn’t be read this week', true],
    f.days > 0 ? [`tenner.stream is paid for until ${new Date(now + f.days * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, f.days > 45, `Renew tenner.stream: it runs out in ${many(f.days, 'day')}`] : ['The renewal date for tenner.stream couldn’t be read this week', true],
    ...(f.runs ? [[`The update job ran ${many(f.runs[0], 'time')} this week, and ${f.runs[1] ? `${f.runs[1]} reported a problem` : 'none reported a problem'}`, true]] : []),
  ];
  const wrong = [...new Set([...f.fails, ...rows.filter((r) => !r[3]).map((r) => `${r[0]} needs a look: ${r[2][0].toLowerCase()}${r[2].slice(1)}`), ...use.filter((u) => !u[1]).map((u) => u[2])])];
  const well = !wrong.length, subject = well ? 'Tenner is healthy' : `Tenner: ${many(wrong.length, 'thing')} to look at`;
  const lead = well ? `All ${num(f.passed)} checks passed. There’s nothing you need to do.` : `${num(f.passed)} checks passed, and ${wrong.length === 1 ? 'one thing needs' : `${wrong.length} things need`} a look. Ask Claude to look into ${wrong.length === 1 ? 'it' : 'them'}, and paste in what’s below.`;
  const text = `${subject}\n\n${lead}\n${well ? '' : `\nWhat needs a look\n${wrong.map((x) => `- ${x}`).join('\n')}\n`}\nWhere Tenner gets its information\n${rows.map((r) => `- ${r[0]} (${r[1]}): ${r[2]}`).join('\n')}\n\nAllowances and renewals\n${use.map((u) => `- ${u[0]}`).join('\n')}\n\nSent every Monday by Tenner itself. If one doesn't arrive, the daily check will say so.`;
  const h2 = (t) => `<h2 style="font-size:17px;font-weight:600;margin:28px 0 6px">${t}</h2>`, line = 'padding:10px 0;border-bottom:1px solid #e5e5ea;font-size:15px;line-height:1.4';
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#1c1c1e">
    <img src="${SITE}/apple-touch-icon.png" width="56" height="56" alt="Tenner" style="border-radius:13px">
    <h1 style="font-size:24px;font-weight:600;margin:24px 0 6px">${esc(subject)}</h1><p style="font-size:16px;line-height:1.5;color:#3a3a3c;margin:0">${esc(lead)}</p>
    ${well ? '' : `${h2('What Needs a Look')}${wrong.map((x) => `<div style="${line}">${esc(x)}</div>`).join('')}`}
    ${h2('Where Tenner Gets Its Information')}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${rows.map((r) => `<tr><td style="${line};padding-right:12px">${esc(r[0])}<br><span style="font-size:13px;color:#6e6e73">${esc(r[1])}</span></td><td align="right" style="${line};white-space:nowrap;color:${r[3] ? '#3a3a3c' : '#c9340a'}">${r[3] ? '' : '<b>Needs a look</b><br>'}${esc(r[2])}</td></tr>`).join('')}</table>
    ${h2('Allowances and Renewals')}${use.map((u) => `<div style="${line}">${esc(u[0])}</div>`).join('')}
    <p style="font-size:13px;line-height:1.5;color:#6e6e73;margin-top:32px">Sent every Monday by Tenner itself. If one doesn’t arrive, the daily check will say so.<br><a href="${SITE}" style="color:#6e6e73">tenner.stream</a></p></div>`;
  return { subject, text, html, wrong };
}

const check = () => new Promise((yes) => execFile(process.execPath, [fileURLToPath(new URL('check-live.mjs', import.meta.url))], { timeout: 100000, env: { ...process.env, HEALTH: '1' } }, (_, out) => yes(String(out).split('\n'))));
async function gather(now) {
  let l = await check(); if (l.some((x) => /^FAIL/.test(x))) { await new Promise((r) => setTimeout(r, 45000)); l = await check(); }   // a passing wobble says nothing
  const fails = l.filter((x) => /^FAIL/.test(x)).map((x) => x.replace(/^FAIL\s*/, '')), passed = l.filter((x) => /^\s*ok /.test(x)).length; if (!passed) fails.push('The checks themselves couldn’t be run');
  const gh = { authorization: `Bearer ${process.env.GITHUB_TOKEN}` }, since = new Date(now - 7 * 864e5).toISOString().slice(0, 19), runs = (q) => get(`https://api.github.com/repos/Ufolio/Tenner/actions/workflows/charts.yml/runs?event=schedule&per_page=1&created=%3E%3D${since}Z${q}`, gh).then((d) => d.total_count);
  const [credits, days, ran, accounts] = await Promise.all([
    get('https://api.watchmode.com/v1/status/', { 'X-API-Key': process.env.WATCHMODE_API_KEY || '' }).then((d) => (d.quota > 0 ? [d.quotaUsed, d.quota] : null)).catch(() => null),
    keep(() => get('https://rdap.org/domain/tenner.stream', { accept: 'application/rdap+json' })).then((d) => Math.floor((Date.parse(d.events.find((x) => /expir/i.test(x.eventAction)).eventDate) - now) / 864e5)).catch(() => 0),
    Promise.all([runs(''), runs('&status=failure')]).catch(() => null),
    get('https://tenner-api.danseacroft.workers.dev/status', { origin: SITE }).then((d) => d.ran).catch(() => ''),
  ]);
  const all = read('all'), fp = read('flixpatrol'), fpd = Object.values(fp.charts || {}).map((c) => c.date).sort();
  return { now, fails, passed, credits, days, runs: ran, accounts, trending: read('trending').generatedAt, uk: Object.keys(read('uk').days || {}).sort().at(-1), trakt: read('trakt').generatedAt, netflix: read('netflix-status').week, flix: fp.on ? { last: fpd.at(-1), n: fpd.length, calls: fp.calls?.t || 0 } : null,
    fresh: read('new').generatedAt, awards: read('honours').awardsAt, tv: read('tv/index').generatedAt, all: all.generatedAt, titles: all.t?.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const now = Date.now(), week = due(now);
  if (read('health').week === week) console.log(`Health email: this week's is written (${week})`);
  else {
    const { subject, text, html } = compose(await gather(now));
    writeFileSync(new URL('health.json', DATA), JSON.stringify({ week, generatedAt: new Date(now).toISOString(), subject, text, html })); console.log(`Health email written: ${subject}`);
  }
}
