# Round Small Fixes (`2026-12-31`, `0.2.0` Alder)

## Done

1. **Footer on short pages** (`src/features/spine/spine.css`, `src/styles/base.css`)
   - Restored `margin-top: auto` on `.foot` and added `grid-template-rows: minmax(min-content, 1fr)` on desktop Play's `main.wrap` grid.
   - Verified `0px` gap to the bottom of the `900px` window on every short tab and Settings page (`Edit`, `Play`, `History`, `Account & sync`, `Plans & AI`, `Help`) and natural placement right after content on long pages (`Stats`, `Look`, `Day`, `My data`, `What's new`), at both `1440×900` and `390×844`.

2. **Phone keyboard in Settings** (`src/features/settings/settings.ts`)
   - Guarded the `resize` and `matchMedia('(max-width: 719px)')` listener so Settings only redraws when crossing the `720px` phone/PC boundary—never on virtual keyboard height changes.
   - Guarded both breakpoint changes and `onSyncChange` / `onSocialChange` redraws so `draw()` never runs while a text field inside Settings has focus; any needed redraw queues and runs cleanly once focus leaves the field.

3. **Username sheet** (`src/features/friends/friends.ts`, `src/features/friends/social.ts`, `src/features/friends/friends.css`)
   - Account & sync now shows the username as one calm row (`@name` or `No username yet`) with a **Change** button.
   - **Change** opens a small dedicated sheet (`openNameSheet`) with live debounced checks (`360ms`) showing **Free**, **Taken**, or the validation reason while typing.
   - Server rules were left untouched; if someone takes the name in the same second on Save, the sheet stays open, keeps what was typed, and says so kindly.

4. **What's new & `0.2.0` Alder** (`src/features/settings/changelog.ts`, `src/features/settings/whatsNew.ts`, `src/features/settings/settings.css`, `src/styles/fold.css`, `changes/README.md`, `changes/*.md`, `package.json`, `tests/changelog.test.ts`)
   - Added A–Z tree release naming (`Alder · 0.2`, `Birch · 0.3`, `Cedar · 0.4`, …; older entries stay `0.1`), bumped `package.json` to `0.2.0`, and documented the naming rule, three-line limit, and English-only rule in `changes/README.md`.
   - Redesigned What's new across the full width: large newest card on top with a pixel tree picture, older updates in responsive multi-column cards below, at most three short highlight lines (`New`, `Better`, `Fixed`), everything else behind **All changes** (animated `<details>`), real bold rendering instead of raw `**`, English fallback when Japanese/German are omitted, and shortened existing English entries.

5. **Settings page widths** (`src/features/settings/settings.ts`, `src/features/settings/settings.css`)
   - Balanced **Day**, **Plans & AI**, and **My data** into two level full-width columns with the most used actions first and zero options removed.
   - Left **Account & sync**'s layout, `openReset`, `replaceToday`, and the **Things I count** tile untouched.

## Not done / Couldn't test

- **Live Firestore username checks & race condition**: Verified the sheet logic, validation, and build locally; could not exercise live Firestore `names/{name}` reads/writes or an actual physical phone keyboard without a signed-in device.
- **Light mode, Japanese, and German**: Skipped checking per current rules (existing support left intact).

## What to test

1. Open **History**, **Settings → Account & sync**, and **Settings → Plans & AI** on desktop and confirm the footer sits cleanly at the bottom of the window.
2. On your phone, tap into **Day** time inputs and **Account → Change** (username sheet): confirm the keyboard stays open while typing and live status shows **Free**, **Taken**, or what is wrong after a short pause.
3. Open **Settings → What's new**: confirm **Alder · 0.2** sits full width on top, older updates form neat columns below, no raw `**` appears, and **All changes** unfolds smoothly.
4. Check **Settings → Day**, **Plans & AI**, and **My data** on desktop to confirm the two columns end nearly level with no dead holes.
