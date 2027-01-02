# Translate later

Texts without Japanese and German. The app shows them in English until one later round does them all.
Written by `npm run translate:list` (also part of `npm run build`); don't edit it by hand.

To translate: add a row `'English': ['Japanese', 'German']` to `src/core/texts.ts`, keep every `{placeholder}`, and run
the script again. Labels go into `src/core/i18n.ts`, patch notes into their own file in `changes/`.

**299 texts, 0 labels, 8 patch notes.**

## built-in names

- `Phone away.`
- `Meal`
- `Snack`
- `Course`
- `Email`
- `Paperwork`
- `Finances`
- `Drawing`
- `Crafts`
- `Commute`
- `Post`
- `Podcast`
- `TV`

## src/app.ts

- `Pick a day`

## src/features/clearDay/clearDay.ts

- `Erased: {day}`
- `Clear {day}`
- `Clear the plan`
- `Nothing is left to do, so there is no plan to clear.`
- `What is done stays: 1 task.`
- `What is done stays: {n} tasks.`
- `1 task goes.`
- `{n} tasks go.`
- `Erase the whole day`
- `Ticks, times and what you logged go too, on all your devices. Other days stay.`
- `It happens at once. You can undo it for a few seconds.`
- `Clear day`

## src/features/counters/counters.ts

- `Show it behind Log`

## src/features/data/data.ts

- `1 state`
- `{n} states`
- `States`
- `one line per state`

## src/features/details/howLong.ts

- `how long it took isn’t known`

## src/features/edit/change.ts

- `Not in the answer, so it stays: {what}`
- `Take it off my day`
- `Take them off my day`
- `after {task}`
- `Done after which task?`
- `One task now: {task}, at {place}`
- `Your tasks stay as they are.`
- `I did this`

## src/features/edit/playLine.ts

- `See it`
- `1 change not saved`
- `{n} changes not saved`

## src/features/feedback/feedback.ts

- `Tell us what you think`
- `good`
- `confusing`
- `broken`
- `How is it?`
- `In your own words`
- `What do you like?`
- `What did you do, and what happened?`
- `What did you look for?`
- `This is all that is sent, and only by you:`
- `Send it to someone`
- `Hold your finger on the text to copy it`
- `Thank you.`

## src/features/friends/friends.ts

- `No username yet`
- `Friends find you by it. 3 to 20 characters: a to z, digits and _.`
- `This is your current username.`
- `Taken`
- `Checking…`
- `Free`
- `Saving…`
- `Username saved.`
- `Someone just took that name — try another one.`

## src/features/head/head.ts

- `{day}: pick another day`
- `Back to today`
- `about {t}, {range}`

## src/features/head/planMenu.ts

- `Note how the day is`

## src/features/head/unsure.ts

- `between {a} and {b}`
- `Done {range}. It depends on: {list}.`

## src/features/home/home.ts

- `doneby is on your home screen now.`
- `Tap Share`
- `At the bottom or the top of the screen. Maybe behind •••`
- `Tap Add to Home Screen`
- `You may have to scroll down a little`
- `Tap Add`
- `Then open doneby from your home screen`
- `Open the browser’s menu`
- `Three dots, at the top or the bottom`
- `Tap Add to Home screen`
- `Some browsers call it Install`
- `doneby on your home screen`

## src/features/inventory/inventory.ts

- `optional`
- `{n} of {m} rounds`
- `{n} of {m} steps`
- `{n} of {m}`
- `{n} of {m} min`
- `{name} is done`
- `Skipped`
- `Every day you plan stays here, with what you got done.`
- `Plan today`

## src/features/io/io.ts

- `Your browser doesn’t let doneby paste by itself.`
- `Nothing is copied yet. Go back to your AI and tap Copy under its answer.`
- `Fill in details with AI`
- `Tell an AI about my day`
- `Or paste it here`
- `Paste again`
- `This is the text for your AI, not its answer. Paste it there and send it first.`
- `Only the top of the plan was copied.`
- `This is not your plan. You copied: “{text}”`
- `This is not a plan yet.`
- `Go back to your AI and tap Copy under its answer.`
- `No plan there yet? Tell it: “Give me the plan card.”`
- `The end of the plan is missing. Copy all of it and paste again, or go on with what is here.`
- `No longer: {what}`
- `from {t}`
- `all day`
- `Leave them out`
- `Your plan`
- `Your plan is in`

