# Accounts and friends

Built on 31 December 2026. What holds is `firestore.rules`; the app only makes it pleasant. `npm run test:rules` tries to break the rules in the Firestore emulator with made-up people (needs Java 21 or newer; it is not part of `npm test`).

**A change to `firestore.rules` does nothing until it is published in the Firebase Console.** Until then the app works as before: sync goes on, and the account page says that usernames and friends aren't switched on yet.

## Where things are

```
users/{uid}/state, days, events   everything of one person. Only that person, friends included.
users/{uid}/blocked/{otherUid}    { name } whom I blocked. The blocked person can't see it.
names/{username}                  { uid } one name, one owner. Asked for by its exact name, never listed.
profiles/{uid}                    the card: name, icon, theme, level, bronze, silver, gold, platinum. No other field fits.
links/{uidA_uidB}                 one per pair: users, from, to, fromName, toName, state (asked, friends). No times.
gone/{uid}                        empty. This account was deleted; an old device can't write anything back.
```

- **Username:** 3 to 20 of a–z, 0–9 and `_`. It is never made from the Google name. A name and its card only change together (one batch), so nobody has two names or somebody else's.
- **Google name, email and photo** are only in Firebase Authentication. The app shows them to their owner until there is a username, and writes them nowhere.
- **Card:** written after a sync when something in it changed (`features/friends/social.ts`). Only accepted friends can read it. The icon is the picked one from the app, never the photo.
- **Asking:** in your own name, to somebody whose exact username you typed. Only the one who was asked can accept. Either side can end it at any time; the other isn't told.
- **Blocking** ends the link in the same step and refuses new requests. The refused person reads "This person can't be added".
- **Two people, one browser:** when another account signs in, what is here is put aside on the device under its owner and comes back with them (`features/sync/aside.ts`). `syncOnce` refuses to mix two accounts.
- **Signing out** (`leaveDevice` in `features/sync/sync.ts`, `putAside` in `aside.ts`) puts the same things aside, also what never reached the cloud, and the app loads empty. They come back when that account signs in again: at once on an empty device, or after the first sync if something was done here in between (`bringBack`), so that both end up in the account. A browser without room for it signs nobody out on its own. Nothing is deleted.
- **No edit vanishes** (`core/sync.ts`, `core/syncMerge.ts`; tests in `tests/safety.test.ts` and `tests/accounts.test.ts`): a document is only written if the cloud still holds what was read (`CloudMoved`; Firestore does both in one transaction), otherwise the sync reads again and starts over. After every wait it asks whose data is on the device and stops if that changed. What arrives goes into the open app at once (`applied`, `reloadAll` in `core/store.ts`), and tasks stay the same objects, so an open sheet keeps working. A list a version doesn't know is merged entry by entry (by `id`, or by the word), so new lists should have ids. Notes changed on two devices are kept one under the other, and counts from both are added. A sync that breaks off tries again by itself, waiting longer each time.
- **Deleting an account** (`features/friends/deleteAccount.ts`): Google asks again, then the mark in `gone`, all documents, links, card and name, the sign-in, and this device. It can be run again if it broke off.

## If more is ever shared

Friends never read `users/{uid}/`. Anything new gets its own copy with its own rule, is off until the person turns it on, and can be taken back.

## Trying it on a PC

`npx firebase-tools@15 emulators:start --project demo-doneby --only auth,firestore`, then `npm run dev` and open `http://localhost:5173/?emulator=1&as=ann`. Another browser profile with `&as=ben` is a second person. There is no Google window: `as` is who signs in. None of it touches the real project.
