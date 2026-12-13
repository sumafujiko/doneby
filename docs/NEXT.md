# Next phases: plans, breaks, history and languages (Phases 7–10)

All 6 phases of `docs/TREE.md` (core tree, visual system, modules + Coffee module, themes & rarity, and Play mode)
are complete on `main`. This file is the roadmap for the next four feature phases, keeping the same conventions:
additive storage only, pure `src/core/` logic with `node --test` unit tests, zero `!important`, square pixels,
and headless browser verification at 390px and 1280px in light and dark.

---

## Phase 7 — Saved reusable plans & tree groups (done)

- **Saved reusable plans (`Settings.plans[]`):** save today as a named day template (e.g. *Workday*, *Gym day*,
  *Weekend*) with its order, sizes, lengths, reps, rests, breaks and sides. Load (replace today, with safety
  confirm when today has progress) or append any saved plan in one tap, including straight from an empty day.
- **Tree groups (`Settings.groups[]`):** reusable named activity bundles (e.g. *Morning routine* = Breakfast +
  Shower + Morning walk), resolving open question 1 in `docs/TREE.md`. Includes built-in starter groups plus
  building your own groups from today's leaves, one-tap drop onto the spine, and a quiet pixel group tag on
  grouped leaves (`Item.group`).
- Core logic in `src/core/plans.ts`, unit tests in `tests/plans.test.ts`, UI in `src/features/plans/`.

## Phase 8 — Interactive pixel break/recovery nodes & first-time onboarding (done)

- **Feathered wake/finish sky dissolves:** soft horizontal fade masks on `.capS::before` and `.capE::before` so sunrise/sunset pixel dissolves never cut off hard on the left and right.
- **Break & recovery nodes (`core/breaks.ts`, `spine/breaks.css`, tested in `tests/breaks.test.ts`):** pixel icons and recovery types (*Break*, *Stretch*, *Water*, *Fresh air*, *Eyes off*, stored as additive `Item.gbt`), interactive **pixel scissors snip button (`.bsnip`)** with a stepped blade-cut & pixel-spark animation + snip sound (`fx/sound.ts`) to delete any break (`gb: 0`), quiet `+ break` restore seam in Edit mode, and passing recovery prompts directly into Play mode's break countdown.
- **First-time onboarding (`features/onboarding/`):** skippable 3-step square-pixel tour opening once for brand-new empty workspaces (`Settings.onboarded`), with one-tap *Drop Morning routine* or *Start empty*, and replayable anytime via Settings → *Quick tour*.

## Phase 9 — Calendar & historical day viewer

- **Monthly pixel calendar heatmap** inside Stats (and clickable from the top-bar date): each day shaded by
  completion / time spent, with current & longest streaks.
- **Historical day viewer:** click any past day to inspect a clean read-only snapshot (planned vs finished times,
  completed/skipped leaves, tracked details, and notes) without mutating historical records.
- **Universal detail stats:** summarize numeric & tag details across any module (e.g. total km run, cups of
  coffee, books read) from saved days.

## Phase 10 — Internationalisation (English, Japanese, German)

- Lightweight, zero-dependency i18n dictionary (`src/core/i18n.ts`) supporting English (`en`), Japanese (`ja`),
  and German (`de`), stored in `Settings.lang` with a live language switcher in Settings and locale-aware dates.
- Automated test ensuring every translation key is present across all supported locales.

---

## Deferred until after features land

- Dedicated polish & tech-debt pass: slimming and deduplicating `src/features/spine/spine.css` and removing the
  last two legacy `!important` lines.
- Checklists on leaves (as an alternative to reps) and XP / unlockable themes (future Phase 11+).
- Native Windows & mobile port via Tauri (only after the web app feature set is complete).
