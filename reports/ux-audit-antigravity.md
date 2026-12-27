# Blind UX Audit — done/by

- **Audited build:** `daily-driver` (`c582695`)
- **Method:** Used the live app from a blank first-time state (`localStorage` cleared) without reading `docs/OWNER_CHECK.md` or modifying any code.
- **Environments tested:**
  - Phone: `390×844` (2× pixel density, touch emulation), Light and Dark themes
  - Desktop: `1280×800` (mouse and keyboard), Light and Dark themes
  - Views, modes, and scales visited: Welcome landing page, 6-step setup wizard, 9-step post-setup guide quest, empty Edit mode, empty Play mode, empty List view, populated Tree view (Edit, Play, Preview), populated List view, `activity` / `day` / `24h` scales, `free` overlay, Tomorrow switch, Wake-up sheet, Bedtime sheet, Quick Day Builder, Add activity / Create your own popover, Plans & Tree Groups popover, Card editor, Break & recovery editor, Stats & History / Calendar, Collection (`architecture`, `skins`, `collection`), Settings, Edit Modules, and Japanese / German languages.
- **Not tested:** Real physical phone touch feel (e.g. thumb-drag ergonomics, iOS/Android virtual keyboard resizing, real mobile browser bottom bar), audio/timer chimes, and multi-day streaks accrued over real calendar days.

---

## Severity key

- **Critical** — Breaks a core task, hides or corrupts key information, or leaves the user stuck or misled about their mode or finish time.
- **High** — Causes major visual collision, confusion, or wasted effort on the main daily flow.
- **Medium** — Noticeable inconsistency, layout/art mismatch, or awkward interaction that slows down a new user.
- **Low** — Minor polish, copy, or edge-case issue.

---

## Top 5 takeaways for a first-time user

1. **Too many hoops before the app is usable.** A brand-new user passes through a Welcome page, a 6-step setup wizard, and then a 9-step guided quest (starting confusingly at "Step 3 / 9") — 15 screens in total. Even choosing "Skip setup" pops up another modal (`ONBOARDING SKIPPED`).
2. **The default `24h` view hides the plan and crushes cards.** Opening a populated day in the afternoon shows half a screen of empty midnight-to-noon space, while short cards (`10–15 min`) squash together until their borders and spine diamonds overlap into a tangled clump.
3. **Mode and time signals contradict each other.** Dropping a starter group while in Edit Mode silently switches to Play Mode; card timestamps lag behind the spine and `now` clock by 1 minute when the minute ticks; unset bedtimes still display `"7h 14m until bed"`; and finishing past bedtime collides `finish` directly on top of `bedtime`.
4. **Heavy visual and art drift between phone (390px) and desktop (1280px).** On desktop, the center vertical trunk slices straight through `wake up`, `Add your first activity`, `load a saved plan`, and spine timestamps, while `wake up` changes colour and position between empty, populated, phone, and desktop.
5. **Overlaps and broken closures across overlays.** `Escape` does not close Stats & History; the Preview banner covers the top-right header buttons on 390px; the empty List view truncates `"Nothing on the plan."` to `"Nothin..."`; and the Card and Break editors lack a Cancel or `×` close button.

---

## 1. Bugs (functional and visual collisions)

### 1.1 Dropping a starter tree group in Edit Mode silently switches to Play Mode
- **Severity:** Critical · **Where:** 390px & 1280px, Edit Mode, empty state
- **What a user expects:** While in Edit Mode, opening `load a saved plan or tree group` and clicking `+ Drop into today` adds those tasks to the plan and stays in Edit Mode so they can adjust the plan.
- **What happens:** The app silently switches from `EDIT MODE` to `PLAY MODE`, then interrupts with a `// START — When does your first activity start?` modal. Because the app is now in Play Mode, tapping a card on the tree no longer opens the editor, with no explanation.

### 1.2 Empty List view truncates `"Nothing on the plan."` to `"Nothin..."`
- **Severity:** High · **Where:** 390px, empty day, `≡ list` drawer
- **What a user expects:** Opening the list view on an empty day shows a clear, readable empty message (and ideally a way to add a task).
- **What happens:** Inside a large mostly blank white drawer, the message is squeezed into a narrow column and clipped with an ellipsis as **`Nothin...`**.

### 1.3 `finish` and `bedtime` collide into unreadable overlapping text when a plan runs past bedtime
- **Severity:** Critical · **Where:** 390px, populated day, `day` scale (finish time later than bedtime)
- **What a user expects:** When tasks run past bedtime, the finish line and bedtime marker stay separate and clearly warn how far over bedtime the plan goes.
- **What happens:** The `finish 13:47` row and `bedtime 13:00 48m over` row render directly on top of each other on the same line, smearing the two labels and times together. The animated `z` sleep particles also float over the group summary text above them.

