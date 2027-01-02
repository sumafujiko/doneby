# Round 0.9 "Hazel": an empty day, tapped together and started

Version 0.9.0 is on `main`. All 920 tests pass; the build, the format check and the hole check are clean.

## The four steps

Before: one screen with everything on it.

![Before: empty, after eight taps](round-hazel/before.jpg)

After: one question at a time.

![After: the four steps](round-hazel/after.jpg)

## Your own case

10:24, the same eight taps in the same order, then your words (with invented names) typed under the app's text. The text went to a fresh assistant that saw nothing else. It wrote:

```
- Brush teeth · about 5 min · everyday
- Shower · about 10 min
- Breakfast · about 20 min · dish: porridge
- Walk · at 11:30 · about 30 min · with Sam · coffee
- Anki · about 20 min
- Reading · 25 min · book: The Quiet Hour
- Language output · 25 min · bigger
- Dinner · around 19:00 (guess) · about 30 min · dish: leftovers
```

> I put the walk at 11:30, with Anki, reading and output together after it, as there isn't room for all three before. Breakfast is a bit longer so you have time to make the porridge.

![From the taps to the finished day](round-hazel/own-case.jpg)

Eight tasks, done by 13:25, dinner last and not part of it. **Without any AI,** the eight taps give Brush teeth, Shower, Breakfast, Walk, Reading, Anki, Language output, and Dinner at 19:00. Set the walk to 11:30 and breakfast is before it.

## The numbers

| | Before | Now |
| --- | --- | --- |
| Words on an empty day, 390 wide | 64 | 25 |
| Words after eight taps, step 2 / 3 / 4 | 77 | 36 / 29 / 57 |
| The text for the AI | 595 words | about 580 |

Step 4 isn't halved: it shows eight tasks with their times and lengths. Without the numbers it is 34 words.

| By touch, English and Japanese, 390, 360 and a PC | Taps | Seconds |
| --- | --- | --- |
| New person at 8:15, five things | 10 | 11 |
| 16:00, five done, three to come | 13 | 14 |
| 22:00, only logging six things | 9 | 10 |
| Returning person | 9 | 11 |
| Never uses AI, six things | 12 | 13 |

The seconds are worked out: 0.7 for a tap, 1 to read each step, plus what the app itself takes.

**Speed:** level with 0.8.1. The app starts in 737 ms in both (middle of 15 starts each, processor four times slower), and the tabs differ by no more than chance. The hole check saw every one of about 1,650 screens and sheets.

**Real answers:** 15 dictated stories, each answered by a bigger assistant and the hardest also by a smaller one, and pasted through the app. All 15 of the bigger one gave a sensible day (three of them answered a text a few words older than the final one). When nothing was said, it asked its three questions first. They showed me what my own tests hadn't: a task the AI renamed became a ninth one, for example. That is fixed, and so is an English answer pasted onto a Japanese day, which doubled two tasks.

## What I decided for you

1. **Setting the first time** lays the day out once more around it. After that your order is never touched.
2. **The AI's order wins,** except where it would make a fixed time late.
3. **A pasted answer goes straight into your list,** with one Undo for all of it. There is no extra preview sheet.
4. **Lunch on a long day of work** is put inside the work, as a small sign. Before, it came after eight hours, at 16:40.
5. **The done/ mark you drag wins** until you choose another big one. If only meals are left, the last one decides.
6. **The big one is suggested** when it was gold three times and on most days, once a day.
7. **Titles** of the last 60 days go to the AI for today's tasks. Names of people never do.
8. **Colours:** grey for teeth, dishes, plants, bin, coffee; purple for work, gym, running, study, language output; blue for the rest.
9. **Now:** of three versions I kept the one that is a slim row with the time in the same column and a coloured edge.
10. **When you come back from the AI** its sheet has closed, and **Paste my plan** is the one big button.

## What I couldn't test

- The real ChatGPT and Gemini, a real phone, and real dictation.
- The smaller assistant once put Dinner before Anki and Reading (one of two tries). The app can't know that this is wrong. One drag puts it right.

## Seen on the way, not touched

- Play in Japanese still has English lines ("between 10:04 and 10:26").
- History puts the done/ sign after the last task that isn't optional, also when a gold one came earlier.
- At 768 wide the header of Edit is crowded while scrolling.
