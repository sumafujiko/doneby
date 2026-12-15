# Swarm handoff (2026-12-15)

The Anti-gravity swarm (`timeline-scale`, `day-nav`, `cards-fog`, `header-hud`, `play-landing`, `core-data`,
`verifier`, `core-debt`) stopped partway through when it hit its quota. **It never created its own worktrees or branches.**
All of its work landed uncommitted in the main checkout. That work is saved, unsplit, as commit `5f68c09`
("WIP: swarm output") on `round2-refinement`, which sits on top of `80d7427` (Phase 1). None of it has been built,
type-checked, tested or pixel-diffed.

The groupings below are inferred from file contents, not from swarm logs.

## What changed, by worker area

### timeline-scale: `scale.ts` split (biggest change)
- `spine/scale.ts`: about 900 lines removed and moved into new modules:
  - `scaleState.ts`: PPM constants, segments, scale-level resolution (DOM-free, keeps the imports acyclic)
  - `edges.ts`: clock ticks, empty day edges (`#dayBefore/#dayAfter/#dayNight`), finish cut, free-time bands
  - `sky.ts`: real-hour sky wash, fog mask hookup, sun/moon orb at NOW
  - `wall.ts`: NOW scroll anchoring, header height, past folding, Play earlier-hours, day-nav hookup
  - `zoom.ts`: `#zoomSw/#freeSw`, Ctrl+wheel and pinch zoom, zoom animations
- `core/timeline.ts`, `core/clockMath.ts`, `core/time.ts`, `core/sun.ts` were adjusted to match.
- All the new TS modules are imported (wired in).

### day-nav / cards-fog: spine interaction cleanup
- New `spine/dom.ts`: shared helpers (`isWide`, `rowEl`, pointer-drag cleanup, click suppression), used by
  `actions.ts`, `bind.ts` and `create.ts`.
- Refactors in `drag.ts`, `bind.ts`, `row.ts`, `rowfx.ts`, `resize.ts`, `swipe.ts`, `create.ts`, `actions.ts`,
  `caps.ts`, `dayNav.ts`, `prog.ts` and `tree.ts`.
- `fog.ts`: no longer adds `.daySeam .daySeamBtn` to the fog rects.

### header-hud / play-landing: NOW and Play
- New `now/dial.ts`: the 60-tick scrubbable NOW dial, extracted from `now.ts` and used by `now.ts`, `list.ts` and `editor.ts`.
- Changes in `now.css`, `play.css`, `swipeDone.ts`, `xp/xp.ts`, `themes/themes.ts`, the `onboarding/*` files and `styles/tokens.css` (+33 lines).

### core-data / core-debt: storage seam
- New `core/backend.ts`: a single `Backend` interface over localStorage (`setBackend()` for a future Tauri file
  backend). Storage keys are unchanged. `store.ts` and `plan.ts` now go through it.
- New `core/claudeRuntime.ts`: types only, for the Claude artifact runtime (`claude.use`, synced db). Imported by `state.ts`.
- `settings/settings.ts` was reworked (132 lines changed). `plans.ts`, `sheets/add.ts` and `sheets/popover.ts` were touched.

### verifier
- Left nothing visible behind (no test files or reports). Assume none of the above has been verified.

## Partial edits: must fix before this branch works
1. **The CSS split is half-done.** These new files are copies of rules from `spine/spine.css` (still 4,048 lines and unchanged):
   - `spine/interact.css` (1,129 lines), `spine/scale.css` (875), `spine/reps.css` (316), `sheets/starter.css` (204)
   - **None of them is `@import`ed in `src/styles/index.css`.** To finish the split: add the imports, then delete
     the moved rules from `spine.css`. Make sure the cascade order and `@layer` stay the same.
2. The whole commit is unbuilt. Run the type check and the build, and fix import cycles between `scale.ts` and the new
   `scaleState/edges/sky/wall/zoom` modules and `plan.ts`/`store.ts`/`backend.ts`.
3. Check the fog change (`.daySeam` buttons no longer cut out of the fog) against the design.

## Remaining steps
1. Finish the CSS split (above), then build and type-check.
2. Run the tests and pixel-diffs that the `verifier` worker never got to. Compare against `80d7427`.
3. If you want per-worker history, split `5f68c09` into area commits now, before anything else lands on top.
4. **Second wave: English → Japanese/German translation pass.**
   - The dictionaries live in `src/core/i18n.ts` (`EN`, `JA` at line 84, `DE` at line 152; `Lang = 'en' | 'ja' | 'de'`).
     The language picker is `settings/lang.ts`.
   - Collect the user-facing English strings that this round added or moved (dial, zoom and free-time controls,
     day edges, starter sheet, settings rework, header HUD, Play empty/done states), add keys to `EN`, and fill in `JA` and `DE`.
   - `JA` and `DE` are typed `Record<MsgKey, string>`, so the type checker flags missing keys. Keep both complete.
5. Merge `round2-refinement` back into `main` once it's verified.
