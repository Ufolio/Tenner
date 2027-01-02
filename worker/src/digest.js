// The Sunday email: for signed-in people who switch it on in Settings (the "digest" setting, kept with their account).
// Once a week, from 9am UK time on Sunday: the shows on their Watchlist with new episodes in the week ahead, what from
// their Watchlist arrived on a service in the last week or is about to leave, and the week's biggest climber on their
// services. Sent through Resend, only to an address that's been confirmed (a password account's checked email, or the
// Google account's). Every email has a one-tap unsubscribe link (and the List-Unsubscribe header mail apps show).
//   GET|POST /digest/off?u=…&s=…   turn it off (the link is signed, so it only works for that account)
import { DIGESTS, mailDay, othersFull, over, roomy, sendMail } from './auth.js';
import { mailButton, mailHead, mailLine, mailPage } from '../../scripts/mail.mjs';
import { DATA, LABEL, leaves, nextEpisode, onIt, openBook, saveBook, ukNow, unknown } from './push.js';
import { heldIds } from './staff.js';

const SITE = 'https://tenner.stream', API = 'https://api.tenner.stream';
const enc = new TextEncoder();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sign = async (env, uid) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`digest|${uid}|${env.RESEND_API_KEY}`)))].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
const most = (env) => Math.floor(mailDay(env) * .3);   // the rest of the day's emails are for sign-ups and password resets

