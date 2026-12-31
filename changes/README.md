# Patch Notes (`changes/`)

Every round adds one Markdown file here so **Settings → What's new** stays current.

## Naming & Version Rules

- **Version numbers:** bump the minor version each round (`0.2`, `0.3`, `0.4`…). Earlier initial rounds stay under `0.1`.
- **Tree names (A to Z):** every round from `0.2` onward has a tree name in alphabetical order:
  - `0.2` **Alder**
  - `0.3` **Birch**
  - `0.4` **Cedar**
  - `0.5` **Dogwood**, `0.6` **Elm**, `0.7` **Fir**, …
  - What's new displays this as `Alder · 0.2`. You may set `codename: Alder` in frontmatter, or leave it out and the app picks the tree name from the version automatically.
- **File name:** one file per round, `changes/YYYY-MM-DD-<short-name>.md`. If two agents land in the same round, give each file its own short name.

## Writing Rules

- **Three-line highlight limit:** What's new shows each update with one picture/icon, its name, and **at most three short lines**—the first item from `New`, the first from `Better`, and the first from `Fixed`. Put the headline change first in each group; everything else folds cleanly behind **All changes**.
- **English only for now:** write only `## en` until the next translation pass. Any entry without `## ja` or `## de` automatically displays in English. Don't remove existing Japanese or German sections in older files.
- **Plain words:** short everyday sentences—no file paths, commit hashes, or code terms. `**bold**` is supported sparingly.
- **No personal data:** never mention real people, places, cafés, or local paths.

## Format

```markdown
---
date: 2026-12-31
version: 0.2.0
codename: Alder
build: 6
title:
  en: Five small fixes
---

## en

### New
- Username editing now lives in its own sheet with live availability checks.

### Better
- Footers stay at the bottom of the window on short pages.

### Fixed
- Phone keyboards stay open when typing in Settings.
```

## Frontmatter Fields

- `date`: `YYYY-MM-DD`
- `version`: semver matching `package.json` (e.g. `0.2.0`)
- `codename`: optional tree name (e.g. `Alder`); inferred from `0.2+` version if omitted
- `build`: optional integer to order multiple files on the same day
- `title`: `en` required (`ja` and `de` optional; missing languages fall back to English)
- Groups inside `## en` must use the exact headings `### New`, `### Better`, `### Fixed` (omit empty groups).
