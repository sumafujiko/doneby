# doneby — Real-User QA Report (`daily-driver`)

## Overview

- **Branch**: `daily-driver`, based on `origin/round2-refinement` (`4a29fb1`).
- **How it was tested**: Four separate user-style QA passes ran in headless Chrome across isolated git worktrees, inspecting screenshots in **both light and dark themes**:
  1. **First-time user — desktop (`1280×800`)**
  2. **First-time user — phone (`390×844`, touch emulation)**
  3. **Overwhelmed morning — desktop (`1280×800`)** (late start `11:15`, 10–12 tasks, reps, breaks, tight & past-midnight bedtimes)
  4. **Overwhelmed morning — phone (`390×844`, touch emulation)**
- **Safety rules observed**: Only generic activities were used (no personal data, no local PC paths). Every fix was committed one at a time on its own branch, verified, then cherry-picked onto `daily-driver`.
- **Checks run on `daily-driver`**:
  - `tsc --noEmit` (typecheck): passed
  - `node --test tests/`: 233 / 233 passed (including 13 / 13 in `tests/multiday.test.ts`)
  - `scripts/check-examples.mjs`: passed
  - `vite build`: passed
  - Final headless Chrome checks at `1280×800` and `390×844` (dark & light): no horizontal overflow, no stray rounded corners, no runtime console errors (ignoring expected offline Google Fonts requests).

---

## Fixed on `daily-driver` (19 commits)

### First-time user, onboarding & landing
- **`27e5949`** — Fix the 24h wake/bed clock ticks (`.clk-tk.h` collided with the global `.h` drag-handle rule, scrambling the ring) and wrap city + sunrise/sunset times cleanly inside the clock. *(First-time desktop & phone)*
- **`ef1b886`** — Widen the landing demo card so `"Morning setup"` never truncates, show its duration (`20m`), and use a square legend dot (`■`) instead of a circle. *(First-time desktop)*
- **`4b76ae5`** — Put the onboarding farewell banner (`ONBOARDING SKIPPED`) underneath open modal sheets (`z-index: 8`). *(First-time desktop)*
- **`2dbd1a2`** — Remove the nested scrollbar inside the starter loadout sheet and allow tile labels like `"Cooking & shopping"` to wrap instead of cutting off. *(First-time desktop)*
- **`2e67823`** — Left-align chip rows inside anchored popovers (Settings, Add) so they line up under their headings. *(First-time desktop)*
- **`792e937`** — Align the quest coach dock (`#quest`) to the `16px` phone gutters and hide/disable `#quest` and the spotlight scrim while a sheet or popover is open so controls stay reachable. *(First-time phone)*
- **`22e419e`** — Raise mobile tap targets to `30px` for the popover close button, quest/onboarding skip buttons, and `+ add earlier`. *(First-time phone)*
- **`1d562cc`** — Move the bedtime sleeping `z z Z` pixels above the diamond on phones so they stop covering the word `bedtime`. *(First-time phone)*

### Dense day, timeline, list & sheets
- **`970b99f`** — Hide the phantom break chip above the first spine row and above the first remaining task after `now` in Play mode. *(Overwhelmed desktop)*
- **`0b7c464`** — Show `XXm before bed` or `on time` instead of `"00m free"` when the gap before bedtime is under 10 minutes (with unit tests in `tests/multiday.test.ts`). *(Overwhelmed desktop)*
- **`3296d5b`** — Layer break chips above clock ticks and previous card branches while keeping the `now` marker above breaks. *(Overwhelmed desktop)*
- **`67fd2fc`** — Center spine clock tick labels inside the `48px` gutter on desktop so they stop overlapping right-side cards and break scissors. *(Overwhelmed desktop)*
- **`0428e36`** — Add a solid background mask behind the wake-up cap labels (`wake up`, `plan start`, `woke`) so the red spine line doesn't cut through the text. *(First-time & overwhelmed desktop)*
- **`e726d5e`** — Move the Day-scale insert `+` button off the break pill so break durations stay visible. *(Overwhelmed phone)*
- **`3a2a05c`** — Hide the redundant `until bed` label when the gap before bedtime is tight (`< 56px`), fixing a text collision with `bedtime`. *(Overwhelmed phone)*
- **`5203f37`** — Show the actual activity title in the stop-early sheet (e.g. `"Stop Deep work here?"`) instead of hardcoding `"reading"`. *(Overwhelmed phone)*
- **`ac8fab1`** — Stack mobile list rows onto two lines at `<= 520px` so task names don't truncate to two letters (`Br...`, `Em...`), and raise row action buttons to `28×28`. *(Overwhelmed phone)*
- **`0c3843f`** — Hide rarity tags on short (`40–55px`) Day-scale leaves so tags like `STEADY` aren't sliced in half. *(Overwhelmed phone)*
- **`e91fc17`** — Add spacing above the `rest between reps` label in the leaf edit sheet so it doesn't collide with the `0–6` chip row. *(Overwhelmed phone)*