export async function digestOff(req, env, url) {
  // opening the link only asks: mail apps open links to check them, which shouldn't unsubscribe anyone
  const uid = url.searchParams.get('u') || '', real = env.DB && env.RESEND_API_KEY && /^[\w-]{6,64}$/.test(uid) && url.searchParams.get('s') === await sign(env, uid), ok = real && req.method === 'POST';
  if (ok) {
    for (let i = 0, done = false; i < 8 && !done; i++) {   // (a device may be saving at the same moment)
      const row = await env.DB.prepare('SELECT data, updated FROM userdata WHERE user_id = ?').bind(uid).first(); if (!row) break;
      const d = JSON.parse(row.data); d.settings = { ...(d.settings || {}), digest: false }; d.pfat = d.dat = Math.max(Date.now(), (d.pfat || 0) + 1, (d.dat || 0) + 1); if (d.pt) d.pt.digest = d.dat;
      done = !!(await env.DB.prepare('UPDATE userdata SET data = ?, updated = ? WHERE user_id = ? AND updated = ?').bind(JSON.stringify(d), Math.max(Date.now(), row.updated + 1), uid, row.updated).run()).meta.changes;
    }
  }
  if (req.method === 'POST' && url.searchParams.get('page') !== '1') return new Response(ok ? 'OK' : 'No', { status: ok ? 200 : 400 });   // the mail app's one-click unsubscribe
  const msg = !real ? ['That Link Didn’t Work', 'Turn the Sunday email off in Tenner’s Settings instead.'] : ok ? ['You’re Unsubscribed', 'You won’t get Tenner’s Sunday email any more. You can switch it back on in Settings.'] : ['Unsubscribe?', 'You’ll stop getting Tenner’s Sunday email.'];
  return new Response(`<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${msg[0]} · Tenner</title>
    <body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Helvetica,Arial,sans-serif;background:#000;color:#f5f5f7;display:grid;place-items:center;min-height:100vh;text-align:center;padding:24px;box-sizing:border-box">
    <div><img src="${SITE}/apple-touch-icon.png?v=2" width="64" height="64" alt="" style="border-radius:22.5%"><h1 style="font-size:24px;font-weight:700;margin:20px 0 8px">${msg[0]}</h1>
    <p style="color:#a1a1a6;line-height:1.5;max-width:340px;margin:0 auto 24px">${msg[1]}</p>${real && !ok ? `<form method="post" action="${esc(url.pathname + url.search)}&amp;page=1"><button style="appearance:none;border:0;border-radius:8px;background:#0071e3;color:#fff;font:500 16px -apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;padding:14px 22px;min-height:44px">Unsubscribe</button></form>` : `<a href="${SITE}/#settings" style="color:#5eadff;text-decoration:none">Open Settings</a>`}</div></body></html>`,
    { status: real ? 200 : 400, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' } });
}

export async function digestRun(env, force = false) {
  if (!env.DB || !env.RESEND_API_KEY || !env.PUSH) return;
  const MAX = most(env), AT = roomy(env) ? 400 : 60, { day, hour } = ukNow(), sunday = new Date(`${day}T12:00:00Z`).getUTCDay() === 0;
  if (!force && (!sunday || hour < 9 || (await env.PUSH.get('meta:digest')) === day)) return;
  const get = (p) => fetch(`${DATA}/data/${p}?v=${Date.now()}`, { cf: { cacheTtl: 0 }, signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [fresh, week] = await Promise.all([get('new.json'), get('week.json')]);
  if (!fresh) return;   // the site didn't answer: the next hour tries again
  await env.DB.prepare(DIGESTS).run();
  // everyone with the Sunday email on, and the confirmed address to send it to
  const { results = [] } = await env.DB.prepare(`SELECT u.id, u.name, d.data, COALESCE(v.email, CASE WHEN u.google_sub IS NOT NULL THEN u.email END) AS email
    FROM userdata d JOIN users u ON u.id = d.user_id LEFT JOIN passwords p ON p.user_id = u.id LEFT JOIN verified v ON v.email = p.email AND v.user_id = u.id
      LEFT JOIN digests g ON g.user_id = u.id
    WHERE d.data LIKE '%"digest":true%' AND COALESCE(g.day, '') < ? AND (v.email IS NOT NULL OR (u.google_sub IS NOT NULL AND u.email IS NOT NULL)) ORDER BY COALESCE(g.day, ''), u.created LIMIT ?`).bind(day, AT).all();   // whoever's waited longest goes first
  let sent = (await env.DB.prepare('SELECT COUNT(*) AS n FROM digests WHERE day = ? AND sent = 1').bind(day).first()).n, failed = 0, later = false;
  const done = (u, s) => env.DB.prepare('INSERT OR REPLACE INTO digests (user_id, day, sent) SELECT id, ?, ? FROM users WHERE id = ?').bind(day, s, u.id).run();
  const off = await heldIds(env);   // accounts staff have locked, suspended or banned
  await openBook(env);   // today's look-ups, shared with the morning alerts
  // whoever has least still to look up goes first, and only so many shows are looked up in an hour: one long Watchlist would otherwise use up the requests everybody's email needs
  const shows = (d) => (Array.isArray(d?.watchlist) ? d.watchlist : []).map((x) => String(x?.k || '')), room = { n: roomy(env) ? 500 : 20 };
  for (const u of results) { try { u.d = JSON.parse(u.data); } catch {} u.data = ''; u.left = unknown(shows(u.d)); }
  results.sort((a, b) => a.left - b.left);
  for (const u of results) {
    if (off.has(u.id)) { await done(u, 0); continue; }
    if (sent >= MAX) break;
    if (failed >= 3) { await saveBook(env); return; }   // the mail service is down: the next hour carries on from here
    const { d } = u; if (!d) continue;
    if (d.settings?.digest !== true || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(u.email || '')) continue;
    const mail = await build(env, u, d, fresh, week, day, room);
    if (mail === undefined) { later = true; continue; }   // (what was found is kept, so the next hour starts further on)
    if (!mail) { await done(u, 0); continue; }
    if (!await env.DB.prepare(`SELECT 1 FROM userdata WHERE user_id = ? AND data LIKE '%"digest":true%'`).bind(u.id).first()) continue;   // deleted, or switched off, since the run began
    if (await othersFull(env) || await over(env, 'mail', Math.floor(mailDay(env) * .9), 864e5)) break;   // counted with the day's other post, leaving some for people's accounts
    const s = await sendMail(env, u.email, mail.subject, { ...mail, idem: `digest/${day}/${u.id}` }).catch(() => false);
    if (s) { sent++; await done(u, 1); } else if (s === null) await done(u, 0); else failed++;   // (an address that's refused doesn't hold up everybody else's)
    await new Promise((r) => setTimeout(r, 300));   // gently: the mail service only takes a few a second
  }
  await saveBook(env);
  if (failed || later || (results.length === AT && sent < MAX)) return;
  await env.PUSH.put('meta:digest', day);
  console.log(`Sunday email: ${sent} sent`);
}

async function build(env, u, d, fresh, week, day, room) {
  const wl = (d.watchlist || []).filter((x) => /^[mt]\d+$/.test(x?.k || '')), want = new Map(wl.map((x) => [x.k, x]));
  const key = (x) => `${x.type === 'movie' ? 'm' : 't'}${x.id}`, end = new Date(Date.parse(day) + 7 * 864e5).toISOString().slice(0, 10), since = new Date(Date.parse(day) - 7 * 864e5).toISOString().slice(0, 10);
  const when = (iso) => { const g = Math.round((Date.parse(iso) - Date.parse(day)) / 864e5); return g < 0 ? 'yesterday' : !g ? 'today' : g === 1 ? 'tomorrow' : new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }); };
  const usDay = (iso) => new Date(Date.parse(iso) - 864e5).toISOString().slice(0, 10);   // a date only America has is kept as the day after (uk-day.mjs): it's said as America's own, as on the site
  const eps = []; let missed = false;
  for (const x of wl.filter((x) => x.k[0] === 't')) {
    if (unknown([x.k]) && room.n-- <= 0) { missed = true; continue; }
    const e = await nextEpisode(env, x.k.slice(1)).catch(() => null); if (!e) missed = true;
    if (e?.nx && e.nx[0] >= day && e.nx[0] < end) eps.push({ k: x.k, line: `${e.title || x.title}: season ${e.nx[1]}, episode ${e.nx[2]}, ${e.us ? `${when(usDay(e.nx[0]))} in the US (the UK may be later)` : when(e.nx[0])}`, at: e.us ? usDay(e.nx[0]) : e.nx[0] });
  }
  eps.sort((a, b) => a.at.localeCompare(b.at));
  const arrived = (fresh?.items || []).filter((x) => x.id && !x.un && !x.gu && want.has(key(x)) && x.date >= since && x.date < day)
    .map((x) => ({ k: key(x), line: `${x.title}${x.season > 1 ? ` season ${x.season}` : ''}, now ${onIt(x.service)}` }));
  const leaving = (fresh?.leaving || []).filter((x) => x.id && want.has(key(x)) && x.date >= day && x.date < end)
    .map((x) => ({ k: key(x), line: `${leaves(x)} ${when(x.date).replace(/^[A-Z]/, 'on $&')}` }));
  const mine = (d.services || []).length ? d.services : Object.keys(LABEL);
  const c = (week?.climbers || []).find((x) => week.items?.[x.k] && mine.includes(x.c.split(':')[0]));
  const climb = c ? [{ k: c.k, line: `${week.items[c.k].title}, up ${c.by} to No. ${c.to} ${c.c.startsWith('free:') ? 'in the free Top 10' : onIt(c.c.split(':')[0], 'the charts')}` }] : [];
  const cut = (l, n) => l.length > n ? [...l.slice(0, n), { line: `And ${l.length - n} more from your Watchlist` }] : l;   // the subject counts them all
  const parts = [['New Episodes This Week', cut(eps, 8)], ['Arrived From Your Watchlist', cut(arrived, 6)], ['Leaving Soon', cut(leaving, 6)], ['Biggest Climber', climb]].filter(([, l]) => l.length);
  if (!eps.length && !arrived.length && !leaving.length) return missed ? undefined : null;   // nothing of theirs this week: no email
  if (missed && ukNow().hour < 20) return undefined;   // an episode couldn't be looked up: the next hour tries again
  const off = `${API}/digest/off?u=${encodeURIComponent(u.id)}&s=${await sign(env, u.id)}`;
  const hi = u.name ? `Morning, ${u.name.split(' ')[0]}.` : 'Morning.';
  const subject = eps.length ? `This week: ${eps.length} new episode${eps.length > 1 ? 's' : ''} from your Watchlist` : leaving.length ? `${leaving.length} from your Watchlist leaving soon` : 'Your week on Tenner';
  const text = `${hi} Here’s your week on Tenner.\n\n${parts.map(([h, l]) => `${h}\n${l.map((x) => `- ${x.line}`).join('\n')}`).join('\n\n')}\n\nOpen Tenner: ${SITE}/#watchlist\n\nYou’re getting this because you switched on the Sunday email. Unsubscribe: ${off}\n\nTenner · tenner.stream`;
  const html = mailPage('Your Week on Tenner', esc(hi), `${parts.map(([h, l]) => `${mailHead(esc(h))}${l.map((x) => `<a href="${SITE}/${x.k ? `?t=${esc(x.k)}` : '#watchlist'}" style="display:block;${mailLine};color:inherit;text-decoration:none">${esc(x.line)}</a>`).join('')}`).join('')}
    ${mailButton(`${SITE}/#watchlist`, 'Open Your Watchlist')}`, `You’re getting this because you switched on the Sunday email in Tenner’s Settings. <a href="${esc(off)}" class="d" style="color:#66666b">Unsubscribe</a>`);
  return { subject, text, html, headers: { 'List-Unsubscribe': `<${off}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}
