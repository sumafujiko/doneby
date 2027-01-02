# done/by

**What time will I be done if I do everything I want to do today?**

done/by is a one-page daily planner built around that question. You line up what you want to do today, and it tells you when you'll finish. Then you work through it one card at a time.

**Try it live:** https://sumafujiko.github.io/doneby/

### Install on your phone

- **iPhone (Safari):** open the link above, tap **Share**, then **Add to Home Screen**.
- **Android (Chrome):** open the link above, tap the menu (**⋮**), then **Install app** (or **Add to Home screen**).

It runs offline once opened, and your data stays on your device (`localStorage`), unless you sign in with Google to
have the same days on your phone and PC.

## What it does

- **Projected finish time:** shows live, and updates as you tick, skip or reorder.
- **Plan as a spine:** runs from *wake up* to *finish*. Cards sit on either side and you drag them to reorder or switch sides.
- **Card sizes:** each card can be small, medium or big. Any card can have reps, such as 3 × 25 min of reading.
- **Time moves forward:** finished items stack in order at the top, and only the latest one can be unticked.
- **Smaller versions:** skipping a card offers a smaller version instead of dropping it.
- **Timer:** a HUD-style dial; clicking it sets the length without starting it.
- **Coffee log** (optional): home coffee is free, and you add your own cafés and prices.
- **Themes and appearance:** 8 colour themes, light/dark/system, and smooth or reduced motion.
- **Details on cards:** modules have fields, such as the book you're reading, shown on the card and kept in the log.
- **Plan with an AI:** copy a planning prompt and describe your day to any AI. It asks what is unclear, shows you the plan as a list, and writes the file once you say yes. Paste that back; tasks you have already done come in with their times. done/by shows what it would change and what the AI guessed before you use it. The file format is open: see [SCHEMA.md](SCHEMA.md), [docs/FOR-AGENTS.md](docs/FOR-AGENTS.md), [the schema](schema/doneby.schema.json) and [examples](examples).
- **Export and backup:** a day or everything as a `.doneby.json` file you can import again, or as Markdown or CSV.
- **Installable:** add it to your phone's home screen; it works offline.

## Run it

It runs with [Vite](https://vite.dev). You need [Node.js](https://nodejs.org) installed.

```
npm install
npm run dev      # open the local address it prints
npm run build    # type-check and build into dist/
```

Your data stays in your browser (localStorage).

## Status

Early. It began as a personal tool built with Claude, and a proper app version (Vite + TypeScript, installable PWA) is planned.

© 2026 sumafujiko
