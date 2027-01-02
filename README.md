# Stirby

Single-user recipe app (SvelteKit + PostgreSQL). See [SPEC.md](SPEC.md) for the
full spec and milestones.

**Milestones 1 to 15** cover recipe editing, imports, version history, scaling,
offline cooking, nutrition, backups, planning, shopping, browsing and chapters.

Adding and changing recipes happens mainly through the **assistant chat**:
paste or type a recipe, send a link (the page's picture comes along), or
attach a photo of a recipe card, then review the parsed result before saving.
Follow-up messages ("use 3 eggs, add 1 tsp cumin") change the draft; on the
edit page the same chat edits an existing recipe and pre-fills the version's
change note. The form is still there for manual fixes.

A recipe page can be **scaled** by servings, by total weight, by the amount
of one ingredient you have, or shown as percentages of the total weight.
Scaling only changes what is displayed unless you press "Save as new version".

The app is an installable **PWA**. Every page opened while online refreshes a
copy of all recipes (current versions and thumbnails) on the device; without a
connection the app opens that copy read-only at `/offline`, with search and
scaling, the meal plan and the grocery list. Logging out removes the copy. "Start cooking" on a recipe opens
**cooking mode**: large text, an ingredient checklist, one step at a time, and
the screen kept awake where the browser supports it.

**Nutrition** is calculated, never estimated by the LLM. After a recipe is
saved or opened, a background job looks each new ingredient up in USDA
FoodData Central (falling back to Open Food Facts), lets the LLM pick the best
candidate, and stores the chosen food. The recipe page shows totals, per
serving and per 100 g, and lists every ingredient with its food, including the
ones nothing was found for. Ingredient names matched before are reused without
any lookup, and every match can be changed by hand (search, type in the values
from a label, or "No match").

**Filters** work in the cookbook, both meal plan pickers and the offline copy.
Choose any of the selected meals, dish types, main ingredients, cuisines or
methods within each group. Recipes must match every active group, personal
tag, dietary requirement and status. Numerical bounds are inclusive and use
per-serving values. Partial values remain marked, and missing values cannot
satisfy a bound. Clear filters keeps the search. Existing `?tag=` links retain
their original all-tags and sauce rules, including old calorie bands.

For both pasted links and Firefox clips, complete Recipe JSON-LD supplies the
title, ordered instructions, section headings, clear serving counts and
durations directly. The assistant normalizes ingredients, estimates weights,
categorizes the recipe and interprets ambiguous fields. If the title, ingredient
list or instructions are missing or unreadable, the full assistant handles
the source. Both paths use the existing photo and source link handling.

Imports apply categories and total minutes when available. Change them in
Edit Recipe. Suggested servings still require confirmation. Legacy time
categories qualify only when their upper bound fits the time limit.

**Chapters** can contain hand-picked recipes or saved filters. Select
**Save as chapter** after filtering to create a smart chapter. Search text
is separate. The first five chapters appear in the Chapters menu with pinned
chapters first. Use **My experience** to save or remove stars and private
cooking notes. These stay with the recipe across revisions, outside the
assistant draft. Offline copies and version 3 JSON backups include this
personal data. Versions 1 and 2 of the backup format remain readable.

The **meal plan** is a week of days: put a recipe on a day from the week view
or from the recipe ("Add to plan"), with the servings to cook. Expand the daily calorie
total to see nutrients for the planned servings. Values follow the current recipe version.

The **grocery
list** is computed from the plan, never stored: every ingredient of every
planned recipe from today on, scaled to the planned servings and merged by
name, with the recipes and days each amount comes from. Items typed in by
hand sit on the same list; staples ("I always have this") are left off until
they are needed. "Finish shopping" marks the planned recipes as shopped for,
drops what was ticked and keeps what was not. In the background the LLM gives
each new ingredient name a shopping name and a shop section, so "onions" and
"onion, diced" become one line under Fruit & vegetables; it never sees
amounts, and a name or section can be changed by hand. Ticking works without
a connection: ticks are kept on the device and sent when it is back.

**Backup** lives on the settings page: download everything as JSON
(`GET /api/export`: all recipes, versions and foods, the meal plan and the
grocery list's manual items, staples and shopping names) or as a PostgreSQL custom archive
(`GET /api/export/db`), and restore a JSON backup (`POST /api/import`). A
restore into a database that already has data is refused unless you confirm
replacing everything (`?force=true`). Photos are files on the volume and are
not part of either backup; a restore keeps a recipe's photo only if the file
is still there. Use `pg_restore --no-owner --no-acl -d empty_database file.dump`
to restore the PostgreSQL archive into an empty database. Back up the photos separately.

## Local development

Use Node 22.13+ and a running PostgreSQL instance. The database download
requires `pg_dump` on PATH at least as new as the server. The Docker image
includes version 18.

```sh
createdb recipe_box
cp .env.example .env     # set DATABASE_URL, APP_PASSWORD and SESSION_SECRET
npm install
npm run dev              # migrations run automatically on start
```

| Command | What it does |
|---|---|
| `npm run dev` | dev server |
| `npm test` | Vitest unit tests (diff, form parsing, import helpers, LLM retry, scaling, offline search, nutrition, backup format) |
| `npm run check` | svelte-check / TypeScript |
| `npm run build && npm start` | production build (adapter-node) |
| `npm run db:generate` | create a migration after editing `src/lib/server/db/schema.ts` |

Set `TEST_POSTGRES_URL` to a local PostgreSQL connection URL when running
`npm test` to include the migration and concurrent editing test. The test
account needs permission to create and remove a temporary database.

## Upgrading from SQLite

Stop the old app before transferring data. Keep the SQLite database and
any `-wal` and `-shm` files together and back up the photo directory.
Set `DATABASE_URL` to an empty PostgreSQL database and keep
`DATABASE_PATH` set to the existing SQLite file for the first startup.
On Railway this is normally `/data/recipes.db` on the existing volume.

Startup applies the PostgreSQL schema, opens SQLite read-only and copies all
eight tables, including grocery ticks. It compares all fields and checks the
current version links before committing the rows and a marker in
`drizzle.sqlite_import`. A missing source or nonempty destination without
the marker stops startup. Subsequent starts skip the import, even after a
user deletes all recipes. Unset `DATABASE_PATH` once verified. The old file
is a point-in-time copy and receives no further writes.

## Deploying to Railway

1. Create a service from this repo; Railway picks up `Dockerfile` and
   `railway.json` (health check `/api/health`, 1 replica).
2. Add PostgreSQL to the same project and set the app's `DATABASE_URL`
   to `${{Postgres.DATABASE_URL}}`. Keep a **volume** mounted at `/data`
   for photos (`PHOTO_DIR=/data/photos`).
3. Set variables: `APP_PASSWORD`, `SESSION_SECRET` (32+ random chars, e.g.
   `openssl rand -base64 48`), and `ORIGIN` (the public `https://…` URL).
   Also set `ADDRESS_HEADER=X-Forwarded-For`
   and `XFF_DEPTH=1`, so the login rate limit counts per visitor instead of
   treating everyone behind Railway's proxy as one address.
4. For the assistant, set `OPENROUTER_API_KEY` and `LLM_MODEL` (an
   OpenRouter model id that supports JSON-schema output and image input).
   Recipe photo generation uses the same key and defaults to `openai/gpt-image-2.5-flare`
   (optional `IMAGE_MODEL` override). Before each image request, `LLM_MODEL` creates
   a dish-specific description, presentation and visual pitfalls from the original recipe.
   The image request uses those directions plus the original ingredients and steps.
   Recipes containing rice grains automatically
   use `google/gemini-nano-banana-3` instead. Both produce square 1024 × 1024 WebP
   images. In the recipe editor, generate or regenerate a photo and preview it before saving.
   The token count and cost of each request are written to the server log.
5. For nutrition, set `FDC_API_KEY` (free, from
   <https://fdc.nal.usda.gov/api-key-signup>). Without it only Open Food
   Facts is searched.

## Layout

- `src/lib/schema.ts` — Zod schemas shared by API and UI
- `src/lib/server/db/` — Drizzle schema and connection; migrations in `drizzle/`
- `src/lib/server/recipes.ts` — data access (versions are insert-only; a DB
  trigger also rejects updates to `recipe_versions`)
- `src/lib/diff.ts`, `src/lib/editor.ts`, `src/lib/scaling.ts` — pure logic with Vitest tests
- `src/lib/server/llm.ts` — OpenRouter client and system prompt; the JSON
  schema sent to the model is generated from the Zod schema
- `src/service-worker.ts` — caches the app shell and sends page loads to
  `/offline` when the server can't be reached (only active in a production
  build: `npm run build && npm start`)
- `src/lib/offline.ts`, `src/lib/offline-view.ts` — the IndexedDB copy and its
  search/filter logic
- `src/lib/nutrition.ts`, `src/lib/food-sources.ts` — nutrition math and
  parsing of the food databases' answers (pure, tested);
  `src/lib/server/nutrition.ts` does the matching
- `src/lib/dates.ts`, `src/lib/grocery.ts` — calendar days and the grocery
  list built from the plan (pure, tested); `src/lib/server/plan.ts` and
  `src/lib/server/grocery.ts` hold the data access and the background naming
- `src/routes/api/` — JSON API (validated with Zod); pages under `src/routes/`

## Firefox clipper

The root SvelteKit app, WXT extension (`extension/`) and shared TypeScript
extractors and schemas (`packages/shared/`) use one npm lockfile. Run
`npm ci` at the repository root. Start the updated app with `npm run dev`
or deploy it before testing against a hosted cookbook.

1. Run `npm run zip:extension`. In Firefox 140 or newer open
   `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**
   and select `extension/.output/stirby-0.2.0-firefox.zip`.
   [Temporary installs](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)
   last until Firefox restarts. Permanent distribution requires signing.
2. Sign in to Stirby in Firefox. Pin the extension and click its icon.
   Enter your HTTPS cookbook address (or `http://localhost:5173` for development),
   choose **Connect cookbook** and allow Firefox access to that site. You can
   change the address later in the extension preferences.
3. Click the toolbar icon on a recipe page. Selected text takes priority,
   then Recipe JSON-LD, then rendered text (up to 15,000 characters). You can
   also right-click a link or selection to save it directly.
4. The badge shows **…** while saving, **✓** for success, **=** for a duplicate,
   and **!** for a problem. Hover for details. Exact source URL matches against
   current versions, including archived recipes, skip the import.

Only the cookbook address is saved in extension storage. Each click sends
the source, URL and any image link directly to the authenticated `/api/clip`
endpoint. Stirby uses its configured assistant and saves complete results
immediately. Avoid clipping private text or URLs that contain secrets.
If your session expires, sign in again and retry the clip.

For development, `npm run dev:extension` starts WXT for Firefox.
`npm run build:extension` builds an unpacked extension. Run `npm run check`,
`npm run check:extension` and `npm test` from the root.
