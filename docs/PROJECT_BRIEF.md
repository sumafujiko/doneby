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
- **Edit, Play, List and Stats** are four screens side by side (swipe, tabs, Q/E or a controller's L1/R1); Play is home and shows today only. Start now on the wake node enters play. Edit mode edits the day in view, today included; `+ plan without a date` opens a separate plan that never touches a day until you apply it. One line under the header (`#editBanner`) says the mode and the day; `+ add` sits in the sticky header in every state that can change; `‹ ›` beside the date (or one deliberate pull at the top or bottom edge) change the day. **Edit mode acts on a 24-hour clock** (`core/timeline.ts`, additive `Day.planStart`): the Wake node lets you set any 24h plan start time (defaulting to `now`), the live pixel-art **current-time root (`#nowRoot`)** sits chronologically on the tree with a `+ Add earlier` button to prepend activities before `now` (shown with subtle dashed past styling), and you can scroll above `now` to plan a full hypothetical day. **Play mode** locks the plan and always runs forward from real time (`Date.now()`), expanding the NOW card into a focal play stage with big Doto `SET x/y` rep readouts, a live rest countdown (`core/play.ts`, persisted in `dp-rest`) for both rep rests and card breaks (with `▶ Start set 2`, `+1 min` and, on the full card, `End rest, start later`; it never starts by itself), a quick `edit plan` button, `+ Add next` to insert a spontaneous activity right after the current NOW card, `#nowRoot` marking real time right above the active leaf (with completed pixel-dithered leaves and wake-up scrollable above), and **3D physical green swipe-to-complete** (`features/now/swipeDone.ts`, shared with the example tree on the landing page) on open Play-mode tree leaves (sweeping an emerald-green confirmation gradient + 3D lean around the spine, then physically page-turning the card over the spine onto its completed side with pixel sparks). **Auto-Side organization** (`Settings.autoSide`: *Alternating*, *Done → Left*, *Done → Right* in `◈ theme` and Settings) lets completed cards automatically organize on one side of the trunk and open cards on the other. Switching to play before the day has started opens the wake-up sheet. Stored per day as `Day.mode`; an older started day counts as play.
- **Sizes:** small is one task with no reps; big can be split into reps; medium is unchanged (reps allowed). Side: a flick from the part of a leaf next to the spine turns it over the spine to the other side by itself; time order: drag from the rest of the leaf (grip on the outer edge). Normal cursor throughout. Sizes differ in width and height (small 56%, medium 74%, big 91% of a side; one table in `core/size.ts`, tested against the CSS). Resize a leaf in edit mode from either outer corner, top or bottom (or arrow keys): anchored at the spine, it can be fine-tuned ±10% within its size (saved as `dim`); pulling further pops it into the next size and flashes the size's name; it wobbles while held. Up/down drags show a pixel stream and dust; sideways swipes white pixel streaks of air; reps fold into the leaf while it moves; spine nodes, the drop slot and the tether are pixel shapes too. Each leaf sits a little above its node; a pixel branch climbs from the node to it (a curve on wide screens, a hook on phones; `core/branch.ts`), drawn inside the leaf so it moves with it. Reps attach straight onto their leaf. At the leaf's outer bottom corner (under its reps): a small dashed `+ −` for reps (big leaves, or any leaf with reps), always in the same place, `−` dimmed when it can't be used; the box tucks under the leaf, its hover glow sits above. Rests are tiny chain links, the same between rows as within one. The icon and title open a leaf's settings (the time only shows times). Optional per-leaf look: rarity colours by size (grey, blue, purple). A card with reps can't become small, and a big card with reps can't shrink at all, until its reps are removed: the leaf resists there and says why. − can remove the last rep (nothing ticked, not Reading), so a card is never stuck big. At most 20 reps. Corners show the size: big red, medium short and quiet, small none. Rules in `core/reps.ts` (`resizeBlock`, `resize`, `MAX_REPS`).
- **Edit mode extras:** a small `+` floating under each leaf (and always under the last), or **WHAT'S YOUR FIRST TASK?** on an empty day, grows a small provisional leaf with a pixel `+` (`spine/create.ts`). Pressing it pops a speech bubble: **General** (built-ins by category, `CATS` in `core/content.ts`, display only) and **Personal** (your modules, your cards). Choosing one makes it a normal leaf at the module's own size (it boops out of the spine); Esc or a click outside closes the bubble, then the leaf; ✕ removes it; nothing is saved before a choice. **more…** opens the full Add sheet (size, details, your own name, paste a plan). A new or reset day starts empty (no Breakfast); play mode needs at least one activity. `↺ reset today` (plan header, top right) asks first; coffee, notes, past days, the log, modules and saved plans stay.
- **Add:** two clear tabs — **General** (built-ins) and **Create your own** (full module editor, your modules & cards, and quick one-off entry). Pick the size first (small / medium / big), then an activity; the size applies to it (small drops reps; Reading needs medium or big). Each tile has a details chevron in its top-right corner: length, reps, rest, break before, then *Add*. Any leaf's Edit sheet also has **Edit module** to customize its links, tracked details, and defaults directly.
- **Visual system, architecture & wake/finish:** **Structural Architecture** (`Settings.treeStyle`: **Default** straight constellation spine, **Organic** living curved tree, **Mechanical** industrial pipes) is separated cleanly from **Color Skins** (`Settings.treeTheme`). **Default** is the base sleek Destiny/Nothing skill-tree look (straight vertical rail, uniform non-random geometric branches, minimal constellation anchor); **Organic** curves gently with a 2px-grid S-curve, seeded natural branches, and tall, deeply curved spreading pixel roots (`144×46`); **Mechanical** steps with riveted 90° pipe jogs, flange collars, 90° flanged elbow pipes, hex-bolt valves, and an industrial manifold drain base. The spine (`#spineTrack`, `spineSVG()` in `core/branch.ts`) carries an embedded **pixelated glowing energy flow** directly along the geometry down to a pulsing diamond-spark tip. Both Wake and Finish sky dissolves use a soft 4-sided fade mask with generous padding so no cards overlap and no hard cut-off edge shows; the finish base art (`finishBaseSVG()`) sits cleanly *over* the dusk fade, with the bedtime node further down the spine. Every check mark is a square-pixel SVG (`fx/icons.ts`).
- **Interactive break & branch snipping:** breaks between cards (`core/breaks.ts`, `spine/breaks.css`) support recovery types (*Break*, *Stretch*, *Water*, *Fresh air*, *Eyes off*, stored as `Item.gbt`) with pixel icons, carry their recovery prompt into Play mode's break countdown, and have a pixel scissors snip button in Edit mode (`.bsnip`) that plays a stepped snip-and-spark animation to remove the break (leaving a quiet `+ break` seam to restore it anytime). Open leaves in Edit mode also show a quiet pixel scissors button on their branch (`.lsnip`) to snip a leaf cleanly off the tree with a safe 5-second **Undo** toast (`#snipToast`).
- **First-time onboarding:** the first page has a swipeable example; then one question, *Plan it myself* or *Plan with AI* (`features/onboarding/`, `Settings.onboarded`), and one short hint about the done-by time.
- **Coffee module:** Coffee is a built-in module with `cups`, `where`, and `spend` tracking details (`core/coffee.ts`). Legacy `Day.coffee` data stays readable on disk and in CSV/Markdown exports; the old standalone coffee counter widget is hidden by default unless enabled in Settings (*Legacy coffee counter*) or today has legacy cups.
- **Saved plans & tree groups:** **Plans** open from the empty day, Add and Settings opening `features/plans/` with two tabs: **Saved plans** (`Settings.plans[]`: save today as a named template, load/replace or append) and **Tree groups** (`Settings.groups[]` + built-in starter groups like *Morning routine*, *Focus block*, *Evening wind-down*: drop a bundle of leaves into today in one tap, or bundle selected leaves from today into your own group; grouped leaves show a quiet pixel tag `Item.group`).
- **Themes & rarity:** **Theme** opens from Settings opening a live mini-tree Theme Editor (`features/themes/`) split into **Architecture** (**Default**, **Organic**, **Mechanical**) and **Color Skins** (**Terminal**, **Oak**, **Sakura**, **Glitch**, **Cedar**, **Signal**, **Nightfall** — applicable to any architecture), plus accent colours, light/dark mode, card sides, and global rarity toggle. Original rarity tiers (`core/themes.ts`) default by leaf size (**Routine**, **Steady**, **Keystone**) and can be overridden per module (including **Anchor**).
- **Languages (i18n):** English, Japanese and German. The first visit starts in the browser's language; it can be changed in Settings (`Settings.lang`). Texts are written in English in the code as `tx('…')`, with their translations in `core/texts.ts` (a test checks none is missing); older keyed labels are in `core/i18n.ts`, built-in names in `features/settings/builtins.ts`.
- **Settings** has four tabs. **Gestures:** a sideways swipe finishes a task in play mode, on the tree and on the NOW card; a sideways swipe elsewhere changes the screen; the phone's back gesture closes what is open (`features/backGesture.ts`, where the browser supports it).
- **Local Windows launcher:** `start-doneby.bat` in the repo root adds `C:\Program Files\nodejs` to `PATH` if needed and starts `npm.cmd run dev -- --open`.
- **Completion is a play action.** Cards and reps are ticked from the NOW card, not from the plan or the list; those only show a tick to *undo* the latest finished card. Settings → developer → *Tick from the plan (testing)* brings the old ticks back for testing.
- **Reps and rests.** A card with reps rests between its reps, never after the last: 3 × 25 min with 5 min rest = 85 min, and the finish time counts it. Stationary `+ −` rep buttons sit tucked on the leaf's top-outer edge (`controls.css`) so rapid clicking never shifts them under your cursor as rep rows grow/shrink below; sets and the 10+ rep progress bar share the leaf's theme/rarity styling and compact uniform height (`34–36px`). Each rest is a tiny pixel chain link joining two reps (hover says how long); the card's length shows the total, e.g. `3×25m (+ rests · 10m)`. 10+ reps, and the NOW card, show one bar with a segment per rep (hover: which rep, how far). The default rest is in Settings; a card can set its own in its edit sheet. Breaks between cards (the spine's `5 min` chips) are separate.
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

