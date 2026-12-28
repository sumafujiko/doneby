# doneby audit (Claude)

**Goal checked:** describe my day loosely to any AI, paste its JSON into doneby, preview, edit and use it.
Version: `main` at `a28ef5a`. No app code was changed. All data was invented for the tests.

## Verdict

The happy path works: a clean AI file pastes, previews, imports, can be edited and played, on phone and PC.
It isn't ready to rely on yet, for four reasons:

1. An AI can't say **when** something happens. "Dentist at 14:00" lands at 09:00 with no warning.
2. Plans can go to the **wrong day**, or vanish.
3. **Backups can't be restored**, and one kind of backup leaves today out.
4. **One small mistake** in the AI's JSON rejects the whole file.

**Fix first:** 1 to 4 below, then 5 to 8.

## How to reproduce

Every test ran at 09:00 on Mon 28 Dec 2026. "Paste" means: click an empty part of the page and paste the JSON, or use
Settings → plans → *Import a plan*.

Plan A, used below:

```json
{"doneby":1,"plan":{"gap":20,"items":[{"name":"New A","minutes":30},{"name":"New B","minutes":30}]}}
```

## Bugs, worst first

### Critical: lost data, wrong day, or the goal fails

**1. Fixed times are ignored, without a warning.**
- Steps: paste `{"doneby":1,"plan":{"items":[{"name":"Dentist","start":"14:00","minutes":30}]}}`, then *Replace today*.
- Expected: Dentist at 14:00, or a message. Actual: Dentist at 09:00. The preview doesn't mention it.
- The app itself supports fixed times (*starts at* in the task editor), but the file format, the AI prompt and the
  agent guide have no field for them. There is no plan start or wake-up time either.
- Export loses them too: a task fixed at 14:00 comes back unfixed.
- Where: `src/core/format.ts` (`PlanItem`), `src/core/exchange.ts` (`itemToPlan`), `src/core/prompt.ts`.

**2. *Replace today* loses the plan while "plan without a date" is open.**
- Steps: *+ plan without a date* → paste Plan A → *Replace today*.
- Expected: the tasks appear. Actual: the plan stays empty and today is unchanged. The tasks show up under tomorrow
  until you reload, then they are gone. *Add to the end* works.
- Where: `importFile` in `src/core/exchange.ts` sets `S.day`, but this screen uses `S.draft`.

**3. *Export everything* leaves today out if you are looking at another day.**
- Steps: have tasks on today and yesterday → press `‹` to see yesterday → Settings → *Export everything*.
- Expected: both days. Actual: yesterday is in the file twice and today is missing.
- Where: `exportAll` in `src/features/io/io.ts` removes today, then adds the day on screen.

**4. *Export everything* can't be imported back.**
- Steps: *Export everything* → open the app in another browser → import the file.
- Expected: days and settings return. Actual: only your own activities are saved. The days and settings are ignored,
  and the screen just says "Saves 1 activities". With no activities of your own it says there is no plan in the file.
- So there is no way to move to a new phone or recover from cleared browser data.

**5. A tab left open overnight imports into yesterday.**
- Steps: open the app on the 28th, leave it open, paste Plan A at 08:00 on the 29th → *Replace today*.
- Expected: it goes on the 29th. Actual: the page still shows Mon 28 Dec, and the 28th is replaced. The 29th is empty.
- The day is fixed when the page loads (`LIVE_DATE` in `src/core/plan.ts`). A phone app kept in memory would do the
  same.

**6. On another day, *Replace today* changes that day.**
- Steps: press `‹` to see yesterday → paste Plan A → *Add to the end of today*.
- Expected: today changes. Actual: yesterday gets "New A" and "New B". *Replace today* (two taps if that day was
  started) wipes yesterday's record.
- *Save and add to today* in the activity editor has the same fault.
- A `date` in the file is ignored: a plan for the 29th goes on the day you are looking at. The preview says "goes into
  today".

**7. *Export day*, the most visible export button, makes a file doneby can't read.**
- Steps: edit mode → *↓ export day* → download → import that file.
- Expected: the day comes back. Actual: `"doneby": 1 is missing`. It is a second, different format
  (`doneby.dayPlan`). The importable one is Settings → *Export today*.

**8. One small mistake rejects the whole file.** Each of these is typical AI output, and each one blocks the import:

