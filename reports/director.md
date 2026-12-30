# Director pass

All eight items are built and live. Checked in a browser on this machine at 390x844 (touch) and 1280x800, in English and Japanese, light and dark, with each item seen in some of these combinations rather than all. Nothing was tried on a real phone, a Steam Deck or a real controller.

## Done

1. **Screens:** Edit, Play, List, Stats side by side, Play as home. Swipe, tabs, or Q and E. The old edit/play/list buttons are gone.
2. **Header:** the logo with the time, Collection, Stats and your account. Always on top.
3. **Play:** done by, now and next, big and centred. Today only. Finished tasks are folded away.
4. **List:** large rows. The box ticks a task, a tap opens everything else in a sheet, holding a row moves it.
5. **Notification:** see below.
6. **Uncertain time:** tap or hover the flickering time: "Fog ahead: nobody knows yet how long Reading will take." The tasks it means get a dashed frame.
7. **Colour:** the mark in the logo steps through the accents. The new Colours button on Play, and Settings, have the accents and the backgrounds: Plain, Time of day, Aurora, Ember, Ocean, Bloom, True black. Text contrast was measured on each and at 11 hours of the day: 4.8 to 1 at the least.
8. **Controller:** all the buttons you listed. Checked with a simulated pad on Play and List: tick, start, move, change a length, Settings, back, scroll, L1 and R1. The left stick was not pressed in the test, only the D-pad. **It hasn't been tried on real hardware.**

## The notification

Switch it on with the Notification button on Play, or in Settings under Day.

- **Worked in the test browser (desktop Chrome engine):** one notification, updated in place. Done, +10 min and Start (during a break) work with doneby open and closed. The one-minute warning and the end of a timer change the same notification, with sound switched on. The end of a round uses the same path but was not tried on its own.
- **When doneby is closed:** a tap is saved with its time and counted when you next open doneby. Until then the notification shows an estimate, marked with ~.
- **Not possible for a web app without a server:** an alert once Android has put doneby to sleep. The time shown also stands still then. The app says this in one line.
- **A push server would add:** alerts that arrive while doneby is closed. It needs hosting, and your plan's times would have to be sent to it.
- **An Android wrapper would add:** exact alarms without a server, a notification that can't be swiped away, a live countdown and a home screen widget.

## Not done

- Not tried on real devices: Android's back gesture, the notification on Android, the Steam Deck.
- Typing with a controller needs the Deck's own keyboard. Lengths and times change with left and right.
- The controller was only checked on Play, List and Settings, not in Edit's drag and resize.

## Choices

- doneby always opens on Play. The screen you were on is not saved.
- The outer 24 px on each side belong to Android's back gesture. Back from another screen goes to Play.
- List can be changed while you play. The list panel beside the tree on a PC is gone, because List is its own screen.
- List shows the day you opened in Edit. Going to Play returns to today.
- Pomodoro moved from the header to Play. Your level is the thin bar under the Stats icon.
- "Later", "Skip today" and "Optional" on Play are behind one Change the plan button.
- For a task with sets, "+10 min" is "+5 min" a set, as before.
- doneby no longer asks for notification permission by itself. The switch is per device. Swiping the notification away hides it until the next task.
- True black makes the whole app dark and black. Choosing Light switches it off.
- Y adds time to the task the focus is on in List, otherwise to the one going on.
