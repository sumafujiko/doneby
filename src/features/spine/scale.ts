// Orchestrator for the timeline spine at three scales (Activity, Day wake->bed, 24h; the one last picked stays) plus
// day navigation.
// Focused sub-modules: scaleState.ts (state & geometry), sky.ts (sky wash & orb), edges.ts (ticks, day edges,
// finish cut & free bands), zoom.ts (scale switch, wheel/pinch & transitions), wall.ts (NOW anchoring & scroll).
import { bedTimeFor, wakeTimeFor } from '../../core/usual'
import { screenForDay } from '../screens/screens'
import {
  D,
  LIVE_DATE,
  bedOf,
  cur,
  dayAnchor,
  dayFree,
  dur,
  isPlay,
  isViewingToday,
  project,
  title,
  tomorrowDate,
  viewDate,
  wokeOf,
} from '../../core/plan'
import { neighbourDays, shiftDate } from '../../core/history'
import { FREE_PX, fitTree, gapPx, planLeafPx } from '../../core/fitTree'
import { leafSpanPx } from '../../core/size'
import { S, isListTab } from '../../core/state'
import { firstDayDate, switchViewDate } from '../../core/store'
import type { TickAnchor } from '../../core/ticks'
import { atDate, hm } from '../../core/time'
import {
  DAY_SCALE_MAX_PPM,
  afterRange,
  computeDayScaleLayout,
  computeOverviewLayout,
  dayPpm,
  dayWakeBedBounds,
  dayWindowBounds,
  withinDay,
} from '../../core/timeline'
import type { Item } from '../../core/types'
import { esc, setHTML } from '../../core/util'
import { render } from '../render'
import { t, tx } from '../settings/lang'
import { sheet } from '../sheets/sheet'
import { resetDayNavPull, shouldShowNowMarker, syncDayNav } from './dayNav'
import { quick } from './motion'
import { renderStateBands } from '../states/states'
import { isPhone, lowEdge } from './dom'
import { renderEdge, renderFinishCut, renderFreeBands, renderTicks } from './edges'
import { cleanScale, clockScale, donePlacesOf, placesOf } from './places'
import { layFree, openWindows, renderDoneWash } from './washes'
import {
  EDGE_PPM,
  LENS_PPM,
  LEVELS,
  PPM,
  level,
  scaleState,
  scaled,
  timeAt,
  yIn,
  type Level,
  type Seg,
} from './scaleState'
import { placeNowRoot, progBar, spineCenterX } from './prog'
import { inOneGo } from './still'
import {
  bindWall,
  headH,
  jumpTo,
  markPast,
  openPastOnArrival,
  resetWallForDayNav,
  syncPastMore,
  wallAt,
} from './wall'
import { bindZoomControls, paintZoomSw, setZoomLevel } from './zoom'

export { EDGE_PPM, LENS_PPM, LEVELS, PPM, level, scaled, timeAt, type Level }

/** Re-position the edge-to-edge night band below bedtime (exported for minute-tick callers). */
export function refreshSky(): void {
  const list = document.getElementById('list')
  if (!list || S.dragging) return
  renderNightBand(list)
}

/**
 * Soft night tint at and below bedtime (`#nightBand`, direct child of `document.body`).
 * Bounded strictly to the footer line's width and bottom edge so nothing ever sits behind the footer,
 * and masked softly on both sides in fog.css so it never reads as a hard box.
 */
function renderNightBand(list: HTMLElement): void {
  document.getElementById('skyWash')?.remove()
  let band = document.getElementById('nightBand')
  const sec = list.parentElement
  const capB = document.getElementById('capB')
  const treeVisible =
    !!sec &&
    !S.preview &&
    !isListTab() &&
    S.screen !== 'inventory' &&
    S.screen !== 'stats' &&
    sec.getBoundingClientRect().height > 0
  const hasBed = !!capB && capB.classList.contains('has') && !capB.classList.contains('gone')
  if (!treeVisible || !hasBed || S.set.sky === false) {
    band?.remove()
    return
  }
  const br = capB.getBoundingClientRect()
  if (br.top === 0 && br.bottom === 0) {
    band?.remove()
    return
  }
  const foot = document.querySelector<HTMLElement>('footer.foot')
  const fr = foot ? foot.getBoundingClientRect() : null
  const footVis = !!(fr && fr.width > 0 && fr.height > 0)
  const sr = sec.getBoundingClientRect()
  const left = Math.round((footVis ? fr!.left : sr.left) + scrollX)
  const width = Math.round(footVis ? fr!.width : sr.width)
  const footLineEl = footVis ? (foot!.firstElementChild as HTMLElement | null) || foot! : null
  const bottomY = Math.round((footLineEl ? footLineEl.getBoundingClientRect().top : sr.bottom) + scrollY)
  const top = Math.max(0, Math.round(br.top + scrollY))
  const h = Math.max(0, bottomY - top)
  if (h < 2 || width < 2) {
    band?.remove()
    return
  }
  if (!band) {
    band = document.createElement('div')
    band.id = 'nightBand'
    band.setAttribute('aria-hidden', 'true')
    const bg = document.getElementById('backdrop')
    if (bg && bg.parentElement === document.body) bg.after(band)
    else document.body.prepend(band)
  }
  band.style.top = top + 'px'
  band.style.left = left + 'px'
  band.style.width = width + 'px'
  band.style.height = h + 'px'
}

