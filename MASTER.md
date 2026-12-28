# doneby master list

Both audits merged (`audit-claude.md` on `audit/claude`, `audit-antigravity.md` on `audit/antigravity`), without
duplicates, worst first. Steps to reproduce are in those reports: **C5** is Claude's bug 5, **CD2** Claude's design
problem 2, **A5** Antigravity's item 5.

**Goal:** describe my day loosely to any AI, paste its JSON, preview, edit, use. Import and export only, no backend.

## Who does what

| | Claude | Antigravity |
|---|---|---|
| Area | Schema, validation, import/export, storage, handover prompt | UI, onboarding, history, block library, module creator |
| Branch | `claude/work` | `antigravity/work`, started from `claude/work` |
| Files | `SCHEMA.md`, `schema/`, `examples/`, `docs/FOR-AGENTS.md`, `public/llms.txt`, `src/features/io/`, and in `src/core/`: `format`, `repair`, `exchange`, `apply`, `backup`, `prompt`, `content`, `modules`, `taskType`, `types`, `store`, `backend`, `migrate`, `dayPlan` | Every other file in `src/features/` and `src/styles/`, `index.html`, and in `src/core/`: `plans`, `history`, `retro`, `onboarding`, `quick` |

- One owner per item. If you need a change in the other's file, write it under *Requests* below; don't edit the file.
- `src/core/texts.ts` is shared: each adds translations in its own marked section at the end.
- Claude also made small fixes outside its files: items 3, 6 and 21 (`settings.ts`, `app.ts`, `spine/draft.ts`), and the
  export and import labels in `settings.ts` (33, 34).

**Status, 28 December 2026:** every Claude item (1–12, 15–18, 21–25, 33, 34, 38, 39) is built and tested on
`claude/work`.

## Bugs and problems, ranked

### Critical

| # | Problem | Owner | From |
|---|---|---|---|
| 1 | The format has no start times. "Dentist at 14:00" lands at 09:00 without a warning, and exporting a fixed time or plan start loses it | Claude | C1, A4, A11 |
| 2 | Import changes whichever day is on screen but says "today", ignores the file's date, and loses the plan in "plan without a date" | Claude | C2, C6, A2 |
| 3 | *Reset today* in Settings, used while viewing another day, wipes that day and then today | Claude | A3 |
| 4 | *Export day* and *Export everything* can't be imported back | Claude | C4, C7, A1 |
| 5 | *Export everything* leaves today out while another day is on screen | Claude | C3 |
| 6 | A tab left open overnight keeps using yesterday | Claude | C5 |
| 7 | One small mistake rejects the whole file; cut-off replies, several JSON blocks and braces in the text also fail | Claude | C8, C18, A7 |
| 8 | Re-importing today deletes finished tasks, has no undo, and *Add to the end* changes the bedtime | Claude | C9, A9 |

### High

| # | Problem | Owner | From |
|---|---|---|---|
| 9 | Export then import loses ticks, sets, tags, links, notes, break types and shapes | Claude | C10, A4, A6 |
| 10 | Importing resets a 20-minute walk to 30 minutes, and built-in tasks to their default size | Claude | new |
| 11 | Importing overwrites your own activities in silence and marks unchanged built-ins as "changed" | Claude | C13, A4 |
| 12 | Core activities and task types (tick, timer, sets, counter) are missing from the data | Claude | owner |
| 13 | Core activities and task types on screen: library shows the core list first; tick, timer, sets and counter each look and work right | Antigravity | owner |
| 14 | New users should start with wake, breakfast, finish | Antigravity | owner |
| 15 | Names and detail labels in Japanese, Cyrillic or with ß can't be saved, and the form then stays stuck | Claude | C12, A5 |
| 16 | Reading becomes 3 sets even when the file says none | Claude | C11, A11 |
| 17 | Unknown activities and fields, odd dates, bad links and small tasks with sets pass in silence | Claude | C15, A11 |
| 18 | The AI prompt interviews you, and leaves out the date, the time and today's plan | Claude | CD4 |
| 19 | Import and the AI prompt are hidden: nothing on the welcome page, first hints or empty day | Antigravity | CD3, A10 |
| 20 | A missed task on a past day can't be marked done | Antigravity | C14 |
| 21 | A saved plan's name runs as HTML in the *Play a plan* window | Claude | A16 |
| 22 | Pasting during the welcome page or first setup opens the import where it can't be used | Claude | C20, A8 |

### Medium

