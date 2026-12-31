# Round Final Report

All three items are on the live site. They were tested in a phone-sized browser, **not on a real phone**. The list at the end is for you.

## Done

1. **Focus scroll (`1f67974`)**
   - On a phone, Focus is one fixed screen. Pulling down does nothing.
   - Swiping up goes one step to the tree. The tree scrolls and stops at its end. At its top, one swipe down goes back to Focus.
   - Checked in ten states (running, long name, checklist, counter, time up, empty day and so on) at 390×844, 411×780 and 360×640: nothing is cut off and nothing scrolls.
2. **App links (`f5d49c6`)**
   - A task with a known app or link has one "Open … ↗" button: in Focus beside Done, in the Play list, and in the task's edit sheet.
   - Your own link: tap a task in Edit, scroll to **app or page**, paste it. For a book, the link stays with the book for next time.
   - What it opens, in this order: your own or the book's link, a link in the name or note, an app named in the task, the activity's link.
   - It knows about 30 apps by name, such as Anki, YouTube, Duolingo, Bunpro, Spotify and Kindle. "No YouTube" gets no button.
   - Opening the app of the current task also starts its timer.
3. **Guided first visit (`ec9380e`, `0689b00`)**
   - On a phone: what do you want to do first, how long, Start. That is four taps from opening the app to a running task, then one line says to press Done.
   - Skip is on every screen, and the phone's back button goes to the question before.
   - Settings → replay the first setup shows it again and saves nothing.

After each item the tests (510 at the end), the build and the format check passed, and the deploy succeeded. The first visit was also run on the live site in English, Japanese and German.

## What a web page can and can't open

| | What happens |
|---|---|
| YouTube and most others | An ordinary web link. The phone opens the app if it is installed, otherwise the site. |
| Anki on Android | AnkiDroid opens on its **card list**, not on your decks. The decks are in its menu ☰. AnkiDroid lets a browser open nothing else. Without AnkiDroid, AnkiWeb opens. |
| Anki on iPhone | AnkiMobile opens and syncs. Without the app, Safari may show an error first; doneby then offers AnkiWeb. |
| Anki on a PC | **Could not be launched.** The program accepts no links, so the button says "Open AnkiWeb". |
| WaniKani, Todoist, AnkiWeb | Always the website: no app of theirs is linked to those sites. |

Sources: [Chrome's rules for app links](https://developer.chrome.com/docs/android/intents), [AnkiDroid's source code](https://github.com/ankidroid/Anki-Android), [AnkiMobile's manual](https://docs.ankiweb.net/ankimobile/url-schemes), and Google's public list of which app belongs to which site.

## Not done

- No real phone was used, Android or iPhone.
- AnkiDroid can't open straight on your decks. Only AnkiDroid's makers can change that.
- On a wide screen the first visit is as before (plan it myself, or with AI).
- A reading task has a button only if its book has a link or you paste one.

## Please test on your phone

1. **Focus** in Chrome, and from the home screen if you installed it: pull down, swipe up, swipe down. Does anything bounce or move when it shouldn't?
2. **Sideways swipes in Focus:** on the task card they tick the task, as before. Above the card they change to List. Tell me if that gets in your way.
3. **Anki:** tap Open Anki. AnkiDroid should show its card list. If nothing happens, a small "Open AnkiWeb" button should appear after two seconds.
4. **YouTube:** the app should open, not the site.
5. **Your own link:** paste one into a task and open it from Focus.
6. **First visit:** open the site in an incognito tab and start a task. Better still, hand it to somebody who has never seen it.
7. **iPhone, if you can borrow one:** points 1, 3 and 6.
