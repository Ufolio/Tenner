import { tmdb, pool, serviceFor } from './fetch-data.mjs'; import { writeFile } from 'node:fs/promises';
const l = await Promise.all(['movie', 'tv'].map((t) => tmdb(`/watch/providers/${t}`, { watch_region: 'GB' }))), m = new Map();
for (const p of l.flatMap((x) => x.results)) m.set(p.provider_id, p);
const known = [...m.values()].filter((p) => serviceFor(p.provider_name, p.provider_id)).map((p) => p.provider_id).join('|'), out = [];
const day = new Date().toISOString().slice(0, 10);
await pool([...m.values()].map((p) => async () => { const q = { watch_region: 'GB', with_watch_providers: p.provider_id, with_watch_monetization_types: 'flatrate|free|ads', include_adult: false }, r = { id: p.provider_id, n: p.provider_name, logo: p.logo_path, pr: p.display_priorities?.GB };
  for (const t of ['movie', 'tv']) { const a = await tmdb(`/discover/${t}`, { ...q, 'vote_count.gte': 5 }); r[t] = a.total_results; r[t + 'Top'] = a.results.slice(0, 6).map((x) => x.title || x.name); r[t + 'New'] = (await tmdb(`/discover/${t}`, { ...q, 'vote_count.gte': 5, without_watch_providers: known })).total_results; } out.push(r); }), 8);
out.sort((a, b) => b.movieNew + b.tvNew - a.movieNew - a.tvNew); await writeFile('site/data/probe.json', JSON.stringify(out));
for (const r of out) console.log(`P ${r.id} | ${r.n} | films ${r.movie} (new ${r.movieNew}) tv ${r.tv} (new ${r.tvNew}) | pr ${r.pr}`);
