# UX round

Someone new can now plan, change and play a day without getting lost. Every serious (A) problem in `ux-audit.md` is fixed.

| Edit shows today, not an empty page | Leaves keep a leaf's shape |
|---|---|
| ![](ux-round/edit-today.png) | ![](ux-round/leaf-shapes.png) |
| **The tree goes on to bedtime** | **Rest buttons say what they do** |
| ![](ux-round/tree-to-bedtime.png) | ![](ux-round/rest-card.png) |

## Decided, and why

- **Edit mode edits today again.** Main opened an empty undated plan, so today looked deleted. That plan now has its own button.
- **"+ Add something" is gone.** "+ add" stays in the header instead, also on an empty day.
- **One pull changes one day.** A fast scroll stops at the edge. `‹ ›` do the same with a tap.
- **Tap the empty hours** and the new task gets that time. A dragged leaf shows the time it will land on.
- **Day and 24h are taller**, so short tasks aren't flat strips. The cost: more scrolling.
- **The first-page example uses the app's own swipe.** A tap there only shows how.

## Left

- New texts are English only; Japanese and German still need them.
- "Keystone", "steady" and "routine" on leaves aren't explained.
- Long names still wrap on phones. "activity" is greyed out on an empty plan without saying why.
- An undated plan's button still says "export day"; the finished page shows its time twice.
- **Not tested:** a real phone, Safari. Touch was only simulated in Chrome.

<details><summary>Features from main: all work after the merge</summary>

- **Plan without a date:** opens on an empty day, never touches today, survives a reload, "apply to today" (keep or restart times, replace or add), "make a new plan", choosing a plan in Play.
- **Typing in place:** wake-up, bedtime (also past midnight), start, length. This broke in the merge and is fixed.
- **Leaves:** first task, tags and links (also on the NOW card), breaks in the list and under a leaf, custom activities, Reading with 0 reps, dropping a leaf after done.
- **The rest:** free-time switch, roots at bedtime, export as JSON, Play on an empty day.

Changed on purpose: "Edit never touches today" (see above).

</details>
