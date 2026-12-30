# Blind User Test Report — 7 Personas × 3 Days

Tested against the live-built app (`dist/`, commit `912b4be`) before reading `reports/real-time.md`, `SCHEMA.md`, `docs/DATA.md`, or the new source files. Each person ran in a completely fresh headless Chrome profile (`en-US`, empty `localStorage` and `IndexedDB`) across 3 simulated calendar days: 5 on a phone (`390×844`) and 2 on a PC (`1280×800`), across light and dark modes.

---

## Top 5 problems found

1. **`skill: 2.1717a8` turned into a phantom task on plain-text plan cards** *(fixed)*
   When Kenji pasted a plan card carrying the skill version footer (`skill: 2.1717a8`), the card reader didn't recognise the footer line and added it as a real task (`23:35 · skill: 2.1717a8 · please check · ~15m`), adding 15 fake minutes to his day.
2. **Long fixed tasks silently split into Pomodoro rounds and pushed later fixed times** *(open decision)*
   When Mateo planned a fixed 3-hour night shift (`Night shift part 1 · at 22:00 · 180 min`) followed by `Midnight lunch · at 01:30`, doneby automatically split the 180-minute shift into Pomodoro rounds with extra rests, making the shift end at `01:30` and pushing his fixed `01:30` lunch to `01:45`. The same auto-split surprised Kenji on his 45-minute `Quarterly report` (showing `REST round 2/2` after 25 minutes instead of a straight 45-minute block).
3. **The AI setup guide scared non-technical users with "JSON" and wasn't reachable from onboarding or the empty day** *(fixed)*
   The app's own prompt carefully avoids computer jargon, yet the final step of our setup guide still told Margaret to *"Copy its final JSON answer"*. In addition, neither onboarding nor the empty day linked to the one-time setup guide — users had to hunt inside Settings → Plans.
4. **Clicking "Skip" in onboarding silently planted a `Breakfast` task (`~15m`) and hid the empty-day guide** *(fixed)*
   Every person who tapped **Skip** on first launch landed on a day with `🍳 Breakfast ~15m` already on it. That hid the 3-step AI guide on the empty day and caused their very first paste to show *"1 task will be removed: Breakfast"* — confusing anyone who had already eaten or worked night shifts.
5. **Coffee CSV dropped Coffee-module café entries when a day also had a legacy Home cup** *(fixed)*, **and the one-time AI setup offer overlapped the "Plan imported · Undo" toast** *(fixed)*
   On Yuki's Day 1, logging 1 Home cup via the coffee widget plus 2 café cups (`東京珈琲`, €9) via the Coffee module caused `doneby-coffee.csv` to export only the Home cup and drop both café cups. Also, right after the first paste, the `"Set up your AI once"` banner sat on top of the `"Plan imported · Undo"` toast.

*(Also noted on phones: in Edit mode, 5 stacked red-bordered buttons — `start from now`, `preview`, `plan without a date`, `reset today`, `export day` — push the task list nearly off-screen on 390px viewports; and the `▾` button on the Play REST card slightly touches the red progress border.)*

---

## What we fixed (branch `antigravity/user-test`)

- **Linked `openSetup()` from both onboarding and the empty day** (`src/features/io/steps.ts`, `src/features/io/io.css`, `src/features/onboarding/onboarding.ts`, `src/core/texts.ts`): added a quiet **`Set up your AI once →`** button (*"so next time you just say 'plan my day'"*) directly under the 3 steps in EN / JA / DE.
- **Recognised `skill: <version>` lines in plain-text plan cards** (`src/core/card.ts`, `tests/card.test.ts`): parsed as metadata (`card.skillVersion`) instead of turning into a phantom `"please check"` task.
- **Removed "JSON" jargon from the setup guide** (`src/features/setup/setup.ts`): every final screen now talks about tapping **Copy on the plan card** and pasting it into doneby.
- **Fixed overlap between the one-time setup offer banner and the Undo toast** (`src/features/setup/setup.css`): lifted `#suOffer` to `bottom: 88px` (verified 22px clear gap above `#snipToast`).
- **Fixed onboarding `Skip` planting `Breakfast`** (`src/features/onboarding/onboarding.ts`): `Skip` now leaves today empty so the empty-day 3-step guide + setup link are visible right away (`Start my day →` still seeds Breakfast for users who want a starter).
- **Fixed mixed-day Coffee CSV** (`src/core/csv.ts`, `tests/csv.test.ts`): days with both legacy `Day.coffee` entries and separate Coffee-module café entries now export both without dropping the café cups, while still skipping exact synced mirrors.

