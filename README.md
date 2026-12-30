# Infinity Performance Hub

Live site: https://infinity-performance-hub.pages.dev
Data worker: https://infinity-performance-hub-data.pages.dev

## Layout
- `site/` — Cloudflare Pages project `infinity-performance-hub` (static app + `_worker.js` edge layer)
- `data/_worker.js` — Cloudflare Pages project `infinity-performance-hub-data` (all `/api/rpc` functions)
- `cron/` — the small Worker `infinity-hub-sync` that warms the data worker on a schedule
- `build/` — the exact zips that are live right now

## Deploy
Cloudflare Pages → project → Create deployment → Production → upload the zip.
The data worker project and the site project are separate deployments.

## Notes
- Sheets are the source of truth. No D1, no KV writes on the read path.
- Owner-only "Refresh data" re-reads the sheets; every other login is served from cache.
- Prospect stays live (60 s).
