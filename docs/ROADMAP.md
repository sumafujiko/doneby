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
