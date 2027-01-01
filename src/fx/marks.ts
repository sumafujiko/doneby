// What is open or on the page right now, as classes on <html> and <body>, for the styles that depend on it.
// The styles could ask for it themselves with `body:has(…)`, but then the browser works out the style of the whole page
// again after every small change anywhere in it, which made every screen slow on a phone (tests/motion.test.ts).
const open = (id: string) => {
  const e = document.getElementById(id)
  return !!e && !e.hidden
}
const there = (sel: string) => !!document.querySelector(sel)

/** class: is it so? */
const MARKS: Record<string, () => boolean> = {
  'm-sheet': () => open('sheet'),
  'm-pop': () => there('.tpop'),
  'm-popm': () => there('.tpop-mobile'),
  'm-bub': () => there('.bub'),
  'm-daybar': () => there('#dayBar'),
  'm-asks': () => there('#dayBar.asks'),
  'm-ql': () => there('#qlRow'),
  'm-empty': () => there('#now .playEmpty'),
  'm-begin': () => there('#now .beginDay'),
  'm-first': () => there('#now .firstDone'),
  'm-end': () => there('#endBar'),
  'm-quest': () => there('#quest'),
  'm-offer': () => there('.suOffer'),
  'm-guide': () => there('#guide'),
  'm-fit': () => document.body.classList.contains('focusFit'),
  'm-tree': () => document.body.classList.contains('treeOpen'),
  'm-play': () => document.body.classList.contains('play'),
}
const is: Record<string, boolean> = {}

/** Bring the classes up to date. Cheap: nothing is measured, and only what changed is written. */
export function syncMarks() {
  for (const k in MARKS) {
    const on = MARKS[k]()
    if (!!is[k] === on) continue
    is[k] = on
    document.documentElement.classList.toggle(k, on)
    document.body.classList.toggle(k, on)
  }
}

/** Follow what comes and goes outside a redraw: sheets, menus, bars and hints. */
export function watchMarks() {
  const mo = new MutationObserver(syncMarks)
  for (const e of [document.body, document.querySelector('main'), document.getElementById('now')])
    if (e) mo.observe(e, { childList: true })
  for (const id of ['quickLog', 'trackStrip']) {
    const log = document.getElementById(id)
    if (log) mo.observe(log, { childList: true })
  }
  const sheet = document.getElementById('sheet')
  if (sheet) mo.observe(sheet, { attributes: true, attributeFilter: ['hidden'] })
  syncMarks()
}