*(Two duplicate fixes from the phone/desktop branches were deduplicated during integration: kept `27e5949` over `aa73623` for the clock ticks, and kept `0428e36` over `9f7be97` for the wake-up label mask.)*

---

## Remaining Bugs (Not Fixed)

### Layout & timeline collisions
- **`finish` / `now` / `+ add` overlaps**:
  - In `24h` zoom, the red `finish` label can overlap the final card (`Dinner`) and exact-timestamp ticks (`24:00`, `19:48`, `23:28`) sit directly behind the `finish` / `bedtime` diamonds. *(Desktop & phone)*
  - On `390px` phone, the `18:00` major tick label can overlap a card edge and the checkered `finish` diamond in `activity`/`24h` scales.
  - After completing a task or switching to Day scale, `+ add` can overlap the `finish` label, and the yellow `now` pill can overlap a `|| 5 min` break pill.
  - The bedtime root stem pokes slightly into the top border of `+ Add something`.
  - In past-midnight Day scale, `+ Add something` sits tightly below `bedtime 00:30 1h 50m free`.
- **Duplicate `23:00` timestamp** on the bedtime row when a bedtime is set (red tick + bedtime label). *(Phone)*
- **Draft cards squished in `24h` mode on phone**: untitled draft slots truncate `+ new leaf` to `+ ne...`. *(Phone)*
- **Stats & history modal (`#date`)**: opens slightly scrolled past the calendar weekday header row (`mon tue wed...`) on desktop.

### Math, data & interaction issues
- **Hero `time left` vs plan-bar total mismatch with rep rests**: on Play mode, the hero bar excludes rep rests (e.g. `2h 10m left`) while the plan bar includes them (`4 · 2h 20m`). Left untouched pending owner confirmation on which total should match.
- **`(+ rests · 20m)` sublabel on partially done rep cards** shows total rests rather than remaining rests (e.g. `Reading` at `2/11` done).
- **1-minute truncation difference**: when seconds push a duration just under a whole minute, e.g. `17:53` → `23:30` can display `5h 36m until bed` instead of `5h 37m`.
- **Defensive `NaN:NaN` guard in `head.ts`**: if a saved/imported day has `startedAt` set without `plannedEnd`, `#finSub` renders `plan NaN:NaN`. (Normal app flows always set `plannedEnd` when starting.)
- **Hardcoded `"With a full glass of water."` description** on `Breakfast` (`DEF.brk`) overrides custom item description text.
- **Edit sheet `Escape` / click edge cases**: pressing `Escape` did not close `#sheet` in some phone flows (works in `#plist`). Synthetic DOM clicks on `DIV.it` didn't open the edit sheet on phone — needs a real touch check.
- **Small tap targets left in scaled Edit views**: micro-controls on compact/scaled leaves (resize handles, drag grips, delete `✕`, rep `+`/`−`, scissors, `24h` rows) remain under `28px` to avoid crowding slim cards. `+ Add next` popover `✕` is `26×26`.
- **`#capB` outer container has `height: 0`** in scaled mode (tapping the `#capB > b` label works fine, though edge taps miss the outer wrapper).
- **List keyboard reorder discoverability**: pressing `ArrowDown` on the first focused list item didn't reorder on desktop (it requires the grip handle focus).

### Inherited from `round2-refinement` (`SWARM_HANDOFF.md`)
- **Incomplete CSS split**: `spine/interact.css`, `spine/scale.css`, `spine/reps.css`, and `sheets/starter.css` are still unused copies of rules living inside `spine/spine.css`. Left untouched as out of scope for this QA pass.
- **5 pre-existing Prettier warnings** on untouched files from `5f68c09`: `src/features/list/editor.ts`, `src/features/settings/settings.ts`, `src/features/spine/edges.ts`, `src/features/spine/scale.css`, `src/features/themes/themes.ts`.
- **Multi-day `.daySeam` fog cutout**: no `.daySeam` elements rendered on Today with a single saved previous day, so the `fog.ts` change noted in `SWARM_HANDOFF.md` still needs verification during multi-day scroll.

---

## Confusing Steps & UX Friction

### First-time user
- **Landing demo button says `■ play`**: the solid square looks like a "stop" icon next to the word "play".
- **Onboarding steps 4 & 5 share the kicker `04 · WAKE & BED`**: clicking `Next →` from the clock to wake-up tracking keeps pip 4 active, making it look like nothing advanced.
- **`ONBOARDING SKIPPED` banner stays open** until the user manually clicks `Got it`.
- **Empty day hero shows bare `"if you start now"`** with no finish-time placeholder (`--:--`).
- **Two different creation flows**: `#emptyAdd` opens the Starter wizard, while `#addBtn` opens the `// add to today` popover.
- **`// add to today` popover overlaps the hero `NOW` bar** on desktop when anchored above `#addBtn`, and the quick one-off duration input (`30`) has no visible `min` unit label.
- **Starter Step 2 on phone truncates `"Cooking & s..."`** in the 3-column grid (fixed on desktop in `2dbd1a2`; worth verifying/wrapping on narrow phone columns too).
- **Quest Step 3 dock overlaps the lower half of the spotlighted `+` box** on `844px` phone screens.
- **No obvious Undo immediately visible** after tapping `Done` in Play mode (the completed card scrolls above the fold into history).

