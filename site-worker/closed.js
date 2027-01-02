// beta.tenner.stream is closed: everyone goes to the same page on tenner.stream, and what the beta kept in their browser is cleared.
const HOME = 'https://tenner.stream';
// an installed copy's worker asks for itself again now and then: this one lets go of everything and bows out
const BYE = `self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',(e)=>e.waitUntil(caches.keys().then((l)=>Promise.all(l.map((k)=>caches.delete(k)))).then(()=>self.registration.unregister()).then(()=>self.clients.matchAll({type:'window'})).then((l)=>Promise.all(l.map((c)=>c.navigate(c.url).catch(()=>{}))))));`;
const ALWAYS = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000' };
export default {
  fetch(request) {
    const { pathname, search } = new URL(request.url);
    if (pathname === '/sw.js') return new Response(BYE, { headers: { ...ALWAYS, 'content-type': 'text/javascript; charset=utf-8' } });
    const to = new URL(HOME); to.pathname = pathname.replace(/^\/{2,}/, '/'); to.search = search;   // (always tenner.stream, whatever the path says)
    return new Response(null, { status: 302, headers: { ...ALWAYS, location: to.href, 'clear-site-data': '"cache", "storage"' } });
  },
};
