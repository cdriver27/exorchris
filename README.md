# Exorchris

Chris Driver’s October horror rankings. One film a night, scored out of ten, kept in a ledger called Exorchris.

The app is a React + TypeScript site on Cloudflare Pages. Movies, notes, and the About page live in Cloudflare D1 (SQLite). Visitors can read the rankings, statistics, and about page without signing in. Editing is behind an admin passcode.

## Local setup (Windows)

You need Node.js 20 or newer.

```powershell
npm install
copy .dev.vars.example .dev.vars
```

Edit `.dev.vars` and replace both values with long random strings. There is no default passcode.

```powershell
npm run db:migrate:local
npm run dev
```

Open the URL Wrangler prints, usually `http://127.0.0.1:8788`.

`npm run dev` starts Vite and Pages Functions together. Wrangler may print a note that `--proxy` is deprecated. After a production build, this is the closer match to Cloudflare:

```powershell
npm run preview
```

That runs `vite build`, then `wrangler pages dev dist`.

On macOS or Linux, copy the example file with `cp .dev.vars.example .dev.vars`. The npm scripts themselves are the same.

## Admin

The lock in the header asks for `ADMIN_PASSCODE`. The server compares it in constant time and sets an `HttpOnly` `SameSite=Lax` cookie signed with HMAC-SHA256 and `SESSION_SECRET`. Locking the ledger retires that signature, so an old cookie cannot keep editing. Viewers never need that cookie.

While unlocked you can add a film, revise or delete one from its poster sheet, and edit the About page. “Find poster & runtime” puts TMDB first when the optional `TMDB_API_KEY` is set in Cloudflare Pages settings (either a v3 API key or a v4 read access token), with iTunes and Wikipedia as fallbacks. If nothing turns up, leave the poster blank and the card stays typographic.

## Cloudflare Pages + D1

1. `wrangler.toml` already binds `DB` to the D1 database `exorchris-db` (`database_id = "5beeebd9-f0aa-4aff-b7dc-5fd708386a42"`).

2. Apply the schema and the seeded ledger:

   ```powershell
   npm run db:migrate:remote
   ```

3. Set the same two secrets the app reads. Do not commit them.

   ```powershell
   npx wrangler pages secret put ADMIN_PASSCODE
   npx wrangler pages secret put SESSION_SECRET
   ```

4. Deploy the built site:

   ```powershell
   npm run build
   npx wrangler pages deploy dist
   ```

From a GitHub-connected Pages project, use build command `npm run build` and output directory `dist`. `wrangler.toml` does not set that directory, so `npm run dev` can proxy the Vite server. In the Pages settings, bind a D1 database to the name `DB` and add `ADMIN_PASSCODE` and `SESSION_SECRET` as encrypted variables. Then run `npm run db:migrate:remote` once so the tables and the starting 124 films exist.

To serve the site at exorchris.com, add that domain under the Pages project’s custom domains and point DNS at Cloudflare as the dashboard instructs.

## Data

`migrations/0001_init.sql` creates the tables. `migrations/0002_seed.sql` loads every film from the original Movies sheet: title, rating, October day, watch year, and best-to-worst rank, plus a poster URL and runtime when a public page had one. Six films have no fetched still and use a printed card: Other Side of the Box, The rizzle, Hell House LLC 2, Lippy, the gillymuck, and The Jester. The Mothman Project keeps that title and uses the poster for The Mothman Prophecies. Either can be changed in the editor.

Rebuild the seed from the CSV with `python scripts/build_seed.py` only if you are regenerating that migration before it has been applied. Do not edit a migration that has already been applied remotely. Add a new file instead.
