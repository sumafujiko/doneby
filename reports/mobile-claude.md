# Phone pass (Claude)

30 December 2026. All six jobs are done, on main and deployed. In every before/after picture, before is on the left. The day in them is made up. The header and the sheets changed in Antigravity's pass.

## What changed

1. **Day and 24h are clean on phones.** Only blocks with a name and a time, as tall as they really take. Finished tasks stand at the time you did them. Tap a block for the rest; checklist steps can be ticked there too. Activity keeps sets, checklists, counters and breaks, without the + buttons, scissors, corner handles and − set / + set.

   ![Day, before and after](mobile-claude/hour-en-dark.png)
   ![24h, before and after](mobile-claude/day-ja-light.png)
   ![Activity, before and after](mobile-claude/fit-en-dark.png)

2. **Free time is not a task any more.** It is a soft grey wash over its hours. It has no play, swipe or Pomodoro, and never moves "done by". Tap it to log what you did (gaming, a film, your own words) with start and length. That counts in the stats, comes off the free time that is left, and can be undone.

   ![Logging free time, the result, and the add sheet](mobile-claude/free-time-and-add.png)

3. **The done filter runs to the top** as one piece, from NOW up past "wake up". (Whole page in one picture, so the header that normally stays at the top shows in the middle.)

   ![The whole day, before and after](mobile-claude/whole-day.png)

4. **Touch.** Nothing is made by dragging. Tap an empty place to add there, in a sheet from the bottom, at the nearest quarter of an hour. Hold a block for 0.4 seconds to move it: it steps in 15 minutes, shows where it lands, and has an Undo. If your finger moves first, the page scrolls and nothing changes. Size and length are changed in the sheet.
5. **Speed.** Everything that moves on the phone tree takes at most 180 ms, with one feel. With motion set to "reduced", nothing moves.
6. **Checklists.** Ticking the last step finishes the task, in edit and play mode. Undo opens only that last step again.

   ![Moving a block, after the move, details with steps, a finished checklist](mobile-claude/move-and-checklist.png)

## Choices I made

- "PC stays as it is" also covers speed: the shorter animations are only on phones.
- On a PC, free time keeps its card, but it follows the new rules too: it doesn't move "done by", and tapping it opens the same log sheet. The "done" mark there still sits below that card, with the right time.
- Free time without a fixed time now comes after the tasks before your next fixed one, or at the end of the day. Renamed, it is a normal task.
- A gap in the past can't be planned: tapping there adds at the next quarter of an hour. Tapping beside a task adds after that task.
- In Activity, holding a task changes the order, not the time, because that view has no true scale.
- Finished tasks can't be moved in Day and 24h.
- Antigravity made all pop-ups bottom sheets at the same time as I did it for Add. I kept its version.

## Checked

- 409 tests, the build and the format check pass, and the deploy succeeded. The live page showed the new Day view without errors.
- Touch in Chrome at 390 × 844: tap, hold and move, scroll, interrupted move, swipe to done, add in a gap, checklist and undo, free time log and undo. The mix covered Japanese and English, light and dark, but not every action in every combination.
- The logged time is in the stats data, and gone again after Undo. That check found a bug (Undo left the minutes in the stats), now fixed.
- PC at 1280 px, on a day without free time: the same picture as before in Activity, Day and 24h, edit and play.
- Second look, also in German: the free time wash sits on its real hours in Day and 24h, and logging then Undo puts the day and the stats back as they were. Fixed on the way: the free time hours ran into the "18:00" on the spine, and the bedtime line overlapped itself and ran off the screen in German. Both fit now at 360 and 390 px.

## Not checked

- In German I only looked at the tree and the free time sheet, not the other sheets.
- No real phone, and no Safari. Holding, scrolling and the keyboard over the sheet need a try on yours.
- Very short tasks (under about 12 minutes) are drawn a little taller than their time in Day and 24h, so the name fits. Several in a row can touch.
