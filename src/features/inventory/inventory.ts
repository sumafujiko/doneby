// Inventory screen (記録): look back quickly at days with Month & Year heat maps,
// a mini tree preview (done & not done) with 2-3 quick facts, tap to open a clear read-only view,
// and raw records & export tucked behind one quiet link.
import { historyCsv } from '../../core/csv'
import { eventsNow, eventsReady, sessionsFrom, type DayEvent } from '../../core/events'
import { dayFile } from '../../core/exchange'
import { classifyCalendarDay, fmtDate, monthGrid, shiftDate } from '../../core/history'
import { localeTag } from '../../core/i18n'
import { DATE, isRep, liveDay, title } from '../../core/plan'
import { S } from '../../core/state'
import { realTime } from '../../core/stats'
import { listDays } from '../../core/store'
import { tagOf } from '../../core/tags'
import { hm, hmin, pad, parseLocalDate } from '../../core/time'
import type { Day, Item } from '../../core/types'
import { esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { slideIn } from '../../fx/slide'
import { openData } from '../data/data'
import { downloadText, exportAll } from '../io/io'
import { addInside } from '../levels'
import { curLang, shortDay, tx } from '../settings/lang'
import { md } from '../settings/settings'
import { navigateDay } from '../spine/scale'

let el: HTMLElement | null = null
let calYear = +DATE.slice(0, 4)
let calMonth = +DATE.slice(5, 7)
let viewMode: 'month' | 'year' = 'month'
let selectedDate = DATE
let loadedEvents = false
let subView: 'cal' | 'day' | 'raw' = 'cal'
let rawReturn: 'cal' | 'day' = 'cal'
let slideTarget: 'all' | 'cal' | 'preview' | null = null
let slideDir: -1 | 0 | 1 = 0

/** From a day's records to the day, from the day to the calendar. */
function up() {
  subView = subView === 'raw' ? rawReturn : 'cal'
  slideTarget = 'all'
  slideDir = -1
  renderInventory()
}
addInside('inventory', {
  depth: () => (subView === 'cal' ? 0 : subView === 'raw' && rawReturn === 'day' ? 2 : 1),
  up,
  name: () =>
    subView === 'raw' && rawReturn === 'day' ? shortDay(parseLocalDate(selectedDate)) : tx('Inventory'),
})

function allSavedDays(): Map<string, Day> {
  const m = new Map(listDays().map(d => [d.date, d] as [string, Day]))
  for (const [dt, day] of S.days.entries()) {
    if (dt) m.set(dt, JSON.parse(JSON.stringify(day)))
  }
  m.set(DATE, JSON.parse(JSON.stringify(liveDay())))
  return m
}

function fmtHMS(ms: number): string {
  const d = new Date(ms)
  return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
}

function recordedMinutesForDay(
  date: string,
  day: Day | undefined,
  evsByDate: Map<string, DayEvent[]>,
): number | undefined {
  const evs = evsByDate.get(date)
  if (evs && evs.length) {
    const sess = sessionsFrom(evs)
    const sum = sess.reduce((acc, s) => acc + (s.parent ? 0 : s.minutes), 0)
    if (sum > 0) return Math.round(sum)
  }
  if (day) return realTime(day).total
  return undefined
}

export function showInventory() {
  if (!el) {
    el = document.createElement('section')
    el.id = 'inventory'
    el.className = 'inv'
    el.setAttribute('aria-label', tx('Inventory'))
    q('main').prepend(el)
  }
  el.hidden = false
  renderInventory()
  if (!loadedEvents) {
    loadedEvents = true
    void eventsReady.then(() => {
      if (el && !el.hidden) renderInventory()
    })
  }
}

export function hideInventory() {
  if (el) el.hidden = true
  subView = 'cal'
}

function quickFacts(day: Day | undefined, evs: DayEvent[]): string[] {
  const items = (day?.items || []).filter(i => !i.draft && !i.parent)
  const doneItems = items.filter(i => i.status === 'done')
  const sessions = sessionsFrom(evs)
  const rt = day ? realTime(day) : { total: 0, byItem: new Map<string, number>() }
  const totalMin =
    evs.length > 0 ? Math.round(sessions.reduce((a, s) => a + (s.parent ? 0 : s.minutes), 0)) : rt.total
  const lastDoneAt = Math.max(0, ...doneItems.map(i => i.doneAt || 0))
  const facts: string[] = []
  if (items.length) facts.push(tx('{n}/{m} done', { n: doneItems.length, m: items.length }))
  if (totalMin > 0) facts.push(hmin(totalMin))
  if (lastDoneAt > 0) facts.push(tx('done at {t}', { t: hm(lastDoneAt) }))
  else if (day?.coffee?.length) facts.push('☕ ' + day.coffee.length)
  return facts.slice(0, 3)
}

/** Small visual tree preview for the tapped day: solid leaves for done, muted dashed leaves for not done. */
function miniTreeHTML(day: Day | undefined): string {
  const items = (day?.items || []).filter(i => !i.draft && !i.parent)
  if (!items.length) {
    return '<p class="invEmpty">' + esc(tx('Nothing recorded on this day.')) + '</p>'
  }
  const shown = items.slice(0, 6)
  const extra = items.length - shown.length
  return (
    '<div class="invMiniTree" aria-hidden="true">' +
    '<i class="invTrunk"></i>' +
    shown
      .map((it, idx) => {
        const done = it.status === 'done'
        const side = it.side === 'L' || it.side === 'R' ? it.side : idx % 2 === 0 ? 'L' : 'R'
        return (
          '<div class="invTrRow ' +
          side +
          '">' +
          '<span class="invLeaf' +
          (done ? ' dn' : ' open') +
          '">' +
          (done ? '<i class="invChk">' + PX_CHECK + '</i>' : '<i class="invDotSm"></i>') +
          '<b>' +
          (it.ic ? esc(it.ic) + ' ' : '') +
          esc(title(it)) +
          '</b></span>' +
          '<span class="invNode' +
          (done ? ' dn' : '') +
          '"></span>' +
          '</div>'
        )
      })
      .join('') +
    (extra > 0 ? '<div class="invTreeMore">+' + extra + '</div>' : '') +
    '</div>'
  )
}

/** Compact tappable preview card under the calendar: mini tree + 2-3 quick facts. */
function dayPreviewHTML(date: string, day: Day | undefined, evs: DayEvent[]): string {
  const dt = parseLocalDate(date)
  const facts = quickFacts(day, evs)
  return (
    '<button type="button" class="invPreview" id="invPreview" aria-label="' +
    esc(tx('Open day view for {day}', { day: shortDay(dt) })) +
    '">' +
    '<div class="invPrevHead">' +
    '<div><b>' +
    esc(shortDay(dt)) +
    '</b> <small>' +
    esc(date) +
    '</small></div>' +
    '<span class="invOpenCue">' +
    esc(tx('View day')) +
    ' ›</span>' +
    '</div>' +
    (facts.length
      ? '<div class="invFacts">' + facts.map(f => '<span>' + esc(f) + '</span>').join('') + '</div>'
      : '') +
    miniTreeHTML(day) +
    '</button>'
  )
}

/** Render the clear inline read-only view of one day inside #inventory (slides in from right). */
function renderDayReadOnly(date: string, day: Day | undefined, evs: DayEvent[]) {
  if (!el) return
  const dt = parseLocalDate(date)
  const sessions = sessionsFrom(evs)
  const sessByItem = new Map<string, { minutes: number; start: number; end: number }>()
  for (const s of sessions) {
    const prev = sessByItem.get(s.itemId)
    if (prev) {
      prev.minutes = Math.round((prev.minutes + s.minutes) * 10) / 10
      prev.start = Math.min(prev.start, s.start)
      prev.end = Math.max(prev.end, s.end)
    } else {
      sessByItem.set(s.itemId, { minutes: s.minutes, start: s.start, end: s.end })
    }
  }
  const rt = day ? realTime(day) : { total: 0, byItem: new Map<string, number>() }
  const items = (day?.items || []).filter(i => !i.draft && !i.parent)
  const doneItems = items.filter(i => i.status === 'done')
  const openItems = items.filter(i => i.status !== 'done')
  const facts = quickFacts(day, evs)
  const noteText = day?.wrap?.tidy || day?.wrap?.raw || day?.wrap?.note || ''
  const cups = day?.coffee?.length || 0

  const rowHTML = (it: Item) => {
    const s = sessByItem.get(it.id)
    const realMin = s ? Math.round(s.minutes) : rt.byItem.get(it.id)
    const plannedMin = it.m * (isRep(it) ? it.reps || 1 : 1)
    const tag = tagOf(S.set.tags, it)?.t
    const when = s ? hm(s.start) + '–' + hm(s.end) : it.doneAt ? hm(it.doneAt) : ''
    const dur =
      realMin !== undefined && realMin > 0
        ? hmin(realMin)
        : it.status === 'done'
          ? tx('not timed')
          : hmin(plannedMin)
    return (
      '<li class="invTask' +
      (it.status === 'done' ? ' dn' : ' drop') +
      '"><span class="invTkM">' +
      (it.status === 'done' ? PX_CHECK : '·') +
      '</span><span class="invTkN"><b>' +
      (it.ic ? esc(it.ic) + ' ' : '') +
      esc(title(it)) +
      '</b>' +
      (tag ? '<small>' + esc(tag) + '</small>' : '') +
      '</span><span class="invTkT"><b>' +
      esc(dur) +
      '</b>' +
      (when ? '<small>' + esc(when) + '</small>' : '') +
      '</span></li>'
    )
  }

  el.innerHTML =
    '<div class="invRoSheet invSubPane">' +
    '<div class="invRoHead invRoInline"><button type="button" class="invBackBtn" id="invRoClose">‹ ' +
    esc(tx('Back')) +
    '</button><div><h4>' +
    esc(shortDay(dt)) +
    '</h4><small>' +
    esc(date) +
    (day?.wokeAt ? ' · ' + esc(tx('woke {t}', { t: hm(day.wokeAt) })) : '') +
    (cups > 0 ? ' · ☕ ' + cups : '') +
    '</small></div></div>' +
    (facts.length
      ? '<div class="invFacts">' + facts.map(f => '<span>' + esc(f) + '</span>').join('') + '</div>'
      : '') +
    (doneItems.length
      ? '<div class="invSubLab">' +
        esc(tx('Done')) +
        ' (' +
        doneItems.length +
        ')</div><ul class="invTasks">' +
        doneItems.map(rowHTML).join('') +
        '</ul>'
      : '') +
    (openItems.length
      ? '<div class="invSubLab">' +
        esc(tx('Not done')) +
        ' (' +
        openItems.length +
        ')</div><ul class="invTasks other">' +
        openItems.map(rowHTML).join('') +
        '</ul>'
      : '') +
    (!doneItems.length && !openItems.length
      ? '<p class="invEmpty">' + esc(tx('Nothing recorded on this day.')) + '</p>'
      : '') +
    (noteText ? '<p class="invNote">' + esc(noteText) + '</p>' : '') +
    '<div class="invRoFoot">' +
    '<button type="button" class="invEditBtn" id="invRoEdit">' +
    esc(tx('Open in Edit')) +
    '</button>' +
    '<button type="button" class="invQuietLink" id="invRoRaw">' +
    esc(tx('Raw records & export')) +
    '</button>' +
    '</div></div>'

  q('#invRoClose', el).onclick = up
  q('#invRoEdit', el).onclick = () => {
    subView = 'cal'
    navigateDay(date)
  }
  q('#invRoRaw', el).onclick = () => {
    rawReturn = 'day'
    subView = 'raw'
    slideTarget = 'all'
    slideDir = 1
    renderInventory()
  }
}

/** Inline raw event records, JSON, and export sub-view inside #inventory. */
function renderRawAndExport(date: string, day: Day | undefined, evs: DayEvent[]) {
  if (!el) return
  const dt = parseLocalDate(date)
  const eventRows = evs.length
    ? evs
        .map(e => {
          const extra: string[] = []
          if (e.name) extra.push(e.name)
          if (e.data?.minutes !== undefined) extra.push(e.data.minutes + 'm')
          else if (e.data?.planned !== undefined) extra.push('plan ' + e.data.planned + 'm')
          if (e.data?.tag) extra.push('#' + e.data.tag)
          return (
            '<div class="invEvRow"><time>' +
            esc(fmtHMS(e.at)) +
            '</time><b>' +
            esc(e.type) +
            '</b><span>' +
            esc(extra.join(' · ') || e.activity || e.itemId || '') +
            '</span></div>'
          )
        })
        .join('')
    : '<p class="invEmpty">' + esc(tx('No raw events recorded for this day.')) + '</p>'
  const rawJson = day ? JSON.stringify(dayFile(day), null, 2) : JSON.stringify({ date, events: evs }, null, 2)

  el.innerHTML =
    '<div class="invRoSheet invSubPane">' +
    '<div class="invRoHead invRoInline"><button type="button" class="invBackBtn" id="invRawClose">‹ ' +
    esc(tx('Back')) +
    '</button><div><h4>' +
    esc(tx('Raw records & export')) +
    '</h4><small>' +
    esc(shortDay(dt) + ' · ' + date) +
    '</small></div></div>' +
    '<div class="invActs">' +
    '<button type="button" id="invExpJson">' +
    esc(tx('Export day (.json)')) +
    '</button>' +
    '<button type="button" id="invExpCsv">' +
    esc(tx('Export CSV')) +
    '</button>' +
    '<button type="button" id="invCopy">' +
    esc(tx('Copy text')) +
    '</button>' +
    '</div>' +
    '<div class="invSubLab">' +
    esc(tx('Raw records')) +
    ' (' +
    evs.length +
    ')</div>' +
    '<div class="invEvList">' +
    eventRows +
    '</div>' +
    '<details class="invJson"><summary>' +
    esc(tx('Raw JSON')) +
    '</summary><pre>' +
    esc(rawJson) +
    '</pre></details>' +
    '<div class="invFoot">' +
    '<button type="button" id="invExpAll">' +
    esc(tx('Export everything')) +
    '</button>' +
    '<button type="button" id="invMyData">' +
    esc(tx('My data')) +
    '</button>' +
    '</div></div>'

  q('#invRawClose', el).onclick = up
  q('#invExpJson', el).onclick = () => {
    void downloadText('doneby ' + date + '.doneby.json', rawJson)
  }
  q('#invExpCsv', el).onclick = () => {
    const days = day ? [day] : []
    void downloadText('doneby-' + date + '.csv', historyCsv(days, evs), 'text/csv;charset=utf-8')
  }
  const copyBtn = q<HTMLButtonElement>('#invCopy', el)
  copyBtn.onclick = async () => {
    const text = day
      ? md(day)
      : date + '\n' + evs.map(e => `${fmtHMS(e.at)} ${e.type} ${e.name || ''}`).join('\n')
    try {
      await navigator.clipboard.writeText(text)
      copyBtn.innerHTML = esc(tx('Copied')) + ' ' + PX_CHECK
    } catch {
      copyBtn.textContent = tx('Copy failed')
    }
  }
  q('#invExpAll', el).onclick = () => void exportAll()
  q('#invMyData', el).onclick = () => {
    subView = 'cal'
    openData()
  }
}

/** 12 mini-month heat map grid for Year view. */
function yearGridHTML(
  year: number,
  map: Map<string, Day>,
  evsByDate: Map<string, DayEvent[]>,
  locale: string,
): { html: string; active: number; minutes: number } {
  let active = 0
  let minutes = 0
  const months = Array.from({ length: 12 }, (_, idx) => {
    const m = idx + 1
    const mLabel = new Date(year, idx, 1).toLocaleDateString(locale, { month: 'short' })
    const firstDow = (new Date(year, idx, 1).getDay() + 6) % 7
    const daysInMonth = new Date(year, m, 0).getDate()
    let dots = ''
    for (let p = 0; p < firstDow; p++) dots += '<i class="invYPad"></i>'
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = fmtDate(year, m, d)
      const day = map.get(ds)
      const realMin = ds <= DATE ? recordedMinutesForDay(ds, day, evsByDate) : undefined
      const cls = classifyCalendarDay(ds, DATE, day, realMin)
      if (!cls.isFuture && (cls.heat.done > 0 || cls.heat.minutes > 0)) {
        active++
        minutes += cls.heat.minutes
      }
      dots +=
        '<button type="button" class="invYCell lv' +
        cls.heat.level +
        (ds === DATE ? ' today' : '') +
        (ds === selectedDate ? ' sel' : '') +
        '" data-d="' +
        ds +
        '" aria-label="' +
        esc(ds) +
        '"></button>'
    }
    return (
      '<div class="invYCard">' +
      '<button type="button" class="invYHead" data-ym="' +
      m +
      '">' +
      esc(mLabel) +
      '</button>' +
      '<div class="invYGrid">' +
      dots +
      '</div></div>'
    )
  }).join('')
  return { html: '<div class="invYear">' + months + '</div>', active, minutes }
}

