# Round Week

All six items are on `main` and live. After each one: 430 unit tests at the end (424 before), build and `format:check` passed, and the live site served that build.

## Done

1. **Swipe back** (`ecdfacb`): inside a section, a right swipe, the browser's back, Escape or controller B goes up one level, never to the tab beside it. Settings, Stats and Inventory.
2. **Free time** (`98dadb3`): free time, gaming and rest are a slim, faded band, still to scale. The **空き時間 / free** button highlights them.
3. **Play Focus** (`2dc81f4`): swipe or scroll down for a view-only tree of today; swipe up to return. Same resistance as left and right.
4. **Inventory** (`3d4ebf1`): opens on this week, Monday to Sunday. One square is one task, filled when done; a finished day turns solid. On desktop the picked day stands beside it. The controls stay on the same pixel in every view (measured).
5. **Empty places** (`424cddf`): one small icon and a few words everywhere. Stats says it once instead of once per card. A stray black square on the Stats screen (an empty tooltip) is gone too.
6. **Looks** (`4ee2a95`): colours are plain tiles; the name shows on hover, keyboard focus or a long press. Each sound is drawn as a wave. Themes and Collection are two separate buttons.

## Not done

- Not tried on a real phone: Android's back gesture, the iPhone edge swipe and long press were only tested in Chrome's touch emulation. A real controller wasn't tested either.
- German has the new words, but only Stats was looked at in it.
- `reports/mum-test.md` came in during this round. None of it was acted on.

## Choices

- Highlighting free time is **off** at first, also for people who had it on by default.
- "Free time" also means tasks that only fill time and the Rest and Screens activities, unless you marked them as important.
- Today's tree opens by swiping either up or down, and has a **今日 / Today** button for those who don't find the swipe. The footer is hidden in Play Focus on phones to make room.
- A left swipe inside a section only gives a little and comes back.
- Inventory on a phone: in the week a tap opens the day at once; in the year a tap opens the month, as single days are too small for a finger.
- Moving week, month or year keeps the weekday or date, and lands on today when today is in view.
- Days to come don't count in the week's total.
- A locked colour shows only its level number; a tap says "Opens at level 22". The Settings layout is unchanged.
