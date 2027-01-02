# AGENTS.md — start here

These instructions are for any AI agent (Claude, Codex, Cursor and so on) working on **doneby**. Read this file first, then the parts of `docs/SPEC.md` your task touches.

## Branches

`main` is the only long-lived branch and always holds the working app. Start new work from it on a short-lived branch,
and delete that branch once it is merged.

## Deferred Roadmap

Data entry and export came first (done): Edit mode as a dateless plan creator
applied to today, inline wake-up/bedtime/start/length entry, correct finish and buffer maths (bedtimes past midnight
included), per-activity tags, and an Export Day JSON button.
**Leave these until that pass has been checked against a real day:**

- Play Mode UX polish (no redesign until real-day data is in).
- Live progress projections during a run (projected finish and buffer as tasks run over or under).
- Full post-run stress-test analytics (planned vs actual per task, comparing exported day JSON).
- Tags: optional metadata links per saved tag (for example a Goodreads URL for a book on Reading). Tags are plain
  labels for now (`Item.tag`, saved per activity in `Settings.tags`).

## UX rules from the foolproof round (keep these)

Found and decided in `reports/ux-audit.md` and `reports/ux-round.md`:

- The tabs and the day's name say where you are. Only a day that isn't today, or a plan without a date, gets one short line in Edit (`#editBanner`). The time the day is done stands in the logo; only Play Focus shows it large. Never say either in a second place.
- Edit mode edits the day you are looking at. Today is edited as a draft: only *Review and save* changes the live day, and ticks, timers and logged time are never lost. In Edit (tree and list) any finished task can be unticked and any task taken off (*Remove* in its sheet; scissors with a mouse), with Undo; Play says when changes wait, with *Save*; it waits in the draft like every change, is written down as `reopened` or `skipped`, and never erases measured time. New ticks are made in Play. A plan without a date is its own button.
- **One + Add per screen:** in Edit's sticky header, in Play beside *Log*. The same thing has the same name, look and place everywhere (*Done*, *Set done*, *+ Add*, *Save*), and each screen has one main button.
- On a phone the main tabs are at the bottom; bars and messages stand right above them, never over a task that is being moved.
- Tap areas are 44px (or reach further than they look, without touching a neighbour), text is 12px or more. Check 360x640 too: the main button must stay whole.
- Nothing opens, folds, changes scale or changes day by itself. One deliberate pull at the edge is one day.
- The scale stays as picked. A leaf keeps its shape in every scale (about four times as wide as tall).
- Every text a person reads goes through `tx('English')`. A row in `src/core/texts.ts` (names of activities: `src/core/names.ts`) translates it; without one the app
  shows the English (see "For now" below). Names people typed, files and the AI prompt stay as they are.
- A tap or swipe that can't work here says why in one line (`showNote` in `spine/rowfx.ts`), never silence.
- **Light and dark are equal.** Look at every new screen in both, side by side, on a phone and a PC. Colours come from `styles/tokens.css` or `themes/looks.css`, each with a day and a night value. Text needs a contrast of 4.5:1, large text and icons 3:1, in all six themes (`tests/looks.test.ts`). Green or amber writing uses `--confirm-ink` and `--warn-ink`, never `--confirm`.
- **No holes.** No row ends half full: every group of tiles, cards, chips, swatches or fields fills its whole width in every row, with equal columns and one right edge, for any number of things and long names; sections side by side end at about the same height, and no card is hollow. Build it with the shared layout (`.fg` for a group, `.cols` for sections; `fx/fill.ts`, `core/fill.ts`, `styles/fill.css`), never with a grid of its own, a special number or an empty filler. Run `npm run build` and `npm run holes` after changing a screen or a sheet: it opens each different one once in Chrome, from 360 to 1920 wide, and fails when there is a hole or when it could not see everything (all of it takes some minutes; `phone`, `pc`, `few`, `many`, `new` and `at=` do a part). Not meant: the tree, true gaps in time, the empty days of a calendar, margins, and the free space under a short page.
- **Fast is a rule.** Run `npm run perf` after changing a screen, its background or its animations: a tab shows its frame within 100ms on a slowed-down phone, and the page is quiet at rest. Never `body:has()` or `html:has()` (use the `m-…` classes from `fx/marks.ts`). Endless animations change only opacity, transform, translate, scale or rotate. Read the layout first, then write. No stylesheet names a view transition.
- **Nothing appears or vanishes without movement:** sheets and menus have theirs, a part of a page uses `show()` (`fx/fold.ts`), a place of its own (Collection, Library) is a panel from the right.
- **One set of speeds** (`fx/move.ts`, `--quick`, `--move`, `--long`, `--settle`). Every movement can be interrupted, and none makes anybody wait.
- Every touch answers within 100ms with one of the app's answers (`feel()` in `fx/feel.ts`, table in `docs/SPEC.md`). Never call `vibrate()` directly.
- Praise is only said when it is true. A question to the person comes once, and never beside another one.
- An interrupted drag (Esc, a call, the phone taking over) changes nothing.
- Dropped *between* leaves moves, dropped *on* a leaf goes inside, and the label says which before I let go. People, places and coffees are details on a task, never part of its name; a person's name never leaves the user's own data.
- What a label or a dragged leaf says is what happens. A sideways swipe always changes the page, wherever it starts; finishing a task is a tap (gesture table in `docs/SPEC.md`).

