// Serves beta.tenner.stream: the next version of Tenner, with today's charts from the live site and everybody's real accounts.
// Everything else is index.js's work, just as on tenner.stream. Nothing here is found by search engines
import site from './index.js';
const LIVE = 'https://tenner.stream';
// the charts and lists come from the live site, which keeps itself up to date; this copy's own only if it can't answer, or hasn't one yet
async function data(request, env) {
  const { pathname } = new URL(request.url), since = request.headers.get('if-none-match');
  const got = await fetch(LIVE + pathname, { headers: since ? { 'if-none-match': since } : {}, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (got && (got.status === 304 || (got.ok && /json/.test(got.headers.get('content-type') || '')))) return got;
  await got?.body?.cancel(); return env.ASSETS.fetch(request);
}
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain' } });
    const ASSETS = { fetch: (r) => /^\/data\/[\w-]+\.json$/.test(new URL(r.url).pathname) ? data(r, env) : env.ASSETS.fetch(r) };
    const got = await site.fetch(request, { ...env, ASSETS }), page = new Response(got.body, got); page.headers.set('x-robots-tag', 'noindex, nofollow'); return page;
  },
};