const HOUR = 36e5
/** The lowest a clean block gets on a phone, px: one line of text. */
const BLOCK_MIN = 20
let settle = 0

/** The day after the one on the spine, while that is no later than tomorrow; else null. */
export const nextDayOf = (date = viewDate()) =>
  S.drafting ? null : neighbourDays(date, LIVE_DATE, firstDayDate()).next
/** The day before the one on the spine, back to the oldest saved day; else null. */
export const prevDayOf = (date = viewDate()) =>
  S.drafting ? null : neighbourDays(date, LIVE_DATE, firstDayDate()).prev

/**
 * Move the spine to another day: any day back to the first saved one, today, or a day to come (scrolling stops at
 * tomorrow; the calendar opens any).
 * Lands at the top of the day; a pull upwards lands at the bottom of the day before, so the scroll feels continuous. Past days are view-only on the tree.
 */
export function navigateDay(targetDate: string, dir?: 'down' | 'up', pulled = false): void {
  // the plan creator has no date: no scrolling on into other days
  if (S.drafting) return
  const first = firstDayDate()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return
  if (targetDate < LIVE_DATE && (!first || targetDate < first)) return
  if (targetDate === viewDate() || S.preview) return
  const direction = dir ?? (targetDate > viewDate() ? 'down' : 'up')
  screenForDay(targetDate)
  switchViewDate(targetDate)
  S.rowCache.clear()
  resetWallForDayNav()
  resetDayNavPull(true)
  if (pulled && direction === 'up' && isViewingToday()) openPastOnArrival()
  render()
  syncDayNav()
  // today pulled in from below shows its earlier hours, from its end
  if (pulled && direction === 'up') jumpTo(document.documentElement.scrollHeight)
  else if (!isViewingToday()) jumpTo(0)
}

export const goToTomorrow = () => navigateDay(tomorrowDate(), 'down')
export const goToToday = () => navigateDay(LIVE_DATE, LIVE_DATE > viewDate() ? 'down' : 'up')

/** Leaves stand in the order of the clock in some scales, so another scale is another list. */
const applyLevel = () =>
  sheet.hidden
    ? render()
    : inOneGo(() => {
        applyScale()
        progBar()
      })

/** Switch timeline scale. */
export function setLevel(l: Level): void {
  setZoomLevel(l, applyLevel)
}

/** Bind `#zoomSw`, `#freeSw`, resize/ResizeObserver, wheel/pinch zoom, and weighted day navigation. */
export function bindScaleBtn(): void {
  bindZoomControls(applyLevel)
  bindWall({
    navigateDay: (target, dir) => navigateDay(target, dir),
    prevDay: () => prevDayOf(),
    nextDay: () => nextDayOf(),
  })
}

/** Strictly guard `#nowRoot` to Today only; remove immediately on past/future days. On today it is there from the first render. */
function syncNowRootForView(list: HTMLElement, rows: HTMLElement[]): void {
  const allow = shouldShowNowMarker({
    viewDate: viewDate(),
    liveDate: LIVE_DATE,
    hasVisibleItems: rows.length > 0,
    isPlayMode: isPlay(),
    isStarted: !!D().startedAt,
    hasCurrentTask: !!cur(),
  })
  if (!allow) {
    document.getElementById('nowRoot')?.remove()
    return
  }
  if (!document.getElementById('nowRoot')) {
    const nr = document.createElement('div')
    nr.id = 'nowRoot'
    nr.className = 'nowRoot'
    nr.setAttribute('aria-label', tx('Current time'))
    nr.innerHTML =
      '<div class="nrBar"><span class="nrPill"><i class="gem" aria-hidden="true"><b></b></i><span id="nrLbl">' +
      esc(t('nowRoot')) +
      '</span><b id="nrTime">' +
      hm(Date.now()) +
      '</b></span></div>'
    list.prepend(nr)
  }
  placeNowRoot(list, rows)
}

/**
 * Bedtime for the free stretch after the finish: the day's own (or the usual one), else 23:00 on the viewed day.
 * A plan that runs past bedtime never borrows the next night's bedtime: there is no free stretch (null in Overview).
 */
