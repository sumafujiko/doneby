# doneby — architecture and the Vite + TypeScript move

Agreed with the owner in Dec 2026. Each step leaves the app working exactly as before.

## Target structure

```
src/
  core/      the engine, no UI: day model, finish-time maths, storage, data migrations
  app.ts     start-up only
  core/      the engine, no UI: types, day model, finish-time maths, storage, modules, the doneby file format
  features/  one folder per area of the page, each with its own .ts and .css:
             head, spine (tree: keep renderList + rowCache keyed reconciliation, drag), now, list,
             sheets, settings, coffee, notes, io (import/export/AI prompt), stats
  fx/        animations: scramble, split-flap, flap-in, dot field, sound
  styles/    tokens.css (colours, spacing, square-pixel dots, corner frames), base and shared controls
src-tauri/   the Windows app (Rust): data folder, inbox watch, notifications, tray
schema/      doneby.schema.json, the file format agents and imports use
examples/    example plan files (generic, no personal data)
content/     moddable data, all JSON
  cards/default/    on for new users (Breakfast …)
  cards/optional/   off until enabled (Reading + links, Gym, Anki, Side project …)
  themes/accent/    Red, Mono, Blue, Violet, Green, Amber, Pink, Cyan
  themes/plan/      how card sizes look: "standard", "rarity"
  widgets/          coffee, reading links
```

## Mods

- Every card, theme and widget is a JSON **pack** with one shared format.
- Three layers, later ones override earlier ones: **default → optional → user**.
- User packs live in the browser. They are made in a Settings editor or imported from JSON, and can be exported to share.
- Mods are **data only, no code**, so a shared pack can't run anything. Code mods are a possible later decision.
- The repo's packs stay generic: no personal items.

## Plan themes

- A plan theme is separate from the accent colour and styles the card sizes.
- **Rarity** (Destiny-style): small = common, medium = rare, big = legendary. Exotic is reserved for later.

## Two builds

- Normal multi-file build for GitHub Pages (and later the PWA).
- A **single HTML file** build for the owner's private Claude artifact. The `claude.use(...)` calls stay wrapped in try/catch.

## Steps

1. **Done:** Node, Vite, TypeScript set up. The app runs unchanged inside Vite (`npm run dev`, `npm run build`).
2. **Done:** CSS split into `src/styles/` (10 files, same cascade order), and the JS split into modules with identical behaviour.
   - `src/core/` (typed, no DOM):
     - `types.ts`, `time.ts`, `util.ts`, `content.ts`, `migrate.ts`
     - `state.ts`: all shared state in one `S` object
     - `plan.ts`: today's items, card lengths and `project()` finish times
     - `store.ts`: every save and load goes through one backend interface. Browser localStorage now; the Windows app plugs in files later. It also mirrors to the Claude db.
   - `src/fx/`: `text.ts` (scramble, split-flap, count-up), `sound.ts`, `dots.js` (the dot field behind the header).
   - `src/ui/`, one file per area:
     - `head`, `now`, `tree` (rows, drag, progress bar), `render`, `plist` (list panel), `caps` (wake and bedtime nodes)
     - `actions` (done, reps, undo, timer), `sheet` (edit, break, skip), `add`, `settings`, `coffee`, `notes`, `theme`
   - `src/app.js` is only start-up: load, wire up buttons and timers, first render.
   - The `ui/` files are still plain JavaScript. They get types one at a time when they are next changed.
   - How it's checked: a fingerprint of every element's computed style, before and after, at 390px and 1280px in light and dark (must match exactly), plus a click-through of the main features and the production build.
3. **Done: the doneby file format** (replaces "JSON packs"). Code: `core/format.ts` (types, validator, loose parsing of AI replies), `core/modules.ts` (built-in + user modules, fields, values), `core/exchange.ts` (plan ↔ today, log, export files), `core/prompt.ts` (the planning prompt), `ui/io.js` (import sheet, drop/paste, downloads). `npm run check:examples` validates `examples/`. The original plan:
   - `schema/doneby.schema.json`, versioned `"doneby": 1`, with parts `modules` / `plan` / `log`.
   - Built-in cards become the default module pack; same three layers (default → optional → user).
   - Import, export, `docs/FOR-AGENTS.md` and `examples/*.doneby.json`.
   - Existing fields and card keys stay; items gain `values` for module fields.
4. **Done:** PWA (manifest, icons, service worker).
5. **Done: square pixels:** every dot pattern uses one square-dot token, and nodes, toggles and swatches are square.
6. **Done: feature folders.** `src/ui/*.js` became `src/features/<area>/*.ts` (strict TypeScript, Prettier). Each area's CSS sits next to its code, in two cascade layers: `base` (the old styles) and `look` (the old `10-blocky.css` overrides). Because `look` always wins, all 37 `!important` flags were dropped. Computed styles are identical in 7 page states at 390 and 1280, in light and dark.
7. **Done:** module editor and rarity theme (`features/modules`); stats dashboard (`features/stats`, numbers in `core/stats.ts`, built from the log, no chart library).
8. **Next:** play mode, break nodes, and the single-file artifact build.
9. **Port last:** `src-tauri/` (Rust, Tauri) adds a file storage adapter (`Documents\doneby\`), an inbox folder watch, notifications and a tray icon. Vite stays the frontend. Then Tauri mobile, then accounts/sync.
