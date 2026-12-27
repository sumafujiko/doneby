# UX round: make doneby foolproof

Read `AGENTS.md` first. For unattended runs this file wins where they differ: do not stop to ask questions, and
larger UI changes are allowed. Never change storage keys or the file format, never delete user data, add no
dependencies, and keep personal data out (public repo).

The reader is someone who has never seen the app and knows nothing about how it works inside.

## Order of work (builder)
1. **Merge `origin/main` into your branch.** It has 8 commits `daily-driver` lacks and about 16 files conflict.
   Keep both sides' features. List every feature from those commits and check each one still works.
2. **Blind audit. Do not open `docs/OWNER_CHECK.md` yet.** Use the app as a first-time user at 390px and 1280px,
   light and dark, with touch and mouse. Visit every view, mode, size, zoom and empty state. Screenshot as you go.
   Write `reports/ux-audit.md`: what a user expects, what happens, severity. Cover bugs, inconsistency, art and
   layout that change between views or sizes, gestures, scrolling, how obvious the current mode and time are.
3. **Then read `docs/OWNER_CHECK.md`.** Record which of those points your audit had already found. For each miss,
   say why, and search again for others of the same kind.
4. **Fix**, worst first, one fix per commit. Run tests, build, format check and screenshots.

## Direct instruction
Remove the "+ Add something" button at the bottom. First make sure every state, including an empty day, still has
an obvious way to add.

## Finish
`reports/ux-round.md`, under two phone screens: before/after screenshots, what you decided and why, what is left.