---

## Decisions you need to make

1. **Auto-Pomodoro rounds on long fixed tasks (3h shifts, 45m meetings/reports):**
   Should automatic Pomodoro rounds (`round 2/2`, `REST`) apply to *every* long task by default, or only when a task explicitly asks for rounds/sets (or an opt-in "Split long tasks into Pomodoro rounds" toggle)? Right now a fixed 3-hour work shift gets padded with 30 minutes of rests and pushes a fixed lunch break later.
2. **Phone Edit-mode toolbar density (390px):**
   On a phone, 5 red-bordered action buttons (`↓ start from now`, `▶ preview`, `+ plan without a date`, `↺ reset today`, `↓ export day`) stack into 3 rows above the tasks. Should `preview`, `plan without a date`, `reset today`, and `export day` tuck into a single `⋯ more` menu on phones?
3. **Vocabulary for non-technical users:**
   Margaret hesitated at `Pomodoro`, `Collection`, `LV 1`, `EDIT MODE`, `tree`, and `24h` in the top bar. Do you want to keep the Destiny/game-HUD terms as part of doneby's identity (fine for your own daily driver) or soften any of them?
4. **Live Google Sign-In check on real devices:**
   Two-device sync was verified against a fake cloud server, and lazy Firebase loading was verified in headless Chrome, but real Google OAuth (`signInWithPopup`) and live Firestore rules still need a 1-minute check by you on your own PC and phone.

---

## Each person's story

### 1. Kenji (34, office worker using ChatGPT, finishes work at 17:00) — Phone `390×844`, light
- **Messy message:** *"got up at 8:30, work needs to finish by 5pm. standup at 10 for 30m, quarterly report 45m, lunch whenever, client call at 3pm 30m, inbox zero 20m. after work maybe gaming until bed at 11 and 25m reading Atomic Habits."*
- **Setup guide:** Followed Settings → Plans → Set up your AI → ChatGPT (4 screens, copied instructions, ended on *"Now say: plan my day"*).
- **What he expected:** Paste once, see a clear `Work until 17:00` line, trim one task in the preview, and run through his workday.
- **Words that scared / surprised him:** `"final JSON"` on Step 4 of the setup guide; seeing `skill: 2.1717a8 · please check` as a task; `REST round 2/2` interrupting his 45-minute report after 25 minutes.
- **Hesitations:** Took a moment to find *Set up your AI* inside Settings → Plans (now linked directly on onboarding and the empty day). On Day 2, tapping `+ add` mid-Play opened the activity picker smoothly, though adding a custom one-off title took 2 extra taps.
- **Tap count (across 3 days):** 28 taps.
- **Time & CSV accuracy vs hand calculation:**
  - Hand total: Day 1 Standup 30m + Report 45m (75m); Day 2 Report overrun 60m; Day 3 Report 55m + PRs 30m (85m) = **220m**.
  - CSV `sure` total: **190m** (Day 1 Standup appeared as `unreliable / untimed` because trimming its duration on Day 1 + entering Play before its fixed 10:00 start left its first run untimed; Quarterly report 45m + 60m + 55m and Review PRs 30m matched **exact to the minute**, and Stats correctly surfaced *"Quarterly report usually takes 53 min instead of the 45 min you plan (+8 min across 3 runs)."*).
- **Would he open it tomorrow?** **Yes** — loved seeing `Work until 17:00 · Free time until bed` and `done by 16:00` right at the top.

### 2. Margaret (64, retired parent, no tech knowledge) — Phone `390×844`, light
- **Messy message:** *"Woke at 8, already had tea and toast around 8:30. Need to water the garden, pop to the chemist, call Sarah for maybe 20 mins, cook soup later, bed by 10."*
- **Setup guide:** Picked **Other** (*"Just copy the instructions each time"*).
- **What she expected:** A plain list of her day without having to guess how long gardening or cooking soup takes.
- **Words that scared her:** `"final JSON answer"` (fixed to `"plan card"`), `"System prompt"`, `"EDIT MODE"`, `"LV 1"`, `"Pomodoro"`, `"24h"`, and `"1 task will be removed: Breakfast"` (fixed — Skip no longer plants Breakfast).
- **Hesitations:** Paused at the 5 red buttons above `wake up` on her phone (`start from now`, `preview`, `plan without a date`, `reset today`, `export day`), wondering if she had to press `start from now` before `PLAY MODE`.
- **Tap count (across 3 days):** 24 taps.
- **Time & CSV accuracy vs hand calculation:**
  - Hand total: Day 1 Garden 25m + Chemist 40m + Call Sarah 18m (83m, plus 35m sidetracked with neighbour); Day 2 Garden 20m + Soup 45m (65m, plus 30m sidetracked); Day 3 Garden 22m + Walk 30m (52m, plus 25m sidetracked) = **200m real task time** (90m sidetracked excluded).
  - CSV `sure` total: **200.0m** — **100% exact**. Tea and toast (already done before starting) cleanly exported as `unreliable / untimed` with blank `real_min`. Stats surfaced *"You average 25 min of unplanned gaps between tasks across 3 timed days."*
  - Bonus delight: doneby learned her `Water the garden` open length from `15m` → `25m` → `23m` automatically across the 3 days!
