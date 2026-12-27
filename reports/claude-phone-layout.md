# claude/phone-layout

Phone layout notes from `REPORT.md`, plus the size description in Add. Not merged.

**Fixed**
- Add: the size description sits below the size buttons.
- 24h and Day: names are no longer cut off; very long ones end in "…".
- 24h: tap anywhere on a leaf to edit it. The `24:00` label is clear of the roots.
- Hidden scissors: a stray tap by the spine used to remove a leaf. Now the first tap only shows them.
- Bigger tap areas for `+`, `−`, break scissors and bedtime.
- Onboarding step 3: the page was blurred and the `+` couldn't be tapped.
- A built-in card (e.g. Breakfast) shows its own description if it has one.

**Checked**
Tests (244), build and format pass on every commit. Headless Chrome at 390px and 1280px, light and dark, with
simulated taps and one drag. Not tested: a real phone.

**Needs your decision**
1. Reading links now show on phones. To undo: revert `720b488`.
2. Empty hours show a small `+ add` on touch screens. To undo: revert `43f8286`.
3. Drag grips and resize corners are still small. Bigger ones could catch your thumb while scrolling.
