# Tenner TV: the kept copy

Tenner TV closed on 28 December 2026. This branch is the whole of Tenner as it was just before, with Tenner TV working. Nothing on it is live.

## What belongs to Tenner TV
- `site/tv.html`, `tv.js`, `tv.css`, `tv-sw.js`, `tv.webmanifest`, `tv-og.jpg`: the site itself
- `site/ch/`: the channel logos. `scripts/fetch-tv.mjs`: makes the listings in `site/data/tv/`
- `site-worker/index.js`: the tv.tenner.stream part, and Sky's pictures in `rules()`. `wrangler.jsonc`: `!/ch/*`. `site/_headers`: `/ch/*`
- `site/account.js` (`?to=tv`), `site/frame.js` and `site/tenner.js` (its links, On Freeview alerts), `.bt` in `site/tenner.css`, `site/legal.html`
- `scripts/check-live.mjs` and `scripts/health.mjs`: its checks
- `worker/src/`: `/me/handoff`, `/feedback`, the `tv` data in `auth.js`, Freeview alerts in `push.js`
- `tenner-tv/charts.yml.txt`: the hourly job on `main` as it was, with the "Fetch Tenner TV's listings" step

## Bringing it back
1. Start from the latest `live-site`, and copy the files above over. Where a file is shared with Tenner, add back only Tenner TV's part.
2. Run `node scripts/fetch-tv.mjs` for fresh listings, and put its step back in `charts.yml` on `main`.
3. If tv.tenner.stream has been taken off in Cloudflare, add it again to the `tenner-site` Worker.
4. If its parts have left the accounts Worker, put them back there too.
