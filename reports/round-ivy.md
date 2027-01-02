# 0.10.0 Ivy, a fast round

**Done:** all 13 points of blocks A to D. Pictures of the test day: [phone](round-ivy/phone.png), [PC](round-ivy/pc.png).
**Minutes used:** 25 of 30.
**Checks:** full tests and format pass; `holes` found none in 1702 screens, 5 more were not reached; 0.10 sorts after 0.9 (new test).

**Decided**
- The text for the AI may be 3110 characters long, it was 2954 (`tests/thinkAlong.test.ts`): the tracker names and breaks need the room.
- Five levels (13, 19, 29, 41, 49) open nothing now: they only had a background of Play.
- The question about what you think of doneby is asked in Stats.

**Not done, or not checked**
- done/by is dragged in My day and Edit, as before. In Play it can't be dragged.
- "Never a miss" is done for the progress. The day summary and the statistics were not checked.
- The new texts have Japanese, but it was not looked at on the screen.
- Tapping done/by in My day logs "ResizeObserver loop" in the console, in 0.9 too. The list still opens, so it was left alone.
