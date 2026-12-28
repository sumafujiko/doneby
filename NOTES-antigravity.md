# Notes from Antigravity (`antigravity/work`)

Summary of boundary decisions, integration hooks for merging with `claude/work`, and issues noticed during implementation.

## Data-layer boundary (respected)

None of Claude's files (`SCHEMA.md`, `schema/`, `examples/`, `docs/FOR-AGENTS.md`, `public/llms.txt`, `src/features/io/`, or Claude's `src/core/` modules) were modified.

- **Import preview & re-import diff (`src/features/io/io.ts`):** Owned by Claude (`MASTER.md` #23, #24, #25). Left untouched so there are zero merge conflicts.
- **UI adapter (`src/features/taskMeta.ts`):** Because `antigravity/work` was branched from `origin/claude/work` at `89d92f9` (before Claude's `src/core/taskType.ts` and `CORE_IDS` landed), `src/features/taskMeta.ts` provides a clean UI-side fallback matching `SCHEMA.md` v2 (`CORE_ACTIVITY_IDS`, `CORE_PRESETS`, `itemType`, `moduleType`, `counterOf`, `bumpCounter`, `applyTemplateExtras`).
  - **After merging `claude/work`:** `src/features/taskMeta.ts` can delegate directly to `CORE_IDS` (`src/core/content.ts`), `typeOf` and `addCount` (`src/core/taskType.ts`), and native `Item` / `Module` v2 fields (`type`, `goal`, `unit`, `count`) in ~5 lines without changing any feature UI callers.

## Spec / Prompt notes & conflicts

1. **History is read-only (`MASTER.md` #20 vs owner instruction):**
   - `MASTER.md` #20 listed *"A missed task on a past day can't be marked done"*, while the owner's build instruction explicitly decided **"History is read-only."**
   - Followed **"History is read-only."** consistently across the entire UI:
     - Past-day spine is view-only (no drag, snip, resize, add, checklist toggles, counter steps, or inline edits).
     - Past-day Wake-up and Bedtime caps ignore taps (`MASTER.md` #32).
     - Past-day `≡ list` hides quick-add, renders read-only spans instead of inputs, disables tick/undo/fix/reorder/remove buttons, and closes the list editor.
     - Past-day notes (`#wrapNote`, `#tidy`) are `readOnly` and coffee buttons are disabled.
     - Past-day banner and leaf modal clearly say *"This day is over. History is read-only."*

2. **Non-ASCII activity names/keys in Module Creator (`MASTER.md` #15 + #27):**
   - Because `src/core/format.ts` (Claude's file) currently still rejects non-ASCII `id` and `fields[].key` until `claude/work` lands #15, `src/features/modules/modules.ts` always recomputes `id` on new modules (fixing the permanently bricked form) and falls back to an ASCII-safe slug/key so saving works right now in Japanese/German/Cyrillic too. Once Claude's #15 lands, `asciiSlug` / `keyOf` can allow full Unicode slugs/keys directly.

3. **HTML escaping in `src/features/spine/draft.ts` (`MASTER.md` #21):**
   - Left untouched because `MASTER.md` line 19 assigns #21 (`draft.ts`) to Claude. Note that when `openPlayPick` loads a `SavedPlan`, `draft.ts` calls `fromTpl(p.items)` which does not yet invoke `applyTemplateExtras` for `atHm`/`tag`/`tagUrl` — worth wiring in `draft.ts` after Claude merges #21 so `openPlayPick` also restores saved fixed times & tags (`MASTER.md` #31 works in `Saved plans and groups` Load/Append already).

4. **Module `type`, `goal`, `unit` persistence until `claude/work` lands `src/core/format.ts` v2:**
   - `src/features/modules/modules.ts` saves `type`, `goal`, `unit` onto user modules (`Settings.mods`). Existing `checkFile()` in `src/core/format.ts` ignores unknown extra properties on `Module`, so these fields save cleanly today and will immediately validate against v2 schema once `claude/work` merges.

5. **Saved plans (`src/core/plans.ts`, `MASTER.md` #31):**
   - `itemToTemplate()` now preserves `tag`, `tagUrl`, pinned start time (`atHm` as `"HH:MM"`), `checks`, `rar`, `type`, `goal`, and `unit`, and `src/features/plans/plans.ts` restores them on Load and Append.
   - Because `src/core/types.ts` is Claude's file, `CardTpl` was extended via a local intersection type rather than editing `types.ts`. Adding optional `tag?: string`, `tagUrl?: string`, `atHm?: string`, `type?: TaskType`, `goal?: number`, `unit?: string` to `CardTpl` in `src/core/types.ts` on merge will remove the intersection casts.
