# Round 4 (Antigravity)

30 December 2026. All owned items (fixes, My data, activity library, tags with book search, and 4-persona testing) are done and on `main`.

## Done

1. **Fixes & pre-record history safety** (`0d59f6f`, `6ea4239`)
   - Stats now reads real session lengths from `sessionsFrom`, and subtasks linked to a `parent` are left out of totals, heatmaps, and insights.
   - Days saved before real-time recording existed (zero events recorded) keep their legacy `startAt`/`doneAt` or planned/rep minutes instead of showing as "not timed".
   - Settings says **"Copy the instructions"** instead of "Copy a planning prompt".
2. **Account menu wiring & My data page** (`6ea4239`)
   - Integrated and finished the `My data` page from `handover/my-data`, added missing English/Japanese/German translations, and deleted `handover/my-data` locally and on GitHub.
   - Account menu **Export** and **My data** now open the full-screen `My data` page directly; **Stats** works signed out.
   - **Export** supports Everything, Date range, One activity, and Coffee as both **CSV** and **Backup file (`.doneby.json`)**.
   - **Delete** supports a single task/session, a whole day, one activity's history, a tag, or everything — always with a clear inline confirmation ("Save a backup first" before deleting everything), an inline **Undo** bar, and cloud/device deletion marks (`dp-deleted`) so deleted items never return from another device.
3. **Activity library** (`00a7b7e`)
   - Expanded built-in activities to **66 neutral entries across 12 groups**: Hygiene, Home, Food & cooking, Movement, Mind, Study, Work, Creative, Social, Errands, Rest (incl. Nap), and Screens (TV, Gaming, YouTube, Doomscrolling).
   - Free-time groups (Rest, Screens) default to rarity `'routine'` (grey); all other built-ins default to `'steady'` (blue). Older saved card keys (such as `'Free time: games'`) still map cleanly to their activities.
   - Added live search (matches English, Japanese, German, and group names), **Favourites** (star button, synced across devices), **Recent** (derived from recent use + saved history), and category filter chips in `+ add`, the tree draft bubble, and Settings -> Activities. Every activity is editable.
4. **Tags, quick links, one-tap start, and book search** (`6ea4239`, `24a736d`)
   - Added stable tag IDs (`Tag.id`, `Item.tagId`) with **Rename** and **Merge** in `My data -> Tags`, so fixing a tag name updates how history reads everywhere without rewriting old day records.
   - Every built-in activity now ships with suggested quick tags/links (e.g. Reading has Lo-fi, ッツ Reader, Goodreads).
   - In Play mode, tapping any quick tag or link on the NOW card starts the day if needed, attaches the tag, starts the task timer in **one tap**, and opens any attached link.
   - For Reading / book activities, typing in the tag picker runs a live **Open Library** title search directly from the browser (verified `HTTP 200`, `access-control-allow-origin: *`, no API key). Picking a book once saves its title, Open Library link, and stable ID for one-tap reuse on future days.
5. **4-persona browser testing & bug fixes** (`acce8fb`)
   - Tested in fresh headless Chrome profiles at **390px phone** and **1280px PC**, in **light and dark** modes, as 4 invented people:
     - **Margaret (64, non-tech, 390px light):** welcome, onboarding, empty day, library search/favourites/recent, phone Tree vs Compact switch, Play mode, signed-out Account menu & Stats, My data delete & Undo.
     - **Kenji (29, 390px dark):** pasting an AI plan card (tree preview & `?` unconfirmed mark), live Open Library book search (`"Dune"` -> picked once -> saved link), one-tap start from Play NOW card, `"I'm behind"` recovery.
     - **Hannah (38, 390px light):** pre-record day (`2024-03-15`, zero events) verified to keep `1h 12m` with zero `"not timed"`, all 8 export downloads (4 scopes × CSV + backup), tag rename updating history, whole-day delete + deletion mark.
     - **David (44, 1280px PC light & dark):** 12-group library + rarities (`Doomscrolling` grey/routine + free band, `Deep work` blue/steady), light/dark switch, Settings copy check, Delete everything flow + "Save a backup first" + Undo.
   - **Fixed 3 UI bugs caught in screenshots:**
     1. Play-mode Undo toasts (`z-index: 90`) and `+20 XP` popups (`z-index: 80`) floated on top of full-screen **Stats** and **My data** (`z-index: 30`) — raised `.stats` to `95` (tooltips `96`).
     2. The inline tag / book search dropdown (`.tagPick`) was trapped inside its card's stacking context so rep boxes, start times, breaks, and later cards painted over it — elevated active `.row:has(.lfEd)` and prevented flexbox vertical shrinking of `.tpBook` rows.
     3. Library tiles in `+ add` now enforce `min-height: 70px` so the top-right details chevron and bottom-right favourite star never collide on short titles.
   - **Verified:** 400/400 unit tests, `npm run build`, `npm run format:check`, 0 console/runtime errors, 0px horizontal overflow on 390px and 1280px, and green GitHub Pages deploys.

