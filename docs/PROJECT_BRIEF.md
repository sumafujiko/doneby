# doneby — project brief

For a planning assistant that can't see the code. Facts from the repo, Dec 2026. Sections marked
**direction** are agreed plans, not built yet; everything else describes what exists.

## Product direction (agreed Dec 2026)

doneby is a **visual daily planner**. You enter what you want to do today, see when you will be
finished, and get an engaging way to follow through. The centre of the app is a **branching tree around
a chronological spine**. It should feel responsive, tactile and game-like, with a look influenced by
Destiny and Marathon (all art original).

The tree is a view of **structured, portable personal data**. Customisation, tracking, statistics and
AI interoperability are secondary: an ordinary user never needs them to plan a day.

**Architectural principles**

- One data model under both the tree and the list views.
- Clear relationships between activities, groups, plans, repetitions, rests and historical records.
- Stable identifiers and reusable data structures.
- History is kept independently of templates that change later.
- Designed for JSON import/export and for external AI tools.
- Incremental refactoring over rewrites; keep the current stack unless evidence says otherwise.

**Immediate priority:** a desktop experience that works reliably (drag, reps, rests, completion rules).
The roadmap below is future work, each item for its own focused session.

**Future requirements (direction, not built)**

- Saved, reusable plans, groups and activity collections.
- Independent historical daily snapshots.
- Configurable activity details, sizes and tags.
- Universal tracking, replacing the coffee-specific tracker.
- Lists as an alternative to repetitions.
- Optional external links on activity cards.
- JSON import/export with a documented, AI-compatible data schema (a first file format exists, see below).
- Internationalisation, starting with Japanese and German.
- Original pixel-art icons with stable identifiers.
- A broader pixel-art redesign, typography and a theme system.
- XP, progression and unlockable themes.
- Historical calendar, statistics and behaviour analysis.
- Flexible commitments: reduce, minimise or skip activities during play.
- Customisable breaks and recovery periods.
- First-time onboarding.
- A mobile tree that keeps left-right branching.
- Mobile wake-up integration and a native Windows app.

## What the app does

doneby (logo `done/by`) is a one-page daily planner built around one question: *what time will I be done if I do everything I want to do today?* The big number at the top is the projected finish time.

