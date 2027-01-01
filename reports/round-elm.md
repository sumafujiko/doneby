# Round 0.6 "Elm"

Work in progress. The short summary comes here when the round is done.

## 1. Fast and modern

Measured with `npm run perf`: the built app in Chrome, 390x780, processor slowed 4x, 28 invented days. "First time" is
when the tab's frame is there, "complete" when the last piece of it is.

### Before

First view 971 ms.

| Tab      | First time | Complete | Next time | Complete | At rest | With a timer | Styles/s |
| -------- | ---------- | -------- | --------- | -------- | ------- | ------------ | -------- |
| Edit     | 698 ms     | 1187 ms  | 508 ms    | 911 ms   | 31.7%   | 29.4%        | 234      |
| Play     |            |          | 224 ms    | 445 ms   | 3.8%    | 12.4%        | 0        |
| History  | 282 ms     | 282 ms   | 184 ms    | 184 ms   | 3.8%    | 4.9%         | 0        |
| Stats    | 467 ms     | 468 ms   | 356 ms    | 357 ms   | 4.4%    | 5.7%         | 0        |
| Settings | 257 ms     | 441 ms   | 308 ms    | 496 ms   | 3.9%    | 5.1%         | 0        |

On a very first visit: 22.9% busy on every tab, 240 styles a second, with nobody touching it.

### What made it slow

- Styles like `body:has(#sheet)`: after every small change anywhere, the browser worked out the whole page again. They
  are plain classes now (`src/fx/marks.ts`), and a test keeps them out.
- Every tab redrew the whole tree, also when it was hidden.
- The height of the top bars was found by asking every element on the page.
- The day was checked and repaired hundreds of times in one drawing. Now once.
- Five endless small movements in the tree ran on every frame, and the background 20 times a second.
- The page was laid out once before the app had even started, and waited for the letters.