export function renderInventory() {
  if (!el || el.hidden) return
  const map = allSavedDays()
  const allEvs = eventsNow()
  const evsByDate = new Map<string, DayEvent[]>()
  for (const e of allEvs) {
    const list = evsByDate.get(e.date)
    if (list) list.push(e)
    else evsByDate.set(e.date, [e])
  }

  const locale = localeTag(curLang())
  let periodActive = 0
  let periodMinutes = 0
  let calendarHTML = ''
  let navLabel = ''
  const isNowPeriod =
    viewMode === 'year'
      ? calYear === +DATE.slice(0, 4)
      : calYear === +DATE.slice(0, 4) && calMonth === +DATE.slice(5, 7)

  if (viewMode === 'year') {
    navLabel = String(calYear)
    const yr = yearGridHTML(calYear, map, evsByDate, locale)
    periodActive = yr.active
    periodMinutes = yr.minutes
    calendarHTML = yr.html
  } else {
    const grid = monthGrid(calYear, calMonth)
    navLabel = new Date(calYear, calMonth - 1, 1).toLocaleDateString(locale, {
      year: 'numeric',
      month: 'long',
    })
    const weekdays = Array.from({ length: 7 }, (_, i) =>
      new Date(2026, 0, 5 + i).toLocaleDateString(locale, { weekday: 'short' }),
    )
    const cellsHtml = grid
      .map(cell => {
        const day = map.get(cell.date)
        const realMin = cell.date <= DATE ? recordedMinutesForDay(cell.date, day, evsByDate) : undefined
        const cls = classifyCalendarDay(cell.date, DATE, day, realMin)
        const lv = cls.heat.level
        if (cell.inMonth && !cls.isFuture && (cls.heat.done > 0 || cls.heat.minutes > 0)) {
          periodActive++
          periodMinutes += cls.heat.minutes
        }
        const isSel = cell.date === selectedDate
        return (
          '<button type="button" class="invCell lv' +
          lv +
          (cell.inMonth ? '' : ' out') +
          (cell.date === DATE ? ' today' : '') +
          (isSel ? ' sel' : '') +
          '" data-d="' +
          cell.date +
          '" aria-pressed="' +
          isSel +
          '" aria-label="' +
          esc(cell.date + (cls.heat.minutes ? ' · ' + hmin(cls.heat.minutes) : '')) +
          '"><span>' +
          cell.day +
          '</span>' +
          (cell.inMonth && cls.heat.done > 0 ? '<i class="invDot">' + cls.heat.done + '</i>' : '') +
          '</button>'
        )
      })
      .join('')
    calendarHTML =
      '<div class="invGrid" role="grid" aria-label="' +
      esc(tx('Calendar & history')) +
      '">' +
      weekdays.map(w => '<span class="invWd">' + esc(w) + '</span>').join('') +
      cellsHtml +
      '</div>'
  }

  const selDay = map.get(selectedDate)
  const selEvs = evsByDate.get(selectedDate) || []
  const tgt = slideTarget
  const dir = slideDir
  slideTarget = null
  slideDir = 0

  if (subView === 'day') {
    renderDayReadOnly(selectedDate, selDay, selEvs)
    slideIn(el.querySelector<HTMLElement>('.invSubPane'), dir)
    return
  }
  if (subView === 'raw') {
    renderRawAndExport(selectedDate, selDay, selEvs)
    slideIn(el.querySelector<HTMLElement>('.invSubPane'), dir)
    return
  }

  el.innerHTML =
    '<div class="invHead">' +
    '<h2><span class="sl2">//</span> ' +
    esc(tx('Inventory')) +
    '</h2>' +
    '<div class="invModeSw" role="group" aria-label="' +
    esc(tx('Calendar range')) +
    '">' +
    '<button type="button" data-im="month" aria-pressed="' +
    (viewMode === 'month') +
    '">' +
    esc(tx('Month')) +
    '</button><button type="button" data-im="year" aria-pressed="' +
    (viewMode === 'year') +
    '">' +
    esc(tx('Year')) +
    '</button></div>' +
    '<div class="invNav">' +
    (!isNowPeriod
      ? '<button type="button" class="invTodayBtn" id="invToday">' + esc(tx('Today')) + '</button>'
      : '') +
    '<button type="button" id="invPrev" aria-label="' +
    esc(tx(viewMode === 'year' ? 'Previous year' : 'Previous month')) +
    '">‹</button>' +
    '<b>' +
    esc(navLabel) +
    '</b>' +
    '<button type="button" id="invNext" aria-label="' +
    esc(tx(viewMode === 'year' ? 'Next year' : 'Next month')) +
    '">›</button>' +
    '</div>' +
    '</div>' +
    '<div class="invSummary">' +
    '<span>' +
    esc(tx('{n} active days', { n: periodActive })) +
    (periodMinutes > 0 ? ' · ' + esc(hmin(periodMinutes)) : '') +
    '</span>' +
    '<span class="invLegend" aria-hidden="true">' +
    esc(tx('less')) +
    ' <i class="lv0"></i><i class="lv1"></i><i class="lv2"></i><i class="lv3"></i><i class="lv4"></i> ' +
    esc(tx('high')) +
    '</span>' +
    '</div>' +
    calendarHTML +
    dayPreviewHTML(selectedDate, selDay, selEvs) +
    '<div class="invQuietRow">' +
    '<button type="button" class="invQuietLink" id="invRawLink">' +
    esc(tx('Raw records & export')) +
    '</button>' +
    '</div>'

  el.querySelectorAll<HTMLButtonElement>('[data-im]').forEach(b => {
    b.onclick = () => {
      const nextMode = b.dataset.im === 'year' ? 'year' : 'month'
      if (nextMode === viewMode) return
      slideTarget = 'cal'
      slideDir = nextMode === 'year' ? 1 : -1
      viewMode = nextMode
      renderInventory()
    }
  })
  const todayBtn = el.querySelector<HTMLButtonElement>('#invToday')
  if (todayBtn)
    todayBtn.onclick = () => {
      slideTarget = 'cal'
      slideDir = DATE > selectedDate ? 1 : -1
      calYear = +DATE.slice(0, 4)
      calMonth = +DATE.slice(5, 7)
      selectedDate = DATE
      renderInventory()
    }
  el.querySelector<HTMLButtonElement>('#invPrev')!.onclick = () => {
    slideTarget = 'cal'
    slideDir = -1
    if (viewMode === 'year') {
      calYear--
    } else {
      const prev = shiftDate(`${calYear}-${String(calMonth).padStart(2, '0')}-01`, -1)
      calYear = +prev.slice(0, 4)
      calMonth = +prev.slice(5, 7)
    }
    renderInventory()
  }
  el.querySelector<HTMLButtonElement>('#invNext')!.onclick = () => {
    slideTarget = 'cal'
    slideDir = 1
    if (viewMode === 'year') {
      calYear++
    } else {
      const next = shiftDate(`${calYear}-${String(calMonth).padStart(2, '0')}-28`, 5)
      calYear = +next.slice(0, 4)
      calMonth = +next.slice(5, 7)
    }
    renderInventory()
  }
  el.querySelectorAll<HTMLButtonElement>('[data-ym]').forEach(b => {
    b.onclick = () => {
      calMonth = Number(b.dataset.ym || 1)
      viewMode = 'month'
      slideTarget = 'cal'
      slideDir = -1
      renderInventory()
    }
  })
  el.querySelectorAll<HTMLButtonElement>('.invCell, .invYCell').forEach(b => {
    b.onclick = () => {
      const d = b.dataset.d
      if (!d || d === selectedDate) return
      slideTarget = 'preview'
      slideDir = d > selectedDate ? 1 : -1
      selectedDate = d
      calYear = +d.slice(0, 4)
      calMonth = +d.slice(5, 7)
      renderInventory()
    }
  })
  el.querySelector<HTMLButtonElement>('#invPreview')!.onclick = () => {
    subView = 'day'
    slideTarget = 'all'
    slideDir = 1
    renderInventory()
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
  el.querySelector<HTMLButtonElement>('#invRawLink')!.onclick = () => {
    rawReturn = 'cal'
    subView = 'raw'
    slideTarget = 'all'
    slideDir = 1
    renderInventory()
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
  if (tgt === 'all') slideIn(el, dir)
  else if (tgt === 'cal') slideIn(el.querySelector<HTMLElement>('.invGrid, .invYear'), dir)
  else if (tgt === 'preview') slideIn(el.querySelector<HTMLElement>('#invPreview'), dir, 22, 130)
}