### 1.4 Preview Mode banner overlaps the header buttons on phone
- **Severity:** High · **Where:** 390px, `▶ preview` mode
- **What a user expects:** Entering Preview Mode shows a clear status banner without hiding navigation or overlapping the top bar.
- **What happens:** The red-bordered `▶ preview 0/5 done [stop]` box sits directly on top of `LV 1` and the Collection button in the header and hangs past the header's bottom border.

### 1.5 Group summary bar overlaps the `5 min` break pill in `day` scale
- **Severity:** High · **Where:** 390px, `day` scale, Edit Mode with a grouped routine followed by another task
- **What a user expects:** The `◆ Morning routine · done by 13:40 · 0/3 [ungroup]` footer sits cleanly above the break before the next activity.
- **What happens:** The `[|| 5 min]` break pill and snip button collide directly on top of `done by 13:40`, obscuring the group's finish time.

### 1.6 Cards and spine nodes crush and overlap in `24h` scale (the default scale)
- **Severity:** Critical · **Where:** 390px & 1280px, light & dark, `24h` scale
- **What a user expects:** The default timeline view makes every planned task readable and tappable.
- **What happens:** Back-to-back short tasks (`10–15 min`) compress to ~20px high. Their red diamond nodes on the spine pile up into a solid red blob, card borders touch or overlap, task emojis disappear completely, and rep bars (`1 | 2 | 3`) lose their timestamps and press flush against the next card.

### 1.7 Sticky header finish clock clips mid-number while scrolling
- **Severity:** High · **Where:** 390px, light & dark, Edit & Play Mode when scrolling
- **What a user expects:** Scrolling past the hero shows the full compact finish time (e.g. `done/by 15:45`) cleanly beside the logo.
- **What happens:** The compact clock (`#miniT`) uses `overflow: hidden` with a slow `max-width` transition, causing clipped fragments like **`done/by 40:`** or **`done/by 15:1`** to appear on screen as you scroll or switch modes.

### 1.8 Play Mode card header strip cuts across the card title and finish time
- **Severity:** High · **Where:** 390px & 1280px, light & dark, Play Mode (`NOW · READY`, running `NOW`, `BREAK`, and `FINISHED EARLY`)
- **What a user expects:** The tinted top progress/accent bar sits cleanly above the card's heading.
- **What happens:** The red/green shaded top band slices straight through the top half of `> NOW · READY`, `> NOW 🍳 Breakfast`, `> BREAK · NEXT UP`, and the big `12:41` number in `FINISHED EARLY`.

### 1.9 `Escape` key does not close Stats & History
- **Severity:** High · **Where:** 1280px & 390px, full-screen `// stats & history` overlay (opened from `LV 1`, Stats icon, or the date button)
- **What a user expects:** Pressing `Escape` dismisses an open full-screen panel, matching how popovers behave.
- **What happens:** `Escape` does nothing; the overlay stays open until you click the `×` button. (Collection and Settings do close on `Escape`.)

### 1.10 Undo toast overlaps Play Mode buttons and appears over full-screen overlays
- **Severity:** Medium · **Where:** 390px, Play Mode after tapping `Done`
- **What a user expects:** The 5-second `Done: <task> [Undo]` toast floats in a clear spot without covering active controls or unrelated full-screen views.
- **What happens:** In the Break state it sits directly over `edit plan` and `+ add next`; in the All-Done state it covers the `// plan` toolbar; and if another panel is opened right after, the toast floats on top of it.

### 1.11 Break editor and Card editor have no Cancel or `×` close button
- **Severity:** High · **Where:** 390px & 1280px, Edit Mode (`Break & recovery` sheet and `Edit` card sheet)
- **What a user expects:** Every modal has an obvious way to close without saving (`×` or `Cancel`).
- **What happens:** Neither sheet has an `×` or `Cancel` button. In the Card editor, `Done` and `Remove from today` are buried at the bottom of a long scrolling form.

### 1.12 `Morning walk` text collides with its chevron button in the Add popover
- **Severity:** Medium · **Where:** 390px, `// add` popover (`general` tab)
- **What a user expects:** Activity names have breathing room before the `[▾]` expand button.
- **What happens:** `Morning walk` touches the left border of its `[▾]` button with zero gap.

### 1.13 `z z Z` sleep particles overlap the `finish` diamond
- **Severity:** Low · **Where:** 390px, empty day after onboarding and populated days near bedtime
- **What a user expects:** Bedtime animations stay around the bedtime marker.
- **What happens:** The floating `z` pixels drift upward onto the checkered red `finish` diamond and nearby group labels.

### 1.14 Settings button retains a stuck active red outline after closing
- **Severity:** Low · **Where:** 390px, header top-right (`#menuBtn`)
- **What a user expects:** Closing Settings returns the icon button to its normal resting look.
- **What happens:** The Settings icon stays framed in a red border even after switching modes or opening other views.

