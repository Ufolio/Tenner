# Tenner

The UK's top 10 shows and films on every big streaming service, refreshed every hour: [tenner.stream](https://tenner.stream).

## How it works

- **`live-site`** is the branch that's live: `site/` (the pages and their data), `site-worker/` (the Cloudflare Worker that serves them), `scripts/` (what makes the data) and `worker/` (search and accounts). A push goes live in a minute or three.
- **`main`** holds the timetable: `.github/workflows/charts.yml` runs the scripts on `live-site` every hour, saves what they make there, and checks the whole site once a day. It also has the little Mac app (`mac/`).
- **Keys** live only in GitHub Secrets (TMDB's, Watchmode's, Trakt's, FlixPatrol's) and in Cloudflare. The browser only ever reads finished files.
- **The search and accounts Worker** is updated by hand in Cloudflare; `worker/` is a copy of what's live.

## Run it here

```bash
node scripts/fetch-data.mjs --sample          # made-up data, no keys needed
TMDB_TOKEN=xxx node scripts/fetch-data.mjs    # real data
npx serve site                                # then open http://localhost:3000
node scripts/check-live.mjs                   # is everything live, fresh and running?
```

How everything is meant to look and work is in `CLAUDE.md`, and so is what to change to add a service (look for **Services**).

## Things to know

- **The charts** are each service's own UK Top 10 from FlixPatrol where there is one. The rest, and the overall chart, are worked out from what's on each service here, what the UK is looking up on Wikipedia and TMDB's popularity. Netflix's own weekly Top 10 stands in when FlixPatrol's isn't there.
- **Watchmode's free plan has a monthly limit.** The script stops well short of it.
- **Attribution:** keep the notices for TMDB, JustWatch and Trakt, and FlixPatrol's link wherever a chart appears. Their terms ask for them.
