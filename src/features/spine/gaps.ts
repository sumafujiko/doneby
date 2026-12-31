// Phones: a tap on an empty place of the tree adds a task there, in a sheet from the bottom. In Day and 24h at that
// time, to the quarter of an hour; in Activity after the task above.
import { D, isViewingPast, isViewingToday, project } from '../../core/plan'
import { isFreeTime } from '../../core/freetime'
import { S } from '../../core/state'
import { ADD_EARLIER, openAdd, setAddAt } from '../sheets/add'
import { tx } from '../settings/lang'
import { asElement } from './dom'
import { openFree } from './freeTime'
import { cleanScale, placesOf } from './places'
import { showNote } from './rowfx'
import { timeAt } from './scaleState'

/** What a drop or a tap snaps to: a quarter of an hour. */
export const QUARTER = 9e5

/** The first quarter of an hour something can still start on the day shown. */
export const firstQuarter = () =>
  isViewingToday() && !S.drafting ? Math.ceil(Date.now() / QUARTER) * QUARTER : -Infinity

/** Add at a time: after the task that runs then, else fixed at the quarter of an hour (never in the past). */
export function addAtTime(t: number): void {
  const items = D().items,
    at = placesOf(items, project()),
    inside = items.find(
      i =>
        i.status === 'todo' && !i.draft && !isFreeTime(i) && at[i.id] && at[i.id].t0 <= t && t < at[i.id].t1,
    )
  if (inside) return openAdd(inside.id)
  setAddAt(Math.max(firstQuarter(), Math.round(t / QUARTER) * QUARTER))
  openAdd()
}

/** A tap on the list itself, beside or between the leaves. */
export function tapGap(e: MouseEvent): void {
  const on = asElement(e.target)
  if (S.dragging || !on) return
  if (on.closest('.it, .subs, .brk > *, .lfoot > *, .freeW, button, a, input, .nowRoot, .secEnd, .empty'))
    return
  if (isViewingPast()) return showNote(tx('This day is over. To correct it, tap Change this day.'))
  const list = e.currentTarget as HTMLElement
  // free time lies under the rows of the tasks: a tap beside a leaf can be meant for it
  const free = [...list.querySelectorAll<HTMLElement>(':scope > .freeRow:not([hidden])')].find(r => {
    const b = r.getBoundingClientRect()
    return e.clientY >= b.top && e.clientY <= b.bottom
  })
  const f = free && D().items.find(i => i.id === free.dataset.id)
  if (f) return openFree(f)
  if (cleanScale()) {
    const t = timeAt(e.clientY + scrollY)
    if (t !== null) addAtTime(t)
    return
  }
  const above = [...list.querySelectorAll<HTMLElement>(':scope > .row[data-id]')].filter(r => {
    const c = (r.querySelector(':scope > .it') ?? r).getBoundingClientRect()
    return c.top + c.height / 2 < e.clientY
  })
  openAdd(above.at(-1)?.dataset.id ?? ADD_EARLIER)
}
