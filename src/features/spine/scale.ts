// Orchestrator for the timeline spine at three scales (24h default in Edit & across days, Day wake->bed,
// and Activity in Play/preview) plus day navigation.
// Focused sub-modules: scaleState.ts (state & geometry), sky.ts (sky wash & orb), edges.ts (ticks, day edges,
// finish cut & free bands), zoom.ts (scale switch, wheel/pinch & transitions), wall.ts (NOW anchoring & scroll).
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
  tomorrowDate,
  viewDate,
} from '../../core/plan'
import { neighbourDays, shiftDate } from '../../core/history'
import { leafSpanPx } from '../../core/size'
import { S } from '../../core/state'
import { firstDayDate, switchViewDate } from '../../core/store'
import type { TickAnchor } from '../../core/ticks'
import { atDate, hm } from '../../core/time'
import {
  afterRange,
  computeDayScaleLayout,
  computeOverviewLayout,
  dayWakeBedBounds,
  dayWindowBounds,
} from '../../core/timeline'
import { esc } from '../../core/util'
import { questSignal } from '../onboarding/quest'
import { render } from '../render'
import { t } from '../settings/lang'
import { resetDayNavPull, shouldShowNowMarker, syncDayNav } from './dayNav'
import { renderEdge, renderFinishCut, renderFreeBands, renderTicks } from './edges'
import {
  EDGE_PPM,
  LENS_PPM,
  LEVELS,
  PPM,
  level,
  resetManualScale,
  scaleState,
  scaled,
  timeAt,
  yIn,
  type Level,
  type Seg,
} from './scaleState'
import { refreshSky, renderSkyWash } from './sky'
import { bindWall, headH, jumpTo, markPast, openPastOnArrival, resetWallForDayNav, wallAt } from './wall'
import { bindZoomControls, paintZoomSw, setZoomLevel, slide, zoomFeel } from './zoom'

export { EDGE_PPM, LENS_PPM, LEVELS, PPM, level, refreshSky, scaled, timeAt, type Level }

const HOUR = 36e5
let settle = 0

/** The day after the one on the spine, while that is no later than tomorrow; else null. */
export const nextDayOf = (date = viewDate()) => neighbourDays(date, LIVE_DATE, firstDayDate()).next
/** The day before the one on the spine, back to the oldest saved day; else null. */
export const prevDayOf = (date = viewDate()) => neighbourDays(date, LIVE_DATE, firstDayDate()).prev

/**
 * Move the spine to another day: any saved day back to the first one, today, or tomorrow.
 * Going down lands at the top of the next day; going up lands at the bottom of the day before,
 * so the scroll feels continuous. Past days are view-only on the tree.
 */
export function navigateDay(targetDate: string, dir?: 'down' | 'up'): void {
  const tmr = tomorrowDate(),
    first = firstDayDate()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || targetDate > tmr) return
  if (targetDate < LIVE_DATE && (!first || targetDate < first)) return
  if (targetDate === viewDate() || S.preview) return
  const direction = dir ?? (targetDate > viewDate() ? 'down' : 'up')
  switchViewDate(targetDate)
  resetManualScale(true)
  S.rowCache.clear()
  resetWallForDayNav()
  resetDayNavPull(true)
  render()
  syncDayNav()
  if (targetDate === LIVE_DATE) questSignal('today')
  else if (targetDate === tmr) questSignal('tomorrow')
  // going up lands at the bottom of the earlier day, going down at its top;
  // today going up opens its earlier hours instead of snapping back to NOW
  if (direction === 'up')
    requestAnimationFrame(() => {
      if (isViewingToday()) openPastOnArrival()
      jumpTo(document.documentElement.scrollHeight)
    })
  else if (!isViewingToday()) jumpTo(0)
  // the new day slides in cleanly from the direction crossed
  const sec = document.querySelector<HTMLElement>('.planSec')
  if (sec && !S.RM) {
    const from = direction === 'down' ? '72px' : '-72px'
    sec.animate(
      [
        { translate: '0 ' + from, opacity: 0, filter: 'brightness(0.55)' },
        { offset: 0.4, opacity: 0.75, filter: 'brightness(0.8)' },
        { translate: '0 0', opacity: 1, filter: 'none' },
      ],
      { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' },
    )
  }
}

