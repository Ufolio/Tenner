// Serves tenner.stream from site/. Pages answer both with and without .html (/about and /about.html), with no redirect.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (/^\/updates(\.html)?$/.test(url.pathname)) return Response.redirect(`${url.origin}/`, 301);   // What's New, now gone
    if (url.pathname.endsWith('.html')) {
      url.pathname = url.pathname.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');
      request = new Request(url, request);
    }
    const got = await env.ASSETS.fetch(request);
    // Tenner promises no tracking and no cookies. no-transform stops Cloudflare adding its visitor analytics, and the bot
    // check that sets a cookie, to the pages on their way out. A 304 has no type, and must carry it too
    if (got.status !== 304 && !got.headers.get('content-type')?.startsWith('text/html')) return got;
    const page = new Response(got.body, got), kept = got.headers.get('cache-control') || (got.status === 304 ? '' : 'public, max-age=0, must-revalidate');
    if (got.status !== 304 || /max-age=0/.test(kept)) page.headers.set('cache-control', `${kept}, no-transform`);
    return page;
  },
};
