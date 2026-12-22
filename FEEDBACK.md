# doneby — Feedback Tracker (`daily-driver`)

A plain-English tracker of everything **done** and **open** on `daily-driver` (based on `origin/round2-refinement`). No personal data, real names, or local PC paths are included here.

---

## Done

### Requested updates (tab title, alerts, Goodreads, restart clock)
- **`90b46b1`** — **Live browser tab title**: shows `"MM:SS · Task · doneby"` while a rep or rest timer runs, and restores `"doneby"` when paused, stopped, or finished (`src/core/alerts.ts`, `src/features/now/alerts.ts`).
- **`9c5e0b7`** — **Background-safe alerts with sound**: fires a browser notification + chime once each at 1 minute left, when a rep ends (`"Nice, take a break"`), and when a rest ends (`"Back to it"`). Requests notification permission on the first Play press, schedules exact wakeups via a Web Worker so background tabs fire on time, stays silent while paused, and re-arms on `±5` / `+1 min rest` / dial changes (additive `warned` flag, storage keys unchanged).
- **`86ed233`** — **Goodreads Reading link**: added `Goodreads` (`https://www.goodreads.com/`) beside `ッツ Reader` and `Lo-fi` in `KIT.read`, with a one-time migration (`ensureGoodreadsLink`, `Settings.goodreadsV`) so existing saved tasks and saved user Reading module overrides get it too.
- **`af0c2f1`** — **Restart clock button**: added `"Restart clock"` beside `"started HH:MM"` with a confirm sheet (`Restart clock?`). Stops any running timer/rest, returns today to not started while keeping tasks and completed reps, and lets the next Play stamp a new start time and update finish time, plan time, and timeline. Also includes the defensive `plannedEnd` `NaN` guard in `src/features/head/head.ts`.

### Owner decisions implemented
- **`880469d`** — **`(+ rests · Xm)` shows remaining rests**: `restMinutesLeft()` in `src/core/reps.ts` and `src/features/spine/row.ts` now count only undone rep rests (with unit tests in `tests/rest.test.ts`).
- **`12aba6c`** — **Play-mode `"time left"` includes rep rests**: `barB` (`Xh Ym left`) and progress bar math in `src/features/head/head.ts` now include remaining between-rep rests so the hero bar matches `planN` (`N · Xh Ym`).

### Round 2 phone-width QA fixes (`390×844`, dark & light)
- **`47c6577`** — Hid phantom break chip above the first visible row in Play mode (including after completed tasks).
- **`999c135`** — Improved rep bar label contrast (e.g. `2/11`) across dark, light, and rarity themes.
- **`75f74ff`** — Kept mobile day-edge ticks compact and omitted redundant bedtime/finish ticks.
- **`ea865f4`** — Targeted only cap diamond icons (`.cap > i`) so sleeping `z` marks stay letters.
- **`ca49ff9`** — Added spacing below scaled bedtime node so labels and roots clear `+ Add something`.
- **`0083e81`** — Kept draft cards readable with `+ new leaf` visible in `24h` scale on phones.
- **`41816ee`** — Compacted mobile `.planSec > .sh` header (`124px` → `82–102px`, targets `>= 28px`) and improved disabled `activity` zoom button contrast.
- **`1b15074`** — Hid cramped Day-scale break chips (`.tightBrk`) when gap `< 24px` so they don't overlap nearby cards or `#nowRoot`.
- **`6ff2f8c`** — Kept stats calendar weekday header clear below sticky bar (`#date`).
- **`9cb7982`** — Kept Add tile chevron compact (`28×28`) and widened `0–6` rep chips (`min-width: 34px`) on phone.
- **`ffd9980`** — Moved onboarding guide dock (`#quest`) above spotlight when target sits low on `390×844`.
- **`a088794`** — Kept locked Collection (`LV 2+`) and Architecture card descriptions readable in light and dark themes.
- **`0497917`** — Kept Settings `card sides` chips on one row on phone and desktop.
- **`bd8987c`** — Added spacing below list quick-add bar above footer.
- **`13f549f`** — Kept `"Restart clock?"` confirm buttons cleanly on one line on phone.

