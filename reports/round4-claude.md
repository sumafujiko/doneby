# Round 4 (Claude)

30 December 2026. All six jobs are done and on main.

## Done

1. **Fixes.** The AI instructions no longer ask for JSON after saying never to mention it. The welcome page tells the truth about sync. The skill file that is made by `make-skill.mjs` passes the format check.
2. **Colours mean priority.** Gold = main thing today, purple = important, blue = must-do (the default), grey = free or optional. One tap on the colour goes to the next one. The big "done by" is when the last task that isn't grey ends. The plan card and the AI instructions say it in words: `main thing`, `important`, `optional`. Old days look and count as before.
3. **Play mode.** Under the current and the next task: more time, Later, Skip today, Optional. "I'm behind" suggests what could move or go, grey first, and shows the new done-by time. Nothing changes until you accept, and there is an Undo.
4. **Tree on phones.** The same tree as on a PC: trunk in the middle, leaves left and right. A Tree / Compact switch; Compact is the old phone view.
5. **Tree in the paste preview.** A pasted plan is shown as the real tree in your theme, before anything is saved. "As a list" is where you trim it. A "?" marks what the AI guessed or could not confirm.
6. **Tags.** The copied instructions carry your saved tags (names only, no links). The AI is told never to guess or complete a title: it keeps your words and writes "(unconfirmed)". The preview then says "not confirmed".

## On a phone

Tree in dark (390 px) and light (360 px), the 24h view, and Compact:

![Tree on phones](round4/phone-tree.png)

Play mode, "I'm behind", and the paste preview:

![Play mode and paste preview](round4/phone-play-and-paste.png)

## Checked

- 392 tests, the build and the format check pass.
- In Chrome at 360, 390 and 1280 px, light and dark: no errors and no sideways scrolling. Not every screen was checked in every combination.
- On phone sizes: tap, swipe to done, drag, resize, scrolling, and the switch after a reload.
- Six mixes of tree style and theme on the phone tree. Compact and the PC tree look the same as before.

## Not done or not tested

- **No real phone.** Touch was simulated in Chrome. Please try swiping and dragging once on your phone.
- **No real AI.** I tested the instructions with cards I wrote myself. An AI may still not follow every rule.
- **No sync between two real devices.** I didn't sign in to an account.
- The tree styles and themes were not all tried in every mix.

## Choices I made

- Colours: priority is saved in a new field, so old days are untouched. More than one gold task is allowed. The colour also sets the XP of new tasks. An activity's saved rarity is the colour it starts with.
- On a card, "important" now means priority, not size.
- A must-do with a fixed time in the evening counts for "done by".
- More time is +5 minutes per set, or +10 for other tasks. Later moves a task one place down.
- "I'm behind" never suggests gold tasks, appointments, or a task you have started. It suggests blue after grey, and purple only if that isn't enough.
- On phones, Edit mode still opens as the list first. The "list" button shows the tree.
- Small phone leaves don't show the colour's name. Change the colour in the details, the list or Compact.
- On phones, the resize corner is only at the bottom of a leaf, and not on one-line leaves.
- The example on the welcome page stays one-sided on phones.
- The tree in the preview is only for looking. The "not confirmed" mark is not saved with the task.
- I made small text edits in `modules.ts` and small edits in two settings files (`lang.ts`, `theme.ts`), which are Antigravity's.

## Clean-up

Deleted on GitHub, all fully merged into main:

| Branch | Commit |
| --- | --- |
| build-b | 89e5e0b |
| claude/phone-layout | 333246c |
| claude/polish | 92aa504 |
| claude/pomodoro-flexible-planning-f57670 | b6c3a1e |
| claude/real-time | 75661de |
| claude/round3 | c6a5d53 |
| claude/ux-foolproof | d22b774 |
| claude/work | 33adb83 |
| daily-driver | c582695 |
| feat/real-daily-flow | f15799c |
| round2-refinement | 4a29fb1 |
| tree | b7e2a3f |
| ui-phase-1 | 8c9e5f3 |

Kept: main, audit/antigravity, audit/claude, and handover/my-data (ffa89df), which holds my unfinished work from the old list.