- All saves and loads go through `core/store.ts`, a key/value backend interface. In the browser it uses `localStorage`.
- Keys never change: `dp-YYYY-MM-DD` (one day), `dp-settings`, `dp-timer` (plus additive `dp-rest` for an active play-mode rest countdown, and `dp-pomo` for the Pomodoro timer).
- **Day:** `items[]`, `coffee[]`, `gap` (default break), `startedAt`, `planStart` (optional 24h Edit-mode start), `plannedEnd`, `wokeAt`, `bed`, plus `wrap` and `brief` notes.
- **Item** (one card):
  - `id`, `k` (library key, or `c` for custom), `t` (title), `m` (minutes, per rep), `w` (size `minor`/`mid`/`major`), `side` (`L`/`R`)
  - reps: `reps`, `repsDone`, `repLog[]`
  - progress: `status` (`todo`/`done`/`dropped`), `doneAt`, `startAt`
  - skips: `shrunk`/`orig`, `pushed`, `reason`
  - other: `gb` (break before the card), `rest` (minutes between its reps, overrides the default), `values{}` (module fields such as a book title), `type` (`tick`/`timer`/`sets`/`counter`, see `core/taskType.ts`), `goal`/`unit`/`count` (counters)
- **Settings:** appearance, widgets, `lib[]` (your cards), `day[]` (default day), `mods[]` (your modules), `rest` (default rest between reps, 5 if unset), `nowOpen` (full NOW card), `dev` (developer ticks), `lang` (`en`/`ja`/`de`), `autoSide` (`alt`/`done-left`/`done-right`).
- **The doneby file format** (`"doneby": 2`, see `SCHEMA.md`) holds a plan or day, activities, or a whole backup. It is the only format used to move data in or out of the app. Version 1 files still import.

