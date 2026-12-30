# Round Records — Summary

All 6 items were built, tested, and pushed to `main` in order. Every commit passed unit tests (424/424), TypeScript + Vite build, and Prettier checks, and was verified in headless Chrome at phone size (390×844 touch) and PC size (1280×800), in English and Japanese.

## Done

1. **Start Fresh (`My data` → `Everything`)** (`42063e4`)
   - Added **Erase everything and start over**, wiping all history, plans, saved days, tags, XP, and unlocks on this device and in the cloud while keeping Google sign-in, language, and theme settings.
   - Shows a **Download a backup first** button and requires typing a confirmation word (`ERASE` / `消去` / `LÖSCHEN`) before the erase button enables.
   - Updated sync wipe handling so other devices holding old data clear local history, plans, XP unlock flags, and swipe-hint state on reconnect and never sync stale data back.
   - Tested with a unit test (`tests/sync.test.ts`) and a live two-profile Chrome run against a local fake cloud (never touching real accounts or real data).

2. **Tab Bar & View Stepping** (`8d4aa11`)
   - Updated the active red bar under **Edit** and **Play** so it splits in two with the active sub-tab half filled (`Tree`/`Focus` on the left, `List` on the right), while **Inventory** and **Stats** stay a single solid bar.
   - Updated `Q`/`E`, controller `L1`/`R1`, arrow keys, and phone swipes to step cleanly through all 6 views in order: **Edit Tree → Edit List → Play Focus → Play List → Inventory → Stats**.

3. **Inventory (`記録`)** (`fa9e3ad`)
   - Kept the monthly pixel heat-map calendar and added a **Month / Year** switch with a 12-month year grid (tapping a month jumps straight into it).
   - Tapping a day shows a compact preview card with a miniature two-sided tree of done vs not-done tasks and 2–3 quick facts (`done count`, `real time`, `finished time`).
   - Tapping the preview card opens a clear read-only view of that day, with raw records and export tucked behind one quiet **Raw records & export** link.

4. **Stats** (`6258fc0` + mobile range chip polish)
   - Rebuilt Stats into inviting summary cards (one thing at a time — tap any card to open its focused detail view with a **Back to Stats** button, never stacking panels).
   - Added a **0 to 24 hour heat map** (`When you do things`) showing peak hours and morning/afternoon/evening/night totals, plus **small graphs per activity** (`Activities`) showing daily activity bars for each tracked activity.
   - Kept the range switcher, `Choose charts` picker, and **Not enough data yet** empty states.

5. **Starting a Day (`Begin your day`)** (`ada456f`)
   - First-time users keep the existing landing and tutorial flow unchanged.
   - Returning signed-in users who have past history and no plan today now open directly onto a clean **Begin your day** card in Play (including when opening the installed phone app) with two choices and no extra explanation in the way:
     - **Plan with AI**: one tap copies the planning prompt (and invokes the native share sheet on touch devices so it can be shared straight to the Claude app), then switches cleanly in place to **Paste reply**.
     - **Edit it myself**: opens Edit mode immediately.

6. **Magic Edit in Play** (`e075844`)
   - Added a small **✦ Magic edit** button in Play Focus (and inside the `⋯ more` sheet).
   - Typing how the day changed builds a self-contained prompt containing the change request and the current plan JSON, ready to copy or share to any AI (no API key and no server).
   - Pasting the AI's reply shows a categorized change preview (**Added**, **Moved**, **Removed**, **Length**) before applying, plus an **Undo** toast after applying.
   - Finished/dropped tasks and recorded history are never modified or removed even if an AI omits or edits them, and surviving task IDs are preserved (unit-tested in `tests/magicEdit.test.ts` and verified end-to-end in headless Chrome).

## Not done

- **Real physical phone testing** (real finger touch swipes, iOS/Android PWA home-screen launch, and native OS share sheet handoff into the Claude app) could not be run from headless Chrome.
- **Real Google OAuth + live Firestore sync** was intentionally not touched; multi-device Start Fresh and returning-user startup were verified via a local-only fake cloud (`?testCloud=...`, restricted to `localhost`/`127.0.0.1`).

## Choices

- **Confirmation word on Start Fresh**: accepts the localized word (`ERASE` in English, `消去` in Japanese, `LÖSCHEN` in German) and also accepts `ERASE` in any language so keyboard layout never blocks a user. Resetting keeps `lang`, `scheme`, `motion`, and `onboarded`, and resets any Level 11+ unlocked accent colour back to `Red` while keeping starter accents intact.
- **Stats detail view in place**: tapping a Stats card replaces the overview in place with a sticky **Back to Stats** bar rather than opening a modal sheet, so Stats stays calm and never stacks panels.
- **Moved detection in Magic Edit**: uses a longest-common-subsequence check on surviving open task IDs alongside fixed clock-time changes, so inserting or removing one task doesn't falsely mark every task below it as "Moved".
- **Fake cloud test hook**: kept strictly gated to `localhost`/`127.0.0.1` so it can never activate on GitHub Pages.