### 1.15 Landing page `▶ play` badge looks like a broken button
- **Severity:** Medium · **Where:** 390px & 1280px, first-time Welcome page demo card
- **What a user expects:** Because step `03 hit play` is shown right beside it and a real `↺` reset button sits next to it, clicking `▶ play` should play the demo.
- **What happens:** `▶ play` is a static, non-interactive badge. Clicking it does nothing.

---

## 2. How obvious the current mode and time are

### 2.1 Card timestamps and spine timestamps disagree by 1 minute
- **Severity:** Critical · **Where:** 1280px & 390px, populated day when the system clock advances a minute
- **What a user expects:** Every time displayed for the same activity matches across the hero, the `now` pill, the spine, and the card itself.
- **What happens:** When the clock ticked from `12:35` to `12:36`, the hero (`15:46`), `now` (`12:36`), and spine labels (`12:36`, `12:51`, `12:56`, `13:11`) updated, while the cards stayed at `12:35`, `12:55`, and `13:10`. Seeing `12:35` on a card right beside `now 12:36` undermines trust in the finish time.

### 2.2 Unset bedtime contradicts itself with `"7h 14m until bed"`
- **Severity:** High · **Where:** 390px & 1280px, populated day when onboarding was skipped (no bedtime set)
- **What a user expects:** If no bedtime is set (the cap literally reads `+ bedtime`), the app should not calculate hours until bed or paint a free-time band down to 23:00.
- **What happens:** Under `finish 15:45`, the app prints **`7h 14m until bed`** (and turning on `free` highlights `free · 7h 14m` down to 23:00) right above `+ bedtime`.

### 2.3 Past-bedtime overrun is off by 1 minute
- **Severity:** Medium · **Where:** 390px, finish `13:47` with bedtime `13:00`
- **What a user expects:** `13:47` minus `13:00` reads `47m over`.
- **What happens:** The bedtime row displays **`48m over`** while `finish` directly above displays `13:47`.

### 2.4 Small cards hide their duration in Tree view (even though the app's own preview shows it)
- **Severity:** High · **Where:** 390px & 1280px, Edit & Play Mode, `activity` / `day` / `24h` scales
- **What a user expects:** Every task card shows how long it takes (e.g. `15m`, `10m`) so you can see what makes up your finish time.
- **What happens:** Small cards like `Breakfast` and `Shower` show only their start time (`12:35`, `12:55`) and hide their duration (`15m`, `10m`). In `day` scale, even larger cards (`Lunch`, `30m`) hide their duration. Yet the preview diagram inside Collection shows `Breakfast 15m` clearly on the card.

### 2.5 `"TOTAL TIME: 55m logged"` reports planned time, not actual elapsed time
- **Severity:** Medium · **Where:** 390px, Play Mode `FINISHED EARLY` summary card
- **What a user expects:** "logged" time reflects how long the run actually took (here, 1 minute: `12:40` to `12:41`), or else is clearly labeled "planned".
- **What happens:** The summary says `started 12:40`, `finished 12:41`, `1h 5m ahead of target`, and simultaneously claims **`TOTAL TIME: 55m logged`**.

### 2.6 Switching to Play Mode jumps straight past the Play controls on phone and silently changes zoom
- **Severity:** High · **Where:** 390px, switching from Edit Mode (`day` scale) to `PLAY MODE`
- **What a user expects:** Tapping `PLAY MODE` keeps the main Play controls ("Start Breakfast" / timer) in view and keeps their chosen timeline zoom (or clearly explains the change).
- **What happens:** On phone, switching to Play Mode can leave the viewport scrolled down on the tree with the entire `NOW · READY` hero card off-screen above, and silently switches the scale from `day` to `activity` while hiding the `free`, `▶ preview`, and `↺ reset today` buttons.

### 2.7 Preview Mode highlights `■ PLAY MODE` in red
- **Severity:** Medium · **Where:** 390px & 1280px, `▶ preview`
- **What a user expects:** Preview Mode clearly looks like a safe dry-run distinct from real Play Mode.
- **What happens:** The mode toggle lights up `■ PLAY MODE` in bright red while a separate floating `preview` badge sits over the header, making it easy to think real progress is being recorded.

### 2.8 Unexplained golden pixel square on the `now` line
- **Severity:** Low · **Where:** 390px & 1280px, light & dark, populated Tree view
- **What a user expects:** Visual markers on the timeline have a clear meaning or tooltip.
- **What happens:** A lone blurry orange-yellow square floats on the far right edge of the horizontal line near `now` with no label or tooltip (representing sun position, which is not obvious to a newcomer).

