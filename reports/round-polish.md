# Round Polish — Summary

All 6 items were built, tested, and pushed to `main` in order. Every commit passed unit tests (424/424), TypeScript + Vite build, and Prettier checks, and was verified in headless Chrome at phone size (390×844 touch) and PC size (1280×800), in English and Japanese, in both light and dark themes.

## Done

1. **Settings as a Fifth Tab** (`127e99a`)
   - Added **Settings** (`設定`) as a fifth tab after Stats (`Edit | Play | Inventory | Stats | Settings`), included in `Q`/`E`, `L1`/`R1`, arrow-key, and swipe navigation.
   - **Desktop (`>=720px`)**: game-menu layout with a vertical section rail on the left (`Account & sync`, `Look`, `Day`, `Plans & AI`, `My data`) and the active section content on the right.
   - **Phone (`<720px`)**: vertical section list that swishes horizontally into each section with a **‹ Back to Settings** header.
   - Tapping the avatar button (`#menuBtn`) jumps straight to **Settings → Account & sync** (no floating popover).
   - **My data** mounts inline inside **Settings → My data** (no modal sheet ever opens underneath the current screen).

2. **Directional Horizontal Motion** (`d544a14`)
   - Added a shared `slideIn()` helper (`src/fx/slide.ts`, 150ms cubic-bezier, skipped automatically when the app's reduced-motion setting is on).
   - Wired directional horizontal slides across every sub-view transition: **Edit Tree ↔ List**, **Play Focus ↔ List**, **Inventory Calendar ↔ Day ↔ Raw records** (converted Inventory day and raw views to inline sliding sub-views), **Stats Overview ↔ Detail**, and **Settings List ↔ Section**.

3. **Play Polish, Celebrations & 3 Original Sounds** (`48de73b`)
   - Opened up **Play Focus** by removing the outer card border, corner brackets, and timer box, enlarging the dot-matrix clock, and softening `✦ Magic edit` and `⋯ more` into borderless secondary controls.
   - Added non-blocking (`pointer-events: none`) celebration moments: finishing a task triggers a crisp square-pixel burst + sound; finishing the final task of the day triggers a multi-wave burst, a `DONE/BY ✓` pixel stamp, and a fuller finale chord. Neither blocks the next tap.
   - Built three original Web Audio synthesized sound packs in `src/fx/sound.ts` — **Glass** (`chime`), **Arcade** (`pixel`), and **Marimba** (`wood`) — plus **Mute**, selectable in **Settings → Look** with instant preview on tap.

4. **Touch-First Edit List** (`7444a1e`)
   - Redesigned **Edit → List** rows around clear tappable controls instead of text lines: a reorder grip (`⋮⋮`), a tappable task-name button, a tappable length pill (opening an inline `−5 / 10m 15m 25m 30m 45m 60m / +5` touch tray), and a tappable time pill (opening an inline `follows on` / native time picker tray).
   - Redesigned the bottom add bar into large touch inputs (**Task name**, tappable length chip, optional start time, **+ Add**, **+ pick**).
   - Every change saves and clears the row cache immediately so **Edit List** and **Edit Tree** stay live-synced in both directions.

5. **Clean Up** (`9a66c35`)
   - Pinned the footer (year, name, GitHub link) to the bottom of the viewport via flex-column layout so it never rides up on shorter desktop screens.
   - Replaced `"表で見る"` / `"Show as a table"` in Stats with a clear bordered button: **View all records ({n})** / **すべての記録を一覧で見る（{n}件）** / **Alle Einträge ansehen ({n})**.
   - Hidden `Q`/`E` and controller hints by default; they appear only while a keyboard or controller is actively used (clearing on pointer tap/click or after a short idle timeout), plus once as a brief first-time hint on desktop.

6. **First Screen, Landing Page & Begin Your Day** (`87f2771` + mobile JA slogan wrap fix)
   - Stripped the old landing copy, 01/02/03 feature boxes, and footer claim line down to a much larger `done/by` dot-matrix logo, one honest slogan (**See when your day ends.** / **今日の終わりが、ひと目でわかる。**), one primary **Get started →** button, and one quiet **Paste an AI plan** link (keeping the live swipeable demo).
   - On phones (`<720px`), the hero fills a centred `100dvh` launch screen so opening the page feels like launching a native app, with the live demo neatly below.
   - Simplified **Begin your day** to match: unboxed centred layout with the `done/by` mark, quiet date, heading, one red **✦ Plan with AI** button, and one quiet underlined **Edit it myself** link, hiding the empty `--:--` hero clock above it.

## Two other slogan options

1. **One finish time for your whole day.** (`1日ぜんぶの完了時刻を、ひとつに。`)
2. **Plan your day, know when you’re free.** (`予定を組めば、自由な時間がわかる。`)

## Not done

- **Real physical phone testing** (real finger swipes, drag reordering on a touchscreen, and real speaker playback of the three Web Audio sound packs on iOS/Android) could not be tested in headless Chrome.
- **Physical game controller hardware** (`L1`/`R1` gamepad polling) was verified through the existing input-hint CSS/state hooks, not with a plugged-in controller.
- **Real Google sign-in / live Firestore sync** was intentionally not touched; **Begin your day** was tested locally using the saved sync flag.

## Choices

- **Default sound pack**: defaulted to **Glass** (`chime`) with a one-tap **Mute** option right beside **Glass / Arcade / Marimba** in **Settings → Look**; muting silences both task/day celebration sounds and timer finish chimes.
- **Inventory sub-views**: converted Inventory's read-only Day view and Raw records view from bottom sheets to inline sub-views inside `#inventory` so they slide horizontally like Stats and Settings instead of stacking modals.
- **JA launch slogan fit**: added `text-wrap: balance; word-break: auto-phrase;` and fluid mobile sizing (`clamp(16px, 4.4vw, 19px)`) so `今日の終わりが、ひと目でわかる。` stays cleanly on one line at 390px without an orphan character.