## src/features/io/quickAsk.ts

- `How long will {name} take?`
- `When did {name} end?`
- `When is {name}?`
- `When did you get up?`
- `Quick check`
- `Skip all`
- `Another time`
- `Other length`

## src/features/io/talk.ts

- `Plan it with AI`
- `I have the answer already`
- `I have a plan already`
- `Open your AI. Hold your finger in its text box, tap Paste, and send it.`
- `Open your AI, press Ctrl+V in its text box, and send it.`
- `Say the rest there, or let it ask you.`
- `Another AI`
- `Tap Copy under the answer of your AI. Then come back and tap here:`

## src/features/io/ways.ts

- `ChatGPT, Claude or Gemini makes the plan.`
- `Add it myself`
- `Copy the answer of your AI, then:`
- `Back to my AI`

## src/features/library/library.ts

- `Things to keep track of, such as your weight. Turn one on and you find it under Log.`
- `counts when you mention it, or from Log`
- `Counts when I mention it`
- `Your own`

## src/features/list/list.ts

- `What the rows show`

## src/features/modules/modules.ts

- `weight, coffee, drinks and your own`

## src/features/myday/myDay.ts

- `Where the next tap goes`
- `More to choose from`
- `Something else…`
- `Find an activity or add a new one`
- `Save my day`

## src/features/now/adjust.ts

- `Past bedtime. What can go?`
- `then`
- `Skipped: {name}`
- `Stop here`
- `Done by {t} now. Your bedtime is {bed}.`

## src/features/now/breakNow.ts

- `then {name}`
- `is over`

## src/features/now/deepFocus.ts

- `Deep focus`
- `Round done`
- `Leave`

## src/features/now/newDay.ts

- `Good morning. “{name}” was still running. Did you finish it?`
- `Yes, finished`
- `Good morning. This is still {day}.`

## src/features/now/now.ts

- `{t} for other things`
- `What’s next?`
- `Free until {t}`
- `Start early`
- `starts at {t}`

## src/features/now/overrun.ts

- `This was during {name}, so it doesn’t count as its usual length.`

## src/features/now/rounds.ts

- `In one go, or in rounds of {n} minutes with short breaks?`
- `Short breaks make it easier to stay focused for a long time.`
- `In one go`
- `In rounds`
- `The clock starts with your answer. It also counts for the next time, and you can change it in the task.`
- `how`
- `in one go`
- `rounds of {n} min`

## src/features/now/todayTree.ts

- `See today’s plan`

## src/features/now/undoDone.ts

- `Round {n} done: {name}`

## src/features/onboarding/landing.ts

- `I have an account`
- `Example day: tap a task to finish it`
- `tap a task → it’s done`
- `Tap or press Space to finish it.`

## src/features/onboarding/tips.ts

- `No, thanks`

## src/features/parts.ts

- `sets`

## src/features/plans/plans.ts

- `Put at least 2 tasks on today first. Then you can group them.`

## src/features/plusnow/plusNow.ts

- `Add to today`
- `That’s my day`
- `{name} is on today at {t}`
- `{name} stays at {t}, but what comes before it takes until {u}.`

## src/features/screens/screens.ts

- `How the plan is shown`

## src/features/settings/help.ts

- `Show tips again`

## src/features/settings/settings.ts

- `good, confusing or broken`
- `Vibrate`
- `Clear today`
- `the plan, or the whole day`
- `activities and bundles: use, make, share`
- `This language didn’t load. Check your connection.`
- `Tips will show again, one at a time.`
- `Put doneby on your home screen`
- `it opens like an app`

## src/features/settings/whatsNew.ts

- `All changes`

## src/features/sheets/add.ts

- `A group or saved plan`
- `All activities`
- `Log something`
- `How the day is`
- `Other ways`

## src/features/sheets/sheet.ts

- `the next one opens at level {n}`
- `The timer stops and the day starts over. Your tasks and finished rounds stay.`

## src/features/sheets/starter.ts

- `You say this once a day. All other times follow from it.`

## src/features/shelf/shelf.ts

- `From my library`
- `Open the library`

## src/features/spine/mode.ts

- `Past day.`
- `A plan without a date.`
- `Planning ahead.`
- `You can still correct it.`
- `Today stays as it is.`
- `Use it today when it is ready.`