- The day is a vertical **spine** of cards (**leaves**), alternating left and right. On phones it becomes one column.
- A **NOW** card shows the current activity, a timer, and Done / Skip. While planning it is one compact line (title, timer, start/pause, Done); ▾ opens the full card (dial, details, Skip) and the choice is remembered. Skip offers a smaller version first, then *later* (moves it to the end) or *drop*.
- Only **edit mode** exists. **Play mode** (the live day, with a soft lock) is designed but not built.
- **Completion is a play action.** Cards and reps are ticked from the NOW card, not from the plan or the list; those only show a tick to *undo* the latest finished card. Settings → developer → *Tick from the plan (testing)* brings the old ticks back for testing.
- **Reps and rests.** A card with reps rests between its reps, never after the last: 3 × 25 min with 5 min rest = 85 min, and the finish time counts it. The default rest is in Settings; a card can set its own in its edit sheet. Breaks between cards (the spine's `5 min` chips) are separate.
- **Ticked reps are locked.** + and − (and the rep count in the edit sheet) never change a ticked rep: a done card shakes until you untick it, and − always leaves one rep to do, so planning never finishes or reopens a card.

## Tech stack

- Vite 8, strict TypeScript 7, Prettier. No runtime dependencies and no UI framework; the DOM is written by hand.
- Tests use Node's built-in `node --test` on `.ts` files, with no test library.
- Installable web app (PWA).
- The planned desktop and mobile port uses Tauri. It hasn't started.

## Folder structure

```
src/core/       no DOM: types, plan maths, storage, rep rules, modules, file format, stats
src/features/   one folder per page area, each with .ts + .css
src/fx/         animations (scramble, split-flap), sound, dot field
src/styles/     design tokens and base CSS
schema/         doneby.schema.json (the file format)
examples/       example .doneby.json plans
public/         manifest, icons, service worker, llms.txt
tests/          rep-rule tests
docs/           SPEC, ARCHITECTURE, TREE (current roadmap), FOR-AGENTS, ASSETS
```

## Data model and storage

- All saves and loads go through `core/store.ts`, a key/value backend interface. In the browser it uses `localStorage`; it also mirrors to a Claude artifact's synced db when it runs there.
- Keys never change: `dp-YYYY-MM-DD` (one day), `dp-settings`, `dp-timer`.
- **Day:** `items[]`, `coffee[]`, `gap` (default break), `startedAt`, `plannedEnd`, `wokeAt`, `bed`, plus `wrap` and `brief` notes.
- **Item** (one card):
  - `id`, `k` (library key, or `c` for custom), `t` (title), `m` (minutes, per rep), `w` (size `minor`/`mid`/`major`), `side` (`L`/`R`)
  - reps: `reps`, `repsDone`, `repLog[]`
  - progress: `status` (`todo`/`done`/`dropped`), `doneAt`, `startAt`
  - skips: `shrunk`/`orig`, `pushed`, `reason`
  - other: `gb` (break before the card), `rest` (minutes between its reps, overrides the default), `values{}` (module fields such as a book title)
- **Settings:** appearance, widgets, `lib[]` (your cards), `day[]` (default day), `mods[]` (your modules), `rest` (default rest between reps, 5 if unset), `nowOpen` (full NOW card), `dev` (developer ticks).
- **The doneby file format** (`"doneby": 1`) has three parts: `modules`, `plan` and `log`. It is the only format used to move data in or out of the app.

## Main features and where they live

| Feature | Location |
|---|---|
| Top bar, finish-time clock | `features/head` |
| Spine: rows, drag, reps, progress bar, leaf "+" menu | `features/spine` (`tree.ts`, `actions.ts`, `caps.ts` for the wake and bed nodes, `morph.ts` for in-place row updates) |
| NOW card and timer | `features/now` |
| List panel (tick, drag to reorder) | `features/list` |
| Add / edit / skip / break sheets | `features/sheets` |
| Settings, themes | `features/settings` |
| Module editor | `features/modules`, `core/modules.ts` |
| Stats dashboard | `features/stats`, `core/stats.ts` |
| Import, export, AI planning prompt | `features/io`, `core/exchange.ts`, `core/prompt.ts`, `core/format.ts` |
| Coffee counter | `features/coffee` |
| Rep rules, rest maths, rep rows | `core/reps.ts` |
| Finish-time maths | `core/plan.ts` |
| Old-data repair | `core/migrate.ts` |

## Glossary

- **Spine / trunk:** the vertical timeline. It is planned to become a pixel-art tree trunk.
- **Leaf / card:** one activity on the spine.
- **Module:** a template a leaf is made from: length, reps, size, fields, links. Modules are built-in or the user's own.
- **Reps (sets):** a card split into repeats, e.g. Reading 3×25 min.
- **Wake node / finish node / awake/by:** the fixed nodes for start, projected end and bedtime.
- **Break:** the gap between cards.
- **Rest:** the gap between two reps of one card (drawn as a dotted join between rep blocks).
- **Edit mode / play mode:** arranging the plan / living the day (play mode isn't built).
- **Rarity:** size shown as 1–3 square pips, with accent brackets on big cards. A fuller original tier system is planned.
- **Tree group:** proposed, not defined yet.

## Known issues / tech debt

- Not verified on a real phone or with touch drag.
- 26 automated tests, on rep rules and rest maths only; drag and rendering are checked by hand in a browser.
- Fixes for the owner's private artifact copy are ported by hand until the single-file build exists.
- Plan data and live state share one `Item` type. They will need splitting for play mode.
- No cross-device sync on the web. The 7-day wake average only reads this browser's saved days.
- No licence yet.
- Open questions: tree groups, coffee as a module, what decides rarity, and the leaf "+" default.

## Conventions

- Storage keys, field names and card keys never change; new data is additive.
- Small, incremental patches; short, plain-English commit messages.
- CSS uses two cascade layers, `base` and `look`. No `!important`. Dots are square pixels, never circles; no rounded corners.
- Rows use keyed reconciliation (`renderList` + `rowCache`), never full innerHTML rebuilds.
- A sheet action that changes the day sets `pendingRender=true` before closing.
- The app has its own motion setting and ignores the OS reduced-motion setting on purpose.
- No personal data in the repo. Art is original; third-party assets go in `docs/ASSETS.md`.
- Test at 390px and 1280px, in light and dark. Run `npm run format` before committing.
