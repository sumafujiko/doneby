// Spine clock-face tick rendering, interactive empty day edges (#dayBefore/#dayAfter/#dayNight),
// finish-to-bedtime cut label, and optional free-time overlay bands (#freeBands).
import { freeShown, isViewingPast, isViewingToday } from '../../core/plan'
import { S } from '../../core/state'
import { buildClockTicks, type TickAnchor } from '../../core/ticks'
import { hm } from '../../core/time'
import type { TimeSpan } from '../../core/timeline'
import { $, setHTML } from '../../core/util'
import { ADD_EARLIER, openAdd, setAddAt } from '../sheets/add'
import { isPhone } from './dom'
import { addAtTime } from './gaps'
import { showNote } from './rowfx'
import { scaleState, tIn, yIn, type Seg } from './scaleState'
import { t, tx } from '../settings/lang'

export interface TickRenderOpts {
  dayStartMs: number
  dayEndMs: number
  anchors: TickAnchor[]
  signs?: number[]
  excludeStart?: boolean
  excludeEnd?: boolean
  hasBefore?: boolean
  hasAfter?: boolean
}

/** Render clock-face major/minor/dynamic tick markup for one spine segment container. */
export function renderTicks(segs: Seg[], from: number, to: number, opts: TickRenderOpts): string {
  const list = buildClockTicks({
    segs,
    from,
    to,
    dayStartMs: opts.dayStartMs,
    dayEndMs: opts.dayEndMs,
    anchors: opts.anchors,
    signs: opts.signs,
    excludeStart: opts.excludeStart,
    excludeEnd: opts.excludeEnd,
    hasBefore: opts.hasBefore,
    hasAfter: opts.hasAfter,
  })
  let h = ''
  for (const tk of list) {
    const y = Math.round(tk.y)
    if (tk.kind === 'major') {
      h +=
        '<i class="tk tk-major" style="top:' + y + 'px">' + (tk.label && '<b>' + tk.label + '</b>') + '</i>'
    } else if (tk.kind === 'minor') {
      h += '<i class="tk tk-minor" style="top:' + y + 'px"></i>'
    } else {
      const src = tk.source ? ' tk-src-' + tk.source : ''
      h += '<i class="tk tk-dyn' + src + '" style="top:' + y + 'px"><b>' + tk.label + '</b></i>'
    }
  }
  return h
}

/** An empty stretch of the day (before the plan or after it), drawn to scale, that adds a task where tapped. */
export function renderEdge(
  id: string,
  t0: number,
  t1: number,
  before: boolean,
  ppm: number,
  tickOpts: TickRenderOpts,
  extra = '',
  /** for a stretch below the plan: the node it hangs under (finish for the free tail, bedtime for the night) */
  under: Element | null = null,
): Seg[] {
  let el = document.getElementById(id)
  if (!el) {
    el = document.createElement('div')
    el.id = id
    el.className = 'dayEdge'
    el.setAttribute('role', 'button')
    el.tabIndex = 0
    const list = $('list')
    if (before) list.before(el)
    else (under ?? list).after(el)
  } else if (!before && under && under.nextElementSibling !== el) under.after(el)
  if (t1 <= t0 || ppm <= 0) {
    el.style.height = '0px'
    el.hidden = true
    el.innerHTML = ''
    return []
  }
  const y = ((t1 - t0) / 6e4) * ppm
  const segs: Seg[] = [{ t0, t1, y0: 0, y1: y }]
  const h = Math.round(y)
  el.style.height = h + 'px'
  el.hidden = h < 8
  el.classList.toggle('roomy', h >= 110)
  el.setAttribute('aria-label', tx(before ? 'Add a task earlier in the day' : 'Add a task later in the day'))
  // redrawn every minute: the hint stays where the pointer left it
  const hint = el.querySelector('.tapAdd')?.outerHTML
  el.innerHTML =
    extra +
    '<span class="hrs">' +
    renderTicks(segs, t0, t1, tickOpts) +
    '</span>' +
    (hint || '<span class="tapAdd" aria-hidden="true">' + tx('+ add') + '</span>')
  // snap to the quarter hour
  const at = (yy: number) => Math.round((tIn(segs, yy) ?? t0) / 9e5) * 9e5
  el.onpointermove = e => {
    const r = el!.getBoundingClientRect(),
      yy = e.clientY - r.top
    const tag = el!.querySelector<HTMLElement>('.tapAdd')!
    tag.style.top = Math.round(yy) + 'px'
    tag.textContent = '+ ' + tx('Add at {t}', { t: hm(at(yy)) })
  }
  el.onclick = e => {
    const r = el!.getBoundingClientRect()
    if (isPhone()) {
      if (isViewingPast()) return showNote(tx('This day is over. To correct it, tap Change this day.'))
      const t = tIn(segs, e.clientY - r.top) ?? t0
      // today what is over is over; on another day it moves the start of the plan, like on a PC
      if (!before || (isViewingToday() && !S.drafting)) return addAtTime(t)
    }
    setAddAt(at(e.clientY - r.top))
    openAdd(before ? ADD_EARLIER : undefined)
  }
  el.onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (before) openAdd(ADD_EARLIER)
      else openAdd()
    }
  }
  return segs
}