## Main features and where they live

| Feature | Location |
|---|---|
| Top bar, finish-time clock | `features/head` |
| Spine: rows, drag, reps, progress bar | `features/spine` (`tree.ts`, `actions.ts`, `swipe.ts` flip, `resize.ts`, `branch.ts`, `create.ts` new leaf + bubble, `caps.ts` + `sprites.ts` wake/finish nodes, `tree-look.css` pixel trunk/leaves, `morph.ts` in-place row updates) |
| NOW card, timer & play rest countdown | `features/now`, `core/play.ts` |
| Pomodoro timer | `features/pomodoro`, `core/pomodoro.ts` |
| List screen (tick, hold to reorder, a sheet per task) | `features/list` |
| Screens, controller | `features/screens`, `features/pad` |
| Notification | `features/now/notify.ts`, `public/sw.js` |
| Colours and backgrounds | `features/themes/backdrop.ts` |
| Add / edit / skip / break sheets | `features/sheets` |
| Break & recovery nodes | `core/breaks.ts`, `features/spine/breaks.css` |
| First-time onboarding | `features/onboarding` |
| Saved plans & tree groups | `features/plans`, `core/plans.ts` |
| Settings, themes & languages | `features/settings`, `features/themes`, `core/themes.ts`, `core/i18n.ts` |
| Module editor | `features/modules`, `core/modules.ts` |
| Stats, calendar & history | `features/stats`, `core/stats.ts`, `core/history.ts` |
| Import, export, AI planning prompt | `features/io`, `core/format.ts` (checks), `core/repair.ts` (finds and mends JSON), `core/apply.ts` (plan ↔ day), `core/exchange.ts`, `core/backup.ts`, `core/prompt.ts`, `core/changeCard.ts` and `core/applyChange.ts` (a small change), `core/card.ts` (plan cards) |
| Real time, kinds of time, learning | `core/events.ts`, `core/record.ts`, `core/kind.ts`, `core/learn.ts`, `features/now/overrun.ts` |
| Coffee module & legacy log | `core/coffee.ts`, `features/coffee` |
| Rep rules, rest maths, rep rows | `core/reps.ts` |
| Leaf sizes, branch shapes | `core/size.ts`, `core/branch.ts` |
| Finish-time & 24h timeline maths | `core/plan.ts`, `core/timeline.ts` |
| Old-data repair | `core/migrate.ts` |

