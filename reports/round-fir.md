# Round 0.7 "Fir"

Version 0.7.0 is on `main`. All 807 tests pass, and the build and the format check are clean.

## What changed

1. **Done by is your main task.** Meals, videos and games after it are free time, marked as a guess. The preview says "after Reading", and one tap picks another task.
2. **A place and what you do there is one task.** The preview says what it joined, with Undo.
3. **Timeline** is a third view beside tree and list, in Play and Edit, and a running **break** looks like one everywhere.
4. **The start of the day:** telling an AI comes first, a tiny timeline holds what you did already, and *Paste my plan* waits for you when you come back.
5. **Wake-up and bedtime** can be any time, by dragging or typing.
6. **Trackers** hang under Focus with one tap to log. Edit has a calm top, and adding is: type, Enter.
7. **Leaves** have one margin on both sides, and a row of pixels that fills while a task runs.
8. **One app:** whole screens slide, Collection and Library come from the right, Stats and History use their space.
9. **Signing out** sends the last changes, says where your days are and leaves an empty app. They come back with you.
10. **What's new** is one card per day, and the icon is the slash of the logo.

## Before and after

Left is 0.6.0, right is now. All days are invented.

**The preview: done by is after Reading, and not after Gaming**

![The preview: done by is after Reading, and not after Gaming](round-fir/preview.jpg)

**The empty day**

![The empty day](round-fir/start.jpg)

**Telling an AI: the tiny timeline**

![Telling an AI: the tiny timeline](round-fir/tell-ai.jpg)

**Play with trackers**

![Play with trackers](round-fir/play.jpg)

**Adding a task**

![Adding a task](round-fir/add.jpg)

**The top of Edit**

![The top of Edit](round-fir/edit.jpg)

**Play on a PC: the hours before, the timeline now**

![Play on a PC: the hours before, the timeline now](round-fir/timeline.jpg)

**History**

![History](round-fir/history.jpg)

**Stats**

![Stats](round-fir/stats.jpg)

**The Collection**

![The Collection](round-fir/collection.jpg)

**The icon, also round and at 32 pixels**

![The icon, also round and at 32 pixels](round-fir/icon.jpg)

## What I decided for you

**The plan**

- A chore after dinner still counts for done by. Cooking counts as a meal. Walks, sport and showers are never guessed to be free time.
- If you pick another last task, everything after it is free time.
- Several bits of cleaning are joined by your AI (the prompt has an example), not by the app. Two different things at one place stay inside the visit.

**Timeline and start**

- One switch for Play and Edit: Tree, Timeline, List. Activity, Day and 24h moved into ⋯ in Edit. Play's *Hours* is gone; the timeline replaces it.
- What you tap on the small timeline is on your day at once. A time that has passed means done, a later one means planned.
- Half an hour always stays between waking up and going to bed.
- *Paste my plan* waits for 8 hours, or until you press *Not now*.

**Play and Edit**

- Coffee in the strip still asks where. While trackers are on, *more* for them is in Stats and the library.
- Enter adds at once in Edit. In Play it only closes the keyboard, because there you choose now, next or later.
- *Start my day* left Edit: the Play tab does it.
- On a PC a narrow finished leaf shows only its start time, so that its name fits.

**One app**

- On a tab click only the new screen slides. Moving both cost about 30 ms. A swipe still moves both.
- After signing out, your days stay as a copy in the browser, hidden and under your account only. Nothing is deleted. On a computer that isn't yours, clear the browser's website data after signing out. (Erasing in My data would empty your account too.)
- The start page has a quiet *I have an account*. Without it nobody could sign in again after signing out.
- The icon's slash is steeper and three dots wide. The exact slash of the logo looked like a stick at 32 pixels.
- New texts are English in the Japanese and German app, as AGENTS.md says. They are listed in `docs/TRANSLATE-LATER.md`.

## What I couldn't test

- A real phone: the feel of swipes, the keyboard, vibration, heat, and the icon on a home screen.
- Google's sign-in window and the real cloud. I used the app's own test cloud with two invented people.
- A real answer from ChatGPT, Claude or Gemini. I wrote the rambles and the cards myself.

## Unfinished

- Nothing from your list is missing. The three "not now" ideas are in `docs/ROADMAP.md` with their open questions.
- There is no button that removes the copy of a signed-out account from this browser. I left it out, because you said that deleting saved data is off limits.
- The first opening of Edit is complete after 400 ms on this computer, as in 0.6.0. The goal is 300.

## Five things to try on your phone

1. Tell your AI about a day with a main task, dinner and a film. Is the time in the preview the one you expect?
2. Copy the text for your AI, close doneby completely, and come back with the answer.
3. Drag bedtime to 05:30 and wake-up to 13:00.
4. Open the Collection and push it away to the right. Then open it again and use your phone's back gesture.
5. Sign out, look at the empty app, and sign in again. Everything should be there.

## The walk as three people

- **New, not technical:** from *Get started* to the first finished task in five taps. Found and fixed: the length buttons stayed after a task was added, and Cooking had a shopping cart.
- **Busy, small phone (360x640, dark):** start, finish, add, log and look back, all with the thumb. Nothing blocked.
- **Planning with AI on a PC:** tell, copy, reload, paste, start. Nothing blocked. Before the walk, a signed-out person had no way back in from the start page; that is fixed.

## Speed

`npm run perf` (Chrome, processor slowed 4x, this computer). Time until a tab shows, the first time and again:

| Tab      | 0.6.0        | 0.7.0        |
| -------- | ------------ | ------------ |
| Edit     | 132 / 77 ms  | 116 / 75 ms  |
| Play     | 100 ms       | 102 ms       |
| History  | 71 / 67 ms   | 64 / 57 ms   |
| Stats    | 77 / 87 ms   | 66 / 73 ms   |
| Settings | 116 / 106 ms | 102 / 103 ms |

At rest both use the same (10 to 11% here; this computer draws without a graphics chip, so compare only the two).
