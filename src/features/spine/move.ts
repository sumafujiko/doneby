// Phones, Day and 24h: hold a block, then move it to another time. It steps in quarters of an hour and says where it
// lands; nothing else moves until it is let go. (In Activity and on a PC a leaf is dragged by spine/drag.ts.)
import { feel } from '../../fx/feel'
import { isFreeTime } from '../../core/freetime'
import { D, dur, project, title, validPin } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { hm } from '../../core/time'
import type { Item } from '../../core/types'
import { q } from '../../core/util'
import { render } from '../render'
import { tx } from '../settings/lang'
import { lowEdge, suppressNextClick, trackPointerDrag, wasCancelled } from './dom'
import { commit } from './drag'
import { firstQuarter, QUARTER } from './gaps'
import { placesOf } from './places'
import { showUndoToast } from './rowfx'
import { scaleState, yIn } from './scaleState'

/** The time at a page height, also just off the timeline or on a seam of it. */
function near(y: number): number {
  let best = 0,
    off = Infinity
  for (const s of scaleState.page) {
    const c = Math.max(s.y0, Math.min(s.y1, y)),
      d = Math.abs(c - y)
    if (d < off) {
      off = d
      best = s.t0 + ((c - s.y0) / Math.max(1, s.y1 - s.y0)) * (s.t1 - s.t0)
    }
  }
  return best
}

export function startMove(e: { clientY: number }, it: Item, r: HTMLElement): void {
  const items = D().items,
    at = placesOf(items, project()),
    from = at[it.id]?.t0,
    page = scaleState.page
  if (from === undefined || !page.length) return
  const y0 = yIn(page, from)
  if (y0 === null) return
  const grab = e.clientY + scrollY - y0,
    lo = Math.max(firstQuarter(), Math.ceil(page[0].t0 / QUARTER) * QUARTER),
    hi = Math.max(lo, Math.floor((page.at(-1)!.t1 - dur(it) * 6e4) / QUARTER) * QUARTER),
    others = items
      .filter(i => i.id !== it.id && i.status === 'todo' && !i.draft && !isFreeTime(i) && at[i.id])
      .sort((a, b) => at[a.id].t0 - at[b.id].t0),
    clock = q<HTMLElement>(':scope > .it > .tm b', r),
    said = clock?.innerHTML ?? '',
    head = document.querySelector('.planSec > .sh')
  let y = e.clientY,
    want: number | null = null,
    to: number | null = null,
    raf = 0
  S.dragging = true
  document.body.classList.add('dragging-now')
  r.classList.add('lift')

  /** The tasks before it when it starts at `t`: those that are more than half over by then. */
  const before = (t: number) => others.filter(o => (at[o.id].t0 + at[o.id].t1) / 2 <= t).map(o => o.id)
  const place = () => {
    const w = Math.max(lo, Math.min(hi, Math.round(near(y + scrollY - grab) / QUARTER) * QUARTER))
    if (w === want || (want === null && Math.abs(y + scrollY - grab - y0) < 8)) return
    want = w
    // never on top of the task before it: then it lands on the next quarter of an hour after that
    const land = Math.ceil(validPin(it.id, w, [...before(w), it.id]) / QUARTER) * QUARTER
    if (land === to) return
    to = land
    r.style.translate = '0 ' + Math.round((yIn(page, land) ?? y0) - y0) + 'px'
    if (clock) clock.textContent = hm(land)
    feel('step')
  }
  const edge = () => {
    const top = (head?.getBoundingClientRect().bottom ?? 0) + 40,
      low = lowEdge() - 80,
      by = y < top ? -Math.min(12, (top - y) / 5) : y > low ? Math.min(12, (y - low) / 5) : 0
    if (by) {
      scrollBy(0, by)
      place()
    }
    raf = requestAnimationFrame(edge)
  }
  raf = requestAnimationFrame(edge)

  const block = (ev: Event) => ev.preventDefault()
  document.addEventListener('touchmove', block, { passive: false })
  const end = (keep: boolean) => {
    stop()
    cancelAnimationFrame(raf)
    document.removeEventListener('touchmove', block)
    document.removeEventListener('keydown', key, true)
    document.removeEventListener('touchstart', second)
    suppressNextClick()
    document.body.classList.remove('dragging-now')
    r.classList.remove('lift')
    r.style.translate = ''
    S.dragging = false
    if (!keep || to === null || to === from) {
      if (clock) clock.innerHTML = said
      return
    }
    const was = { at: it.at, ids: items.map(i => i.id) },
      first = new Set(before(want!)),
      ids = was.ids.filter(id => id !== it.id),
      after = ids.reduce((k, id, i) => (first.has(id) ? i + 1 : k), -1)
    // nothing open comes before it: it goes right in front of the first open task
    const spot = after >= 0 ? after : ids.findIndex(id => others[0]?.id === id)
    ids.splice(spot < 0 ? ids.length : spot, 0, it.id)
    it.at = to
    commit(ids)
    showUndoToast(tx('{name} moved to {t}', { name: title(it), t: hm(to) }), () => {
      if (was.at === undefined) delete it.at
      else it.at = was.at
      const by = new Map(D().items.map(i => [i.id, i]))
      D().items = [
        ...was.ids.map(id => by.get(id)).filter((i): i is Item => !!i),
        ...D().items.filter(i => !was.ids.includes(i.id)),
      ]
      save()
      render()
    })
  }
  const key = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape') return
    ev.preventDefault()
    ev.stopImmediatePropagation()
    end(false)
  }
  // a second finger: not a move any more
  const second = (ev: TouchEvent) => {
    if (ev.touches.length > 1) end(false)
  }
  document.addEventListener('keydown', key, true)
  document.addEventListener('touchstart', second, { passive: true })
  const stop = trackPointerDrag(
    ev => {
      y = ev.clientY
      place()
    },
    ev => end(!wasCancelled(ev)),
  )
}
