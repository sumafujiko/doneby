# Data round

Everything you listed is built, on `main` and online: the saved-plans fix, items 1 to 7, and add-ons A to E.

- **`firestore.rules` did not change.** You have nothing to publish.
- **Replace the doneby skill in your AI.** An older installed skill doesn't know bundles, adding one thing, or making
  activities and trackers. Get the new one in Settings → Plans & AI. Anybody else who installed it must do the same.
- **Open doneby once on every device.** A device still running the old version can overwrite newer changes until it updates.

## Done

| | What you get |
|---|---|
| Saved plans | Templates and yesterday's plan keep what is inside what. |
| 1 List | No flicker. Untick or take off a task in Edit with one tap. A finished day's list goes quiet. |
| 2 Changing a plan | The preview of a pasted plan can be edited and started. Every change ends in one review. |
| 3 Safety | Tests for two devices, two accounts, offline and old versions. Fixed: two devices at once, an edit during a sync, two accounts in two tabs, a full disk. |
| 4 + A Details and bundles | People, place and coffee are details. Drag something onto a leaf, or tap "+ inside". Stats has with / without. |
| 5 AI | One button; the app picks the right text. First things of the day by tap. |
| 6 Effort | Timed or just a tick, per activity. "How long?" is asked once. |
| 7 + D Trackers and library | Off by default. Quick log, charts, CSV, weight import. Make, share and paste your own. |
| B + Now | One thing on the fly, with or without a plan. |
| C Shelf | Under the AI button when you plan another day. Drag or tap. |
| E AI teaching | The prompts and the skill come from the same text. A test pastes its examples into the app. |

## Not done

- **Not tried on a real phone or in Safari.** Touch was simulated in Chrome at 390x844.
- **Sync was tested with a local copy of Firebase**, not with your real account.
- German was looked at on screen only for + Now, Edit and Stats. The rest was checked for missing texts.
- An old version that is still open can't be stopped from overwriting. Doing that would need new Firestore rules.
- The library shows templates but opens the old window to edit them.

## Choices I made

**Plans and bundles**
- A copied plan keeps fixed times, the book, the link and unticked steps. It drops ticks, times, coffees, people, places and notes.
- A bundle you save on purpose keeps its people, place and coffee. Sharing always leaves people and places out.
- "Walk with X" moves X out of the name only when it looks like a name or is one you use.
- A coffee tapped during a walk counts as "walk with coffee".
- In Play you can add a person, place or coffee without the review. Moving other tasks inside works only in Edit.

**Changing a plan**
- +10 minutes, later, skip and optional stay one tap with Undo.
- A task marked done on a past day has no time, because nobody knows it.
- When two devices write a note on the same day, both are kept, one under the other. Counts are added.

**+ Now**
- What you were doing is put aside and goes on from its minute.
- "For an hour" is one hour in all, also for activities that usually have sets.
- "Save this for next time" appears only for something new.
- The button is also in the Play list and on an empty day.

**Shelf**
- It also shows today's plan when you plan tomorrow, and it appears on today while today is empty.
- It is closed once the day has tasks. On a day with a shelf, the AI button is first and biggest.

**Time as effort**
- Timed: movement, study and creative activities, and a few others such as meditation. Everything else is a tick. You can switch each one.
- The time you tell the app is never used to learn how long things take.

**Trackers and library**
- The coffee tracker is the coffee the app counts already, so nothing is counted twice.
- A number logged several times a day is averaged; counts are added.
- Imported weights never replace a day that has one. Unclear dates are read as day first.
- A shared thing is always added as new ("Planks 2"). It never replaces yours.

**Small changes outside my files**, for Antigravity: `now/adjust.ts`, `now/undoDone.ts`, `inventory.ts`, `settings.ts` (the
Library row and the usual day), `src/features/sync/` (needed for item 3), two lines in `index.html`. The old group-drag
styles in `spine/groups.css` are unused now.

## What you test

1. **Phone, Play:** tap **+ Now**, type "read for an hour with music". Is the end time right? Start it, then finish it. Does the old task go on from its minute?
2. **Edit:** drag a podcast onto a walk, then between two tasks. Is it clear before you let go what will happen?
3. **Edit, tomorrow:** tap yesterday's plan on the shelf. Are the ticks and people gone and the book still there?
4. **Settings → Plans & AI → Library:** switch on Weight, log it in Play under **Log**, and look at Stats.
5. **Library → Make one with AI:** describe a mood tracker and paste the answer back.
6. **Two devices:** change the same day on both. Is everything there after a sync?
7. **Stats:** look up walks with and without coffee. Old days should say "not recorded".