### 2.9 Wake-up sheet asks for two separate blank times (`I woke up at` vs `Plan start on 24h clock`)
- **Severity:** Medium · **Where:** 390px & 1280px, tapping `wake up`
- **What a user expects:** One simple time picker for when the day starts.
- **What happens:** Two identical `--:--` inputs appear with subtle wording differences (`I woke up at (optional)` and `Plan start on 24h clock`), plus a primary red button reading `Add your first activity` even though the user tapped `wake up`.

---

## 3. First-time user flow & empty states

### 3.1 Fifteen screens of onboarding before a new user can simply plan
- **Severity:** High · **Where:** 390px & 1280px, fresh start
- **What a user expects:** Click "Get started" and immediately add a task or answer 1–2 quick questions.
- **What happens:**
  1. Welcome landing page (`01 map leaves`, `02 see done by`, `03 hit play`) → `Get started →`
  2. Immediately hits a **second** 3-bullet welcome modal (`01 · WELCOME`: `01 One live finish time`, `02 A pixel tree of your day`, `03 Play it through`) repeating the same pitch, followed by 5 more wizard steps (`02 Focus`, `03 Daylight`, `04 Wake & Bed`, `05 Wake Tracking`, `06 Fixed Blocks`).
  3. Clicking `Continue to tree →` launches a **9-step guided quest** that inexplicably starts at **`STEP 3 / 9 · FIRST ACTIVITY`** (never showing steps 1–2) and gives two competing buttons (`+ Create setup leaf` inside the guide card and the glowing `+` box below).
  4. Even clicking `Skip setup` at Step 1 triggers another red-bordered `ONBOARDING SKIPPED` popup covering the bottom half of the phone screen.

