# Secret Santa

Run a Secret Santa draw for family, friends or the office. Live at https://santa.muchiround.com.

1. The organizer adds everyone's names, plus an optional budget, date, note, and "keep apart" pairs (couples, housemates).
2. Names are drawn at random on the server. The organizer gets a private organizer page with one private link per person (WhatsApp share button per person). The organizer page shows who has unwrapped, never who drew whom.
3. Each person opens their link, taps to unwrap the name they're buying for, sees that person's wishlist, and writes their own.

Rules the draw guarantees: nobody draws themselves, everyone gives exactly one gift and receives exactly one, keep-apart pairs never draw each other, and without exclusions the draw is one big loop (no two people simply swap). People can be added or removed and names re-drawn until the first person unwraps; after that the roster is locked so nobody's name changes after they've seen it.

## Stack

Cloudflare Worker with static assets (`dist/`, SPA fallback) plus a JSON API under `/api/*` backed by D1 (`secret-santa`). No framework, no accounts. Organizer tokens are stored only as SHA-256 hashes.

- `src/draw.js`: assignment algorithm (random single loop, then constrained backtracking)
- `src/worker.js`: API
- `public/`: the app (one page, three views: `/`, `/o/:token`, `/p/:token`)
- `migrations/`: D1 schema

## Develop

    wrangler d1 migrations apply secret-santa --local
    npm run dev                       # http://127.0.0.1:8798
    bin/ci                            # unit + API tests (node:sqlite D1 shim) + build checks
    BASE=http://127.0.0.1:8798/ node test/browser-qa.mjs   # browser QA + screenshots

## Deploy

    bin/ci && wrangler d1 migrations apply secret-santa --remote && wrangler deploy

The Worker is served only on https://santa.muchiround.com. `workers_dev` and `preview_urls` are both off in `wrangler.jsonc` on purpose: the `*.workers.dev` host bypasses the zone's Cloudflare challenge and WAF rules, so it must not be re-enabled. That also means the `*.workers.dev` URL is not available as a health-check path; use `santa.muchiround.com` (through the challenge) or `wrangler dev` locally.
