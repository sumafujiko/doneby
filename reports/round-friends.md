# Round Friends Report

**One step is left for you: publish the rules (below).** Until then signing in and syncing work as before, but usernames and friends say they aren't switched on yet. Trophies work already.

## Done

1. **Accounts for others (`5e4f424`)**
   - Anyone can sign in with Google and only reaches their own data. Two people using the same browser are kept apart too.
   - Each person picks a username. Google names and email addresses are never stored in the database or shown to others.
   - Settings → Account has "delete my account and data" and a link to a short privacy page in English, Japanese and German. The link is at the bottom of the page too.
2. **Friends (`2870f76`)**
   - Add by exact username, accept or decline, remove, block and unblock.
   - A friend sees username, icon, theme, level and trophy counts. The rules enforce this, not only the app.
   - The rules are in `firestore.rules`. The 13 tests in `tests/rules/` include attempts to break them. I also weakened the rules in 17 ways, one at a time, and the tests caught all 17.
3. **Trophies (`f0438d9`)**
   - Counted as you described and worked out from your days each time, never stored. With two devices on one account, both showed the same count after syncing several times.
   - Four icons drawn for doneby, each with its own shape: cup, cup with handles, crowned cup, gem. Looked at in all six themes, light and dark.
   - The mark is at the top right of the day in History, in week and month. Totals are on your profile, and what counts is behind the small "i" there.
   - A short moment appears when you earn one, only on the device where you ticked the task.

After each item: all tests (500 at the end), the build and the format check passed, it was pushed, and the site was deployed. Checked in a browser at 390×844 and 1440px, in Japanese and English, with made-up accounts in the Firebase emulator.

## Publishing steps

1. Open `firestore.rules` in this repo on GitHub and press the copy button ("Copy raw file").
2. Open the [Firebase console](https://console.firebase.google.com) → your doneby project → **Firestore Database** → **Rules**.
3. Copy what is there now into a note, so you can go back.
4. Replace all of it with the copied file and press **Publish**. It can take a few minutes to work everywhere.
5. **Authentication → Sign-in method:** only Google should be on.
6. **Authentication → Settings → Authorized domains:** `sumafujiko.github.io` must be in the list.
7. So that others can sign in: open the [Google Cloud console](https://console.cloud.google.com), pick the same project, then **Google Auth Platform**.
   - **Audience:** user type "External", status "In production". While it says "Testing", only people on the test list can sign in.
   - **Branding:** privacy policy `https://sumafujiko.github.io/doneby/privacy.html`. People may see the support email address given there, so choose one you don't mind showing.
8. **Check it:** reload doneby, sign in, and pick a username in Settings → Account. Then ask someone else to do the same, add them, and see that you only get their card.

If something goes wrong, paste the old rules back and publish. No data is lost, but usernames and friends stop working again.

## Not done

- **The real Google window was not tested**: this environment can't reach it. Try signing in once, and with an account you don't need, deleting it (Google asks you to confirm first).
- Not tried on a real phone.
- The rules are not published, as you asked.
- There is no limit on how many friend requests someone can send. Blocking stops one person, but they could come back with a new account.

## Choices

- **Usernames** are 3 to 20 characters: a–z, 0–9 and _. You can change yours; the old one becomes free. You only need one for friends.
- **A blocked person** isn't told so. They read "This person can't be added".
- **Another account on the same browser:** the first person's days are put aside on that device and come back when they sign in. They are never mixed.
- **Signing out** leaves your days on that device.
- **Deleting an account** removes your data, username and friends from the cloud and from the device you do it on. An empty mark with the account's random id stays, so that another device can't upload the days again. Other devices are signed out but keep their own copy. Signing in again starts empty.
- **If someone blocked you**, their private block list may keep your username after you delete your account.
- **You run the database**, so you could technically open what others store there. The privacy page says so.
- **"Optional"** is what the app marks as "free or optional". Drafts and tasks taken off the day don't count for or against it.
- **Older days count too**, so you start with trophies from your history. Changing an old day can change them.
- **Today** doesn't break a streak before it is over.
- **On day 7** the week shows gold and platinum. The month shows only the platinum, for space. The year has no marks, as its squares are too small.
- **A friend's trophy counts** are from the last time that friend's app synced.
