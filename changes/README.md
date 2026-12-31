# Patch Notes (`changes/`)

Every round adds one Markdown file here so **Settings → What's new** can build release notes automatically for users in English, Japanese, and German.

## Naming

One file per round:

```text
changes/YYYY-MM-DD-<short-name>.md
```

Examples: `changes/2026-12-30-planning.md`, `changes/2026-12-31-antigravity.md`, `changes/2026-12-31-claude.md`.

If two rounds land on the same day, give each its own short name so files never overwrite each other.

## Format

Use YAML frontmatter at the top, followed by `## en`, `## ja`, and `## de` sections. Inside each language, group items under `### New`, `### Better`, and `### Fixed` (omit any empty group). Write in plain, everyday words that a non-developer can read quickly—no file names, commit hashes, or code terms.

```markdown
---
date: 2026-12-31
version: 0.1.0
build: 42
title:
  en: Cleaner tree and calmer focus
  ja: ツリーの見直しと集中画面の整理
  de: Klarerer Baum und ruhigerer Fokus
---

## en

### New
- Opening a day in History now shows its timeline alongside its tree.

### Better
- The Focus panel stays centred beside the tree on desktop.

### Fixed
- Filling tasks now appear as visible leaves on the tree.

## ja

### New
- 記録から1日を開くと、タイムラインとツリーを並べて見られるようになりました。

### Better
- PCでは集中パネルがツリーの横で中央に表示されるようになりました。

### Fixed
- すき間を埋めるタスクもツリー上で葉として見えるようになりました。

## de

### New
- Beim Öffnen eines Tages im Verlauf erscheinen Zeitleiste und Baum nebeneinander.

### Better
- Am PC bleibt das Fokus-Feld mittig neben dem Baum.

### Fixed
- Füllaufgaben erscheinen im Baum wieder als sichtbare Blätter.
```

## Rules

- **Frontmatter fields:**
  - `date`: `YYYY-MM-DD` (used to sort newest first; files on the same date sort by `build` descending, then filename).
  - `version`: app semver from `package.json` (e.g. `0.1.0`).
  - `build`: integer build/round number (monotonically increasing; optional, defaults to `0`).
  - `title`: short plain title in `en`, `ja`, and `de`.
- **Languages:** always include `## en`, `## ja`, and `## de`.
- **Groups:** always keep the exact English headings `### New`, `### Better`, `### Fixed` inside every language section (the app translates the group headers itself).
- **Bullets:** start each entry with `- ` on a single line. Keep each bullet to one short sentence.
- **No personal data:** never mention real people, places, cafés, or local paths.
