# Unattended run brief

Read `AGENTS.md` first. Where this file disagrees with "ask before building" or "small patches only", this file wins
for unattended runs only.

## Goal
The owner wants to use doneby every day, like any normal app, mostly on a phone. Refine what exists.
Do not add new features.

## How to run
- Start from `daily-driver`. Work on your own branch: `claude/<topic>` or `antigravity/<topic>`.
- Never commit to `main` or `daily-driver`. Never force-push or delete branches.
- Do not stop to ask questions. Take the easiest-to-undo option and note it in your report.
- Leave anything that deletes data, changes storage keys or file format, costs money or adds a dependency.
  Note it under "needs your decision".
- One fix per commit. Run `npm test`, `npm run build` and `npm run format:check`, and check 390px and 1280px,
  light and dark.
- The repo is public: no personal data.

## Work queue
Claude: phone layout bugs in `REPORT.md` ("Layout & phone notes"), and the size description overlapping the size
buttons in Add → create your own.
Antigravity: "Confusing Steps & UX Friction" in `REPORT.md` (first-time user). Avoid `src/features/spine/`.

## Finish
Write `reports/<branch-name-with-dashes>.md`, under one phone screen: what changed, how it was checked,
needs your decision. Push your branch.

## Owner's own complaints (these go first)
- (add here)
