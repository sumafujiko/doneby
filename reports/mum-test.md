# Mum Test — Live Phone Walkthrough (390px, English, Fresh Profile)

Tested on the live site (`https://sumafujiko.github.io/doneby/`, commit `2dc81f4`) at `390×844` with touch emulation, English (`en-US`), and a completely fresh browser profile. Goal: understand what the app is, plan today, start the first task, finish it, and find yesterday.

Issues are listed **worst first**.

---

## 1. "Get started" drops you into an "AI in 3 steps" wall with three competing red buttons

![AI onboarding wall](mum-test/01-ai-onboarding-wall.png)

Tapping **Get started →** opens a full-screen **"Plan with an AI in 3 steps"** overlay with **three identical red buttons** (`Copy the instructions`, `Paste my plan`, `Start my day →`), `Set up your AI once →`, and a tiny `Skip` at the bottom. A parent who doesn't use ChatGPT or Claude thinks an AI is mandatory just to use the app — and tapping the first red button opens a wall of prompt text instead of their day.

**Fix:** Send new users straight to a two-choice prompt with **"Plan today myself"** as the single main button and **"Plan with an AI"** as a quiet secondary link.

---

## 2. The Edit screen crowds 12+ technical controls and two different "Tree" switches above your plan

![Edit toolbar overload](mum-test/02-edit-toolbar-overload.png)

On **Edit**, before seeing a single task, you face **TREE | LIST**, non-clickable text (`press play mode to start the day`), `// plan [activity | day | 24h] [free] 2 tas... [+ add]` (the task count clips mid-word), `< Wed, 30 Dec > [tree | compact] [...]`, and a red `EDIT MODE · TODAY` box. Having two separate "Tree" switches (`TREE | LIST` and `tree | compact`) plus unexplained words like `activity`, `free`, and `compact` makes planning feel like a cockpit.

**Fix:** Move `activity/day/24h`, `free`, and `tree/compact` into a single **View** menu (or `⋯`) and make `press play mode to start the day` a real **"Start my day →"** button.

---

## 3. "+ add" asks for "1 · size (small / medium / big / extra big)" before you can type a task

![Add task sheet size first](mum-test/03-add-size-confusion.png)

Tapping **+ add** opens tabs called `general` and `create your own`, and the very first control is **`1 · size`** (`small`, `medium`, `big`, `extra big`, with no step `2`). A parent wanting to add "Buy groceries" has no idea what "size" means (how long it takes? how important it is?) and may miss that they need to tap `create your own` just to type a task name.

**Fix:** Put a single **"What do you want to do?"** input box at the top of **+ add** (with suggested activities underneath) and tuck card size into optional task details.

---

## 4. Two different "done by" finish times appear on the same Play screen (`18:46` vs `18:40`)

![Conflicting done-by times](mum-test/04-conflicting-done-by-time.png)

Right after onboarding, switching to **Play** shows **`done by 18:46`** in huge red-outlined digits at the top while the **Breakfast** card directly underneath says **`1 task · done by 18:40 if you start now`**. Because the whole app revolves around trusting one finish time, seeing two conflicting times immediately breaks confidence.

**Fix:** Drive the top `done/by` clock and the Play card subtitle from the exact same finish-time calculation (including draft starter tasks).

---

## 5. Finding yesterday is hidden behind a tab called "Inventory", and Edit's `<` arrow silently fails

![Yesterday hidden in Inventory tab](mum-test/05-yesterday-inventory-tab.png)

Looking for yesterday, a parent first taps `<` next to `Wed, 30 Dec` in **Edit** — it is disabled and gives zero feedback explaining why you can't step back. The calendar of past days actually lives under **INVENTORY**, a video-game word a non-technical parent associates with items or groceries rather than past days (and it also reads `1 active days` in singular).

**Fix:** Rename **Inventory** to **History** (or **Calendar**) and make tapping the disabled `<` day arrow explain that no earlier day is saved yet (or link to **History**).

---

## 6. Open tasks in Edit show an inviting checkbox that silently does nothing when tapped

![Edit checkbox does nothing](mum-test/06-edit-checkbox-does-nothing.png)

After adding "Buy groceries", its card on **Edit** displays a prominent empty square checkbox next to the title. Naturally, a parent taps that checkbox to tick the task off — and nothing happens at all, with no hint that ticking off tasks only works in **Play**.

**Fix:** Hide empty checkboxes on open cards in Edit mode, or show a one-line message ("Switch to Play to tick tasks off") when tapped.

---

## 7. Finishing the first task jumps to a surprise 5-minute break, and toasts collide with "+20 XP" and "Today ↓"

![After finish break and overlapping toast](mum-test/07-after-finish-break-xp.png)

Finishing **Breakfast** drops you onto `> What next?` / `next: Buy groceries` with a big `05:00` clock and red **Start break** button even though you never asked for a break, while a gamey **`+20 XP`** badge and the **`Done: Breakfast [Undo]`** bar sit right on top of the **`Today ↓`** chevron (alongside three unlabeled top-right header icons).

**Fix:** Make **Start next task** the primary button (with **Take a 5m break** secondary), reserve space above the bottom chevron for toasts, and label or simplify the XP/icon clutter.

---

## 8. The launch screen never says it's a daily planner, hides the demo off-screen, and surfaces "Paste an AI plan"

![Cryptic launch screen](mum-test/08-launch-screen-cryptic.png)

Opening the app fresh shows only `done/by`, `See when your day ends.`, `Get started →`, and `Paste an AI plan` on a black dotted screen. Without scrolling, there is no clue that a live interactive schedule sits below, "See when your day ends" can read oddly without context, and `Paste an AI plan` adds jargon on screen one.

**Fix:** Add a short plain-English line ("List today's tasks and see your finish time"), drop `Paste an AI plan` from the launch screen, and show a subtle **"See an example ↓"** hint for the demo below.
