// What lies over the tree on phones without being a leaf: free time over its hours, and the done filter from NOW up to
// the top of the tree.
import { isPlay } from '../../core/plan'
import type { TimeSpan } from '../../core/timeline'
import { isPhone } from './dom'
import { scaleState, yIn } from './scaleState'

/** A wash never gets lower than this, so it can always be read and tapped. */
const LOW = 26

/** Put free time over the hours it takes (rows of their own height, out of the flow of the tasks). */
export function layFree(list: HTMLElement, free: [HTMLElement, TimeSpan | undefined][]): void {
  const top = list.getBoundingClientRect().top + scrollY,
    { page } = scaleState
  let below = -Infinity
  for (const [r, at] of free) {
    // just after its start: where two stretches meet, the later one counts (below the finish, not above it)
    const y0 = at ? yIn(page, Math.min(at.t0 + 1000, at.t1)) : null,
      y1 = at ? (yIn(page, at.t1) ?? page.at(-1)?.y1 ?? null) : null
    r.classList.add('over')
    r.hidden = y0 === null || y1 === null
    if (y0 === null || y1 === null) continue
    const y = Math.max(y0, below)
    r.style.minHeight = ''
    r.style.top = Math.round(y - top) + 'px'
    r.style.height = Math.round(Math.max(LOW, y1 - y)) + 'px'
    below = y + Math.max(LOW, y1 - y)
  }
}

/** The free gaps that are not covered by a free time: those have their own wash. */
export function openWindows(
  windows: TimeSpan[],
  rows: HTMLElement[],
  at: Record<string, TimeSpan>,
): TimeSpan[] {
  let out = windows
  for (const r of rows) {
    const f = at[r.dataset.id!]
    if (f)
      out = out.flatMap(w =>
        f.t1 <= w.t0 || f.t0 >= w.t1
          ? [w]
          : [
              { t0: w.t0, t1: f.t0 },
              { t0: f.t1, t1: w.t1 },
            ].filter(x => x.t1 - x.t0 >= 10 * 60_000),
      )
  }
  return out
}

/**
 * The done filter on phones: one wash from the top of the tree (wake up and the hours before it) down to NOW, instead
 * of a piece behind every finished leaf. A finished leaf further down keeps a piece of its own.
 */
export function renderDoneWash(list: HTMLElement, rows: HTMLElement[]): void {
  const sec = list.parentElement,
    past = rows.filter(r => r.classList.contains('pastWash')),
    nr = document.getElementById('nowRoot')
  let el = document.getElementById('doneWash')
  if (!sec || !isPhone() || isPlay() || !past.length) {
    el?.remove()
    rows.forEach(r => r.classList.remove('ownWash'))
    return
  }
  const st = sec.getBoundingClientRect().top,
    box = (e: Element) => e.getBoundingClientRect(),
    now = nr && box(nr).height ? box(nr).top + box(nr).height / 2 : Infinity,
    tops = ['dayBefore', 'capS', 'wakeGap', 'list']
      .map(id => document.getElementById(id))
      .filter((e): e is HTMLElement => !!e && box(e).height > 0)
      .map(e => box(e).top),
    y0 = Math.min(...tops),
    y1 = Number.isFinite(now) ? now : Math.max(...past.map(r => box(r).bottom))
  rows.forEach(r => r.classList.toggle('ownWash', past.includes(r) && box(r).top > y1))
  if (y1 - y0 < 4) return el?.remove()
  if (!el) {
    el = document.createElement('div')
    el.id = 'doneWash'
    el.setAttribute('aria-hidden', 'true')
    sec.appendChild(el)
  }
  el.style.top = Math.round(y0 - st) + 'px'
  el.style.height = Math.round(y1 - y0) + 'px'
}
