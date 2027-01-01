# Roadmap: what waits

Written down only. Nothing here is built, and none of it should be started without the owner asking.

## Translations

Japanese and German for everything new, in one round. `docs/TRANSLATE-LATER.md` has the list; `npm run translate:list`
brings it up to date.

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

## Friend career record

Tap a friend and see their level, trophies and theme as a record, in the style of a Call of Duty career page. Never their days, tasks or history.

- Is the card in `profiles/{uid}` (name, icon, theme, level, four trophy counts) enough, or does it need more fields? More fields means new rules in `firestore.rules`, and every person must be able to switch them off.
- Which numbers say something without giving the day away? "Days finished" and "longest streak" already tell a friend a little about when somebody is active.
- Own record first (Settings → Account), and friends see the same page with less on it?
- Is there anything to compare, side by side, or does that turn a calm app into a race?
- What does a friend see of a person who hasn't opened the app for weeks?

## Edit as My day

My day (round 0.8) makes a whole plan with tiles. Edit is still the tree or timeline with an Add sheet. It could become the
same screen, starting with its tiles.

- What happens to the tree? Does it stay as a third view, or only for looking?
- Edit works on a draft with *Save*; My day changes the day at once. Which of the two stays, and what does somebody see who changed half a plan and left?
- Where do the parts of the day, breaks and the history of changes go?
- Is a day that is under way changed on the same screen, with the running task in it?

## "Same as last time"

One tap brings back the things of a similar day.

- Which day counts as similar: the same weekday, the last work day, or the one with the most in common after two taps?
- What is left out: things done only once, appointments with a fixed time, people and places, free time?
- Do the times come along, or only the things in their order?
- What happens to what is on the day already?

## Exact activities

Breakfast as making it and eating it, each with its own time.

- Are they steps with a length of their own, or tasks inside a task? Today what is inside takes no time of its own.
- What does a tile put on the day for somebody who wants it exact, and who decides that: a setting, or the activity itself?
- What is learned from the times: each part, or the whole?
- How does one row show two parts without getting tall on a phone?

## Pulling a row longer

Pulling the lower edge of a row to change its length, above all in Hours and 24h.

- The edge has to be big enough for a thumb without being in the way of scrolling and of holding a row to move it. Only on a row that was tapped?
- Steps of 5 or 15 minutes, and do the rows after it move along while it is pulled?
- What happens at a task with a fixed time, and at bedtime?
- Is there anything to pull in Activity, where the height says nothing about the time?

## Trackers: more than the strip

Under Focus there is one strip with every tracker that is switched on.

- The order: by hand, or what is logged most at this time of day first?
- Sizes: may one tracker (weight, a goal for water) take a whole row with its last days drawn in it?
- Which ones show: all that are on, or a choice of its own for Play? What happens with more than six?
- Does a tracker that was logged for today step back, or stay where it is so that the finger finds it?