| In the file | Message |
|---|---|
| 1 bad task among 3 | `plan.items[2] needs a "module" id or a "name"` |
| `"minutes":"30"` | `must be a number from 1 to 600` |
| `"title"` and `"duration"` instead of `name` and `minutes` | `needs a "module" id or a "name"` |
| `"bed":"9:30"` or `null` | `must be a time like 23:30` |
| No `"doneby":1`, or `"doneby":"1"` | `"doneby": 1 is missing` |
| A plain list, or `items` outside `plan` | `must be a JSON object` / `Nothing to import` |
| Trailing comma, `//` comment, curly quotes “ ” | raw browser error with a character position |
| Cut off halfway | raw browser error; the complete tasks aren't offered |

- Expected: fix what is obvious, keep the good tasks, and list what was changed or skipped.

### High: wrong result, or work lost

**9. *Replace today* has no undo.**
- Steps: have 6 tasks on an unstarted today → paste Plan A → *Replace today*.
- Actual: one tap and the 6 tasks are gone.
- On a started day it asks for a second tap, then also removes finished tasks, the start time, the wake-up time and
  the bedtime. "Tap again" mentions only ticks and the timer. Using a saved plan keeps finished tasks; import should too.

**10. Exporting and re-importing today loses more than fixed times.**
- Steps: Settings → *Export today* → import the file → *Replace today*.
- Lost: finished tasks and sets (all become not done), checklist ticks, tags and their links, task notes, break types,
  plan start time and custom leaf shapes.
- Kept: names, icons, order, sides, sizes, lengths, sets, rests, breaks, bedtime, details, checklists and groups.
- *Saved plans* also lose fixed times and tags.

**11. Reading becomes 3 sets unless the AI writes `reps: 1`.**
- Steps: paste `{"doneby":1,"plan":{"items":[{"module":"read","minutes":45}]}}`.
- Expected: 45 minutes. Actual: 3×45, done by 11:25 instead of 09:45. `"reps":0` also gives 3 sets.
- The preview does show `3×45m`, but it is easy to miss. Where: `mkFrom` in `src/core/plan.ts`.

**12. A new activity can't be saved if its name contains Japanese, Cyrillic or ß.**
- Steps: Settings → plans → *My activities* → *+ New activity* → name it `日本語`, `My 日本語` or `Straße` → *Save*.
- Actual: `id must be lowercase letters, numbers and dashes`. There is no id box to fix. A Japanese detail label
  fails the same way. The app is offered in Japanese and German.
- Where: `slug` in `src/core/modules.ts` allows these letters, but `src/core/format.ts` rejects them.

**13. Importing silently overwrites your activities.**
- Steps: make a Guitar activity with a detail and a link → paste a file whose `modules` has `guitar` with only a name
  and minutes.
- Actual: your detail and link are gone. The preview says "Also saves 1 activities", not "replaces yours".
- Re-importing your own *Export today* turns unchanged built-ins (Breakfast, Reading) into "changed" ones.

**14. A missed task on a past day can't be marked done.**
- Steps: `‹` to yesterday → *≡ list*, as the banner advises → tap the empty box beside a missed task.
- Actual: nothing happens and nothing explains why. *⋯* and *more options* have no "done" either.
- Only finished tasks can be corrected.

**15. Near misses become the wrong task, silently.**
- Steps: paste items with `"module":"Gym"`, `"module":"reading"` and `"module":"swimming"`.
- Actual: three plain 30-minute tasks with no icon. The real Gym is 60 minutes. Nothing says they weren't recognised.
- Unknown fields are dropped silently too, which is why bug 1 is easy to miss.

### Medium

**16. The finish time shown for *Add to the end* is wrong.** Put a 5-hour task on today, then paste a 30-minute plan.
The preview says "done by about 09:30"; the real finish is after 14:00. The file's `gap` is also ignored when adding.

**17. Nothing warns that a plan runs past bedtime.** Paste two tasks of 600 and 500 minutes with `"bed":"22:00"`.
The preview and the main page both say done by 03:25, with no "over" and no "tomorrow". The default *activity* view
hides the bedtime.

**18. With two JSON blocks, the first one is used.** Paste an AI reply with a draft block and then a final block. The
draft is imported.

