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

## Making a whole plan by hand

Round 0.7 made adding one task quick (type, Enter). Making a whole day without an AI is still one task after the other.

- Is it one text field where each line becomes a task, or the tree with an open place under every leaf?
- How much is guessed from the days before: a start from "a usual Tuesday", with things to take out instead of to put in?
- Where are times set: while typing ("Lunch 12:30"), by dragging, or not at all until the day runs?
- Does it replace the library part in Edit (*From my library*), or stand beside it?
- What is the smallest plan that is worth making by hand? Three tasks may not need a screen of their own.

## Trackers: more than the strip

Under Focus there is one strip with every tracker that is switched on.

- The order: by hand, or what is logged most at this time of day first?
- Sizes: may one tracker (weight, a goal for water) take a whole row with its last days drawn in it?
- Which ones show: all that are on, or a choice of its own for Play? What happens with more than six?
- Does a tracker that was logged for today step back, or stay where it is so that the finger finds it?
