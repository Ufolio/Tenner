// Serves tenner.stream from site/. Pages answer both with and without .html (/about and /about.html), with no redirect.
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.endsWith('.html')) {
      url.pathname = url.pathname.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');
      return env.ASSETS.fetch(new Request(url, request));
    }
    return env.ASSETS.fetch(request);
  },
};