### 3.2 Four to five competing "Add" buttons on an empty day — and they open different tools
- **Severity:** High · **Where:** 390px & 1280px, empty day (Edit & Play Mode)
- **What a user expects:** One obvious primary way to add a task, with consistent behavior.
- **What happens:** On an empty Edit day, the user sees:
  1. `+ add earlier` (above `wake up` — confusing when nothing exists yet and wake-up isn't set)
  2. Huge dashed `+ Add your first activity` (opens `// QUICK DAY BUILDER` asking *"How many tasks today?"* even though the button says singular *"first activity"*)
  3. `◫ load a saved plan or tree group` (opens a popover)
  4. `+ Add something` at the very bottom below `bedtime` (opens the single-item `// add` popover)
  - Switching to empty Play Mode adds **two more** (`+ Add tasks` and `+ Pick activity`) while keeping the entire empty tree and its buttons visible underneath.
  - Note on removing `+ Add something`: on a **populated** day in `activity` scale, small `[+]` buttons exist between cards and `+ add earlier` sits at the top, and in `day`/`24h` scale a `+ add` appears in empty gaps on 390px — **but on 1280px in `day`/`24h` scale those gap `+ add` buttons are missing**, and in Play Mode there is no inline `[+]` between cards at all. Removing `+ Add something` without adding a clear, always-accessible add button on populated days (and desktop `day`/`24h`) would leave users stranded.

### 3.3 First-time toolbar shows 11 controls before the user has a single task
- **Severity:** Medium · **Where:** 390px & 1280px, empty day
- **What a user expects:** A calm empty screen focused on adding the first task.
- **What happens:** The toolbar immediately exposes `// plan`, `≡ list`, `EDIT MODE`, `PLAY MODE`, `▶ preview`, `activity` (disabled), `day`, `24h`, `free`, `↺ reset today`, plus `LV 1`, three unlabelled header icons, and `Sun, 27 Dec`. None of `activity / day / 24h / free` have a group label explaining they are timeline zoom/overlay controls.

### 3.4 Quick Day Builder (`// LOADOUT`) repeats 10 identical tiles for every slot
- **Severity:** Medium · **Where:** 390px, empty day → `+ Add your first activity` → `Next ›`
- **What a user expects:** Picking 3–5 tasks is quick and fits cleanly on screen.
- **What happens:** Each numbered slot (`01`, `02`, `03`...) renders a full-screen 10-tile grid plus a text input, forcing endless scrolling through 30–50 repeated tiles to pick a few tasks.

### 3.5 City picker repeats every city name twice and hides `"No city"` off-screen
- **Severity:** Low · **Where:** 390px & 1280px, Onboarding Step 3 (`03 · DAYLIGHT`)
- **What a user expects:** A clean list of cities with a visible option to skip city selection.
- **What happens:** Almost every row duplicates the name (`London   London`, `Lisbon   Lisbon`, `Lima   Lima`), and auto-scrolling to the detected city pushes `No city · gentle default sky` far above the visible scroll window.

---

## 4. Art and layout that change between views or sizes

### 4.1 Desktop center trunk slices directly through empty-state elements and `wake up`
- **Severity:** High · **Where:** 1280px vs 390px, light & dark (Welcome demo, empty state, and populated day)
- **What a user expects:** The tree trunk connects cleanly to headers and cards without running through text or buttons, just as it does on 390px (where the spine sits on the left).
- **What happens:** Because 1280px centers the spine:
  - On the **Welcome demo**, the vertical trunk cuts straight through `wake up` and `09:00`.
  - On the **empty state**, the trunk slices through `wake up`, `tap when you're ready`, the dashed `+` box, the `Add your first activity` heading, and `load a saved plan or tree group`.
  - On a **populated day** in `day`/`24h` scale, `wake up` sits inside an abrupt solid white/black rectangular cutout floating over the gradient dawn/night sky band, while the trunk still cuts through `tap when you're ready`.

### 4.2 `wake up` colour, alignment, and rooster placement change across views
- **Severity:** Medium · **Where:** 390px vs 1280px; empty vs populated
- **What a user expects:** `wake up` looks like the same landmark everywhere.
- **What happens:**
  - **390px (empty & populated):** `wake up` is black (light) / white (dark), left-aligned next to the diamond, with the pixel rooster pinned to the far right edge.
  - **1280px empty:** `wake up` turns **red**, centered below the diamond, with the rooster perched beside the diamond.
  - **1280px populated:** `wake up` switches back to **black/white** inside a cutout box over the sky gradient.

### 4.3 `bedtime` cap art completely changes between Edit Mode and Play/Empty states
- **Severity:** Medium · **Where:** 390px & 1280px, Edit Mode vs Play Mode vs Empty state
- **What a user expects:** `bedtime` uses one consistent marker style.
- **What happens:** On an empty day and in Play/Preview Mode, `bedtime` renders as a diamond + `bedtime + bedtime`. On a populated day in Edit Mode, the word `bedtime` disappears and is replaced by a large faint dashed red crosshair on the spine with pale `+ bedtime` floating off to the right.

### 4.4 Spine hour ticks nearly vanish in Light Mode compared to Dark Mode
- **Severity:** Medium · **Where:** 390px & 1280px, Light vs Dark on empty and populated spines
- **What a user expects:** Timeline tick marks are equally legible in light and dark themes.
- **What happens:** In Dark Mode, crisp horizontal ticks are clearly visible along the spine; in Light Mode, the ticks blend almost invisibly into the light gray background on empty and populated spines.

### 4.5 Desktop center spine jams timestamps, break pills, and group brackets together
- **Severity:** High · **Where:** 1280px, `day` and `activity` scales, populated day with a group
- **What a user expects:** Alternating left/right cards on desktop feel spacious and clear.
- **What happens:** The vertical red dashed group bracket wraps tightly around the center trunk, slicing through spine timestamps (`12:55`, `13:05`, `13:10`), while `[|| 5 min]` pills cover the timestamps and the `[✂]` snip button sits separated on the opposite side of the trunk. In `1280px` List+Tree split view, the red dashed `finish` line slices directly through the bottom border of the last card (`Lunch`) and `7h 14m until bed` sits tangled underneath it.

### 4.6 `+ add` gap buttons exist on 390px `day`/`24h` but disappear on 1280px
- **Severity:** Medium · **Where:** 1280px vs 390px, `day` and `24h` scales, Edit Mode
- **What a user expects:** Adding tasks into empty morning or evening time works the same on desktop and phone.
- **What happens:** On 390px, red dashed `+ add` buttons appear in empty morning (`09:00`) and evening (`18:00`) gaps; on 1280px, those buttons are absent (except occasionally right under `wake up`).

### 4.7 Hero clock dramatically jumps in height between Edit Mode and Play Mode
- **Severity:** Medium · **Where:** 390px & 1280px, switching Edit ↔ Play
- **What a user expects:** Switching modes updates the workspace smoothly without pushing the entire timeline off-screen.
- **What happens:** In Edit Mode, the `done by` banner is ~75px tall; in Play Mode, it expands to ~430–460px tall (giant clock + `NOW` card), pushing the entire tree below the fold on both phone and desktop.

### 4.8 Curly apostrophe (`’`) renders with a wide broken gap across the app
- **Severity:** Medium · **Where:** 390px & 1280px, light & dark, all screens using the monospace font
- **What a user expects:** Contractions read naturally (`you'll`, `you're`, `that's`).
- **What happens:** Every typographic apostrophe `’` falls back to a wide CJK/proportional glyph, rendering visibly broken spacing: `when you’ ll be done`, `tap when you’ re ready`, `Nothing pinned yet — that’ s fine.`, `each activity’ s length`.

### 4.9 Desktop onboarding guide bubble casts a vertical blur band onto the card
- **Severity:** Low · **Where:** 1280px Light Mode, Onboarding Steps 1–6
- **What a user expects:** Crisp square shadow matching the app's terminal aesthetic.
- **What happens:** A soft dark vertical shadow/blur band appears between the floating robot speech bubble and the left edge of the main setup card.

---

## 5. Inconsistency (icons, labels, modals, jargon, languages)

### 5.1 Unlabelled, cryptic top-right header icons — and three buttons open the exact same screen
- **Severity:** High · **Where:** 390px & 1280px, top header
- **What a user expects:** Each header button has a clear icon/label and goes to a distinct place.
- **What happens:**
  - The 3 square icons have no visible text labels even on 1280px desktop. The 3×3 dot grid universally reads as "apps/grid view", not **Settings**; the 4-dot diamond gives no hint of **Collection**.
  - Clicking **`LV 1`**, clicking the **Stats** bars icon, and clicking the **`Sun, 27 Dec`** date pill all open the **exact same** `// stats & history` full-screen view.
  - Meanwhile, **accent colour** is duplicated in both Settings (`colour`) and Collection (`architecture` → `app accent colour`).

### 5.2 Three different overlay styles with inconsistent close controls
- **Severity:** Medium · **Where:** Across the app
- **What a user expects:** Popups and modals behave predictably.
- **What happens:**
  - `.tpop` popovers (`Settings`, `Collection`, `Add`, `Plans`) have a red border, an `✕` button, and **no backdrop dimming** (leaving background clutter peeking around them).
  - `#box` sheets (`Quick Day Builder`, `Wake up`, `Bedtime`, `Card editor`, `Break editor`, `Modules`) dim/blur the background, have **no `✕` button**, and some have `Cancel` while others (`Card editor`, `Break editor`) have neither `✕` nor `Cancel`.
  - `#stats` is full-screen with `×` and ignores `Escape`.

### 5.3 Heavy unexplained jargon and a broken cross-reference (`"Theme"`)
- **Severity:** Medium · **Where:** Add popover, Card editor, Settings, Quick Day Builder, List view
- **What a user expects:** Plain everyday words for planning a day.
- **What happens:** New users run into unexplained terms:
  - **`5–8 grid squares`** (Add popover size hint — "grid squares" is never explained).
  - **`rarity tiers: routine, steady, keystone, anchor (or toggle all in Theme)`** (Card editor — there is **no screen called "Theme"** anywhere in the app!).
  - **`modules`** vs **`leaves`** vs **`cards`** vs **`activities`** vs **`tasks`** — five different words for the same thing.
  - **`// LOADOUT`** (Quick Day Builder), **`LV 1 Sprout`** (unexplained gamification in the main header), **`Legacy coffee counter`** / **`Coffee log (.csv)`**, and **Developer testing switches** (`Tick from the plan (testing)`, `Unlock all themes, skins & sprites (testing)`) sitting right inside the main Settings menu.
  - List view header button says **`view`** (unclear whether it shows the current mode or switches mode).
  - Play Mode Break screen has both **`▶ Go · start Shower`** and **`Skip rest`**, which appear to do the same thing.

### 5.4 Two identical `+` buttons sit right next to each other on rep cards
- **Severity:** Medium · **Where:** 390px & 1280px, Edit Mode (`Reading 3×25m`)
- **What a user expects:** Clearly distinct controls for adding a new activity vs adding another rep.
- **What happens:** Directly below the rep row (`1 | 2 | 3`), an unlabelled `[+]` on the left inserts a new activity into the spine, while `[+][-]` on the right adds/removes a rep.

### 5.5 Incomplete Japanese and German translations & 3-row toolbar wrapping in German
- **Severity:** Medium · **Where:** 390px, Settings → `日本語` / `Deutsch`
- **What a user expects:** Switching language translates the UI cleanly without breaking layout.
- **What happens:**
  - In both Japanese and German, many visible strings stay in English: `▶ preview`, `Sun, 27 Dec`, `+ add`, `done by 13:46`, `ungroup`, `14m free`, `MON, 28 DEC empty plan ALT+↓`, and starter names (`Morning routine`, `Breakfast`, `Shower`, `Morning walk`).
  - In German at 390px, longer labels push the toolbar into **3 stacked rows**, consuming even more vertical screen space.

---

## 6. Gestures, touch targets, and input

### 6.1 Toolbar buttons and card handles are far too small for touch
- **Severity:** High · **Where:** 390px (touch)
- **What a user expects:** Interactive targets on a phone are at least ~44×44px so they are easy to tap without mis-taps.
- **What happens:**
  - Toolbar buttons: `day` (`29×28px`), `24h` (`29×28px`), `free` (`34×28px`), `▶ preview` (`60×28px`), `EDIT MODE`/`PLAY MODE` (`72×28px`), `↺ reset today` (`82×28px`).
  - Card corner resize handle (`.rsz`): **`22×22px`** — and dragging it vertically by 60px via touch did not resize the card's duration (`30m` stayed `30m`).
  - Card drag grip (`.h`): **`24×30px`**, and its horizontal position shifts from card to card depending on card width (`x=67`, `x=233`, `x=288`). Touch-dragging `.h` did successfully reorder cards once grabbed accurately.

### 6.2 Desktop keyboard shortcut `ALT+↓` is shown on phones
- **Severity:** Low · **Where:** 390px, bottom `↓ MON, 28 DEC empty plan ALT+↓` banner
- **What a user expects:** Mobile UI hides desktop-only keyboard shortcut hints.
- **What happens:** `ALT+↓` displays prominently on the right side of the Tomorrow banner on 390px phones.

### 6.3 Expanded Play timer lacks an obvious collapse button and pushes Done/Skip off-screen
- **Severity:** Medium · **Where:** 390px, Play Mode running timer after tapping `▾`
- **What a user expects:** Expanding the timer dial keeps `Pause` / `Done` / `Skip` visible and offers a matching `▴` button to collapse it back.
- **What happens:** On 390px, the expanded circular dial pushes `Done` and `Skip` past the bottom of the screen, and the `▾` toggle disappears with no visible `▴` collapse button at the top.

### 6.4 Stray black rectangle and hidden elements behind landing overlay
- **Severity:** Low · **Where:** 390px (`// stats & history` bottom-left corner; Welcome landing page)
- **What a user expects:** Overlays cleanly cover and isolate the page behind them.
- **What happens:** A stray black rectangle peeks into the bottom-left corner of Stats & History on 390px, and while the Welcome landing page is open, the entire main app's controls remain live in the DOM behind it.

---

## 7. Scrolling & sticky elements

### 7.1 Default `24h` scale forces half a screen of empty midnight-to-noon scrolling
- **Severity:** High · **Where:** 390px & 1280px, `24h` scale (default) and `day` scale in the afternoon
- **What a user expects:** Opening their plan immediately shows their upcoming tasks (`now` and next up).
- **What happens:** Both `24h` (starting at `00:00`) and `day` (starting at `07:00`) show a tall blank expanse of past empty hours before reaching `now`, pushing actual tasks to the bottom edge or below the fold.

### 7.2 Fixed `↓ TOMORROW` banner overlaps content and is awkward to trigger
- **Severity:** High · **Where:** 390px & 1280px, bottom of the page
- **What a user expects:** A day-switch control stays out of the way of `bedtime` and `+ Add something` and switches days reliably on a single tap/click.
- **What happens:** Because the banner is fixed at the viewport edge, it cuts across `bedtime` on desktop empty states and across the tree on full-page views; meanwhile, on populated pages its height collapses or requires overscroll/pull behavior rather than working as a straightforward visible button, leaving no obvious way to jump to Tomorrow from the top of the screen besides opening the full calendar in Stats.

### 7.3 Sticky toolbar clips `wake up` and the rooster in half while scrolling
- **Severity:** Medium · **Where:** 390px, scrolled down in Edit or Play Mode
- **What a user expects:** Sticky bars sit cleanly over scrolled content with a crisp edge.
- **What happens:** As the tree scrolls under the two-row sticky toolbar, `wake up` and the pixel rooster slice cleanly in half right beneath the toolbar, and in Play Mode the bottom edge of the red Play card peeks awkwardly beneath the header with a pink gradient covering `edit plan`.

### 7.4 Settings popover is 2,314px tall; Modules sheet has double nested scrollbars
- **Severity:** Medium · **Where:** 390px, Settings popover and `Edit modules` modal
- **What a user expects:** Settings are grouped cleanly without endless scrolling, and modals have a single smooth scrollbar.
- **What happens:**
  - Settings packs 25+ controls (including a 50-city dropdown, AI prompts, CSV exports, and dev testing switches) into a single **2,314px** scrollable popover (`4×` its box height).
  - `Modules` (`Edit modules`) renders **two scrollbars side by side** — one on the module list and another on the outer modal box — clipping the bottom close action.

---

## Quick triage index

| # | Issue | Severity | Area |
|---|-------|----------|------|
| 1.1 | Dropping a starter group in Edit Mode silently switches to Play Mode | Critical | Mode / Bug |
| 1.3 | `finish` and `bedtime` collide into garbled text when past bedtime | Critical | Bug / Time |
| 1.6 | Default `24h` scale crushes short cards & merges spine diamonds | Critical | Bug / Layout |
| 2.1 | Card timestamps lag 1 min behind `now` and spine timestamps | Critical | Time / Bug |
| 1.2 | Empty List view truncates `"Nothing on the plan."` to `"Nothin..."` | High | Bug / Empty |
| 1.4 | Preview Mode banner overlaps `LV 1` & Collection in 390px header | High | Bug / Mode |
| 1.5 | Group summary bar overlaps `5 min` break pill in `day` scale | High | Bug / Layout |
| 1.7 | Sticky header clock clips mid-number (`done/by 40:`, `15:1`) | High | Scrolling / Time |
| 1.8 | Play Mode shaded top bar slices through card titles and `12:41` | High | Bug / Art |
| 1.9 | `Escape` key does not close Stats & History overlay | High | Bug / Input |
| 1.11 | Card editor and Break editor lack `×` and `Cancel` buttons | High | Bug / Consistency |
| 2.2 | Unset bedtime still displays `"7h 14m until bed"` and `free` band | High | Time / Consistency |
| 2.4 | Small cards hide durations in Tree view (contradicting preview art) | High | Time / Art |
| 2.6 | Switching to Play Mode scrolls past Play controls & changes zoom | High | Mode / Scrolling |
| 3.1 | 15 onboarding screens (Welcome → 6-step wizard → Step 3/9 quest) | High | First-time UX |
| 3.2 | 4–5 competing Add buttons with different targets; desktop gap `+ add` missing | High | Empty / Consistency |
| 4.1 | Desktop center trunk slices through empty state & `wake up` | High | Art / Sizes |
| 4.5 | Desktop center spine jams timestamps, breaks, group brackets & finish line | High | Art / Sizes |
| 5.1 | Unlabelled header icons (`3×3` grid = Settings); 3 buttons open same Stats | High | Consistency |
| 6.1 | Touch targets too small (22px resize fails; 24px grip; 28px toolbar) | High | Gestures |
| 7.1 | Default `24h` shows half a screen of empty midnight-to-noon space | High | Scrolling |
| 7.2 | Fixed `↓ TOMORROW` banner overlaps content & is awkward to trigger | High | Scrolling / Nav |
| 1.10 | Undo toast covers Play Mode buttons and floats over overlays | Medium | Bug / Play |
| 1.12 | `Morning walk` touches `[▾]` button in Add popover | Medium | Bug / Layout |
| 1.15 | Landing page `▶ play` badge looks clickable but does nothing | Medium | First-time UX |
| 2.3 | Past-bedtime overrun off by 1 minute (`48m` vs `47m`) | Medium | Time |
| 2.5 | `"55m logged"` reports planned time instead of actual 1m run | Medium | Time |
| 2.7 | Preview Mode lights up red `■ PLAY MODE` toggle | Medium | Mode |
| 2.9 | Wake-up sheet asks for two confusingly similar blank times | Medium | Time / First-time |
| 3.3 | 11 toolbar buttons shown on an empty day without zoom labels | Medium | Empty / First-time |
| 3.4 | Quick Day Builder repeats 10 identical tiles for every task slot | Medium | First-time UX |
| 4.2 | `wake up` colour & rooster position shift across 390px / 1280px / empty | Medium | Art / Sizes |
| 4.3 | `bedtime` art flips between diamond label and faint crosshair | Medium | Art / Views |
| 4.4 | Spine ticks nearly invisible in Light Mode vs Dark Mode | Medium | Art / Theme |
| 4.6 | Morning/evening `+ add` buttons appear on 390px but vanish on 1280px | Medium | Layout / Sizes |
| 4.7 | Hero height jumps ~380px between Edit Mode and Play Mode | Medium | Layout / Mode |
| 4.8 | Curly apostrophe `’` breaks monospace spacing (`you’ ll`, `that’ s`) | Medium | Typography |
| 5.2 | 3 inconsistent modal styles (`.tpop` vs `#box` vs `#stats`) | Medium | Consistency |
| 5.3 | Unexplained jargon (`grid squares`, `LOADOUT`, dev toggles, broken `"Theme"` ref) | Medium | Consistency |
| 5.4 | Two unlabelled `+` buttons sit side by side on rep cards | Medium | Consistency |
| 5.5 | Untranslated English strings in JA/DE; 3-row toolbar wrap in DE | Medium | i18n / Layout |
| 6.3 | Expanded Play timer pushes Done/Skip off-screen with no collapse icon | Medium | Gestures / Play |
| 7.3 | Sticky toolbar clips `wake up` and Play card edge mid-scroll | Medium | Scrolling |
| 7.4 | 2,314px Settings popover; double nested scrollbars in Modules | Medium | Scrolling |
| 1.13 | `z z Z` sleep particles overlap `finish` diamond | Low | Bug / Art |
| 1.14 | Settings button keeps red active border after closing | Low | Bug |
| 2.8 | Unexplained floating yellow pixel square on `now` line | Low | Art / Time |
| 3.5 | City picker duplicates every city name and hides `No city` above scroll | Low | First-time UX |
| 4.9 | Desktop onboarding speech bubble casts vertical blur band on card | Low | Art / Sizes |
| 6.2 | Desktop shortcut `ALT+↓` shown on 390px phones | Low | Gestures |
| 6.4 | Stray black box in Stats bottom-left; app DOM live behind landing | Low | Bug / Polish |
