# doneby — Feedback Tracker (`daily-driver`)

A plain-English tracker of everything **done** and **open** on `daily-driver` (based on `origin/round2-refinement`). No personal data or local PC paths are included here.

---

## Done

### Requested updates (tab title, alerts, Goodreads, restart clock)
- **`90b46b1`** — **Live browser tab title**: shows `"MM:SS · Task · doneby"` while a rep or rest timer runs, and restores `"doneby"` when paused, stopped, or finished (`src/core/alerts.ts`, `src/features/now/alerts.ts`).
- **`9c5e0b7`** — **Background-safe alerts with sound**: fires a browser notification + chime once each at 1 minute left, when a rep ends (`"Nice, take a break"`), and when a rest ends (`"Back to it"`). Requests notification permission on the first Play press, schedules exact wakeups via a Web Worker so background tabs fire on time, stays silent while paused, and re-arms on `±5` / `+1 min rest` / dial changes (additive `warned` flag, storage keys unchanged).
- **`86ed233`** — **Goodreads Reading link**: added `Goodreads` (`https://www.goodreads.com/`) beside `ッツ Reader` and `Lo-fi` in `KIT.read`, with a one-time migration (`ensureGoodreadsLink`, `Settings.goodreadsV`) so existing saved tasks and saved user Reading module overrides get it too.
- **`af0c2f1`** — **Restart clock button**: added `"Restart clock"` beside `"started HH:MM"` with a confirm sheet (`Restart clock?`). Stops any running timer/rest, returns today to not started while keeping tasks and completed reps, and lets the next Play stamp a new start time and update finish time, plan time, and timeline. Also includes the defensive `plannedEnd` `NaN` guard in `src/features/head/head.ts`.

### Owner decisions implemented
- **Play-mode `"time left"` includes rep rests** — `barB` (`Xh Ym left`) and progress bar math in `src/features/head/head.ts` now include remaining between-rep rests so the hero bar matches `planN` (`N · Xh Ym`).
- **`(+ rests · Xm)` shows remaining rests** — `restMinutesLeft()` in `src/core/reps.ts` and `src/features/spine/row.ts` now count only undone rep rests (plus unit tests in `tests/rest.test.ts`).

### Round 1 QA fixes (desktop & phone, light & dark)
- **`27e5949`** — Fixed 24h wake/bed clock tick collision (`.clk-tk.h` → `.hr`) and wrapped city + sunrise/sunset inside the ring.
- **`ef1b886`** — Widened landing demo `"Morning setup"` card, showed `20m` duration, replaced round legend dot with square `■`.
- **`4b76ae5`** — Put `"ONBOARDING SKIPPED"` farewell banner underneath open modal sheets.
- **`2dbd1a2`** — Removed nested scrollbar in starter loadout sheet and wrapped tile labels.
- **`2e67823`** — Left-aligned chip rows inside anchored popovers (Settings, Add).
- **`792e937`** — Aligned `#quest` dock to phone gutters and paused `#quest` / spotlight scrim while sheets or popovers are open.
- **`22e419e`** — Raised mobile tap targets to `30px` for popover close, quest/onboarding skips, and `+ add earlier`.
- **`1d562cc`** — Moved bedtime sleeping `z z Z` pixels clear of the `bedtime` label on phones.
- **`970b99f`** — Hid phantom break chip above the first spine row and first todo after `#nowRoot`. *(Note: another phantom chip case was spotted above a partially done rep card in Play mode — tracked in Open below.)*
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
- **Landing demo button glyph**: `■ play` uses a solid square (looks like "stop") next to `"play"`.
- **Onboarding step kicker**: Steps 4 and 5 both display `04 · WAKE & BED` under pip 4.
- **Two creation flows**: `#emptyAdd` opens the Starter wizard, while `#addBtn` opens the `// add to today` popover.
- **Inter-card breaks in totals**: `planN` and `barB` both include rep rests now, while inter-card breaks remain excluded (matches clock span only indirectly).
- **Deferred Play Mode UX items** (per `AGENTS.md`): compact NOW card hides `skip` inside `▾`, expanded Play mode omits `#nowT` collapse, Play-mode `NOW · READY` subtitle over pink stripe in light mode, and immediate Undo toast after completing a task in Play mode.

### Bugs & visual polish to fix (Round 2 phone-width QA targets)
- **Phantom break chip above first open card after a done task** in Play mode (spotted in `rest-verify-dark.png` above `Reading`).
- **Clock tick / diamond collisions on `390px` and `24h` zoom**: exact-timestamp ticks (`23:30`, `24:00`, `19:48`) sit on top of `bedtime`/`finish` diamonds; `18:00` touches phone card edges; duplicate `23:00` on bedtime row.
- **`bedtime` / `finish` / `+ Add something` spacing**: `bedtime` label sits right on the top border of `+ Add something`, root stem pokes into the border, and `+ add` can overlap `finish` in Day scale.
- **Yellow `now` pill overlapping `|| 5 min` break pill** in Day scale after completing a task.
- **Rep bar contrast (`2/11`)** in dark Play mode (purple text on green completed cells).
- **Squished draft cards (`+ ne...`)** in `24h` mode on `390px` phone.
- **Sticky header height on `390px` phone** (`.top` + 3-row `.planSec .sh` ≈ `185px`, ~22% of screen).
- **Dim inactive `activity` zoom button** in dark empty Edit mode.
- **Stats & history modal (`#date`)** opens with calendar weekday header row clipped at the top.
- **`Escape` key not closing `#sheet`** consistently on phone / modals.
- **Narrow `0–6` rep chips** in expanded add-tile details, `+ Add next` close `✕` (`26×26`), and Starter Step 2 tile wrapping on `390px`.
- **Quest Step 3 dock overlapping lower half of spotlighted `+` box** on `390×844`.
- **Light-mode contrast**: locked Collection (`LV 2+`) descriptions are soft grey; CRT scan band briefly lowers contrast over `BREAK` / `SET x/y` / `REST` text.
- **Settings `card sides`** wraps awkwardly on desktop (`Done → Right` alone on row 2); `Onboarding` Step 2 `Morning routine` chip wraps to 2 lines.
- **Small Edit-mode micro-controls on `390px`** (drag grips, resize handles, scissors, rep `+`/`−`, `24h` rows) and `#capB` `height: 0` outer container.
- **Remaining `SWARM_HANDOFF.md` housekeeping**: 4 unused CSS split copies (`spine/interact.css`, `spine/scale.css`, `spine/reps.css`, `sheets/starter.css`), 5 pre-existing Prettier warnings on untouched files, multi-day `.daySeam` fog cutout check, and Japanese/German (`JA`/`DE`) translation pass.
- **Minor copy/polish**: `DEF.brk` description overrides custom text on `Breakfast`; `ONBOARDING SKIPPED` stays open until dismissed; hero shows bare `"if you start now"` on empty days; hero subtext `"tap wake up in your plan"` stays after `wokeAt` is set; duplicate `plan start` / `woke` labels on `#capS`; `#miniT` brief clip during unfold transition; `+20 XP` pop overlapping `Start timer`.

### Manual / real-device checks
- Test `daily-driver` on a real iOS/Android phone (safe areas, virtual keyboard, scroll bounce).
- Test real touch drag/reorder, leaf edge resize, clock-handle dragging, and swipe-to-complete.
- Verify timer/rest audio chimes, Export Day JSON download dialog, live Google Fonts, low-end device animation pacing, and past-midnight rollover sessions.