## Glossary

- **Spine / trunk:** the vertical timeline. It is planned to become a pixel-art tree trunk.
- **Leaf / card:** one activity on the spine.
- **Module:** a template a leaf is made from: length, reps, size, fields, links. Modules are built-in or the user's own.
- **Reps (sets):** a card split into repeats, e.g. Reading 3×25 min.
- **Wake node / finish node / awake/by:** the fixed nodes for start, projected end and bedtime.
- **Break:** the gap between cards.
- **Rest:** the gap between two reps of one card (drawn as a dotted join between rep blocks).
- **Edit mode / play mode:** arranging the plan / living the day (with gym-style `SET x/y`, live rest countdowns for rep rests and card breaks, `edit plan`, and spontaneous `+ Add next`).
- **Rarity:** size shown as 1–3 square pips, with accent brackets on big cards. A fuller original tier system is planned.
- **Tree group:** a named reusable bundle of activities (`core/plans.ts`, e.g. *Morning routine*) dropped onto the spine in one tap, tagging each leaf with `Item.group`.

## Known issues / tech debt

- Not verified on a real phone or with touch drag.
- 192 automated tests: rep rules, rest maths, leaf sizes, uniform default + seeded organic + 90° mechanical branch geometry, straight/curved/piped spine & 144×46 finish-base pixel geometry, Coffee module / legacy `Day.coffee` sync, 3 structural architectures + 7 color skins / rarity tiers, Play-mode rest & spontaneous insertion rules, saved plans / tree groups, break/recovery snip rules, calendar/streaks/universal detail totals, i18n key parity (en/ja/de), 24h Edit timeline / Auto-Side rules, pinned-leaf overlap, start-time suggestions, retrospective fixes, per-leaf rarity, drop-to-group and the continuous day range; drag and rendering are checked in a browser.
- Plan data and live state share one `Item` type. They will need splitting for play mode.
- No cross-device sync on the web. The 7-day wake average only reads this browser's saved days.
- No licence yet.
- Open questions: categories for your own modules. Next roadmap phases (Phases 8–10): `docs/NEXT.md`.
- Dev server: a newly created CSS file `@import`ed in `styles/index.css` may need a dev server restart before it loads.

## Conventions

- Storage keys, field names and card keys never change; new data is additive.
- Small, incremental patches; short, plain-English commit messages.
- CSS uses two cascade layers, `base` and `look`. No `!important`. Dots are square pixels, never circles; no rounded corners.
- Rows use keyed reconciliation (`renderList` + `rowCache`), never full innerHTML rebuilds.
- A sheet action that changes the day sets `pendingRender=true` before closing.
- The app has its own motion setting and ignores the OS reduced-motion setting on purpose.
- No personal data in the repo. Art is original; third-party assets go in `docs/ASSETS.md`.
- Test at 390px and 1280px, in light and dark. Run `npm run format` before committing.