## For now (31 Dec 2026, until the owner says otherwise)

- **English only.** Don't write Japanese or German, and don't remove what exists. `npm run translate:list` (part of the
  build) puts every text without a translation into `docs/TRANSLATE-LATER.md`, for one later round. Patch notes need
  only English. One exception: everything on My day, and what opens from it, has Japanese (natural and short, fits at 360
  wide); `tests/texts.test.ts` fails when a text there has none.
- **The repo is public.** The owner's weight, days, people and places live only on his device and in his own account:
  never in code, tests, examples, pictures, reports or commits. Use invented values.

What waits is in `docs/ROADMAP.md`.

## What this is

**doneby** (logo: `done/by`, always lowercase and one word) is a one-page daily planner. It is built around one question:

> **What time will I be done if I do everything I want to do today?**

The owner is GitHub user `sumafujiko`. He is not a professional developer (a beginner, though he can read code), so explain things in plain words.

## How the owner likes to work

- **Ask before building when the intent is unclear.** Use at most 4 short multiple-choice questions, then confirm the goal in one line and start. Go for what he actually wants, not just the literal words. He often dictates by voice, so expect rambly messages with transcription errors.
- **Point out gaps and problems he hasn't noticed** before he runs into them.
- **Never delete data or make irreversible changes without explaining and asking first.**
- **Say which parts he can do himself** with a script or by hand, and which parts need an agent.
- **Keep reports short.** Say what changed, how it was checked, and one next step. No recaps.
- **Test before saying something is done.** Use a headless browser with screenshots at a phone size (390px) and a PC size (1280px), in light and in dark. Say plainly what you couldn't test, for example touch drag on a real phone.

## Repo layout

See `docs/PROJECT_BRIEF.md` for the folders, where each feature lives, and a glossary. In short: `src/core/` is typed with no DOM (data, plan maths, storage, reps, file format); `src/features/<area>/` holds each page area's `.ts` and `.css`; `docs/SPEC.md` is the full spec; `docs/TREE.md` is the current roadmap.

**CSS:** two cascade layers. `base` is layout and behaviour; `look` is the square, terminal-style design and always wins over `base` whatever the selector, so never use `!important`. (`fill` between the two holds the layout without holes, `.fg` and `.cols`. A third, `phone`, holds only the small leaves of the two-sided phone tree.) Whether the tree has two sides or one is a class on `<html>` (`.duo` / `.solo`, set by `syncSides()` in `spine/dom.ts`), not a screen width: start such rules with `:where(.duo)` or `:where(.solo)`. Dots are square pixels, never circles; no rounded corners. Run `npm run format` before committing.

**Reps:** change a card's reps only through `src/core/reps.ts` (tests in `tests/reps.test.ts`, run `npm test`). Leaf sizes come from `src/core/size.ts` and branch shapes from `src/core/branch.ts`; the CSS size values must match (`tests/size.test.ts` checks). New third-party fonts or assets go in `docs/ASSETS.md` with their licence first.

Node is installed on Windows (`C:\Program Files\nodejs`). Run `npm run dev` for the dev server and `npm run build` to check types and build into `dist/`.

## One copy of the app (privacy)

**This repo is the only maintained copy of the app.** The owner hosts and runs it locally on Windows (the older private Claude artifact copy is retired — don't ask to port changes to it). Any existing `claude.use(...)` calls in `src/` stay wrapped in try/catch so nothing breaks, and outside Claude the app runs local-only with `localStorage`.

**Never commit personal data**: no names of real places or people, no cafés, no personal routines, no file paths from his PC.

## Rules for code changes

- Each change must leave the app working as before (history of the Vite + TypeScript move: `docs/ARCHITECTURE.md`). Storage keys, field names and card keys (`brk`, `shower`, `read`…) never change, so existing saved data keeps working.
- Make small, incremental patches, and keep backups. Don't rewrite large sections without asking.
- Rows are rendered with keyed reconciliation (`renderList` + `rowCache`). Don't replace it with innerHTML rebuilds, because that causes a visible "refresh" flash the owner hates.
- Any action in a sheet (modal) that changes the day must set `pendingRender=true` before `closeSheet()`.
- The app has its **own** motion setting (smooth or reduced) and deliberately **ignores the OS reduced-motion setting**. The owner's PC has OS reduced motion turned on, and following it killed every animation. Don't "fix" this.
- Every round adds a `changes/` file (see `changes/README.md`) so **Settings → What's new** stays current. English is enough for now.
- Commit messages should be short and in plain English.