## src/features/spine/row.ts

- `then {n} min rest`

## src/features/spine/rowfx.ts

- `Undone`

## src/features/spine/tree.ts

- `What is on today?`

## src/features/spine/zoom.ts

- `How big an hour is`

## src/features/states/states.ts

- `{n} min past {name} at {t}`
- `must-dos +{n} min`
- `other…`
- `How is {day}?`
- `Just a note on how the time was. Your plan stays as it is.`
- `or in your own words`
- `When`
- `from a time`
- `to (optional)`
- `Must-dos done before it`
- `Take it off`
- `Noted: {what}`
- `Taken off: {what}`

## src/features/states/statesStats.ts

- `Compares once there are {n} days with it and {n} without.`
- `A pattern in your days, not a cause.`

## src/features/stats/lazy.ts

- `Stats didn’t load. Check your connection and tap Stats again.`

## src/features/stats/plannedDone.ts

- `One more planned day, and you see it here.`
- `{n} more planned days, and you see it here.`
- `You finish about {n} of 10 things you plan.`
- `You plan about {n} things after {t} and finish {m}.`
- `You plan about {n} things before {t} and finish {m}.`
- `You plan about {n} things from {t} to {u} and finish {m}.`
- `After {t} you usually finish about {m} of {n} things. This plan has {k}.`

## src/features/stats/stats.ts

- `Finish a few tasks, and you will see here where your time goes.`
- `Your charts appear here after a few timed tasks`
- `Planned and done`
- `{n} of {m} done`
- `By time of day`
- `By weekday`
- `By activity`
- `The last {n} weeks, without today. Free and optional tasks and what you skipped are not in it.`
- `Sometimes early, sometimes late`
- `Planned and real length`

## src/features/sync/signDialog.ts

- `Sign in`
- `Your phone and PC stay the same. What is on this device joins your account. Only you can see it.`
- `Your phone and PC stay the same. Only you can see your days.`
- `Waiting for Google…`
- `Bringing your days…`
- `Go on meanwhile`
- `Signed in`
- `That did not work.`
- `Try again`
- `Stay signed in`
- `Signing out…`
- `This browser can’t put your days away. If you sign out now, they stay visible here.`
- `Sign out and leave them here`
- `Saving the last changes…`
- `Not everything is in your account yet.`
- `If you sign out now, the rest waits in this browser and is sent when you sign in here again.`
- `Sign out anyway`
- `doneby starts empty on this device. Your days stay in your account, with a copy in this browser, and come back when you sign in again.`

## src/features/sync/sync.ts

- `You are offline. doneby works as usual.`

## src/features/timeline/drag.ts

- `still to do`

## src/features/timeline/live.ts

- `Add a task at {t}`
- `Woke up`
- `{name}: {t}. Change the time`
- `{name}: {t}. Change how long`
- `the next one goes here`
- `Tap below. It goes here.`

## src/features/timeline/pick.ts

- `{n} h`
- `When: {name}`
- `Starts at`
- `How long: {name}`
- `Mark done`
- `Do it during`
- `What comes after it is free time.`

## src/features/timeline/timeline.ts

- `free · {t}`

## src/features/times/times.ts

- `Up at {t}. The time for {names} is over, so it comes in order now.`

## src/features/trackers/charts.ts

- `change in this time`
- `trend`
- `{v} a week`
- `Nothing logged yet.`
- `Log the first one`
- `Import from a file`
- `A list with a date and a weight on each line. It is read on this device only.`
- `Time`
- `each day`
- `Add or change trackers`
- `All trackers`
- `Add a tracker`
- `Log one to see its chart here.`

## src/features/trackers/logIt.ts

- `{name} today`
- `Trackers · logged for today`

## src/features/trackers/quickLog.ts

- `{name} today?`

## src/fx/feel.ts

- `Working…`

## Patch notes (changes/)

- 2026-12-31-antigravity-3.md (ja, de)
- 2026-12-31-claude-2.md (ja, de)
- 2026-12-31-mobile-feel.md (ja, de)
- 2027-01-01-cedar.md (ja, de)
- 2027-01-01-dogwood.md (ja, de)
- 2027-01-01-elm.md (ja, de)
- 2027-01-01-fir.md (ja, de)
- 2027-01-01-ginkgo.md (ja, de)
