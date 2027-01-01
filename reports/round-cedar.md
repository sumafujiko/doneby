# Round 0.4 "Cedar"

First use, app feel and feedback, on the phone first. Checked with real touch events on clean browser profiles at
390x844 and 360x640, and once at 1440px. All days and names are invented.

## The first three minutes

**Before** (opening, example, three steps, timer, first task done, adding):

![Before](round-cedar/before.jpg)

**After** (opening, three steps, timer, first task done, adding, the day):

![After](round-cedar/after.jpg)

From opening the app to a day with two more tasks: **9 taps**, plus typing. Before, the first task ended on "Done for
today · right on plan" with nothing to do next.

## Six people

Taps are from a clean profile, typing not counted. I played these people myself with a script, so "hesitated" means the
place where the screen gave no clear next step. Real people may stop somewhere else.

| Who | Taps | Where they hesitated or misread | Now |
|---|---|---|---|
| a) 65, never used a planner | 9 to a planned day | "Lunch with Maria at 12" was planned for right now, and "at 12" stayed in the name | It is Lunch at 12:00, and the other tasks go before it when they fit |
| b) Only wants 25 min | 4 to the running timer, 6 to the end | "Your time is running" stayed after the time was up | The tip goes when the time is up |
| c) Messy AI plan at 4pm | 5 to the plan in Play | "4:30 pm – Call the bank" became a task "pm" at 4:30 in the morning, and the day began with Breakfast | The time is right, and *Leave them out* takes away what is already over |
| d) Forgot the timer last night | 1 to the new day | Two questions with two red buttons at once | One question, *Did you finish it?* Yes counts the planned time, not ten hours |
| e) 20 tasks, 360px | 2 to tick one in the list, 3 through its sheet | Nothing wrong found | – |
| f) Offline halfway | 7 to the first task done | Nothing wrong found: closing, opening, finishing and Stats work offline | – |

![The morning question, the pasted plan, offline, 20 tasks](round-cedar/people.jpg)

On the PC the footer jumped up into the page while the morning question was there. Fixed too.

## Done

1. **After the first task:** a short warm moment and one question with two choices. Skip shows only those choices. Tips come
   once, one per visit, with *Show tips again* in Help. No unread dot for new users. The example fits one screen. Praise
   shows only when it is true.
2. **Planning with AI:** one thing per step, opens ChatGPT, Claude or Gemini and remembers which. *Paste my plan* waits,
   also after the phone closed the app. Each mistake is explained in plain words, with a field to paste by hand.
3. **Feedback:** *Tell us what you think* in Help and on the account page, once after the third day, and from the error
   message. The text is shown first, then shared or copied.
4. **Every touch answers:** one set of answers for the whole app, in `docs/SPEC.md`. Vibration can be switched off.
5. **Like an app:** home screen offer, dark start, slim header, notch and bottom bar, sheets that follow the finger, tabs
   that keep their place.
6. **Bug hunt:** the table above.

## Not done

- **No real phone.** Touch, the start and the share sheet were tested in a browser that acts like a phone. iPhone was not
  tested in Safari.
- **ChatGPT, Claude and Gemini** themselves were not used. The way there and back was tested with my own sample answers.
- **Moving a task to tomorrow and dragging** in the 20-task day were not walked again.
- A message with two buttons ("Your plan is in") covers the lower edge of *+ Add* for a few seconds.

## Choices

- On a phone the text for the AI is copied, not shared: one way is easier to explain.
- "Profile menu" is the account page, because there is no separate menu.
- The home screen offer comes only on phones, and seeing it once counts as asked.
- The vibration switch shows only where the device can vibrate. iPhones can't do it from a web app.
- The status bar on iPhone is black, so nothing of the page lies under the clock.
- The example day uses everyday words instead of "Deep work" and "Review & ship".
- A task counts as left running when it is more than three hours over its time.
- What is over in a pasted plan stays in unless you leave it out. Nothing disappears by itself.

## Try on your phone

1. Put doneby on the home screen and open it: is it dark from the first moment, with nothing under the notch?
2. Do the whole AI way with your own AI app, and switch apps in between.
3. Finish a task, then the last must-do: does it feel good, or too much?
4. Pull a sheet down. Press back on Android in Add, in Stats and in Play.
5. Send yourself a feedback text from Help.
6. Give it to your mother without a word, and watch where she stops.