## Not done

- **Real phone touch testing:** Touch swiping, dragging, and keyboard focus behaviour were tested in headless Chrome at 390px, not on a physical iOS/Android phone.
- **Live Google sign-in & two-device sync test:** Deletion propagation (`dp-deleted`) and tag/favourite sync merges are covered by unit tests and local storage checks, but not tested across two signed-in browsers against live Google Drive.
- **Live AI conversation test:** Pasted plan cards were written by hand to match the skill format rather than generated live inside ChatGPT/Claude/Gemini.

## Choices

- **Pre-record days detection (`isPreRecordDay`):** Any day with zero recorded events is treated as pre-record and uses its legacy `startAt`/`doneAt` or planned/rep lengths in Stats and My data. Once a day has recorded events, Stats uses real session times from `sessionsFrom`.
- **Book search API:** Chose **Open Library** (`openlibrary.org/search.json`) over Google Books because it requires no API key, returns `access-control-allow-origin: *`, responds in under a second from browsers, and gives stable work URLs (`https://openlibrary.org/works/...`). When offline, the picker quietly says so and lets you press Enter to save what you typed.
- **Free-time rarities:** Mapped `Rest` and `Screens` groups to `'routine'` (grey) and all other 10 groups to `'steady'` (blue), while keeping legacy card keys (`read`, `brk`, `walk`, `games`, etc.) intact so existing days and stats stay unbroken.
- **Stable tag IDs without rewriting history:** Renaming or merging a tag updates `Settings.tags` (and alias mapping) rather than rewriting past `dp-YYYY-MM-DD` day files, honouring the rule that the app never rewrites history.
- **One-tap quick tags/links:** Clicking a quick tag/link on the Play NOW card both attaches the tag and starts the timer immediately (starting the day first if it hasn't started), so one tap gets you straight into the activity.
- **Stats/My data layering:** Kept My data's Undo bar inline inside `#mydata` rather than using `#snipToast`, so raising `.stats` above Play-mode toasts cleanly hides background Play notifications without hiding My data's own Undo.

## Top 5 problems

1. **Steep first-run path for a non-tech phone user.** A 64-year-old user with no tech background goes through a welcome page, then an onboarding sheet, and on a phone Edit mode opens in `// list` where the button to see the tree is small inside the `// plan` header. It works once learned, but a gentler "add 2–3 things -> Start my day" path would help beginners.
2. **Two bottom banners stack on a phone right after pasting a plan.** On 390px screens, the one-time `"Set up your AI once…"` offer (`#suOffer`) and `"Plan imported [Undo]"` toast appear together and cover a large slice of the screen; `#suOffer` is also hardcoded in English rather than using `tx(...)`.
3. **`"I'm behind"` baseline and ordering on already-late imported plans.** When a freshly pasted plan already ends past bedtime (`+36m past bed`), `"I'm behind"` still reports `"as planned or earlier"` (because `plannedEnd` matches the already-late finish) and can suggest skipping blue/purple tasks ahead of a grey task sitting past bedtime.
4. **Book search only appears in the tree's inline tag editor.** Users who edit a Reading task inside the phone `// list` drawer or the task details sheet don't get the live Open Library dropdown unless they tap `+ tag` on the tree leaf itself.
5. **Builds dirty Claude-owned skill files.** Running `npm run build` runs `scripts/make-skill.mjs`, which rewrites `public/skill/doneby-planner.txt`, `public/skill/meta.json`, and `src/features/setup/skillMeta.ts` even when nothing in the skill changed, creating noise during unrelated commits.