- **Would she open it tomorrow?** **Maybe (Yes after jargon fixes)** — she loved that open tasks didn't force her to guess durations and didn't scold her for chatting with her neighbour, once the "JSON" wording was removed.

### 3. Mateo (29, night-shift worker whose day crosses midnight) — Phone `390×844`, dark
- **Messy message:** *"Got up at 5pm, bed at 6am. Dinner whenever, night shift part 1 starts at 10pm for 3 hours, midnight lunch at 1:30am for 30m, then night shift part 2 for 2 hours."*
- **What he expected:** The app to understand `01:30` and `06:00` belong to the same night shift and show an accurate finish time past midnight.
- **Words that scared / surprised him:** The preview warning *"Midnight lunch can't start at 01:30: the task before it ends then, so it starts at 01:45"* — he expected `22:00 + 3h = 01:00`, not `01:30` (caused by auto-Pomodoro rests added to his 180-minute shift).
- **Hesitations:** Double-checked whether `done by 04:55` was 4:55 AM (it was!). Also noticed the one-time AI setup offer overlapped `"Plan imported · Undo"` (fixed).
- **Tap count (across 3 days):** 17 taps.
- **Time & CSV accuracy vs hand calculation:**
  - Hand total: Night 1 Dinner 35m + Shift1 180m + Lunch 30m (245m); Night 2 Dinner 30m + Shift 180m (210m); Night 3 Dinner 30m + Shift 185m (215m) = **670m**.
  - CSV `sure` total: **670.0m** — **100% exact**, all night-shift rows cleanly grouped under their shift date, and Stats surfaced *"Most of your timed work happens late at night (86% of measured time)."*
- **Would he open it tomorrow?** **Yes** — genuinely impressed that midnight rollover worked without splitting his shift across two calendar days, provided long shifts don't force Pomodoro rests.

