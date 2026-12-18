# Secret Santa

A small web app for running a Secret Santa draw for family, friends or an office. You
add the names, it makes the pairings, and each person gets a private link that shows
them, and only them, who they are buying for.

Live at https://santa.muchiround.com.

![The home page on a phone](docs/screenshots/home-390.png)

![The participant page after unwrapping](docs/screenshots/participant-opened-390.png)

## How a draw works

1. The organizer adds everyone's names, plus an optional budget, gift exchange day, note
   and "keep apart" pairs (couples, housemates).
2. The names are drawn at random on the server. The organizer gets a private organizer
   page with one private link per person, and a WhatsApp share button for each one.
3. Each person opens their link, unwraps the name, reads that person's wishlist and
   writes their own.

The draw guarantees that:

- nobody draws themselves;
- everyone gives exactly one gift and receives exactly one;
- keep-apart pairs never draw each other;
- without exclusions the draw is one big loop, so no two people simply swap gifts.

You can add or remove people and redraw names until the first person unwraps. After that
the roster is locked, so nobody's name changes after they have seen it.

## Privacy

- No accounts and no emails. A private link is all anyone needs.
- The organizer's private token is stored only as a SHA-256 hash.
- The organizer page shows each person's link and whether it has been opened. It never
  shows who drew whom, and the pairings are not returned by any endpoint.
- `/p/...` and `/o/...` pages are served with `noindex, nofollow` and `no-store`, so
  search engines and shared caches stay out of them.
- No analytics, no ads, no tracking.
- One thing the app does store: a hash of the connection's IP address, used only to
  limit draw creation to 15 per hour per connection.

## Run it locally

Needs Node.js 22.19 or newer and npm.

```
npm ci
npx wrangler d1 migrations apply secret-santa --local
npm run dev
```

`npm run dev` builds `dist/` and serves it on http://127.0.0.1:8798.

Checks:

```
bin/ci
BASE=http://127.0.0.1:8798/ node test/browser-qa.mjs
```

`bin/ci` runs the unit and API tests, a clean build and the static checks. The browser QA
drives a real Chrome through the whole flow (create a draw, organizer, participant,
unwrap, wishlist, cover up, locked organizer, delete) and writes screenshots. It needs
Chrome or Chromium: set `CHROME_PATH` if it is not at `/usr/bin/google-chrome`, and `OUT`
to choose where the screenshots go.

## Host your own on Cloudflare

You need a Cloudflare account, and a domain on Cloudflare if you want your own hostname.
The Worker uses D1 for storage.

1. Create the database: `npx wrangler d1 create secret-santa`
2. Edit `wrangler.jsonc`. The values committed here are the maintainers' production ones:
   the `database_id` points at their database and the `routes` pattern is their domain.
   They will not work for anyone else. Put in the `database_id` printed by the command
   above, and set `routes` to your own hostname.
3. Apply the schema to your database:
   `npx wrangler d1 migrations apply secret-santa --remote`
4. Deploy: `npx wrangler deploy`

`workers_dev` and `preview_urls` are both off in `wrangler.jsonc` on purpose. A
`*.workers.dev` hostname sits outside your zone, so the Cloudflare challenge, firewall
rules and rate limits you set on your domain do not apply to it, and anyone who learns
the hostname reaches the Worker directly. Keep them off when you serve the app on your
own domain. If you have no domain, you can remove `routes` and set `workers_dev` to true
to get a workers.dev URL, knowing that nothing sits in front of it.

`database_id` is not a secret. It is just useless without access to the account that owns
the database.

## Project layout

```
src/worker.js      API and request routing
src/draw.js        the assignment algorithm
src/validate.js    input cleaning and limits
public/            the app: one page, three views (/, /o/:token, /p/:token)
bin/build.mjs      copies public/ to dist/ and inlines the icon sprite
bin/ci             local CI
migrations/        D1 schema
test/              unit and API tests, plus browser QA
docs/              design and copy notes, screenshots
```

## Contributing

Issues and small pull requests are welcome. `bin/ci` must pass before a pull request is
reviewed.

The copy rules CI enforces: no em or en dashes in the user-facing strings
(`public/index.html`, `public/app.js`, `src/*.js`), no inline `style` attributes (the
Content-Security-Policy blocks them), and the icon sprite must build.

## Credits and licence

- Fonts: Bricolage Grotesque and Kalam, both under the SIL Open Font License. The licence
  texts are in `public/fonts/`.
- Icons: Phosphor Icons, MIT. See `public/icons/LICENSE`.
- Code: MIT, copyright Kudapara (Pty) Ltd. See `LICENSE`.
