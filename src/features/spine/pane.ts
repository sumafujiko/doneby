// Where the plan scrolls: with the page, or on a PC in Play in a column of its own beside Focus (now/todayTree.css), so
// that the done-by time above it stays where it is.
import { S } from '../../core/state'
import { headH, jumpTo } from './wall'

export const planPane = () =>
  document.body.classList.contains('playDeskTree') || S.myDay
    ? document.querySelector<HTMLElement>('.planSec')
    : null

/** How far the plan is scrolled. */
export const planY = () => planPane()?.scrollTop ?? scrollY
export const scrollPlan = (y: number) => {
  const p = planPane()
  if (p) p.scrollTop = Math.max(0, y)
  else jumpTo(Math.max(0, y))
}
/** The part of the screen the plan is seen in. */
export function planSeen(): { top: number; bottom: number } {
  const p = planPane()
  if (!p) return { top: headH(), bottom: innerHeight }
  const r = p.getBoundingClientRect(),
    head = p.querySelector<HTMLElement>(':scope > .planRow')?.offsetHeight ?? 0
  return { top: r.top + head, bottom: Math.min(innerHeight, r.bottom) }
}
/** Brings a place on the screen (now) into the upper part of what is seen, unless it is there when nothing is scrolled. */
export function showAt(y: number | null) {
  const { top, bottom } = planSeen(),
    high = bottom - top
  if (y === null || y + planY() < top + high * 0.65) return scrollPlan(0)
  scrollPlan(Math.round(planY() + y - top - high * 0.28))
}
/** What is looked at, by where it stands on the screen: call before a change, and what it returns after it. */
export function keepSpot(rows: () => { id: string; y: number }[]) {
  const { top, bottom } = planSeen(),
    at = top + (bottom - top) / 3,
    was = rows().sort((a, b) => Math.abs(a.y - at) - Math.abs(b.y - at))
  return () => {
    const is = new Map(rows().map(r => [r.id, r.y])),
      same = was.find(r => is.has(r.id))
    if (same && !S.dragging) scrollPlan(planY() + is.get(same.id)! - same.y)
  }
}
