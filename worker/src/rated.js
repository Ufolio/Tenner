// What people's ratings say together, so each can help everyone's suggestions. Once a day every account's ratings (kept with the rest
// of what it saves) are gone through, and only the sum of them is kept: how well a title's thought of, and which titles the same people
// rated highly. Nothing's said on the strength of fewer than three people, and never who or how many they were.
//   GET /me/rated   { avg: { k: 4.2 }, like: { k: [titles] } }, for the suggestions of anyone signed in
import { ukNow } from './push.js';

const NOTE = 'meta:rated', ENOUGH = 3, EACH = 40;   // EACH: how many of one person's favourites are paired up, the newest
const RATED = "SELECT d.user_id AS u, r.key AS k, json_extract(r.value, '$[0]') AS n, json_extract(r.value, '$[1]') AS at FROM userdata d, json_each(d.data, '$.rates') r WHERE json_extract(r.value, '$[0]') > 0";
export async function ratedRun(env) {
  if (!env.DB || !env.PUSH) return; const { day, hour } = ukNow(); if (hour < 4) return;
  const was = await env.PUSH.get(NOTE, 'json'); if (was?.day === day) return;
  const [a, l] = (await env.DB.batch([
    env.DB.prepare(`SELECT k, ROUND(AVG(n), 1) AS n FROM (${RATED}) GROUP BY k HAVING COUNT(*) >= ${ENOUGH} ORDER BY COUNT(*) DESC, k LIMIT 3000`),
    env.DB.prepare(`WITH good AS MATERIALIZED (SELECT u, k FROM (SELECT u, k, ROW_NUMBER() OVER (PARTITION BY u ORDER BY at DESC) AS i FROM (${RATED}) WHERE n >= 4) WHERE i <= ${EACH}), n AS MATERIALIZED (SELECT k, COUNT(*) AS c FROM good GROUP BY k HAVING c >= ${ENOUGH}),
      two AS (SELECT a.k AS a, b.k AS b, COUNT(*) AS c FROM good a JOIN good b ON b.u = a.u AND b.k <> a.k WHERE a.k IN (SELECT k FROM n) AND b.k IN (SELECT k FROM n) GROUP BY 1, 2 HAVING c >= ${ENOUGH})
      SELECT a, b FROM (SELECT a, b, ROW_NUMBER() OVER (PARTITION BY a ORDER BY 1.0 * two.c * two.c / n.c DESC, b) AS i FROM two JOIN n ON n.k = two.b) WHERE i <= 12 ORDER BY a, i LIMIT 20000`)])).map((x) => x.results);   // (weighed against how many like it at all, so what everybody loves isn't like everything)
  const like = {}; for (const x of l) (like[x.a] ||= []).push(x.b);
  await env.PUSH.put(NOTE, JSON.stringify({ day, avg: Object.fromEntries(a.map((x) => [x.k, x.n])), like }));
}
export async function ratedOf(env) { const { avg = {}, like = {} } = (await env.PUSH?.get(NOTE, 'json').catch(() => null)) || {}; return { avg, like }; }