### Overwhelmed morning
- **Sticky header height on `390px` phone**: `.top` (`61px`) + wrapped 3-row `.planSec .sh` (`124px`) take `185px` (~22% of the screen height) while scrolling a dense plan.
- **Three duration numbers disagree at a glance**: `planN` counts task minutes + rep rests (no breaks), `barB` excludes rests and breaks, and the clock span includes everything.
- **Duplicate wake-up text on `#capS`**: shows both `plan start 11:15` and `woke 11:15` when they match.
- **Hero subtext `"tap wake up in your plan to start the day"`** stays visible in Edit mode even after `wokeAt` is set (until `startedAt` is stamped).
- **`#capS` sits above `00:00` in `24h` zoom** even when `plan start` is `11:15`.
- **Switching to Play mode late in the day jumps `done/by` past bedtime/midnight** accurately, with no gentle warning.
- **Reloading in Edit mode auto-scrolls to `now`**, skipping past the top `done by` hero.
- **Play mode compact NOW card hides `skip` inside `▾`** (and expanded Play mode omits `#nowT` collapse) — intentionally left alone because Play Mode UX polish is deferred in `AGENTS.md`.

---

## Visual Inconsistencies

- **Inactive `activity` zoom button** in dark empty Edit mode looks very dim compared to `day` / `24h`.
- **Light-mode contrast notes**:
  - Locked Collection cards (`LV 2+`) have soft grey descriptions on light backgrounds.
  - Play mode `NOW · READY` subtitle sits over a bright pink gradient stripe in light mode.
  - The sweeping red CRT scan band briefly reduces contrast over `BREAK` / `SET x/y` / `REST` text in light mode.
- **Settings `card sides`** wraps awkwardly to 2 rows on desktop (`Done → Right` alone on row 2).
- **Onboarding Step 2** `Morning routine` chip wraps to 2 lines (8 chips leave an empty grid slot).
- **Rep chips (`0–6`)** in expanded add-tile details render tall and narrow (`min-height: 40px` without `min-width`).
- **`+20 XP` pop animation** briefly overlaps the bottom of the `Start timer` button on phone.
- **`#miniT` unfold transition** briefly clips `done/by` digits during its `0.55s` `max-width` animation.
- **Header XP HUD on phone** hides `0/100` (clean, though empty before first XP).
- **Emoji icons vs pixel sprites**: activity cards mix system emojis with custom pixel sprites.
- **`github ↗` footer link** is `17px` tall (inline text link).

---

## What Could Not Be Tested

- **Real phone hardware (iOS Safari / Android Chrome)**: virtual keyboards, notch / home-indicator safe areas, and scroll bounce.
- **Real touch gestures**: drag-to-reorder, leaf edge resize, swiping sun/moon clock handles, swipe-to-complete on NOW card, and vertical day-swipe inertia.
- **Audio chimes & OS notifications** when timers/rests hit `00:00`.
- **Export Day JSON download dialog** inside sandboxed headless Chrome.
- **Live Google Fonts (`Doto`, `Space Grotesk`, `Space Mono`)**: blocked offline in the sandbox, so fallback fonts rendered.
- **Low-end device performance** during zoom/morph/scan animations and real past-midnight rollover sessions.
- **Multi-day `.daySeam` fog rendering** (requires triggering multi-day scroll/seam state).

---

## Suggested Next Steps

### You can check or decide yourself
1. **Test on a real phone**: open `daily-driver`, tap through a few leaves, try dragging/swiping, and confirm whether the 30px buttons and 2-line list rows feel comfortable.
2. **Decide two small copy/math questions**:
   - Should the Play-mode hero `"time left"` include rep rests so it matches the plan bar?
   - On partially completed rep cards, should `(+ rests · Xm)` show **remaining** rests or **total** rests?
3. **Check `■ play` wording/glyph** on the landing demo and the `"04 · WAKE & BED"` repeated kicker.

### Good next agent tasks
1. **Finish the CSS split & formatting cleanup** from `SWARM_HANDOFF.md` (either wire in or delete the 4 unused CSS copies, and run `npm run format` on the 5 untouched files).
2. **Clean up tick/cap collisions** in `core/ticks.ts` / `spine/scale.ts` so exact-timestamp ticks don't sit behind the `finish`/`bedtime` diamonds, and `#date` stats modal opens at the top.
3. **Trim mobile sticky header height** on `390px` so less than 185px is used while scrolling a dense plan.
4. **Add the Japanese/German translation pass** noted in `SWARM_HANDOFF.md` once the English wording settles.
