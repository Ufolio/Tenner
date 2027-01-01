// Backups, lists brought in from Letterboxd, IMDb, Trakt and Netflix, and moving to another device with a link or a
// code. Fetched by tenner.js the first time it's needed. Files are read on the device: only titles' names or
// IMDb numbers go to Tenner's search service, to find each one.
window.tnTransfer = (say) => {
  const { esc } = window.tnFrame, { API, saved, progress, services, prefs, stars, account, obj } = window.tnStore, IMG = 'https://image.tmdb.org/t/p/w342';
  const KEYS = ['netflix', 'disney', 'prime', 'hbomax', 'paramount', 'appletv', 'now', 'discovery', 'free'], many = (n, w) => `${n.toLocaleString('en-GB')} ${w}${n === 1 ? '' : 's'}`;
  const good = (k) => typeof k === 'string' && /^[mt]\d{1,9}$/.test(k), spot = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && n > 0 && n < 1000);
  const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '') || String(s || '').toLowerCase().trim();   // (a name in another alphabet stays as it is: two of them aren't the same)
  // the newest state is read again just before saving, so nothing you add meanwhile is lost
  const add = (list) => { const all = saved.all(), had = new Set(all.map((x) => x.k)), l = list.filter((x) => !had.has(x.k) && had.add(x.k)), fit = l.slice(0, Math.max(0, saved.MAX - all.length)), t = Date.now(), off = obj('tenner-sync').removed || {}; if (fit.length && !saved.set([...fit.map((x, i) => ({ ...x, at: Math.max(t - i, (+off[x.k] || 0) + 1) })), ...all])) return [0, l.length]; return [fit.length, l.length - fit.length]; };   // (a millisecond apart, so they stay in order; and always after it was last taken off)
  const item = (k, title, year, poster) => ({ k, type: k[0] === 'm' ? 'movie' : 'tv', title: String(title || '').slice(0, 200), year: +year || null, poster: /^https:\/\/image\.tmdb\.org\//.test(poster || '') ? poster : null, at: Date.now() });
  function rest(p, s) { const n = progress.fill(Object.fromEntries(Object.entries(p && typeof p === 'object' ? p : {}).filter(([k, v]) => good(k) && k[0] === 't' && spot(v)).slice(0, 1500))), l = KEYS.filter((k) => Array.isArray(s) && s.includes(k)); if (l.length && !services.get().length) (services.fill || services.set)(l); return n; }

  const reply = async (u, n = 0) => { const r = await fetch(API + u).catch(() => null); if (r?.status === 429 && n < 8) { await new Promise((y) => setTimeout(y, 1e4)); return reply(u, n + 1); } return r?.ok ? r.json().catch(() => null) : r?.status === 404 ? null : 0; };   // asked too fast: wait, then carry on. (0: no answer, so it can't say)
  // how far Netflix's file says you are in a show: [which season in its list, episode], and whether that's the end of it
  async function placeIn(k, eps) {
    const d = (await reply(`/title/${k}`))?.items?.[k], sz = d?.sz || []; if (!sz.length) return null;
    const at = (e) => { if (e.sn == null) return sz.length === 1 ? 1 : 0; const i = d.sn ? d.sn.indexOf(e.sn) + 1 : e.sn; return i <= sz.length ? i : 0; }, s = Math.max(...eps.map(at)); if (!s) return null;
    const l = (await reply(`/season/${k}/${d.sn?.[s - 1] || s}`))?.eps || [], here = eps.filter((e) => at(e) === s);
    const no = (e) => { const f = fold(e.name), i = l.findIndex((x) => x.name && fold(x.name) === f) + 1; return i || +/^(?:episode|chapter|part) (\d+)$/.exec(f)?.[1] || 0; }, n = Math.min(Math.max(...here.map(no)) || here.length, sz[s - 1]);
    return n > 0 ? { at: [s, n], end: !!d.en && s === sz.length && n === sz[s - 1] } : null;
  }
  async function find({ k, imdb, title, year, type, exact }) {   // null: not found. 0: something got no answer, so it can't say
    let cut = false;
    const j = async (u) => { const r = await reply(u); if (r === 0) cut = true; return r; };
    if (good(k)) { const x = await j(`/title/${k}`); return { k, title, year, poster: x?.info?.poster }; }   // (known already: just its picture)
    if (/^tt\d{1,10}$/.test(imdb || '')) { const x = await j(`/find/${imdb}`); if (x?.k) return x; }
    if (!title) return cut ? 0 : null;
    const l = ((await j(`/search?q=${encodeURIComponent([...String(title)].slice(0, 80).join(''))}`))?.results || []).filter((x) => !type || x.type === type), same = l.filter((x) => fold(x.title) === fold(title)), near = (x) => year && x.year && Math.abs(x.year - year) <= 1;
    const like = (x) => { const [a, b] = [fold(x.title), fold(title)]; return a.includes(b) || b.includes(a); };   // never just whatever came first
    const x = same.find(near) || same[0] || !exact && l.find((x) => like(x) && (!year || near(x))); return !x ? cut ? 0 : null : { ...x, poster: x.poster ? IMG + x.poster : null };
  }
  function csv(t) {
    const rows = []; let row = [], c = '', q = false;
    for (let i = 0; i < t.length; i++) { const x = t[i];
      if (q) { if (x !== '"') c += x; else if (t[i + 1] === '"') { c += '"'; i++; } else q = false; }
      else if (x === '"') q = true; else if (x === ',') { row.push(c); c = ''; }
      else if (x === '\n' || x === '\r') { if (x === '\r' && t[i + 1] === '\n') i++; row.push(c); if (row.some(Boolean)) rows.push(row); row = []; c = ''; } else c += x; }
    row.push(c); if (row.some(Boolean)) rows.push(row);
    const h = (rows.shift() || []).map((x) => x.replace(/^\uFEFF/, '').trim()); return rows.map((r) => Object.fromEntries(h.map((x, i) => [x, (r[i] || '').trim()])));
  }
  const star = (v) => +v > 0 ? Math.max(1, Math.min(5, Math.round(+v))) : 0, half = (v) => star(+v / 2);   // Letterboxd's are out of five, in halves; IMDb's and Trakt's out of ten
  function other(t, name = '') {   // love: liked, rated highly or watched a lot, for For You. seen: films watched (Letterboxd's lists only say which they are in their names). Otherwise: onto the Watchlist. Netflix's file doesn't say what's a film: a name with no season in it is taken as one only if a film has just that name (exact)
    const out = [];
    if (/^\s*\[/.test(t)) {
      const l = JSON.parse(t).filter((x) => x?.movie || x?.show), of = (x) => { const v = x.movie || x.show; return `${!!x.movie}|${v.ids?.trakt || v.ids?.tmdb || v.title}`; }, n = new Map(); for (const x of l) if (x.plays || x.watched_at) n.set(of(x), (n.get(of(x)) || 0) + (+x.plays || 1));
      for (const x of l) { const v = x.movie || x.show, type = x.movie ? 'movie' : 'tv', plays = n.get(of(x)) || 0, rate = half(x.rating), love = x.rating >= 8 || (!rate && plays >= 3), seen = type === 'movie' && (plays > 0 || !!rate); if (love || seen || rate || !plays) out.push({ k: v.ids?.tmdb ? type[0] + v.ids.tmdb : null, imdb: v.ids?.imdb, title: v.title, year: v.year, type, love, seen, rate }); }
      return ['Trakt', out];
    }
    const l = csv(t), a = l[0] || {};
    if ('Letterboxd URI' in a) { const seen = /watched/i.test(name), liked = /^films/i.test(name); for (const x of l) { const r = 'Rating' in x; if (x.Name) out.push({ title: x.Name, year: +x.Year || null, type: 'movie', love: r ? +x.Rating >= 4 : liked, seen: seen || r, rate: star(x.Rating) }); } return ['Letterboxd', out]; }
    if ('Const' in a) { for (const x of l) { const r = half(x['Your Rating']), show = /series/i.test(x['Title Type']); if (!/episode|game|podcast|music/i.test(x['Title Type'])) out.push({ imdb: x.Const, title: x.Title, year: +x.Year || null, type: show ? 'tv' : 'movie', love: +x['Your Rating'] >= 8, seen: !!r && !show, rate: r }); } return ['IMDb', out]; }
    if ('Title' in a && 'Date' in a) { const n = new Map(); for (const x of l.reverse()) { const m = x.Title.match(/^(.+?): ((?:Season|Series|Part|Volume|Chapter|Collection|Book) \d+[^:]*|Limited Series): (.+)$/) || x.Title.match(/^(.+?): ([^:]+): (.+)$/); if (m) { if (!n.has(m[1])) n.set(m[1], []); n.get(m[1]).push({ sn: /^Limited/.test(m[2]) ? 1 : +/(\d+)\s*$/.exec(m[2])?.[1] || null, name: m[3] }); } else if (x.Title) out.push({ title: x.Title, type: 'movie', seen: true, exact: true }); } for (const [title, eps] of n) out.push({ title, type: 'tv', eps }); return ['Netflix', out]; }   // (newest first in the file: turned round, so what you watched last is marked last)
    return null;
  }
  const idOf = (x) => x.k || x.imdb || `${x.type}|${fold(x.title)}|${x.year || ''}`, done = new Set();   // done: matched already, so a long file's next 1,000 are new ones
  async function bring(from, list) {
    const each = [...new Map(list.map((x) => [idOf(x), x])).values()].filter((x, _, l) => l.length <= 1000 || !done.has(idOf(x))), watched = window.tnStore.seen, had = new Set(list.some((x) => x.seen) ? watched.list().map((x) => `${fold(x.title)}|${x.year || ''}`) : []), fresh = each.filter((x) => !(x.seen && !x.love && !x.rate && had.has(`${fold(x.title)}|${x.year || ''}`))), l = fresh.slice(0, 1000), found = [], off = new Set(), given = {}, missing = []; let room = watched.MAX - watched.list().length, over = 0; let n = 0, lost = 0, cut = 0, saw = 0; const hearts = new Set(), places = {}, marks = [], q = [...l], who = account.token(), left = () => account.token() !== who; say(`Matching ${many(l.length, 'title')} from ${from}…`);
    await Promise.all(Array.from({ length: 6 }, async () => { for (let x; (x = q.shift());) { const r = good(x.k) && (x.love || x.rate) && !x.seen ? x : await find(x); if (left()) return; if (++n % 10 === 0) say(`Matching ${n.toLocaleString('en-GB')} of ${many(l.length, 'title')} from ${from}…`); if (r?.k) done.add(idOf(x)); if (r === 0) cut++; else if (!r?.k) { lost++; if (x.title) missing.push(x.title); } else if (x.eps) { const p = await placeIn(r.k, x.eps); if (left()) return; if (!p) missing.push(x.title); else { places[r.k] = p.at; if (p.end) marks.push([x, r]); } } else if (x.love || x.seen || x.rate) { if (x.rate) given[r.k] = x.rate; if (x.love) hearts.add(r.k); if (x.seen) marks.push([x, r]); } else found.push(item(r.k, r.title || x.title, r.year || x.year, r.poster)); } }));
    if (left()) return;   // signed out meanwhile: nothing more is kept here
    const nth = new Map(l.map((x, i) => [x, i])); marks.sort((a, b) => nth.get(a[0]) - nth.get(b[0])); let i = 0;   // in the file's own order, so Watched reads the way you watched them
    for (const [x, r] of marks) { if (watched.has(r.k)) continue; if (room-- <= 0) over++; else if (watched.set(item(r.k, r.title || x.title, r.year || x.year, r.poster), 1)) { saw++; off.add(r.k); } if (++i % 20 === 0) { await new Promise((y) => setTimeout(y)); if (left()) return; } }
    const shows = progress.fill(places), loved = stars.add([...hearts]), unloved = stars.count() >= stars.MAX ? [...hearts].filter((k) => !stars.has(k)).length : 0, rated = window.tnStore.rates.add(given);
    if (off.size && prefs.get().seenoff !== false) saved.set(saved.all().filter((x) => !off.has(x.k)));
    if (cut && cut === l.length) { say('That didn’t load. Check your connection'); return; }
    const [a, full] = add(found), p = [a && `${a} added to your Watchlist`, saw && `${saw} marked as watched`, shows && `your place in ${many(shows, 'show')}`, rated && `${rated} rated`, loved && `${loved} loved`, full && `${full} didn’t fit (${saved.MAX} is the most)`, over && `${over} watched didn’t fit (${watched.MAX.toLocaleString('en-GB')} is the most)`, unloved && `${unloved} loved didn’t fit (${stars.MAX.toLocaleString('en-GB')} is the most)`, lost && !missing.length && `${lost} not found`, cut && `${cut} didn’t load: choose the file again for ${cut === 1 ? 'it' : 'those'}`, fresh.length > l.length && `${(fresh.length - l.length).toLocaleString('en-GB')} still to come: choose the file again for the next 1,000`].filter(Boolean);
    if (!p.length && !missing.length) { say(`Nothing new from ${from}`); return; }
    const [d, shut] = window.tnFrame.note(`<h2 id="noteH">All In from ${from}</h2><p class="dim" id="noteP">${p.length ? `${esc(p.join(', ').replace(/^./, (c) => c.toUpperCase()))}.` : 'Nothing new this time.'}</p>${missing.length ? `<p class="dim">Not found: ${esc(missing.slice(0, 12).join(', '))}${missing.length > 12 ? ` and ${missing.length - 12} more` : ''}.</p>` : ''}<div class="both"><button type="button" class="btn pri">Done</button></div>`);   // (it stays until it's read: a long list is a lot to take in)
    d.setAttribute('aria-describedby', 'noteP'); d.addEventListener('click', (e) => { if (e.target.closest('.btn')) shut(); });
  }

  // ---------- another device: everything packed into a link's # part, which browsers never send anywhere ----------
  const b64 = (u) => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const pack = async (t) => { try { return `z${b64(new Uint8Array(await new Response(new Blob([t]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()))}`; } catch { return `j${b64(new TextEncoder().encode(t))}`; } };   // (older browsers can't squeeze it)
  async function unpack(s) {
    if (s.length > 1e5) throw 0; const b = window.tnFrame.bytes(s.slice(1)); if (s[0] === 'j') return new TextDecoder().decode(b);
    const r = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), out = [];
    for (let n = 0; ;) { const { done, value } = await r.read(); if (done) break; if ((n += value.length) > 524288) { r.cancel().catch(() => {}); throw 0; } out.push(value); }
    return new Blob(out).text();
  }
  const make = async (art) => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}#take=${await pack(JSON.stringify({ v: 1, w: saved.all().map((x) => [x.k, x.title, x.year || 0, art && x.poster ? String(x.poster).replace(IMG, '') : 0]), p: progress.all(), s: services.get() }))}`;
  const qr = () => window.qrcode ? Promise.resolve(window.qrcode) : new Promise((y, n) => { const e = document.createElement('script'); e.src = 'qrcode.js'; e.onload = () => y(window.qrcode); e.onerror = n; document.head.append(e); });

  return {
    save() {
      const o = { tenner: 1, exported: new Date().toISOString(), watchlist: saved.all(), progress: progress.all(), services: services.get(), settings: prefs.get(), ...Object.fromEntries(['seen', 'notes', 'hidden', 'stars', 'rates'].map((n) => [n, window.tnStore[n].map()])) }, a = document.createElement('a');
      const blob = new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' }); a.download = `tenner-${new Date().toLocaleDateString('en-CA')}.json`;
      if (navigator.standalone) { const files = [new File([blob], a.download, { type: blob.type })]; if (navigator.canShare?.({ files })) { navigator.share({ files }).then(() => say('Backup saved'), (e) => { if (e.name !== 'AbortError') say('That didn’t open. Try again'); }); return; } }   // (on an iPhone's Home Screen a download can leave no way back)
      a.href = URL.createObjectURL(blob); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); say('Backup saved');
    },
    async file(f) {
      const t = f.size > 2e7 ? '' : await f.text().catch(() => ''); let o = null; try { o = JSON.parse(t); } catch {}
      if (o?.tenner === 1) { const old = o.seen && typeof o.seen === 'object' ? o.seen : {}, [n, full] = add((Array.isArray(o.watchlist) ? o.watchlist : []).filter((x) => good(x?.k) && (o.settings?.seenoff === false || !old[x.k]?.[0] || (x.on || x.at || 0) >= old[x.k][1])).map((x) => item(x.k, x.title, x.year, x.poster))), shows = rest(o.progress, o.services), now = prefs.get(); let set = 0;
        for (const k of ['less', 'weekly']) { const had = (now[k] || '').split(',').filter(Boolean), ok = k === 'less' ? good : (x) => KEYS.includes(x), v = [...new Set([...String(o.settings?.[k] || '').split(',').filter(ok), ...had])].slice(k === 'less' ? -22 : 0).join(); if (v !== had.join()) { prefs.set(k, v); set = 1; } }
        for (const [k, v] of Object.entries(o.settings && typeof o.settings === 'object' ? o.settings : {})) if (k in now && !['digest', 'again', 'told', 'ungone', 'lagtold', 'laggone', 'settled', 'plan', 'less', 'weekly'].includes(k) && typeof v === typeof now[k] && String(v).length < 20 && v !== now[k]) { prefs.set(k, v); set = 1; }
        const kept = new Set(); let over = 0; for (const n of ['seen', 'notes', 'hidden', 'stars', 'rates']) { const m = { ...window.tnStore[n].map() }, all = Object.entries(o[n] && typeof o[n] === 'object' ? o[n] : {}).filter(([k, v]) => good(k) && Array.isArray(v) && v[0] && !m[k]?.[0]).sort((a, b) => a[1][1] - b[1][1]), l = all.slice(all.length - Math.min(all.length, Math.max(0, (window.tnStore[n].MAX || 2000) - Object.values(m).filter((v) => v?.[0]).length))), t = Date.now() - l.length - saved.MAX - 1e4; over += all.length - l.length;   // (saved in one go: one at a time froze the page)
          l.forEach(([k, v], i) => { const x = item(k, v[2], v[3], v[4]), at = Math.max(t + i, (m[k]?.[1] || 0) + 1); m[k] = n === 'stars' ? [1, at] : n === 'rates' ? [Math.max(1, Math.min(5, Math.round(+v[0]) || 1)), at] : [n === 'notes' ? String(v[0]).slice(0, 280) : 1, at, x.title, x.year ? String(x.year).slice(0, 4) : null, x.poster]; });
          if (l.length && window.tnStore.put(`tenner-${n}`, JSON.stringify(m))) { l.forEach(([k]) => kept.add(k)); dispatchEvent(new Event(n === 'stars' ? 'tn:saved' : 'tn:marks')); } }
        if (kept.size && window.tnStore.prefs.get().seenoff !== false) { const due = new Set(saved.due().map((x) => x.k)), l = saved.all(), left = l.filter((x) => due.has(x.k) || !kept.has(x.k)); if (left.length < l.length) saved.set(left); }   // watched in the backup: off the Watchlist, as if marked here
        const p = [n && `${many(n, 'title')} added`, kept.size && `your marks on ${many(kept.size, 'title')}`, over && `${many(over, 'mark')} didn’t fit`, full && `${full} didn’t fit (${saved.MAX} is the most)`, shows && `your place in ${many(shows, 'show')}`, set && 'your settings'].filter(Boolean).join(', '); say(p ? `From your backup: ${p}` : 'Everything in that backup was already here'); return; }
      let l = null; try { l = other(t, f.name); } catch {}
      if (!l) say('Tenner can’t read that file. Try a Tenner, Letterboxd, IMDb, Trakt or Netflix one'); else if (!l[1].length) say(`Nothing to bring in from that ${l[0]} file`); else await bring(...l);
    },
    async move() {
      let u = await make(true); if (u.length > 1100) u = await make(false);
      let code = '<p class="dim">Your Watchlist is too long for a code. Copy the link and open it on the other device.</p>';
      if (u.length <= 2300) try { const q = (await qr())(0, 'L'); q.addData(u); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; code = `<p class="dim">Point its camera at this code, or copy the link and open it there.</p><svg viewBox="-3 -3 ${n + 6} ${n + 6}" role="img" aria-label="Code for the link"><path d="M-3-3h${n + 6}v${n + 6}h-${n + 6}z" fill="#fff"/><path d="${d}"/></svg>`; } catch { code = '<p class="dim">The code didn’t load. Copy the link instead.</p>'; }
      if (document.querySelector('.move')) return;   // a double click asks twice
      const e = document.createElement('dialog'); e.className = 'ask move'; e.setAttribute('aria-label', 'Move to another device');
      e.innerHTML = `<h2>Move to Another Device</h2>${code}<div class="acts"><button type="button" class="btn">Done</button><button type="button" class="btn pri">Copy Link</button></div>`;
      const shut = window.tnFrame.soft(e); e.addEventListener('close', () => e.remove());
      e.addEventListener('click', async (x) => { const b = x.target.closest('.btn'); if (!b) return; if (!b.matches('.pri')) shut(); else try { await navigator.clipboard.writeText(u); b.textContent = 'Copied'; } catch { prompt('Copy this link', u); } });
      (window.tnFrame.step || window.tnFrame.show)(e);
    },
    async take(s) {
      let o = null; try { if (/^[jz][\w-]+$/.test(s)) o = JSON.parse(await unpack(s)); } catch {}
      if (o?.v !== 1 || !Array.isArray(o.w) || o.w.length > 1000) { say('That link didn’t work. Make a new one on the other device'); return; }
      const l = o.w.filter((x) => Array.isArray(x) && good(x[0])), had = new Set(saved.all().map((x) => x.k)), n = l.filter((x) => !had.has(x[0])).length, p = Object.entries(o.p || {}).filter(([k, v]) => good(k) && spot(v) && !progress.get(k)).length;
      if (!n && !p) { say('Everything in that link is already here'); return; }
      const v = !services.get().length && KEYS.some((k) => Array.isArray(o.s) && o.s.includes(k)), parts = [n && `${many(n, 'title')} to your Watchlist`, p && `where you’re up to in ${many(p, 'show')}`, v && 'a choice of streaming services'].filter(Boolean);
      if (!confirm(`Add ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]} from this link?`)) return;
      const [a, full] = add(l.map((x) => item(x[0], x[1], x[2], typeof x[3] === 'string' && x[3] ? (x[3][0] === '/' ? IMG + x[3] : x[3]) : null))); const shows = rest(o.p, o.s); say([a && `${many(a, 'title')} added`, full && `${full} didn’t fit (${saved.MAX} is the most)`, shows && `${a || full ? 'your' : 'Your'} place in ${many(shows, 'show')} added`].filter(Boolean).join(', ') || 'Everything in that link is already here');
    },
  };
};
