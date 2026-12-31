# Translate later

Texts without Japanese and German. The app shows them in English until one later round does them all.
Written by `npm run translate:list` (also part of `npm run build`); don't edit it by hand.

To translate: add a row `'English': ['Japanese', 'German']` to `src/core/texts.ts`, keep every `{placeholder}`, and run
the script again. Labels go into `src/core/i18n.ts`, patch notes into their own file in `changes/`.

**34 texts, 0 labels, 1 patch notes.**

## built-in names

- `Meal`
- `Snack`
- `Course`
- `Email`
- `Paperwork`
- `Finances`
- `Drawing`
- `Crafts`
- `Commute`
- `Post`
- `Podcast`
- `TV`

## src/features/details/howLong.ts

- `how long it took isn’t known`

## src/features/friends/friends.ts

- `No username yet`
- `Friends find you by it. 3 to 20 characters: a to z, digits and _.`
- `This is your current username.`
- `Taken`
- `Checking…`
- `Free`
- `Saving…`
- `Username saved.`
- `Someone just took that name — try another one.`

## src/features/io/quickAsk.ts

- `How long will {name} take?`
- `When did {name} end?`
- `When is {name}?`
- `When did you get up?`
- `Quick check`
- `Skip all`
- `Another time`
- `Other length`

## src/features/onboarding/landing.ts

- `Example day: tap a task to finish it`
- `tap a task → it’s done`
- `Tap or press Space to finish it.`

## src/features/settings/whatsNew.ts

- `All changes`

## Patch notes (changes/)

- 2026-12-31-antigravity-3.md (ja, de)