| # | Problem | Owner | From |
|---|---|---|---|
| 23 | Import preview hides start times, breaks, sizes and what will change; its finish time is wrong when adding; no bedtime warning | Claude | C16, C17, CD1, A9 |
| 24 | Import window: stale button labels, buttons off screen, overlapping text, a tap outside loses the text, `.txt` files ignored, *How to ask an AI* overwrites the clipboard | Claude | C19, C21, C22, C25, A15 |
| 25 | After an import the app opens in play mode, where the plan is locked | Claude | CD2 |
| 26 | Your own activities live in two separate lists, and an activity already on the day can't be added again | Antigravity | A12 |
| 27 | Activity editor: *Edit activity* opens blank for one-off tasks, small tasks can have sets, long emojis are cut, same-named details clash, links without `https://` vanish | Antigravity | C24, A13 |
| 28 | Activity editor: *Save and add to today* adds to the day on screen | Antigravity | C6 |
| 29 | The main page doesn't warn when the plan runs past bedtime, and *activity* view hides the bedtime | Antigravity | C17 |
| 30 | A task with details from an AI still shows an empty *+ tag* | Antigravity | A6 |
| 31 | Saved plans lose fixed times and tags | Antigravity | C10 |
| 32 | The wake-up time is editable from the tree on a past day, though the page says to use the list | Antigravity | A14 |
| 33 | Exporting another day uses today's date in the file name and heading | Claude | C23, A14 |
| 34 | Similar export buttons with different results | Claude | CD5 |

### Low

| # | Problem | Owner | From |
|---|---|---|---|
| 35 | Small tasks hide their length; hour ticks cover nodes; the time is shown twice at *now* | Antigravity | CD6, A18 |
| 36 | PC width: 8px sideways scroll, Settings border cut off, *medium* cut off in the group editor | Antigravity | A17 |
| 37 | Activity editor: labels overlap buttons, and name, icon and length should come first | Antigravity | C25, CD7, A13 |
| 38 | Import errors are English only, use code terms, and say "1 tasks" | Claude | C26, C27, A15 |
| 39 | Schema, guide and app disagree on limits and fields | Claude | C28, A11 |
| 40 | Two tests fail on a Japanese computer | Antigravity | A19 |

## What Antigravity can build on

All of this comes from Claude and is on `claude/work`.

- **Core list:** `CORE_IDS` in `src/core/content.ts`. Other built-ins stay available; saved days need them.
- **Task type:** `typeOf(item)` in `src/core/taskType.ts` gives `tick`, `timer`, `sets` or `counter`.
- **Counter:** `item.goal`, `item.unit` and `item.count`. Change it only with `addCount(item, n)`.
- **First day (14):** `fromTpl(STARTER)` in `src/core/content.ts` is breakfast. Wake and finish are always drawn.
- **Import (19):** `openImport()` opens the paste window; `copyPlanningPrompt(button)` copies the prompt. Both are in
  `src/features/io/io.ts`.
- **Names (15):** activity ids and detail keys may use any language.

## Rules for both

- Saved days keep working. Storage keys, field names and card keys never change; new fields are optional.
- Export then import loses nothing. A new field on a task or a day must survive it (`tests/roundtrip.test.ts`).
- Re-importing previews the changes and keeps ticks.
- No personal data in the repo. No backend.

## Later: new features, not being built now

1. Edit tasks inside the import preview, or preview on the tree.
2. Type your ramble into doneby, so the copied prompt already contains it.
3. *Tweak with AI* and *Copy the problems for the AI* buttons.
4. Import what really happened on a past day, with real times.
5. Choose which days to bring back from a backup.
6. Show guessed values on the tree until you confirm them.
7. Merge tags and details into one thing.
8. Paste button that reads the clipboard on phones.

## Requests

Claude to Antigravity:

- **Counters and types (13):** wherever sets are reset or copied, do the same for `count`, and copy `type`, `goal` and
  `unit`: `sheets/sheet.ts` (put back to do), `spine/actions.ts`, `core/plans.ts` (`itemToTemplate`) and
  `settings/settings.ts` (`saveTodayAsDefault`).
- **Finishing a task:** when a counter reaches its goal, `addCount` answers `completed`. Finish the task the normal way
  then. `reopened` means it went back under the goal.
- ***Save today as my usual day*** saves the day on screen, which may not be today.
- **First day (14):** also update section 3 of `docs/SPEC.md`, which still says a new day is empty.
- **The guide covers the bottom of the screen on phones:** the *Undo* message after an import sits on top of it.