**19. *How to ask an AI* overwrites the clipboard.** Copy the AI's plan → open the import → tap that link. It looks
like help, but it replaces your copied plan with the prompt.

**20. Pasting on the first page seems to do nothing.** On a first visit, paste Plan A. The import opens behind the
welcome page, where you can't see or tap it.

**21. Some input is ignored in silence.** Dropping a `.txt` file does nothing. Neither does pasting JSON on the page
without `"doneby"` in it.

**22. A tap outside the import closes it** and loses the pasted text and any corrections to it.

**23. Exports of another day carry today's date.** View yesterday → Settings → *Export today*. The file name says the
28th; its contents are the 27th. The Markdown heading is wrong in the same way.

**24. The activity editor drops things in silence.** A link typed as `example.com/tabs` (no `https://`) disappears on
save. Two details with the same label share one key, so they can't hold different values.

### Low

**25. Text overlaps in windows.** The "7 tasks · done by…" line sits 6px over the last task in the import preview, in
every size and theme. Labels overlap buttons in *New activity* on a phone. Cause: `.box p { margin: -6px 0 14px }` in
`src/features/sheets/sheets.css`.

**26. Import errors stay in English** in Japanese and German, and use code terms such as `plan.items[2]`.

**27. Wrong plurals:** "1 tasks", "Saves 1 activities".

**28. The docs disagree.** The schema allows 50 sets, the app 20. `docs/FOR-AGENTS.md` doesn't list `rest`, `checks`,
`group`, `rarity` or the `anchor` size, all of which work.

## Design problems, worst first

1. **You can't edit in the preview.** It shows names and lengths only. Start times, breaks and sizes aren't shown. To
   fix one length you must import first or edit raw JSON.
2. **Import opens in play mode.** The next step is to check and adjust, but the page shows *Start* and locks the plan.
   You must notice *edit plan*.
3. **The main feature is hidden.** It is under Settings → third tab → below other buttons, or at the bottom of
   *+ add*. The welcome page, the first hints and the empty day never mention AI.
4. **The prompt doesn't suit a loose description.** It tells the AI to interview you first. It leaves out today's
   date, the time now, your usual wake-up and bedtime, and what is already on today.
5. **Four exports with similar names** (*Export today*, *Export day*, *Copy today for an AI*, *Export everything*), and
   only one makes a file that restores a day.
6. **Small tasks don't show their length** on the tree (Lunch shows `09:00`, not `30m`), so an imported plan is hard to
   check.
7. **The activity editor asks for too much.** On a phone you must scroll to reach *Save*, and size and rarity
   come before length. Name, icon and length would do, with the rest under "more".

## Feature ideas (not bugs)

1. **Start times in the format:** `start` on a task and on the plan, plus `wake`. Add them to the prompt and guide.
2. **Editable preview:** change name, length, time and order, untick tasks you don't want, and pick the day.
3. **Forgiving import:** repair common mistakes, then show "fixed 2 things, skipped 1".
4. **"Plan with AI" on the empty day:** *1. Copy prompt*, *2. Paste answer*, with a paste button for phones.
5. **"Just convert this" prompt:** you type your ramble into doneby and it copies one message that asks the AI for
   JSON only, with sensible guesses.
6. **Undo after import**, kept until the next change.
7. **Update today:** match tasks when re-importing, keep finished ones, and change only the rest.
8. **Describe a past day:** import what really happened, with real times and done or skipped.
9. **Restore from backup:** choose which days to bring back, with a warning before anything is replaced.
10. **Copy a fix request:** one button that copies the errors and the original JSON for the AI.

## What worked

- All 248 existing tests, the build, the format check and the example check pass.
- JSON inside an AI's chat reply is found, even with text around it.
- No page errors or crashes in any test. HTML placed in names, icons and details was shown as text and never ran.
- No sideways scrolling at 390px or 1280px, light or dark.
- Welcome page, wake and bed setup, and the first hint work on phone and PC.
- Editing a task, starting and finishing it, saving a plan, adding, changing and deleting activities all work.
- Bedtimes after midnight are placed on the right day. The built app opens offline.

## Not tested

- A real phone, Safari or Firefox. The phone tests were Chrome at 390px with simulated touch.
- A live AI: the replies were written by hand to match typical AI output.
- Dragging, sounds and long real-time use, which were outside this audit.
