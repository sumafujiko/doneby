# Round: planning

All ten items are done and live, each pushed on its own. Tested in the browser at 1280x800 and at 390x844 with touch,
in English and Japanese, with made-up tasks. The new screens were also looked at in German and in the light theme.

## Done

1. **One done-by time.** Every screen and the import preview show the same number. A test keeps them the same.
2. **First visit.** Plain words, then two equal choices: *Plan it myself* and *Plan with AI*.
3. **Edit.** One Tree / List switch, the rest behind ⋯. Adding starts with "What do you want to do?".
4. **History** instead of Inventory. A disabled day arrow says why when you tap it.
5. **After a task** *Start next* is the main button. Messages move to a free spot instead of covering a button.
6. **The card can say** during Walk, around 19:00, until about 14:00, finished this morning, important (guess).
7. **Shown and counted.** A task done during another sits inside it, counts on its own, and its time counts once. A soft
   time asks once (Start or Later) and is never late. One tap settles a guessed importance.
8. **AI instructions.** The card comes in the first answer. The AI keeps everything said and adds nothing. The app,
   SCHEMA.md and the skill files have the same text.
9. **"doneby change" card.** Only what is new, changed or removed. doneby shows those lines, each can be left out, then
   one tap applies them, with Undo.
10. **Update my day** replaces Magic edit in Play. *Change with AI* is offered right after an import, and in the ⋯ menu
    in Edit. It hands over what was typed or spoken, plus the day as a card with ticks and times.

Fixed on the way: a finished one-off task named like a built-in activity ("Breakfast") came back twice when a whole card
was pasted. And the *Set up your AI* offer and the question bar could lie on a button; now they wait or move aside.

## Not done or not checked

- **No real AI has answered the new instructions yet.** The reading side is tested with cards I wrote. Worth one try with
  a real ramble in ChatGPT, Claude or Gemini. If you installed the doneby skill in an AI, install it again.
- Not tried on a real phone: sharing to an AI app and notifications. Sharing was tested with a stand-in.
- On a phone, the question for a soft time ("Around 19:00: Dinner") covers part of the big done-by number until you
  answer. The same time stays readable in the header.
- The signed-in "Begin your day" card was not looked at.
- doneby has no search over tasks beyond the activity picker and History. Tasks inside another show up there like others.

## Choices

- **First day:** no Breakfast is put there for you. Wake time and bedtime are saved only if you set them.
- **Adding:** a new task is 30 minutes and a must-do unless you say otherwise. "Walk 40 min" and "at 15:00" are understood.
- **Finishing a task** also finishes what is inside it. Undo brings both back.
- **"During X" when there is no X:** kept as a note and marked for a look.
- **Soft times** ask only on a day that has started. Dragging the task or giving it a fixed time ends the softness.
- **Change card, removing:** something not begun is gone. Something begun stays in the day as skipped. Something
  finished always stays, and doneby says so.
- **Change card, steps:** named steps are added. Taking one step away needs a tap in doneby.
- **Change card, new tasks:** they go where the card says, else by their time, else after the last task that matters.
- **Change card, names:** a name that is nearly right is matched only if one task fits, and is marked as a guess.
- **Usual wake time and bedtime** are still told to the AI, only to see what fits, with the order to leave them off the card.
- **"Update my day" sits under the main button**, so *Done* stays the big one.