function bedtime(after: number, overview = false): number | null {
  const d = D()
  const b =
    bedOf(d) ??
    dayWakeBedBounds({
      dayStartMs: atDate('00:00', d.date || viewDate()),
      wokeAt: d.wokeAt,
      wakeTime: wakeTimeFor(d.date || viewDate()),
      bedtime: '23:00',
    }).bedMs
  if (b > after) return b
  return overview ? null : after + 2 * HOUR
}

/** One line under the 24h view: which tasks come after midnight, and which have no time on this day. */
function syncOffDay(later: string[], none: string[]): void {
  let el = document.getElementById('offDay')
  if (!later.length && !none.length) return el?.remove()
  if (!el) {
    el = document.createElement('p')
    el.id = 'offDay'
    document.querySelector('.planSec')!.append(el)
  }
  el.textContent = [
    later.length ? tx('After 24:00: {names}', { names: later.join(', ') }) : '',
    none.length ? tx('No time on this day: {names}', { names: none.join(', ') }) : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Focus's tree in Activity: every leaf as high as its time, within sizes that read well, so it is never a stub. */
function focusHeights(
  rows: HTMLElement[],
  timed: HTMLElement[],
  span: (i: number) => [number, number],
  byId: Map<string, Item>,
  availH: number,
): void {
  const done = donePlacesOf(D().items),
    leaves = rows.filter(r => !r.classList.contains('freeRow') && byId.has(r.dataset.id!)),
    // breaks and the seams between the leaves take their part of the screen too
    chrome = leaves.reduce((a, r) => a + (byId.get(r.dataset.id!)!.status === 'done' ? 10 : 44), 0),
    heights = fitTree(
      leaves.map(r => {
        const it = byId.get(r.dataset.id!)!,
          at = done[it.id]
        return {
          min: at ? (at.t1 - at.t0) / 6e4 : dur(it),
          done: it.status === 'done',
          fill: r.classList.contains('leis'),
        }
      }),
      availH - chrome,
    )
  leaves.forEach((r, i) => {
    r.style.setProperty('--fh', heights[i] + 'px')
    const n = timed.indexOf(r)
    if (n < 0) return
    const [t0, t1] = span(n),
      free = (t1 - t0) / 6e4 - dur(byId.get(r.dataset.id!)!) - (D().gap ?? 5)
    const gap = r.classList.contains('leis') ? 0 : gapPx(n + 1 < timed.length ? free : 0)
    r.style.minHeight = heights[i] + gap + 'px'
  })
  // Cap pure free-time rows compactly in Focus Activity so bedtime stays close under the plan
  rows.forEach(r => {
    if (!r.classList.contains('freeRow')) return
    const it = byId.get(r.dataset.id!)
    const h = it
      ? Math.max(FREE_PX[0], Math.min(FREE_PX[1], FREE_PX[0] + Math.round(gapPx(dur(it)) * 0.45)))
      : FREE_PX[0]
    r.style.minHeight = h + 'px'
    r.style.setProperty('--dh', h + 'px')
  })
}

/** The tree went off the screen: what it had put outside itself goes too. Its rows stay as they are, for the next time. */
export function leaveScale(): void {
  syncDayNav()
  paintZoomSw()
  if (isListTab()) document.body.classList.remove('scaled', 'zoomFit', 'zoomHour', 'zoomDay')
  syncOffDay([], [])
  clearTimeout(settle)
  scaleState.page = []
  document.querySelectorAll('#skyWash, #nightBand').forEach(e => e.remove())
}

/** Lay the rows out for the active timeline scale (Activity, Day wake->bed, or 24h), after every render. */
export function applyScale(): void {
  const list = document.getElementById('list')
  if (!list || S.dragging) return
  syncDayNav()
  // nothing planned yet: no ruler, sky wash, or empty hours — just the way to add the first task
  // (nor while the list stands in the tree's place: there is nothing to measure)
  const on =
    !S.preview &&
    !isListTab() &&
    S.screen !== 'inventory' &&
    S.screen !== 'stats' &&
    !!list.querySelector(':scope > .row[data-id]')
  paintZoomSw()
  const lv = level()
  const fit = lv === 'fit'
  const hr = lv === 'hour'
  const day = lv === 'day'
  document.body.classList.toggle('scaled', on)
  document.body.classList.toggle('zoomFit', on && fit)
  document.body.classList.toggle('zoomHour', on && hr)
  document.body.classList.toggle('zoomDay', on && day)
  const rows = [...list.querySelectorAll<HTMLElement>(':scope > .row[data-id]')]
  syncNowRootForView(list, rows)
  let hrs = document.getElementById('hours')
  if (!on) {
    rows.forEach(r => {
      r.style.minHeight = r.style.height = ''
      r.style.removeProperty('--dh')
      r.classList.remove('offDay')
    })
    syncOffDay([], [])
    hrs?.remove()
    document
      .querySelectorAll('.dayEdge, #skyWash, #freeBands, #stateBands, #doneWash')
      .forEach(e => e.remove())
    const capEEmpty = document.getElementById('capE')
    if (capEEmpty) {
      capEEmpty.classList.remove('merged')
      capEEmpty.classList.toggle('emptyEnd', !rows.length)
    }
    scaleState.page = []
    if (!S.preview) markPast(rows)
    syncPastMore(list, rows)
    renderNightBand(list)
    wallAt()
    return
  }
  const d = D(),
    onToday = isViewingToday(),
    p = project(),
    byId = new Map(d.items.map(i => [i.id, i])),
    phone = isPhone(),
    clean = cleanScale(),
    dayDate = d.date || viewDate(),
    dayStart = atDate('00:00', dayDate),
    dayEnd = atDate('00:00', shiftDate(dayDate, 1)),
    // when everything is: on the clock the finished tasks too, and in 24h only what is on this day
    allPlaces = clockScale() ? placesOf(d.items, p) : null,
    place = allPlaces
      ? day
        ? withinDay(allPlaces, dayStart, dayEnd)
        : allPlaces
      : Object.fromEntries(
          d.items
            .filter(i => p.map[i.id] !== undefined)
            .map(i => [i.id, { t0: p.map[i.id], t1: p.map[i.id] + dur(i) * 6e4 }]),
        ),
    isFree = (r: HTMLElement) => r.classList.contains('freeRow'),
    // free time lies over the tree. Only between two leaves of a height of their own does it need room itself
    over = rows.filter((r, i) => isFree(r) && (clean || day || !rows.slice(i + 1).some(x => !isFree(x)))),
    planned = rows.filter(r => place[r.dataset.id!] && !over.includes(r)),
    now = Date.now(),
    fold = markPast(rows)
  syncPastMore(list, rows)
  // 24h: what has no time on this day is named under it instead of standing at a wrong time
  const off = day ? rows.filter(r => !place[r.dataset.id!]) : []
  rows.forEach(r => r.classList.toggle('offDay', off.includes(r)))
  const offNames = (later: boolean) =>
    off
      .map(r => byId.get(r.dataset.id!)!)
      .filter(i => i && allPlaces && later === allPlaces[i.id]?.t0 >= dayEnd)
      .map(i => title(i))
  syncOffDay(offNames(true), offNames(false))
  const timed = planned.filter(r => !r.classList.contains('pastFold')),
    span = (i: number): [number, number] => {
      const own = place[timed[i].dataset.id!],
        s0 = own.t0,
        t1 =
          i + 1 < timed.length
            ? place[timed[i + 1].dataset.id!].t0
            : allPlaces
              ? Math.max(...timed.map(r => place[r.dataset.id!].t1))
              : own.t1
      // folded, the running task is drawn from now: the spine starts at now
      return [fold && i === 0 ? Math.max(s0, Math.min(now, t1 - 6e4)) : s0, t1]
    }
  const fallbackAnchor = onToday ? now : dayAnchor(d, now)
  const first = timed.length ? span(0)[0] : fallbackAnchor,
    last = timed.length ? span(timed.length - 1)[1] : first
  const refNow = onToday ? now : Math.min(first, fallbackAnchor)
  // First active/upcoming task start (for Activity scale framing when earlier past tasks sit above NOW)
  const firstActiveRow = timed.find(r => !r.classList.contains('pastWash'))
  const firstActiveStart = firstActiveRow ? place[firstActiveRow.dataset.id!].t0 : null
  // bedtime only where it really is after the finish (a plan running past bedtime has no free tail)
  const bed = bedtime(last, true)
  const low = lowEdge(),
    head = headH(),
    availH = Math.max(260, low - head - 120)
  // everything that can be read now is read now: each look at the page after a change lays it all out again
  const subHs = new Map(
      rows.map(r => [r, r.querySelector<HTMLElement>(':scope > .subs')?.offsetHeight || 0] as const),
    ),
    trunkX = () => Math.round(spineCenterX(list) - list.getBoundingClientRect().left) + 'px'
  list.style.setProperty('--sx', trunkX())
  const bounds = dayWakeBedBounds({
    dayStartMs: dayStart,
    wokeAt: wokeOf(d),
    wakeTime: wakeTimeFor(d.date || viewDate()),
    bedMs: bedOf(d),
    bedtime: bedTimeFor(d.date || viewDate()),
  })
  const ov = fit
    ? computeOverviewLayout({
        firstStart: first,
        lastEnd: last,
        now: refNow,
        bed,
        availPx: availH,
        firstActiveStart,
      })
    : null
  const ds = hr
    ? computeDayScaleLayout({
        wakeMs: bounds.wakeMs,
        bedMs: bounds.bedMs,
        firstStart: first,
        lastEnd: last,
        availPx: availH,
        clampStart: onToday ? undefined : dayStart,
        clampEnd: onToday ? undefined : dayEnd,
      })
    : null
  const win = dayWindowBounds({
    dayStartMs: dayStart,
    dayEndMs: dayEnd,
    firstStart: first,
    lastEnd: last,
    bedMs: bed,
    isToday: onToday,
    level: lv,
    overviewBefore: ov?.beforeStart,
    overviewAfter: ov?.afterEnd,
    dayScaleBefore: ds?.beforeStart,
    dayScaleAfter: ds?.afterEnd,
    folded: fold,
    refNow,
  })
  // Activity (`fit`): planned span; Day (`hour`): wake->bed awake span; 24h (`day`): exactly 00:00-24:00
  const dayP = dayPpm(
      timed.map(r => place[r.dataset.id!].t0),
      Math.max(clean ? 0.8 : 0.6, (low - head - 90) / ((dayEnd - dayStart) / 6e4)),
      BLOCK_MIN,
    ),
    // a quarter of an hour is a block one can read and tap
    hourP = ds ? (clean ? Math.max(DAY_SCALE_MAX_PPM, ds.ppm) : ds.ppm) : 0,
    rowP = fit ? ov!.ppm : hr ? hourP : dayP,
    beforeP = fit ? ov!.beforePpm : hr ? hourP : dayP,
    // Activity runs wake up -> done -> capped free time -> bedtime close underneath.
    tailEnd = fit ? Math.max(0, ...over.map(r => place[r.dataset.id!]?.t1 ?? 0)) : 0,
    afterP = fit
      ? tailEnd > last
        ? Math.min(48, 40 * over.length) / Math.max(1, (tailEnd - last) / 6e4)
        : 0
      : hr
        ? hourP
        : dayP

  // Collect off-interval clock anchors for dynamic timestamps (markers > tasks > breaks).
  // Omit finish (`last`) and bedtime (`bed`) since #capE and #capB already show their diamond + exact timestamp there.
  const tickAnchors: TickAnchor[] = []
  if (onToday && !document.getElementById('nowRoot')) tickAnchors.push({ t: now, source: 'marker' })
  if (typeof d.wokeAt === 'number' && isFinite(d.wokeAt)) tickAnchors.push({ t: d.wokeAt, source: 'marker' })
  const dayGap = d.gap ?? 5
  timed.forEach((r, i) => {
    const it = byId.get(r.dataset.id!)!
    const [s0, slotEnd] = span(i)
    const taskEnd = Math.min(slotEnd, place[it.id].t1)
    tickAnchors.push({ t: s0, source: 'task' })
    if (i + 1 < timed.length && slotEnd - taskEnd >= 10 * 60_000) {
      tickAnchors.push({ t: taskEnd, source: 'task' })
    }
    if (i > 0 && !(typeof it.at === 'number' && isFinite(it.at))) {
      const brkMin = it.gb ?? dayGap
      if (brkMin > 0) tickAnchors.push({ t: s0 - brkMin * 60_000, source: 'break' })
    }
  })

  // finished leaves have no length left on the scale: one line each
  rows.forEach(r => {
    if (timed.includes(r)) return
    r.style.removeProperty('--dh')
    r.classList.toggle('slim', !!(day || hr))
    r.classList.remove('short')
  })
  // Each row spans from its task's start to the next task's start (last one to finish).
  // In Activity (`fit`) and Day (`hour`), minHeight preserves every leaf's readable card height (never crushing it).
  timed.forEach((r, i) => {
    const [t0, t1] = span(i),
      y = (t: number) => Math.round(((t - first) / 6e4) * rowP),
      px = ((t1 - t0) / 6e4) * rowP
    // 24h: exactly its time, whatever is in it, so that nothing after it is pushed off its own time
    r.style.height = day ? y(t1) - y(t0) + 'px' : ''
    // In Activity (`fit`), cap filling tasks and free-time strips so they never stretch bedtime far away.
    const capPx =
      fit && isFree(r)
        ? Math.max(FREE_PX[0], Math.min(FREE_PX[1], Math.round(px)))
        : fit && r.classList.contains('leis')
          ? Math.max(52, Math.min(108, Math.round(px)))
          : Math.round(px)
    r.style.minHeight = capPx > 0 && !day ? capPx + 'px' : ''
    // Day and 24h: the leaf is as tall as its OWN length (a 7h leaf is 7x a 1h leaf), not the time until the next
    // leaf: the rest of the row is the free gap. Activity keeps size heights.
    if (day || hr) {
      const it = byId.get(r.dataset.id!)!,
        // free time may start inside a task: on phones it lies under it, so the block keeps its own length
        e = clean || allPlaces ? Math.max(t0 + 6e4, place[it.id].t1) : Math.min(t1, t0 + dur(it) * 6e4),
        full = ((e - t0) / 6e4) * rowP,
        // its reps hang under it and are part of the same time, so they come off the leaf's own height
        subs = clean ? null : r.querySelector<HTMLElement>(':scope > .subs')
      r.classList.remove('noSubs')
      const subsH = subs ? subs.offsetHeight + 4 : 0,
        // 24h: no room for them in its time
        noSubs = day && subsH > 0 && full - subsH < BLOCK_MIN,
        own = full - (noSubs ? 0 : subsH)
      r.classList.toggle('noSubs', noSubs)
      // never into the next one: a line to read, or less where the next one starts sooner
      const room = day && i + 1 < timed.length ? Math.max(4, Math.floor(px) - 1) : Infinity,
        h = clean ? Math.max(BLOCK_MIN, Math.round(own) - 2) : leafSpanPx(own, day ? 'day' : 'hour')
      r.style.setProperty('--dh', Math.min(h, room) + 'px')
      r.classList.toggle('slim', own < 40)
      r.classList.toggle('short', own >= 40 && own < 56)
    } else {
      // Activity: free-time strips stay compact; filling tasks (.leis) are real leaves sized like other leaves
      if (isFree(r)) {
        const fh = Math.max(
          FREE_PX[0],
          Math.min(FREE_PX[1], Math.round(dur(byId.get(r.dataset.id!)!) * rowP)),
        )
        r.style.setProperty('--dh', fh + 'px')
      } else r.style.removeProperty('--dh')
      r.classList.remove('slim', 'short')
    }
  })
  if (fit && !scaleState.viewOnly) {
    const was = donePlacesOf(d.items)
    rows.forEach(r => {
      const it = byId.get(r.dataset.id!)
      if (!it || isFree(r)) return
      const at = was[it.id]
      r.style.setProperty(
        '--lh',
        Math.max(
          48,
          planLeafPx(at ? (at.t1 - at.t0) / 6e4 : dur(it), it.status === 'done') - (subHs.get(r) || 0),
        ) + 'px',
      )
    })
  }
  if (scaleState.viewOnly && fit) focusHeights(rows, timed, span, byId, availH)
  if (!hrs) {
    hrs = document.createElement('div')
    hrs.id = 'hours'
    hrs.setAttribute('aria-hidden', 'true')
  }
  if (hrs.parentElement !== list) list.appendChild(hrs)

  // finish -> bed hangs under the finish node and ends at bedtime (bounded to 24:00 on past/future days);
  // the rest of the view (24h: to midnight) runs on under the bedtime node as night
  // day/24h: wake up stays on its own time; the stretch from wake to the first task sits between them, so moving
  // or pinning the first task (list or tree) never drags wake up along
  const wokeUp = clean || day ? (wokeOf(d) ?? bounds.wakeMs) : undefined,
    wk = fit ? null : (wokeUp ?? (typeof d.planStart === 'number' ? d.planStart : null)),
    split =
      wk !== null && !(clean && fold) && wk > win.viewStart - (clean || day ? 1 : 0) && wk < win.beforeEnd,
    ar = fit
      ? { toBed: { t0: last, t1: Math.max(last, tailEnd) }, night: { t0: last, t1: last } }
      : afterRange(win.afterStart, bed, win.viewEnd, win.boundEnd),
    free = dayFree(),
    hasBeforeEdge = win.beforeEnd > win.viewStart && beforeP > 0,
    hasPlanSegs = timed.length > 0,
    hasAfterEdge = ar.toBed.t1 > ar.toBed.t0 && afterP > 0,
    hasNightEdge = ar.night.t1 > ar.night.t0 && afterP > 0,
    baseTickOpts = {
      dayStartMs: dayStart,
      dayEndMs: dayEnd,
      anchors: tickAnchors,
      signs: fit ? [] : onToday ? [now, last] : [last],
    },
    before = renderEdge('dayBefore', win.viewStart, split ? wk! : win.beforeEnd, true, beforeP, {
      ...baseTickOpts,
      excludeStart: false,
      excludeEnd: split || hasPlanSegs,
      hasBefore: false,
      hasAfter: hasPlanSegs || hasAfterEdge || hasNightEdge,
    }),
    wakeGap = renderEdge('wakeGap', split ? wk! : win.beforeEnd, win.beforeEnd, true, beforeP, {
      ...baseTickOpts,
      excludeStart: true,
      excludeEnd: hasPlanSegs,
      hasBefore: true,
      hasAfter: hasPlanSegs || hasAfterEdge || hasNightEdge,
    }),
    after = renderEdge(
      'dayAfter',
      ar.toBed.t0,
      ar.toBed.t1,
      false,
      afterP,
      {
        ...baseTickOpts,
        excludeStart: hasPlanSegs || hasBeforeEdge,
        excludeEnd: !!(bed !== null && Math.abs(ar.toBed.t1 - bed) < 1000),
        hasBefore: hasPlanSegs || hasBeforeEdge,
        hasAfter: hasNightEdge,
      },
      !fit && bed && bed > last + 60_000 && ((bed - last) / 6e4) * afterP >= 56
        ? renderFinishCut(last, bed)
        : '',
      document.getElementById('capE'),
    ),
    night = renderEdge(
      'dayNight',
      ar.night.t0,
      fit ? ar.night.t0 : ar.night.t1,
      false,
      afterP,
      {
        ...baseTickOpts,
        excludeStart: hasPlanSegs || hasAfterEdge || hasBeforeEdge,
        excludeEnd: false,
        hasBefore: hasPlanSegs || hasAfterEdge || hasBeforeEdge,
        hasAfter: false,
      },
      '',
      document.getElementById('capB'),
    )
  // Day and 24h are true time scales: the hours before the first task sit above the wake-up node, so wake up is
  // at its own time on the scale instead of pinned to the top (Activity keeps its compressed layout)
  const capS = document.getElementById('capS'),
    dbEl = document.getElementById('dayBefore')
  if (capS && dbEl) {
    if (!fit) {
      if (dbEl.nextElementSibling !== capS) capS.before(dbEl)
    } else if (dbEl.nextElementSibling !== list) list.before(dbEl)
  }
  // 24h: the wake-up, finish and bedtime nodes stand at their own times too, wherever the first and last task are
  const capAt = (id: string, t: number | null, flow: number) =>
    document
      .getElementById(id)
      ?.style.setProperty(
        '--cy',
        (day && t !== null
          ? Math.round(((Math.max(dayStart, Math.min(dayEnd, t)) - flow) / 6e4) * dayP)
          : 0) + 'px',
      )
  capAt('capS', wokeOf(d) ?? bounds.wakeMs, split ? wk! : win.beforeEnd)
  capAt('capB', bedOf(d) ?? bounds.bedMs, ar.toBed.t1)
  // NOW at its true time on the spine: inside the empty stretch before the first task or after the finish (at its
  // exact height there), else between the leaves (folded past leaves are hidden, so it follows wake up).
  const nr = document.getElementById('nowRoot'),
    db = document.getElementById('dayBefore'),
    da = document.getElementById('dayAfter')
  const yAt = (segs: Seg[]) => {
    const s = segs.find(g => now >= g.t0 && now <= g.t1)
    return s ? Math.round(s.y0 + ((now - s.t0) / Math.max(1, s.t1 - s.t0)) * (s.y1 - s.y0)) : null
  }
  if (nr && onToday) {
    const bands: [HTMLElement | null, Seg[], boolean][] = [
      [db, before, !fold],
      [document.getElementById('wakeGap'), wakeGap, !fold],
      [da, after, !fit && now >= last],
      [document.getElementById('dayNight'), night, !fit && now >= last],
    ]
    const hit = bands.find(([el, segs, ok]) => ok && !!el && !el.hidden && yAt(segs) !== null)
    nr.classList.toggle('inBand', !!hit)
    if (hit) {
      const [band, segs] = hit
      if (nr.parentElement !== band) band!.appendChild(nr)
      nr.style.top = yAt(segs) + 'px'
    } else {
      nr.style.removeProperty('top')
      if (nr.parentElement !== list) list.prepend(nr)
      // clean blocks: NOW lies across them at its own height (set in measure)
      if (clean || day) nr.classList.add('inBand')
      else placeNowRoot(list, rows)
    }
  }
  // Where the spine is, measured from the tree itself (never from a hidden .capE i), so the hour ruler sits on the trunk.
  const cx = spineCenterX(list)
  // on phones the tree is wider than the hours around it: each measures from its own edge
  const sx = (el: HTMLElement) =>
    el.style.setProperty(
      '--sx',
      Math.round(cx - (phone && !el.hidden ? el : list).getBoundingClientRect().left) + 'px',
    )
  sx(hrs)
  document.querySelectorAll<HTMLElement>('.dayEdge').forEach(sx)
  const sxNow = Math.round(cx - list.getBoundingClientRect().left) + 'px'
  if (list.style.getPropertyValue('--sx') !== sxNow) list.style.setProperty('--sx', sxNow)
  // Merge "plan ends" into bedtime when they are within 15 minutes (or plan runs past bedtime),
  // so the tree ends cleanly: last must-do -> done/ -> free time -> bedtime -> end.
  const capEEl = document.getElementById('capE')
  const capBEl = document.getElementById('capB')
  if (capEEl) {
    capEEl.classList.remove('emptyEnd')
    const bedMs = bedOf(d) ?? (capBEl?.classList.contains('has') ? bounds.bedMs : null)
    const planEndCloseToBed =
      capEEl.classList.contains('planEnd') &&
      bedMs !== null &&
      (last >= bedMs || Math.abs(bedMs - last) <= 15 * 60_000)
    capEEl.classList.toggle('merged', planEndCloseToBed)
  }
  const pw = document.getElementById('preWake')
  if (pw && !fit) pw.hidden = true
  // measured at once, and again when small movements (a task added or moved) are over
  const syncTightBreaks = () => {
    if (!hr || clean) {
      rows.forEach(r => r.classList.remove('tightBrk'))
      return
    }
    const nrPill = document.querySelector<HTMLElement>('#nowRoot .nrPill')
    const nrBot = nrPill ? nrPill.getBoundingClientRect().bottom : -Infinity
    let prevBot = -Infinity
    rows.forEach((r, i) => {
      if (r.classList.contains('pastFold')) {
        r.classList.remove('tightBrk')
        return
      }
      const prevEl = r.previousElementSibling
      const afterNow = prevEl?.id === 'nowRoot'
      const refBot = afterNow ? Math.max(prevBot, nrBot) : prevBot
      const top = r.getBoundingClientRect().top
      r.classList.toggle('tightBrk', (i > 0 || afterNow) && top - refBot < 24)
      const it = r.querySelector<HTMLElement>(':scope > .it')
      const subs = r.querySelector<HTMLElement>(':scope > .subs')
      let bot = top + (it ? it.offsetHeight : r.offsetHeight)
      if (subs && subs.offsetHeight > 0) {
        bot = Math.max(bot, subs.getBoundingClientRect().bottom)
      }
      prevBot = Math.max(prevBot, bot)
    })
  }
  const measure = () => {
    syncTightBreaks()
    // a band of free time begins where its task does, under its break
    rows.forEach(r => {
      const it = r.classList.contains('leis') && r.querySelector<HTMLElement>(':scope > .it')
      if (it) r.style.setProperty('--lt', it.offsetTop + 'px')
    })
    const segs: Seg[] = timed.map((r, i) => {
      const [t0, t1] = span(i)
      return { t0, t1, y0: r.offsetTop, y1: r.offsetTop + r.offsetHeight }
    })
    setHTML(
      hrs!,
      renderTicks(segs, first, last, {
        ...baseTickOpts,
        excludeStart: false,
        // a plan up to midnight or over it: the day still ends with its 24:00
        excludeEnd: hasPlanSegs && !(day && last >= dayEnd),
        hasBefore: hasBeforeEdge,
        hasAfter: hasAfterEdge || hasNightEdge,
      }),
    )
    const at = (el: HTMLElement | null, ss: Seg[]) => {
      if (!el || el.hidden || !ss.length) return []
      const top = el.getBoundingClientRect().top + scrollY
      return ss.map(s => ({ ...s, y0: s.y0 + top, y1: s.y1 + top }))
    }
    scaleState.page = [
      ...at(document.getElementById('dayBefore'), before),
      ...at(document.getElementById('wakeGap'), wakeGap),
      ...at(list, segs),
      ...at(document.getElementById('dayAfter'), after),
      ...at(document.getElementById('dayNight'), night),
    ]
    const inList = (clean || day) && nr?.parentElement === list ? yAt(segs) : null
    if (inList !== null) {
      nr!.style.top = inList + 'px'
      // on the side of the spine that is free then, so it covers neither the task going on nor an hour mark
      const at0 = list.getBoundingClientRect().top + inList,
        taken = (side: string) =>
          rows.some(r => {
            const box = r.classList.contains(side) && r.querySelector(':scope > .it')?.getBoundingClientRect()
            return !!box && box.height > 0 && box.top < at0 + 14 && box.bottom > at0 - 14
          })
      nr!.classList.toggle('toR', taken('L') && !taken('R'))
      nr!.classList.toggle('toL', taken('R') && !taken('L'))
    }
    const leisSpans = rows
      .filter(r => r.classList.contains('leis') && place[r.dataset.id!])
      .map(r => place[r.dataset.id!])
    const shownOver = over.filter(r => {
      const at = place[r.dataset.id!]
      const covered = !!at && leisSpans.some(l => l.t0 <= at.t0 + 6e4 && l.t1 >= at.t1 - 6e4)
      if (covered) r.hidden = true
      return !covered
    })
    layFree(
      list,
      shownOver.map(r => [r, place[r.dataset.id!]]),
    )
    renderFreeBands(
      list,
      openWindows(
        free.windows,
        rows.filter(r => isFree(r) || r.classList.contains('leis')),
        place,
      ),
    )
    renderDoneWash(list, rows)
    renderStateBands(list)
    renderNightBand(list)
    wallAt()
    // after a wheel zoom, keep the time that was under the pointer under it
    if (scaleState.anchor) {
      const y2 = yIn(scaleState.page, scaleState.anchor.t)
      if (y2 !== null) jumpTo(y2 - scaleState.anchor.cy)
    }
  }
  measure()
  clearTimeout(settle)
  settle = window.setTimeout(
    () => {
      measure()
      scaleState.anchor = null
    },
    S.RM ? 0 : quick(520, 220),
  )
}
