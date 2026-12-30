# Round: themes and the look

Checked at 390x844 and 1440px, light and dark, in English and Japanese (German for cut-off text), in all six themes.

![The six themes on a phone](round-themes/themes.jpg)

## Done

1. **Six themes.** A theme sets the background and the header (at first also the profile icon; see round-motion.md). Pick one in Collection → Themes, where each has a preview.

   | Theme          | Opens at | What it is                                                                   |
   | -------------- | -------- | ---------------------------------------------------------------------------- |
   | done/by        | LV 1     | The original. The dot wave now covers the whole app, quietly                 |
   | High Ground    | LV 3     | Contour lines of a map, hills in the header                                  |
   | Running Stitch | LV 7     | White stitches on indigo cloth                                               |
   | Blueprint      | LV 12    | Grid, circles and measuring marks                                            |
   | Late Rain      | LV 20    | A city at night in the rain                                                  |
   | First Light    | LV 30    | A striped sun that stands higher or lower with the time of day               |

2. **One tree.** The old spine and leaf styles are gone. Task colours and accent colours stay. Every level opens something again, and a test checks it. No XP was changed.
3. **One kind of button.** Settings, Plan with AI, My data and Collection use tiles: a picture, a name, a few words. Switches say On or Off. What is chosen is filled in. The other sheets (add, edit, breaks, activities, menus) use the same frames.
4. **Bars.** The bars behind the Play and Edit tabs and the plan heading take the theme's colour, also with a Play background.
5. **Time and Play.** The done-by time stays in the middle, whatever is written beside it, and "+1d" no longer gets cut off or flickers away. The middle of Play Focus is up to 920px wide instead of 560px.
   From the bug hunt: long words end in dots (3), badges are not cut (13), locked colours say LV and True black has an edge (15), a short note goes away when a sheet opens (20).
6. **Stats and Settings** have the width and the two columns of History. History's layout is as it was.
7. **Second pass.** A script measured the contrast of the text on every main screen, in every theme, and looked for cut-off text in three languages. Finished tasks, small labels and red text were too faint in places and are easier to read now.

## Stats at 1440px

Before:

![Stats before](round-themes/stats-before.png)

After:

![Stats after](round-themes/stats-after.png)

## Settings at 1440px

Before:

![Settings before](round-themes/settings-before.png)

After:

![Settings after](round-themes/settings-after.png)

## Not done

- Not tried on a real phone, only in a browser at phone size.
- In the tree, an hour label such as 15:00 can still sit half behind a break label. Moving it is tree behaviour, so I left it.
- Bug hunt 14 (finished days in History look stronger than the picked day) is a question of how History works, so I left it.
- "4h 15m free" at the end of the tree, and the totals behind the slash in History, are still a little faint in some light themes.

## Choices

- The work went straight to `main`, because the site is only updated from there.
- Picking a theme also sets the profile icon and puts the Play background back to "From the theme". Both can be changed afterwards.
- With True black, the theme's pattern stays, very faint.
- The headers of Running Stitch, Blueprint and Late Rain are dark in light mode too.
- The accent colour is made a little darker or lighter where it is used for text, so it can be read.
- A tree style saved earlier is kept in the data but no longer used.
- On a wide screen, an open chart in Stats shows the other charts beside it.
