# Roadmap: what waits

Written down only. Nothing here is built, and none of it should be started without the owner asking.

## Translations

Japanese and German for everything new, in one round. `docs/TRANSLATE-LATER.md` has the list; `npm run translate:list`
brings it up to date.

## Light mode

New screens are designed and checked in dark only for now. Light mode still works and stays; one round goes through every
screen and fixes what looks wrong.

## Themes bought with trophies

Today a theme opens at an XP level (`core/looks.ts`, `unlockLevel`). Instead, a theme costs trophies: bronze for the
simple ones, then silver and gold, and platinum for the best.

- **Spending must not lower the earned totals friends see.** Keep "earned" and "spent" apart: the friend card and the
  trophy cabinet show what was earned, the shop shows earned minus spent.
- **Nobody loses a theme they already have.** Everything open by level on the day of the change stays open, also on
  their other devices.
- Trophies are worked out from the days (`core/trophies.ts`), so what was bought has to be saved on its own, and must
  survive a sync between two devices without being paid twice.
- To decide then: the prices, whether levels still open anything, and what happens when an old day is corrected and a
  spent trophy is no longer earned (the theme should stay).

## First-impression round — remaining items (carried over)

Steps 0–3 of this round landed cleanly on `main` (`8931466` Translations wait, `490cd11` Swiping on the phone, `4de080b`
Honest times, `045a228` Quick check after a paste). Step 4 had not been written to disk before Claude hit its rate limit,
so steps 4–9 and the round wrap-up wait here:

### 4. States, not tasks

- Represent a state (name, icon, start, optional end, or whole day — e.g. drinking, ill, travelling, day off, visitors)
  that describes what a stretch of time was like without being a tickable task; the time stays free.
- On the tree: a calm band or mark along the spine from its start with a small label, never a leaf. Small mark in List
  and History. Never moves done-by, never shows as "next", earns no XP, and never appears on friend cards.
- When phrased as "before that", use the state's start time as the goal for must-dos and warn if done-by runs past it.
- Store as its own event in history with sync, export, delete, and tests. In Stats: compare days with vs without a state
  against sleep, weight, or tasks done (stated as a pattern, never a cause).
- Teach prompts, plan card, change card, skill, and `SCHEMA.md` while keeping old cards working.

### 5. Trackers I can find

- Unify "Things I count" and "Trackers" into one feature called **Trackers**, keeping all saved data and removing the
  "Things I count" tile and screen.
- Surface trackers where they are used: always-visible **Log** button in Play (offering Weight, Coffee, and Drinks in one
  tap when none are enabled yet), a **Trackers** group beside tasks and bundles in Edit's add list and shelf, and a
  **Trackers** section near the top of Stats with charts (plus an "add a tracker" card when empty). Keep Library for
  custom trackers.
- Weight chart: clear line with real gaps on missing days, week / month / year / all ranges, latest value, range change,
  smoothed trend, data-fitted Y-axis (not starting at 0), and an inline "Import from a file" button on the empty chart
  (parsed locally on-device, isolated per account — test that one account's weight never appears in another).

### 6. Leaves on the tree

- Redesign sets inside the leaf to match bundles (e.g. a row of filling square segments using the same frame, spacing,
  and corners) instead of loose hanging boxes.
- Restore clear visual character: make priority colour (gold, purple, blue, grey) legible in frame and icon, and let
  height reflect duration (especially in Hours), while keeping the five-meaning rule in `docs/SPEC.md`.
- Hours view: span each leaf from real start to real end with a readable minimum that never overlaps neighbours; fix
  `done/` overlapping the `5 min` pill and conflicting `done` vs `done/` timestamps; remove the `TICK` badge.
- Trim the summary text above the Focus panel to one short line at most.

### 7. Clear a day fast

- Add one **Clear day** button in List and Edit for any day with two clear choices: **Clear the plan** (keeps what is
  done) and **Erase the whole day** (ticks, times, and logged entries too).
- One tap to choose, Undo for at least 10 seconds, powered by `core/erase.ts` and its undo. Must work when everything is
  ticked, sync cleanly, leave nothing of that day in Stats, and never touch other days.

### 8. Where am I in the month (calendar on the date)

- Tapping the date between the day arrows opens a compact month calendar styled like History: today marked, viewed day
  marked, finished days filled, planned days outlined, month arrows, tap any day to jump there. Same in Edit, Play, and
  List on phone and PC.

### 9. Deep focus

- Starting a timed task (not tick tasks) glides the Focus panel smoothly to the centre after ~4 seconds while the rest
  fades to dark, leaving only task, time, and slow calm motion (plain fade with reduced motion; no jump on start).
- Any tap, key, or mouse move softly restores controls; Esc or tapping outside exits; inactivity re-enters; pausing or
  finishing always exits. Phone and PC, with a toggle in the panel's "more" menu.

### Round wrap-up (when steps 4–9 land)

- Write `reports/round-first-impression.md` (done, not done, choices, what to test) with before/after screenshots of the
  invented test day in Activity and Hours views.
- Add patch notes in `changes/2026-12-31-claude-2.md` (version `0.2.0` Alder, English only for now, at most three short
  lines per group).
