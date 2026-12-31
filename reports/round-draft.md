# Round: editing, time and waking

All four items are done and live on https://sumafujiko.github.io/doneby/.

## Done

1. **Edit is a draft.** What you change on today in Edit doesn't touch Play until you tap **Review and save**. You see what changes first, and you can throw it away. The draft is still there after closing the app.
2. **Focus tree.** Tasks have a smallest and a largest size, so a long task no longer pushes the rest away and a finished one no longer shrinks to a stub. Finished tasks stay. A switch goes between **Activity** and **Hours**, and it is remembered.
3. **The app knows the time.**
   - A pasted plan, a saved plan, a plan without a date and yesterday's changes all start from now. A task whose time is over loses that time and comes in its turn. One that is under way comes first, with the minutes that are left.
   - What no longer fits before bed stays in the plan and is named before you save it.
   - The text for your AI says what time it is and to plan from there.
   - After midnight it is still the same day. A line in Play says so, with a button to start the new day. In the morning it may ask "Did you sleep?".
   - After midnight, *Plan with AI* and a pasted plan ask "tonight or tomorrow?" with two buttons, when the plan doesn't say it.
4. **I'm awake now.** The first screen of a new day has one big button. It sets your wake-up to this moment, the whole day follows, and there is an undo. "I woke up at another time" is the small choice under it.

## Not done

- Not tried on a real phone. I checked in a browser at phone size (390x844, touch) and at 1440px, in English and Japanese.
- German texts are written, but I only looked at the German screens for item 1.
- A draft and the choice of day after midnight stay on one device. They are not synced.

## Choices I made

**Edit**
- Only today is a draft. Other days and plans without a date still save as you go.
- If you never saved a draft and the day is over, you can bring its changes to the new day or throw them away.
- No ticking off in Edit. Coffee, counters and notes count at once. A finished task can't be lost by saving.
- "Update my day" in Play still changes the day directly, after its preview.
- "Reset today" is now in Play under *more*. It asks first.

**Focus tree**
- It has its own Activity/Hours setting, apart from the one in Edit.

**Time**
- The night ends two hours before your usual wake-up (between 4:00 and 10:00; 5:00 if none is set). After that the new day opens by itself, unless a plan from the evening is still under way.
- "Did you sleep?" only comes in the morning, when the old plan has unfinished tasks and nothing was ticked for four hours.
- "01:30" in a plan for today means this night.
- The checkbox "Start now instead of 09:00" is gone, because that now happens by itself.

**Waking**
- With a plan, the button shows until five hours after your usual wake-up. On an empty day it shows at any time. It doesn't show on your very first day, or when "Track my wake-up time" is off.
- Waking up earlier than planned also moves the start to now. Fixed times still to come stay.

## Test on your phone

1. In Edit, change a task. Look at Play: nothing changed. Go back, tap **Review and save**, and look again.
2. In Play, scroll to the tree with one long and one finished task. Switch Activity and Hours, close the app and open it again.
3. In the afternoon, paste a plan with a task "at 09:00". It should not stand at 09:00.
4. In the evening, paste more than fits before bed. The preview should name what doesn't fit.
5. After midnight, open the app. It should still be the same day. Tap **Plan with AI** in Edit: two buttons, tonight and tomorrow.
6. Tomorrow morning, tap **I'm awake now**, then **Undo**, then tap it again.
