# doneby — architecture and the Vite + TypeScript move

Agreed with the owner in Dec 2026. Each step leaves the app working exactly as before.

## Target structure

```
src/
  core/      the engine, no UI: day model, finish-time maths, storage, data migrations
  ui/        hero, NOW card, tree (keep renderList + rowCache keyed reconciliation), list view, sheets, settings
  fx/        animations: scramble, split-flap, flap-in, progress bar
  mods/      loads and validates packs, merges the layers
  styles/    the CSS, split by area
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
2. **In progress:** split the CSS, then move the JS into typed modules with identical behaviour.
   - Done: CSS in `src/styles/` (10 files, same cascade order). App script in `src/app.js`, loaded by `src/main.ts`. Typed `src/core/`: `types.ts`, `time.ts`, `util.ts`, `content.ts`, `migrate.ts`, `state.ts` (all shared state in one `S` object), `plan.ts` (today's items, card lengths, `project()` finish times; no DOM). `src/fx/`: `text.ts` (scan, split-flap, count-up), `sound.ts`.
   - Next: storage (`core/store.ts`: save, load, Claude db sync), then the UI pieces (`ui/`: head, NOW card, tree + drag, list view, sheets, settings, coffee, notes). `src/app.js` is what's left (about 650 lines).
   - How it's checked: a fingerprint of every element's computed style, before and after, at 390px and 1280px in light and dark (must match exactly), plus a click-through of the main features.
3. Move cards and themes into JSON packs with the three layers.
4. Single-file build for the artifact.
5. New features: mod editor, rarity plan theme, play mode.
