# Round 0.8 "Ginkgo"

Version 0.8.0 is on `main`. All 836 tests pass, and the build and the format check are clean.

## What changed

1. **No holes.** Every group of tiles, chips and fields fills its rows, on every screen. One shared layout does it, it is a rule in AGENTS.md and the spec, and `npm run holes` checks it: 139 holes in 0.7, none now in about 1,000 screens and sheets.
2. **The timeline is the first view** for everybody who never picked one, in Play and in Edit, with the scales Activity, Hours and 24h.
3. **Play on a PC:** done by stands large over the whole width and never scrolls away. The focus card and the plan start at the same height below it.
4. **Timeline and List turn into each other**, row by row.
5. **My day** is one screen: the timeline, twelve big tiles, one button. It replaces the guide and the choice between AI and by hand.
6. **Editing with the thumb:** hold and drag a row anywhere, also into a finished one. Tap a time or a length for big steps. The done/ mark can be moved.
7. **AI only fills in details.** Its text holds your day as a card, and nothing you tapped can get lost or doubled. Twelve invented days with sloppy answers are tests now.
8. **The slash** beats once and sends out a ring of dots.
9. **The background** makes a real wave, and only when you tap the background itself.
10. **Speed:** Edit is complete in half the time, and Stats reopens faster. Some openings are still a little slower than in 0.7, see "Speed".

## The days you asked me to try

On a phone-size screen, by real touch events. Dragging counts as one tap.

| | Day | Result |
| --- | --- | --- |
| a | 08:00, new person, five things, work 9 to 5 | **9 taps**, no keyboard. Three of them set the time of work |
| b | 16:00, woke up 10:30, teeth in the shower, done by after Reading | **16 taps and drags**. Six of them set the wake-up |
| c | 22:00, only log the day | **6 taps**, then "Save my day" |
| d | Returning person, five usual things, start | **6 taps**. About 9 seconds at 1.5 seconds a tap; the app answers each in under 0.4 s on a slowed phone |
| e | AI adds who came along and which book | The taps of the plan, then **3 more**: copy, paste, start |
| f | Never uses AI, never types | Started after **4 taps**. Adding later needs no keyboard either |
| g | PC, all scales, List, Tree | At 1280x720 and 1440x900 done by, the timer and Start stayed in view throughout |

The seconds in d are worked out from the taps, not measured with a person.

## What I decided for you

1. **My day** stays on Play until you start the day, also for a plan you made the evening before. "Morning" means before noon.
2. **Inside another task:** something put into a finished task is finished, into a planned one planned. If the outer one is running, it stays as it was. The label says so before you let go.
3. **A row moved by hand** loses the time you had set for it. In Hours and 24h it takes the quarter hour where you drop it.
4. **Twice:** breakfast, lunch and dinner go on a day once, everything else can go on twice. A quick double tap adds one.
5. **On a day that has started** a planned task is not finished by dragging it up. The tick does that.
6. **An answer from the AI** only adds while the day hasn't begun. What it left out stays, and one button takes it off.
7. **On a phone** the scale is one button that goes on to the next. The tree uses it too, so it left the ⋯ menu, and "Day" is now called "Hours".
8. **On a PC the plan scrolls in its own column.** It looked calmer than folding what is over.
9. **Undo** in My day goes back step by step, but not past a reload.
10. **Gone or renamed:** "Replay the first setup" is gone with the guide, and "Groceries" is now "Shopping". After midnight an empty day asks whether you mean tonight or tomorrow.

## What I couldn't test, and what is open

- A real phone, iOS Safari and real AI apps. The touches were real touch events in Chrome, and the AI answers were invented.
- Japanese fits in every screen the check opens, but nobody who reads it has looked at it.
- **Not fully reached:** "no tab slower than in 0.7". The table below shows where.
- The four ideas for later are in `docs/ROADMAP.md` with their open questions.

## Speed

Milliseconds until a tab is complete, on a phone screen with the processor slowed down four times. Middle of six runs each, old and new taking turns. Differences of about 10 are chance.

| Tab | First time, 0.7 | 0.8 | Next time, 0.7 | 0.8 |
| --- | --- | --- | --- | --- |
| Edit | 508 | **260** | 90 | 136 |
| History | 201 | 240 | 147 | 177 |
| Stats | 353 | 426 | 307 | **240** |
| Settings | 154 | 140 | 141 | 142 |
| Back to Play | | | 133 | 143 |

The start of the app takes 960 instead of 997. What is slower is mostly the measuring that keeps the rows full. Edit draws its rows anew each time, where 0.7 kept the tree.

## Five things to try on your phone

1. Tap five things in My day and press Start my day. Count the seconds.
2. Hold Brush teeth, rest it on Shower, and read the label before you let go.
3. Move the done/ mark up by one row and watch the time in the bar.
4. In the plan, go from Timeline to List and back, quickly and several times.
5. Tap the empty background in two places, one right after the other. Then swipe: nothing should happen.

## Pictures

All days are invented.

**My day on a phone: empty at 08:00, teeth into the shower, moving done by, ready, started**

![My day on a phone, step by step](round-ginkgo/myday-phone.jpg)

**Only logging at 22:00, and a returning person's own tiles**

![Logging at 22:00, and a returning person](round-ginkgo/myday-night.jpg)

**The details from an AI: copied, the preview, something taken off, started**

![The details from an AI](round-ginkgo/myday-ai.jpg)

**My day on a PC at 16:00**

![My day on a PC](round-ginkgo/myday-pc.jpg)

**Play on a PC, before and after**

![Play on a PC, before and after](round-ginkgo/play-pc.jpg)

**The three designs for it. The middle one stayed**

![Three designs for done by](round-ginkgo/hero-designs.jpg)

**Play on a phone: before, after, and the plan below it**

![Play on a phone](round-ginkgo/play-phone.jpg)

**Activity, Hours, 24h**

![The three scales on a phone](round-ginkgo/scales-phone.jpg)

![The three scales on a PC](round-ginkgo/scales-pc.jpg)

**Timeline turns into List, and back**

![Timeline turns into List](round-ginkgo/to-list.jpg)

![List turns into Timeline](round-ginkgo/to-timeline.jpg)

**Holes, before and after**

![Settings, Look](round-ginkgo/holes-look.jpg)

![Stats, looking something up](round-ginkgo/holes-stats.jpg)

![Stats on a PC](round-ginkgo/holes-stats-pc.jpg)

![Settings on a PC](round-ginkgo/holes-settings-pc.jpg)

**The wave: two taps on a PC, one on a phone**

![The wave on a PC](round-ginkgo/wave-pc.jpg)

![The wave on a phone](round-ginkgo/wave-phone.jpg)

**The three first versions of it. The last row, real water, stayed and was tuned**

![Three versions of the wave](round-ginkgo/wave-versions.jpg)
