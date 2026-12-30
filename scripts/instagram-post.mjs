// Sends the pictures instagram.mjs made to Tenner's own Instagram, as one post you swipe through.
//   node scripts/instagram-post.mjs <folder> <web address of that folder> [--post | --replace]
// --replace puts it up in place of today's: the old one is only taken down once the new one is ready.
// Without --post it's a rehearsal: Instagram takes the pictures in and checks them, and nothing goes public (it forgets them in a day).
import { readFileSync, readdirSync } from 'node:fs';
const [, , dir, base, go] = process.argv, key = (process.env.INSTAGRAM_TOKEN || '').trim(), ACCOUNT = 'tenner.stream', OURS = 'streaming charts, updated every day';
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
// the log is public: no account numbers in it, and never the key (it goes in a header, not the address)
const clean = (t) => (key ? String(t).replaceAll(key, '…') : String(t)).replace(/\d{6,}/g, '…');
async function ask(path, body, method = body ? 'POST' : 'GET') {
  const r = await fetch(`https://graph.facebook.com/${path}`, { method, headers: { authorization: `Bearer ${key}` }, body: body && new URLSearchParams(body), signal: AbortSignal.timeout(60000) });
  const d = await r.json().catch(() => ({})); if (!r.ok || d.error) throw new Error(clean(`Instagram said no (${r.status}): ${d.error?.message || 'no reason given'} ${d.error?.error_user_msg || ''}`)); return d;
}
async function ready(id) {
  for (let i = 0; i < 20; i++) { const s = (await ask(`${id}?fields=status_code`)).status_code; if (s === 'FINISHED') return; if (s === 'ERROR' || s === 'EXPIRED') throw new Error(`Instagram couldn’t take a picture in (${s})`); await wait(3); }
  throw new Error('Instagram took too long over the pictures');
}
try {
  if (!key) throw new Error('INSTAGRAM_TOKEN is missing from the repository’s secrets');
  const me = (await ask('me/assigned_instagram_accounts?fields=id,username')).data.find((x) => x.username === ACCOUNT); if (!me) throw new Error(`the key doesn’t reach ${ACCOUNT}`);
  // once a day, however many times this runs (what's on Instagram is the record of it)
  const day = (t) => new Date(t).toLocaleDateString('en-GB', { timeZone: 'Europe/London' }), todays = async () => (await ask(`${me.id}/media?fields=caption,timestamp&limit=10`)).data.filter((x) => x.caption?.includes(OURS) && day(x.timestamp) === day(Date.now()));
  const old = await todays();
  if (old.length && go !== '--replace') { console.log('Today’s post is already up'); process.exit(0); }
  const caption = readFileSync(`${dir}/caption.txt`, 'utf8'), pics = readdirSync(dir).filter((f) => f.endsWith('.jpg')).sort(); if (!caption.includes(OURS) || pics.length < 2) throw new Error('the pictures or the caption aren’t right');
  const parts = []; for (const f of pics) { const { id } = await ask(`${me.id}/media`, { image_url: `${base}/${f}`, is_carousel_item: 'true' }); await ready(id); parts.push(id); }
  const whole = await ask(`${me.id}/media`, { media_type: 'CAROUSEL', children: parts.join(','), caption }); await ready(whole.id);
  if (go !== '--post' && go !== '--replace') { console.log(`Rehearsal: Instagram has taken in ${parts.length} pictures and the caption, and is ready. Nothing has been posted`); process.exit(0); }
  // an answer can be lost though the thing was done, so after a failure what's really on Instagram is what counts
  for (const x of old) {
    await ask(x.id, undefined, 'DELETE').catch(async (e) => { await wait(5); if ((await todays()).some((y) => y.id === x.id)) throw new Error(`an old post wouldn’t come down, so the new one hasn’t gone up. ${e.message}`); }); console.log('The old post is down');
  }
  const publish = () => ask(`${me.id}/media_publish`, { creation_id: whole.id }), upNow = async (e) => { await wait(10); const [x] = (await todays()).filter((y) => !old.some((o) => o.id === y.id)); if (!x) throw e; return x; };
  const { id } = await publish().catch(upNow).catch(publish).catch(upNow).catch((e) => { throw new Error(`${old.length ? 'the old post is down and the new one isn’t up. Run this again. ' : ''}${e.message}`); });
  console.log(`Posted: ${(await ask(`${id}?fields=permalink`).catch(() => ({}))).permalink || 'it’s up'}`);
} catch (e) { console.log(`::error title=Instagram::${clean(e.message)}`); process.exit(1); }