export const goToTomorrow = () => navigateDay(tomorrowDate(), 'down')
export const goToToday = () => navigateDay(LIVE_DATE, LIVE_DATE > viewDate() ? 'down' : 'up')

/** Switch timeline scale, with leaves sliding to their new positions. */
export function setLevel(l: Level): void {
  setZoomLevel(l, applyScale)
}

/** Bind `#zoomSw`, `#freeSw`, resize/ResizeObserver, wheel/pinch zoom, and weighted day navigation. */
export function bindScaleBtn(): void {
  bindZoomControls(applyScale)
  bindWall({
    navigateDay: (target, dir) => navigateDay(target, dir),
    prevDay: () => prevDayOf(),
    nextDay: () => nextDayOf(),
  })
}

/** Strictly guard `#nowRoot` to Today only (including Play-first unstarted Today); remove immediately on past/future days. */
function syncNowRootForView(list: HTMLElement, rows: HTMLElement[]): void {
  const onToday = isViewingToday()
  const d = D()
  const play = isPlay()
  const playReady = onToday && play && !d.startedAt && rows.length > 0
  const allow =
    playReady ||
    shouldShowNowMarker({
      viewDate: viewDate(),
      liveDate: LIVE_DATE,
      hasVisibleItems: rows.length > 0,
      isPlayMode: play,
      isStarted: !!d.startedAt,
      hasCurrentTask: !!cur(),
    })
  if (!allow) {
    document.getElementById('nowRoot')?.remove()
    return
  }
  if (playReady && !document.getElementById('nowRoot')) {
    const nr = document.createElement('div')
    nr.id = 'nowRoot'
    nr.className = 'nowRoot'
    nr.setAttribute('aria-label', 'Current time on the tree')
    nr.innerHTML =
      '<div class="nrBar"><span class="nrPill"><i class="gem" aria-hidden="true"><b></b></i><span id="nrLbl">' +
      esc(t('nowRoot')) +
      '</span><b id="nrTime">' +
      hm(Date.now()) +
      '</b></span></div>'
    const firstTodo = rows.find(r => !r.classList.contains('done')) || rows[0]
    list.insertBefore(nr, firstTodo)
  }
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
      wakeTime: S.set.wakeTime,
      bedtime: '23:00',
    }).bedMs
  if (b > after) return b
  return overview ? null : after + 2 * HOUR
}

