// What each page may load and run, and the rest of what goes out with it. Used by the Worker (index.js) and by scripts/headers.mjs, which writes the
// same rules into site/_headers for the pages that go straight out without it.
// the accounts service, and its old address, which older profile photos and pages still open use
const API = 'https://api.tenner.stream https://tenner-api.danseacroft.workers.dev';
const GOOGLE = 'https://accounts.google.com/gsi/';   // Google's button is on the account page only
export const EVERY = { 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000' };
export const PAGE = {
  'x-frame-options': 'DENY',   // no other site can put Tenner in a frame and have you press its buttons unseen
  'referrer-policy': 'strict-origin-when-cross-origin',
  'cross-origin-opener-policy': 'same-origin-allow-popups',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), midi=()',
};
// the scripts written into a page, each by its fingerprint: no others can run. (A title's own page is made from other companies' text, so it's only allowed the one that sends you on)
export async function prints(html) {
  const all = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[1])));
  return (await Promise.all(all)).map((d) => `'sha256-${btoa(String.fromCharCode(...new Uint8Array(d)))}'`).join(' ');
}
// a title's own page only sends you on (made by scripts/fetch-data.mjs: change both together)
export const sendsOn = (k) => `<script>location.replace('../../?t=${k}')</script>`;
export async function rules(html, google) {
  const g = google ? ` ${GOOGLE}` : '';
  return [`default-src 'self'`, `script-src 'self' ${await prints(html)}${g}`, `style-src 'self' 'unsafe-inline'${g}`, `connect-src 'self' ${API}${g}`,
    `img-src 'self' data: blob: https://image.tmdb.org https://*.googleusercontent.com ${API}`, `frame-src https://www.youtube-nocookie.com${g}`,
    `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`].join('; ');
}
