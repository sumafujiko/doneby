# Round 0.8.1, fixes

Version 0.8.1 is on `main`. All 856 tests pass, and the build, the format check and the hole check are clean.

## What was wrong, and what it does now

| | Was wrong | Now |
| --- | --- | --- |
| 1 | Logging four finished things at 15:40 ended the day, with a trophy and "finished 09:30" | Play says what is logged and offers **What's next?** and **That's it for today**. The day ends when you say so, at bedtime, or at midnight |
| | The end of the day showed guessed times as if they were known | They have the "~" there too |
| | Trophies and streaks counted what was logged afterwards | Only what was planned before it was done counts. Logged things stay in History and Stats. Nobody loses a trophy |
| 2 | Start my day started the clock | Play opens with the first task ready. You press Start, then comes "in one go, or in rounds", then the clock runs. Done by stays right while you wait |
| 3 | `npm run holes` said "No holes" although it had stopped early | It opens every different sheet once and gets to the end. If it can't, it fails and lists what it didn't see |
| | It had never got to six holes: three in sheets, two under the plan for another day and in My day, one in the chips of a day | Filled |
| 4 | History, Stats and coming back to Edit were slower than in 0.7 | See below |
| 5 | "Tap below" beside the tiles on a PC | "Tap an activity. It goes here." A test keeps *below*, *above* and *beside* out of My day |
| 6 | My day was mostly English with the app in Japanese | All of it is Japanese, and so is what opens from it: the AI sheet, pasting, the question about rounds, what is logged. It fits at 360 wide |

## The numbers

Milliseconds until a tab is complete, on a phone screen with the processor slowed down four times. Middle of six runs each, old and new taking turns.

| Tab | First time, 0.7 | 0.8.1 | Next time, 0.7 | 0.8.1 |
| --- | --- | --- | --- | --- |
| Edit | 474 | **241** | 337 | **75** |
| History | 220 | **202** | 138 | **128** |
| Stats | 331 | **319** | 300 | **222** |
| Settings | 127 | 116 | 116 | 102 |
| Back to Play | | | 128 | 117 |

The start of the app takes 858 instead of 901. Differences of about 10 are chance, so the first opening of Stats is level with 0.7 rather than faster.

**The 0.7 number for Edit in the last report was wrong.** When you came back to Edit, 0.7 showed an empty page first and filled it a moment later, and the measuring didn't notice the filling. So the 90 ms in the last report were only the empty page. It is counted now, for both.

The hole check: 1,720 different screens and sheets in 6 minutes, 6 holes before, none now, nothing left unseen.

## What I decided for you

1. **The end of a logged day.** A day begun by logging never ends by itself before bedtime. A day that had a plan, and finished it, still says Done for today.
2. **Old days** stay as they were counted. Only what is logged from now on is left out of trophies and streaks.
3. **Points** for a single task stay, also for a logged one. The extra points for a full day need a plan.
4. **Closing the question about rounds** starts nothing.
5. **Start now** (after pasting a plan, or in + Add) still starts the clock, because it says so, but it asks about the rounds first. Starting from a notification doesn't ask.
6. **German came along.** The app keeps both languages of a text in one row, so the new rows have German too.
7. **Two sections of very different height** now stand under each other. Side by side they left a hole.
8. **Stats on a phone** lays out what is below the screen right after the first picture.
9. **The hole check** taps only the first ones of many of a kind, such as days in a calendar, and doesn't tap around in the preview, which plays by itself. It also reported three things that are no holes (a heading with nothing at its right edge, and things that stand in the middle on purpose), so I taught it those.

## What I couldn't test

- A real phone and iOS Safari. Everything ran in Chrome, by touch events.
- Setting up an AI for good (ChatGPT, Claude, Gemini) still has English steps in the Japanese app. It is two sheets away from My day.
- The Japanese was not read by anybody who speaks it. Ask somebody about the short ones first: 次は？, もうしたことは？, 今日を記録する.

## Seen, but not changed

At 768 wide the header is crowded when you scroll in Edit: the time is cut off and "Settings" touches "Collection". It was like that in 0.7 already.

## Pictures

All days are invented.

**Four things logged at 15:40, and a day after Start my day: nothing runs yet**

![Logged, and ready to start](round-0.8.1/logged-and-start.jpg)

**My day in Japanese at 360 wide**

![My day in Japanese](round-0.8.1/japanese.jpg)