### Round 1 QA fixes (desktop & phone, light & dark)
- **`27e5949`** — Fixed 24h wake/bed clock tick collision (`.clk-tk.h` → `.hr`) and wrapped city + sunrise/sunset inside the ring.
- **`ef1b886`** — Widened landing demo `"Morning setup"` card, showed `20m` duration, replaced round legend dot with square `■`.
- **`4b76ae5`** — Put `"ONBOARDING SKIPPED"` farewell banner underneath open modal sheets.
- **`2dbd1a2`** — Removed nested scrollbar in starter loadout sheet and wrapped tile labels.
- **`2e67823`** — Left-aligned chip rows inside anchored popovers (Settings, Add).
- **`792e937`** — Aligned `#quest` dock to phone gutters and paused `#quest` / spotlight scrim while sheets or popovers are open.
- **`22e419e`** — Raised mobile tap targets to `30px` for popover close, quest/onboarding skips, and `+ add earlier`.
- **`1d562cc`** — Moved bedtime sleeping `z z Z` pixels clear of the `bedtime` label on phones.
- **`970b99f`** — Hid phantom break chip above the first spine row and first todo after `#nowRoot`.
- **`0b7c464`** — Showed `XXm before bed` or `on time` instead of `"00m free"` when buffer is under 10 minutes (with unit tests).
- **`3296d5b`** — Layered break chips above clock ticks and previous card branches while keeping `#nowRoot` above breaks.
- **`67fd2fc`** — Centered spine clock tick labels inside the `48px` gutter on desktop.
- **`0428e36`** — Added opaque background mask behind wake-up cap labels so the red spine line doesn't cut through text.
- **`e726d5e`** — Moved Day-scale insert `+` button off the break pill so durations stay visible.
- **`3a2a05c`** — Hid redundant `until bed` label when tight (`< 56px`) before bedtime.
- **`5203f37`** — Used actual activity title in the stop-early sheet instead of hardcoded `"reading"`.
- **`ac8fab1`** — Stacked mobile list rows onto two lines (`<= 520px`) so task names fit and raised row buttons to `28×28`.
- **`0c3843f`** — Hid rarity tags on short (`40–55px`) Day-scale leaves so tags aren't sliced in half.
- **`e91fc17`** — Added spacing above `rest between reps` label in the leaf edit sheet.

---

## Open

### Needs owner decision
- **Show Reading links (`.kit`) on touch phones?**: `src/features/now/now.css` currently hides `.kit` (`ッツ Reader ↗`, `Lo-fi ↗`, `Goodreads ↗`) on touch devices via `@media (hover: hover) and (pointer: fine)`. Works cleanly on desktop; confirm if you want them visible on phones too.
- **Landing demo button glyph**: `■ play` uses a solid square (looks like "stop") next to `"play"`.
- **Onboarding step kicker**: Steps 4 and 5 both display `04 · WAKE & BED` under pip 4.
- **Two creation flows**: `#emptyAdd` opens the Starter wizard, while `#addBtn` opens the `// add to today` popover.
- **Inter-card breaks in totals**: `planN` and `barB` both include rep rests now, while inter-card breaks remain excluded.
- **Deferred Play Mode UX items** (per `AGENTS.md`): compact NOW card hides `skip` inside `▾`, expanded Play mode omits `#nowT` collapse, Play-mode `NOW · READY` subtitle over pink stripe in light mode, CRT scan band contrast in light mode, and immediate Undo toast after completing a task in Play mode.

### Bugs & visual polish still open
- **Mid-word leaf wrapping on `390px` `24h` Edit spine** (e.g. `Breakfast` → `Breakfas`/`t`) and **2-line title clip on 60m cards in `zoomHour` phone view**.
- **`24:00` major tick** sits over the bottom of the root stem in `24h` scale (kept visible on `--bg` pill).
- **Thin ~20px tap strip** to open Edit on 25m leaves in `24h` Edit scale; small Edit-mode micro-controls (`18–24px`) on `390px` to avoid crowding slim cards.
- **Quest Step 3 background blur** when jumping straight to `quest: 3` via seeded state (verify through full fresh-start flow).
- **Remaining `SWARM_HANDOFF.md` housekeeping**: 4 unused CSS split copies (`spine/interact.css`, `spine/scale.css`, `spine/reps.css`, `sheets/starter.css`), 5 pre-existing Prettier warnings on untouched files, multi-day `.daySeam` fog cutout check, and Japanese/German (`JA`/`DE`) translation pass.
- **Minor copy/polish**: `DEF.brk` description overrides custom text on `Breakfast`; `ONBOARDING SKIPPED` stays open until dismissed; empty hero shows bare `"if you start now"`; `"tap wake up in your plan"` stays after `wokeAt` is set; duplicate `plan start`/`woke` labels on `#capS`; `#miniT` brief clip during unfold transition; `+20 XP` briefly overlapping `Start timer`; `#capB` `height: 0` outer container.

### Manual / real-device checks
- Test `daily-driver` on a real iOS/Android phone (safe areas, virtual keyboard, scroll bounce).
- Test real touch drag/reorder, leaf edge resize, clock-handle dragging, and swipe-to-complete.
- Verify OS notification banner UI, background-tab sleep/throttling on real phones, speaker audio chimes, Export Day JSON download dialog, live Google Fonts, low-end device animation pacing, and past-midnight rollover sessions.
