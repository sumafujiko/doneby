# AGENTS.md — start here

These instructions are for any AI agent (Claude, Codex, Cursor and so on) working on **doneby**. Read this file first, then `docs/SPEC.md`.

## What this is

**doneby** (logo: `done/by`, always lowercase and one word) is a one-page daily planner. It is built around one question:

> **What time will I be done if I do everything I want to do today?**

The owner is GitHub user `sumafujiko`. He is not a professional developer (a beginner, though he can read code), so explain things in plain words.

## How the owner likes to work

- **Ask before building when the intent is unclear.** Use at most 4 short multiple-choice questions, then confirm the goal in one line and start. Go for what he actually wants, not just the literal words. He often dictates by voice, so expect rambly messages with transcription errors.
- **Point out gaps and problems he hasn't noticed** before he runs into them.
- **Never delete data or make irreversible changes without explaining and asking first.**
- **Say which parts he can do himself** with a script or by hand, and which parts need an agent.
- **Keep reports short.** Say what changed, how it was checked, and one next step. No recaps.
- **Test before saying something is done.** Use a headless browser with screenshots at a phone size (390px) and a PC size (1280px), in light and dark. Say plainly what you couldn't test, for example touch drag on a real phone.

## Repo layout (today)

```
index.html            the page's HTML
src/main.ts           entry; src/app.ts is start-up (load, wire buttons, first render)
src/core/             typed, no DOM: data types, plan maths, storage, modules, the doneby file format
src/features/<area>/  one folder per area of the page, each with its .ts and .css:
                      head, now, spine, list, sheets, settings, modules (editor), stats (dashboard), coffee, notes, io (import/export)
src/fx/               animations, sounds, the dot field
src/styles/           tokens.css (colours, easing), base.css (page basics + shared look), index.css (import order)
schema/               doneby.schema.json, the file format for agents and imports
examples/             example .doneby.json plans (generic, no personal data)
public/               manifest, icons, service worker (PWA), llms.txt
docs/FOR-AGENTS.md    guide for AI agents: planning a day, every field, reading exports
vite.config.ts        build config
package.json          scripts: npm run dev / build / typecheck / test / check:examples / format
README.md             public description
AGENTS.md             this file
CLAUDE.md             points here
docs/SPEC.md          full spec, design language, data model, decisions, roadmap
docs/ARCHITECTURE.md  the Vite + TypeScript move: target structure, mods, steps
.claude/launch.json   dev server for Claude's browser preview
```

**CSS:** two cascade layers. `base` is layout and behaviour; `look` is the square, terminal-style design and always wins over `base` whatever the selector, so never use `!important`. Dots are square pixels, never circles; no rounded corners. Run `npm run format` before committing.

**Reps:** change a card's reps only through `src/core/reps.ts` (tests in `tests/reps.test.ts`, run `npm test`). New third-party fonts or assets go in `docs/ASSETS.md` with their licence first.

Node is installed on Windows (`C:\Program Files\nodejs`). Run `npm run dev` for the dev server and `npm run build` to check types and build into `dist/`.

## Two copies of the app

1. **This repo**, the public and generic version. It has no personal data, and outside Claude it runs local-only with `localStorage`. This is what new users get.
2. **A private, pinned Claude artifact.** This is the owner's daily driver, published through the claude-artifacts tools (slug `716e0f0b-66c3-457c-81d9-7f1f45627f34`). It is the same code plus a one-time migration that keeps his personal starter items. In there the app uses the Claude runtime: `claude.use('db')` for synced storage, `'dictation'`, `'sample'` and `'downloads'`. Every call is wrapped in try/catch, so the same file runs anywhere.

Some changes apply to both copies (bug fixes, UI). For those, change the repo `index.html`, then port the same edit to the artifact, or ask the owner whether he wants it ported. **Never commit personal data**: no names of real places or people, no cafés, no personal routines, no file paths from his PC.

## Rules for code changes

- The Vite + TypeScript move is in progress (see `docs/ARCHITECTURE.md`). Each step must leave the app working exactly as before. Storage keys, field names and card keys (`brk`, `shower`, `read`…) never change, so existing data and the artifact keep working.
- Make small, incremental patches, and keep backups. Don't rewrite large sections without asking.
- Rows are rendered with keyed reconciliation (`renderList` + `rowCache`). Don't replace it with innerHTML rebuilds, because that causes a visible "refresh" flash the owner hates.
- Any action in a sheet (modal) that changes the day must set `pendingRender=true` before `closeSheet()`.
- The app has its **own** motion setting (smooth or reduced) and deliberately **ignores the OS reduced-motion setting**. The owner's PC has OS reduced motion turned on, and following it killed every animation. Don't "fix" this.
- Commit messages should be short and in plain English.