const formatSpan = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 6e4))
  return (m >= 60 ? Math.floor(m / 60) + 'h ' : '') + (m % 60) + 'm'
}

/**
 * The finish: a dashed cut across the tree where the plan ends. No text: the free stretch below it speaks through its
 * green band (renderFreeBands), and both go away with the `free` switch.
 */
export function renderFinishCut(last: number, bed: number): string {
  if (!freeShown()) return ''
  return (
    '<span class="finCut" title="' +
    tx('{t} free until bedtime {bed}', { t: formatSpan(bed - last), bed: hm(bed) }) +
    '"></span>'
  )
}

/**
 * The free-time highlight (the `free` switch beside the scale buttons, core/plan.ts freeShown): a light band over each
 * real free stretch of the day (core/timeline.ts freeWindows), at the same heights as the hour ruler.
 */
export function renderFreeBands(list: HTMLElement, windows: TimeSpan[]): void {
  const sec = list.parentElement
  let host = document.getElementById('freeBands')
  const { page } = scaleState
  if (!sec || !freeShown() || !windows.length || !page.length) {
    host?.remove()
    return
  }
  if (!host) {
    host = document.createElement('div')
    host.id = 'freeBands'
    host.setAttribute('aria-hidden', 'true')
    sec.appendChild(host)
  }
  const sr = sec.getBoundingClientRect()
  const hr = host.getBoundingClientRect()
  const top = sr.top + scrollY
  // in Activity a leaf is drawn taller than its time: its free stretch starts under it, not across it
  const leaves = document.body.classList.contains('zoomFit')
    ? [...list.querySelectorAll<HTMLElement>(':scope > .row[data-id]')].map(r => ({
        y0: r.getBoundingClientRect().top + scrollY,
        y1:
          Math.max(
            ...[...r.querySelectorAll(':scope > :is(.it, .subs)')].map(e => e.getBoundingClientRect().bottom),
          ) + scrollY,
      }))
    : []
  host.style.setProperty('--fb-x', Math.max(12, Math.round(sr.left - hr.left + 8)) + 'px')
  const html = windows
    .map(w => {
      let y0 = yIn(page, w.t0)
      const y1 = yIn(page, w.t1)
      if (y0 === null || y1 === null || y1 - y0 < 6) return ''
      for (const l of leaves) if (l.y0 <= y0 && l.y1 > y0) y0 = l.y1 + 4
      y0 = Math.min(y0, y1 - 22)
      return (
        '<i class="freeBand" style="top:' +
        Math.round(y0 - top) +
        'px;height:' +
        Math.round(y1 - y0) +
        'px"><span>' +
        t('freeTime') +
        ' · ' +
        formatSpan(w.t1 - w.t0) +
        '</span></i>'
      )
    })
    .join('')
  setHTML(host, html)
}