### 4. Priya (31, project manager interrupted all day) — Phone `390×844`, dark
- **Messy message:** *"Up at 8, bed 11. Spec review 30m, yoga 20m, sprint triage 25m — I always get interrupted mid-task."*
- **What she expected:** Pausing during interruptions doesn't inflate her task time, and skipping Yoga 3 days in a row shows up honestly in her history.
- **Words that scared / surprised her:** On a compact Play card, the **Skip** button isn't immediately visible until expanding the card (▾), which caused her to miss Skip on the first try and time the wrong next task.
- **Hesitations:** On Day 1, pausing and resuming mid-task worked cleanly, though interrupting before the timer settled marked Day 1 `Spec review` stretches as `unsure` (`25m + 25m`). On Days 2 & 3, `10m + 15m pause + 25m = 35m` recorded as two crisp `sure` stretches (`10m` and `25m`) with planned time (`30m`) counted only once!
- **Tap count (across 3 days):** 17 taps.
- **Time & CSV accuracy vs hand calculation:**
  - Days 2 & 3 `Spec review` stretches: `10 + 25 = 35m` (15m interruption pause cleanly excluded, planned `30m` not double-counted).
  - Total CSV `sure` minutes: **145.0m** (`35m + 35m` Spec review + `25m × 3` Yoga; Day 1's interrupted stretches flagged `unsure` rather than polluting averages).
- **Would she open it tomorrow?** **Yes** — pausing during interruptions without corrupting task totals is her #1 need, though she wants Skip one tap closer on the phone Play card.

### 5. Leo (21, university student using 25-minute rounds) — Desktop `1280×800`, dark
- **Messy message:** *"Woke 9, bed 00:30. 3 rounds of 25m reading Linear Algebra, lecture at 1pm for an hour, then gaming until bed."*
- **What he expected:** `3×25m` Reading to run as 3 sets with 5-minute rests (`85m` total -> done by `11:25` before his `13:00` lecture), plus a Pomodoro timer in the header.
- **Words that scared / surprised him:** The big top finish time showed `done/by 11:25` (with `tasks done by 11:25 · then Lecture 13:00` in the list — super clear!), while the import preview showed `done by 14:10` (counting the lecture too). Also, for set cards the completion button is labelled `Set 1 done` (rather than `Done`), and leaving a set timer running overnight cleanly flagged `1440m` as `outlier` (`trust: outlier`, excluded from averages).
- **Hesitations:** Opened the header `Pomodoro` button expecting it to control his `Reading 3×25m` card, and paused when he saw it was a separate standalone timer (`Focus time 25:00 · Start focus`) alongside Play mode's own rounds.
- **Tap count (across 3 days):** 18 taps.
- **Time & CSV accuracy vs hand calculation:**
  - Plan finish math: `10:00 + 3×25m + 2×5m rests = 11:25` (**exact**); `11:25 → 13:00` shown as `free 1h 35m` (**exact**); `13:00 + 60m + 5m break = 14:05/14:10` (**exact**).
  - Unfinished overnight timer caught as `outlier` (`csvSure: 0`, `csvAll: 2880`), proving outliers never poison Stats averages.
- **Would he open it tomorrow?** **Yes** — desktop split view (tree + list) and `free 1h 35m` gap bands before his lecture look great on a 1280px screen.

### 6. Sam (40, freelancer who forgets to start and stop timers + switches devices) — Phone `390×844`, light
- **Messy message:** *"Up 8:30, bed 11. Shower, invoice clients 30m, maybe a walk."*
- **What he expected:** If he leaves the Shower timer running for 4 hours or forgets to press Start and just ticks Done, his real stats shouldn't claim he took a 4-hour shower.
- **Words that scared / surprised him:** Appreciated seeing *"1 session marked unsure or outlier is excluded from averages"* in Stats instead of a bogus 4-hour average.
- **Hesitations:** Wished there were an even more obvious inline *"Fix time"* prompt right when tapping Done after a 4-hour forgotten timer.
- **Tap count (across 3 days):** 17 taps.
- **Time & CSV accuracy vs hand calculation:**
  - Day 1: Shower forgotten for 240m -> CSV row marked `trust: outlier` (excluded from reliable total!); Invoice clients timed 30m -> `sure`.
  - Day 2: Invoice clients ticked Done without pressing Start -> no fake measured duration added to `sure` total.
  - Day 3: Invoice clients timed 32m -> `sure`.
  - Hand reliable total: `30 + 32 = 62m`. CSV `sure` total: **62.0m** — **100% exact**.
  - Cross-device switching verified via two-device sync unit tests (`tests/sync.test.ts`: empty phone never overwrites full PC, three-way per-task merge, running timer carry-over, event merge by id).
- **Would he open it tomorrow?** **Yes** — forgiving of forgotten timers without ruining his data.

### 7. Yuki (28, designer who only tracks coffee and reading and exports CSV) — Desktop `1280×800`, light
- **Messy message:** *"Up 8:30, bed 23:30. Reading 25m (book: コンビニ人間 / ノルウェイの森) and Coffee (2 cups at 東京珈琲, €9)."*
- **What she expected:** Track only Reading and Coffee in Japanese, export both History CSV and Coffee CSV, and open them in Excel with zero mojibake and exact totals.
- **Words that scared / surprised her:** None on desktop — clean layout. Caught the Day 1 Coffee CSV bug where her Home cup hid her 2 `東京珈琲` cups (now fixed!).
- **Hesitations:** Had to turn on `Coffee counter` in Settings → Day to get the quick Home/Café cup widget (the Coffee module card itself worked out of the box).
- **Tap count (across 3 days):** 20 taps.
- **Time & CSV accuracy vs hand calculation:**
  - Hand total: Reading `30 + 35 + 25 = 90m` + Coffee `10 + 10 + 10 = 30m` = **120m**.
  - CSV `sure` total: **120.0m** — **100% exact**.
  - Stats surfaced: *"Reading usually takes 30 min instead of the 25 min you plan (+5 min across 3 runs)."*
  - Excel / Japanese / Security checks: raw CSV bytes start with UTF-8 BOM (`0xEF 0xBB 0xBF`), CRLF line endings, `コンビニ人間`, `ノルウェイの森`, and `東京珈琲` preserved intact, formula injection (`=`, `+`, `-`, `@`, `\t`) neutralised in `tests/csv.test.ts`, and after the fix Day 1 exports both the Home cup and both `東京珈琲` cups (`€4.50` each).
- **Would she open it tomorrow?** **Yes** — fast Japanese reading + coffee log with clean Excel CSV exports from both Stats and Settings.