/** Lay the rows out for the active timeline scale (Activity, Day wake->bed, or 24h), after every render. */
export function applyScale(): void {
  const list = document.getElementById('list')
  if (!list || S.dragging) return
  syncDayNav()
  // nothing planned yet: no ruler, sky wash, or empty hours — just the way to add the first task
  const on = !S.preview && !!list.querySelector(':scope > .row[data-id]')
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
      r.style.minHeight = ''
      r.style.removeProperty('--dh')
    })
    hrs?.remove()
    document.querySelectorAll('.dayEdge, #skyWash, #freeBands').forEach(e => e.remove())
    scaleState.page = []
    if (!S.preview) markPast(rows)
    requestAnimationFrame(wallAt)
    return
  }
  // where every leaf is on screen before the change, to slide them to their new places (zoom animation)
  const was = scaleState.flip ? new Map(rows.map(r => [r.dataset.id!, r.getBoundingClientRect().top])) : null
  const d = D(),
    onToday = isViewingToday(),
    p = project(),
    byId = new Map(d.items.map(i => [i.id, i])),
    planned = rows.filter(r => p.map[r.dataset.id!] !== undefined),
    now = Date.now(),
    fold = markPast(rows)
  const timed = planned.filter(r => !r.classList.contains('pastFold')),
    span = (i: number): [number, number] => {
      const it = byId.get(timed[i].dataset.id!)!,
        s0 = p.map[it.id],
        t1 = i + 1 < timed.length ? p.map[timed[i + 1].dataset.id!] : s0 + dur(it) * 6e4
      // folded, the running task is drawn from now: the spine starts at now
      return [fold && i === 0 ? Math.max(s0, Math.min(now, t1 - 6e4)) : s0, t1]
    }
  const dayDate = d.date || viewDate()
  const dayStart = atDate('00:00', dayDate)
  const dayEnd = atDate('00:00', shiftDate(dayDate, 1))
  const fallbackAnchor = onToday ? now : dayAnchor(d, now)
  const first = timed.length ? span(0)[0] : fallbackAnchor,
    last = timed.length ? span(timed.length - 1)[1] : first
  const refNow = onToday ? now : Math.min(first, fallbackAnchor)
  // First active/upcoming task start (for Activity scale framing when earlier past tasks sit above NOW)
  const firstActiveRow = timed.find(r => !r.classList.contains('pastWash'))
  const firstActiveStart = firstActiveRow ? p.map[firstActiveRow.dataset.id!] : null
  // bedtime only where it really is after the finish (a plan running past bedtime has no free tail)
  const bed = bedtime(last, true)
  const availH = Math.max(260, innerHeight - headH() - 120)
  const bounds = dayWakeBedBounds({
    dayStartMs: dayStart,
    wokeAt: d.wokeAt,
    wakeTime: S.set.wakeTime,
    bedMs: bedOf(d),
    bedtime: S.set.bedtime,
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
  // Activity (`fit`): planned span; Day (`hour`): wake->bed awake span; 24h (`day`): bounded 00:00-24:00 (or past-midnight bed on today)
  const daySpanMin = Math.max(1440, (win.viewEnd - dayStart) / 60_000),
    dayP = Math.max(0.15, (innerHeight - headH() - 90) / daySpanMin),
    rowP = fit ? ov!.ppm : hr ? ds!.ppm : dayP,
    beforeP = fit ? ov!.beforePpm : hr ? ds!.ppm : dayP,
    afterP = fit ? ov!.afterPpm : hr ? ds!.ppm : dayP

  // Collect off-interval clock anchors for dynamic timestamps (markers > tasks > breaks).
  // Omit finish (`last`) and bedtime (`bed`) since #capE and #capB already show their diamond + exact timestamp there.
  const tickAnchors: TickAnchor[] = []
  if (onToday) tickAnchors.push({ t: now, source: 'marker' })
  if (typeof d.wokeAt === 'number' && isFinite(d.wokeAt)) tickAnchors.push({ t: d.wokeAt, source: 'marker' })
  const dayGap = d.gap ?? 5
  timed.forEach((r, i) => {
    const it = byId.get(r.dataset.id!)!
    const [s0, slotEnd] = span(i)
    const taskEnd = Math.min(slotEnd, s0 + dur(it) * 6e4)
    tickAnchors.push({ t: s0, source: 'task' })
    if (i + 1 < timed.length && slotEnd - taskEnd >= 10 * 60_000) {
      tickAnchors.push({ t: taskEnd, source: 'task' })
    }
    if (i > 0 && !(typeof it.at === 'number' && isFinite(it.at))) {
      const brkMin = it.gb ?? dayGap
      if (brkMin > 0) tickAnchors.push({ t: s0 - brkMin * 60_000, source: 'break' })
    }
  })

  // Each row spans from its task's start to the next task's start (last one to finish).
  // In Activity (`fit`) and Day (`hour`), minHeight preserves every leaf's readable card height (never crushing it).
  timed.forEach((r, i) => {
    const [t0, t1] = span(i),
      px = ((t1 - t0) / 6e4) * rowP
    r.style.minHeight = px > 0 ? Math.round(px) + 'px' : ''
    // Day and 24h: the leaf is as tall as its OWN length (a 7h leaf is 7x a 1h leaf), not the time until the next
    // leaf: the rest of the row is the free gap. Activity keeps size heights.
    if (day || hr) {
      const it = byId.get(r.dataset.id!)!,
        e = Math.min(t1, t0 + dur(it) * 6e4),
        own = ((e - t0) / 6e4) * rowP
      r.style.setProperty('--dh', leafSpanPx(own, day ? 'day' : 'hour') + 'px')
      r.classList.toggle('slim', own < 40)
      r.classList.toggle('short', own >= 40 && own < 56)
    } else {
      r.style.removeProperty('--dh')
      r.classList.remove('slim', 'short')
    }
  })
  if (!hrs) {
    hrs = document.createElement('div')
    hrs.id = 'hours'
    hrs.setAttribute('aria-hidden', 'true')
  }
  if (hrs.parentElement !== list) list.appendChild(hrs)

  // finish -> bed hangs under the finish node and ends at bedtime (bounded to 24:00 on past/future days);
  // the rest of the view (24h: to midnight) runs on under the bedtime node as night
  const ar = afterRange(win.afterStart, bed, win.viewEnd, win.boundEnd),
    free = dayFree(),
    hasBeforeEdge = win.beforeEnd > win.viewStart && beforeP > 0,
    hasPlanSegs = timed.length > 0,
    hasAfterEdge = ar.toBed.t1 > ar.toBed.t0 && afterP > 0,
    hasNightEdge = ar.night.t1 > ar.night.t0 && afterP > 0,
    baseTickOpts = { dayStartMs: dayStart, dayEndMs: dayEnd, anchors: tickAnchors },
    before = renderEdge('dayBefore', win.viewStart, win.beforeEnd, true, beforeP, {
      ...baseTickOpts,
      excludeStart: false,
      excludeEnd: hasPlanSegs,
      hasBefore: false,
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
      bed && bed > last + 60_000 && ((bed - last) / 6e4) * afterP >= 56
        ? renderFinishCut(last, bed, free.totalMin)
        : '',
      document.getElementById('capE'),
    ),
    night = renderEdge(
      'dayNight',
      ar.night.t0,
      ar.night.t1,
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
  // NOW leads the spine above #dayBefore when folded (play) or when all tasks are pinned in the future (today only)
  const nr = document.getElementById('nowRoot'),
    db = document.getElementById('dayBefore')
  const leadBefore =
    onToday &&
    !!nr &&
    !!db &&
    (fold || (!db.hidden && first > now + 5 * 60_000 && !rows.some(r => r.classList.contains('pastWash'))))
  if (leadBefore && nr!.nextElementSibling !== db) db!.before(nr!)
  else if (!leadBefore && nr && nr.parentElement !== list) {
    const firstRow = list.querySelector(':scope > .row')
    if (firstRow) list.insertBefore(nr, firstRow)
    else list.prepend(nr)
  }
  // where the spine is, so the ruler sits on it
  const node = document.querySelector<HTMLElement>('.capE i')
  if (node) {
    const lr = list.getBoundingClientRect(),
      nRect = node.getBoundingClientRect()
    const x = Math.round(nRect.left + nRect.width / 2 - lr.left) + 'px'
    hrs.style.setProperty('--sx', x)
    document.querySelectorAll<HTMLElement>('.dayEdge').forEach(e => e.style.setProperty('--sx', x))
  }
  const pw = document.getElementById('preWake')
  if (pw && !fit) pw.hidden = true
  // measure once the rows have settled (they glide to their new height)
  const syncTightBreaks = () => {
    if (!hr) {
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
    const segs: Seg[] = timed.map((r, i) => {
      const [t0, t1] = span(i)
      return { t0, t1, y0: r.offsetTop, y1: r.offsetTop + r.offsetHeight }
    })
    hrs!.innerHTML = renderTicks(segs, first, last, {
      ...baseTickOpts,
      excludeStart: false,
      excludeEnd: hasPlanSegs,
      hasBefore: hasBeforeEdge,
      hasAfter: hasAfterEdge || hasNightEdge,
    })
    const at = (el: HTMLElement | null, ss: Seg[]) => {
      if (!el || el.hidden || !ss.length) return []
      const top = el.getBoundingClientRect().top + scrollY
      return ss.map(s => ({ ...s, y0: s.y0 + top, y1: s.y1 + top }))
    }
    scaleState.page = [
      ...at(document.getElementById('dayBefore'), before),
      ...at(list, segs),
      ...at(document.getElementById('dayAfter'), after),
      ...at(document.getElementById('dayNight'), night),
    ]
    renderFreeBands(list, free.windows)
    renderSkyWash(list)
    wallAt()
    // after a wheel zoom, keep the time that was under the pointer under it
    if (scaleState.anchor) {
      const y2 = yIn(scaleState.page, scaleState.anchor.t)
      if (y2 !== null) jumpTo(y2 - scaleState.anchor.cy)
    }
  }
  measure()
  if (was) {
    zoomFeel(scaleState.flip, scaleState.anchor ? scaleState.anchor.cy : null)
    slide(rows, was)
  }
  scaleState.flip = 0
  clearTimeout(settle)
  settle = window.setTimeout(
    () => {
      measure()
      scaleState.anchor = null
    },
    S.RM ? 0 : 380,
  )
}
