# Round Modules Report

## Done

1. **Theme colours (`f7c852f`)**
   - `done/by` keeps the accent you pick. Every other theme now has its own fixed palette, for light and for dark (Blueprint, the radar one, is lime on blue).
   - History has four heat steps per theme in that theme's own hue. Not done, today and the selected day each have their own mark, not only another colour.
   - `tests/looks.test.ts` measures the contrast of every theme and fails when one is too low. Task colours are the same everywhere.
2. **Play on desktop (`736089e`)**: today's tree fills the width and Focus floats on its left as a panel. Measured at 1000, 1440 and 1920px: it covers no task. The phone is unchanged.
3. **Things that count themselves (`5474c99`)**
   - A coffee mentioned in a task, a step, a note or tonight's notes is counted, with how many, where and how much if you say so ("Walk with 2 coffees at Testbar 7€"). Planned coffees count once they are done. You can correct a count by hand.
   - **Settings → Plans & AI → Things I count** (also in My activities): add water, tea, sweets and others with one tap, or make your own with a name, its words and what to remember. A line lets you try it out.
   - The settings for the coffee counter and the reading links are gone: both belong to their activities. Old coffee and book data is kept and still counts.
4. **What is usual (`3129081`)**
   - Lengths, wake-up and bedtime are learned from your days. From three times on they are filled in where you gave nothing, and shown as "usually 21 min · from the last 8 times".
   - Below three it says "not enough yet, 2 of 3". A length you typed stays; "Use 21 min" is a button next to it.
   - It follows as habits change (the last twelve times, or ten to fourteen days). One odd day hardly moves it. Weekends and weekdays are kept apart once there is enough of both.
5. **Wake-up and bedtime (`a9c134e`)**: one picture of the day from night to night. Drag the sun and the moon by grips below it, so your thumb never covers it. Your tasks, now and your usual times are marked on it. There is also −5 / +5, typing, and your usual time with one tap. It opens from both ends of the tree, and Settings → Day uses the same picture.

After each item: all tests (490 at the end), the build and the format check passed, it was pushed, and the site was deployed. Checked in a browser at 390×844 and 1440px, in Japanese and English, light and dark, spread over several themes rather than every combination of all of them.

## Not done

- Not tried on a real phone. Dragging was tested with simulated touch.
- The usual length is not shown in the side editor of Edit on desktop, because Antigravity is working there. It is in Add and under *more options*.
- Three small texts in the tree and Edit are still under 4.5:1 contrast: "now" on a running set, "+ bedtime", and the phone's "+ add" in done/by dark. They are in Antigravity's area too.
- Contrast was measured on the plain theme background. The animated Play backgrounds (such as Starfield) and the previews in the Collection were not measured.
- The first setup still uses its old round clock for wake-up and bedtime.

## Choices

- **No theme is called or looks like a spinning galaxy.** I took Blueprint for "radar blue". The nearest thing to the galaxy is the Starfield background in Play, which History doesn't show. All themes were measured.
- **Counting:** mentions are read from the text each time, so changing the text changes the count. The same coffee is never counted twice. A price is only used when you give one. "No coffee", "coffee beans" and the like don't count.
- **Reading links** now always show on Reading, also where the old switch was off. Remove them by editing the activity.
- **Other counters** are in full backups, but only coffee has its own CSV.
- **Your own activities** keep the length you gave them; the usual is only offered. Quick tasks and unchanged built-in activities get it filled in. A quick task saved earlier with exactly 30 min counts as "not chosen", since 30 is what every new one starts with.
- **Tasks that take as long as they take** use your time from the first time on, as before, as they have no other length.
- **Bedtime is learned from the bedtimes you entered**, as the app can't know when you really slept.
- **A day that is over** never gets a guessed wake-up or bedtime.
- **Tapping wake-up on the tree** now opens the picture instead of a small field. With a keyboard you can still type the time and press Enter.
- Work went to `main` and to the branch `claude/upbeat-dirac-thg7ro`, never forced.
