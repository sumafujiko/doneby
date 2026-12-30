// Inventory screen: calendar heat map of recorded history with day drilldown (tasks & times, raw records, export).
import { historyCsv } from '../../core/csv'
import { eventsNow, eventsReady, sessionsFrom, type DayEvent } from '../../core/events'
import { dayFile } from '../../core/exchange'
import { classifyCalendarDay, monthGrid, shiftDate } from '../../core/history'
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
import { openData } from '../data/data'
import { downloadText, exportAll } from '../io/io'
import { curLang, shortDay, tx } from '../settings/lang'
import { md } from '../settings/settings'
import { navigateDay } from '../spine/scale'

let el: HTMLElement | null = null
let calYear = +DATE.slice(0, 4)
let calMonth = +DATE.slice(5, 7)
let selectedDate = DATE
let loadedEvents = false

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
}

function renderDayDetail(date: string, day: Day | undefined, evs: DayEvent[]): string {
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
  const totalMin =
    evs.length > 0 ? Math.round(sessions.reduce((a, s) => a + (s.parent ? 0 : s.minutes), 0)) : rt.total

  const items = (day?.items || []).filter(i => !i.draft)
  const doneItems = items.filter(i => i.status === 'done' || (i.repsDone || 0) > 0)
  const otherItems = items.filter(i => i.status !== 'done' && !(i.repsDone || 0))

  const taskRow = (it: Item) => {
    const s = sessByItem.get(it.id)
    const realMin = s ? Math.round(s.minutes) : rt.byItem.get(it.id)
    const plannedMin = it.m * (isRep(it) ? it.reps || 1 : 1)
    const tag = tagOf(S.set.tags, it)?.t
    const when = s ? hm(s.start) + '–' + hm(s.end) : it.doneAt ? hm(it.doneAt) : ''
    const dur =
      realMin !== undefined && realMin > 0
        ? hmin(realMin) +
          (plannedMin && Math.abs(realMin - plannedMin) >= 2
            ? ' · ' + tx('plan {t}', { t: hmin(plannedMin) })
            : '')
        : it.status === 'done'
          ? tx('not timed')
          : hmin(plannedMin)
    return (
      '<li class="invTask' +
      (it.status === 'done' ? ' dn' : it.status === 'dropped' ? ' drop' : '') +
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

  const cups = day?.coffee?.length || 0
  const noteText = day?.wrap?.tidy || day?.wrap?.raw || day?.wrap?.note || ''
  const hasAnything =
    doneItems.length > 0 || otherItems.length > 0 || evs.length > 0 || cups > 0 || !!noteText

  return (
    '<div class="invDetail" id="invDetail">' +
    '<div class="invDetHead">' +
    '<div><h3>' +
    esc(shortDay(dt)) +
    ' <small>' +
    esc(date) +
    '</small></h3>' +
    '<div class="invMeta">' +
    (doneItems.length ? '<span>' + esc(tx('{n} done', { n: doneItems.length })) + '</span>' : '') +
    (totalMin > 0 ? '<span>' + esc(hmin(totalMin)) + '</span>' : '') +
    (cups > 0 ? '<span>☕ ' + cups + '</span>' : '') +
    (evs.length > 0 ? '<span>' + esc(tx('{n} records', { n: evs.length })) + '</span>' : '') +
    '</div></div>' +
    '<button type="button" class="invEditBtn" id="invOpenEdit">' +
    esc(tx('Open in Edit')) +
    '</button>' +
    '</div>' +
    (hasAnything
      ? (doneItems.length ? '<ul class="invTasks">' + doneItems.map(taskRow).join('') + '</ul>' : '') +
        (otherItems.length
          ? '<div class="invSubLab">' +
            esc(tx('Planned / skipped')) +
            '</div><ul class="invTasks other">' +
            otherItems.map(taskRow).join('') +
            '</ul>'
          : '') +
        (noteText ? '<p class="invNote">' + esc(noteText) + '</p>' : '')
      : '<p class="invEmpty">' + esc(tx('Nothing recorded on this day.')) + '</p>') +
    '<details class="invRaw"><summary>' +
    esc(tx('Raw records')) +
    ' (' +
    evs.length +
    ')</summary>' +
    '<div class="invEvList">' +
    eventRows +
    '</div>' +
    '<details class="invJson"><summary>' +
    esc(tx('Raw JSON')) +
    '</summary><pre>' +
    esc(rawJson) +
    '</pre></details>' +
    '</details>' +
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
    '</div>'
  )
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

  const grid = monthGrid(calYear, calMonth)
  const locale = localeTag(curLang())
  const monthLabel = new Date(calYear, calMonth - 1, 1).toLocaleDateString(locale, {
    year: 'numeric',
    month: 'long',
  })
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(2026, 0, 5 + i).toLocaleDateString(locale, { weekday: 'short' }),
  )

  let monthActive = 0
  let monthMinutes = 0
  const cellsHtml = grid
    .map(cell => {
      const day = map.get(cell.date)
      const realMin = cell.date <= DATE ? recordedMinutesForDay(cell.date, day, evsByDate) : undefined
      const cls = classifyCalendarDay(cell.date, DATE, day, realMin)
      const lv = cls.heat.level
      if (cell.inMonth && !cls.isFuture && (cls.heat.done > 0 || cls.heat.minutes > 0)) {
        monthActive++
        monthMinutes += cls.heat.minutes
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

  const isThisMonth = calYear === +DATE.slice(0, 4) && calMonth === +DATE.slice(5, 7)
  const selDay = map.get(selectedDate)
  const selEvs = evsByDate.get(selectedDate) || []

  el.innerHTML =
    '<div class="invHead">' +
    '<h2><span class="sl2">//</span> ' +
    esc(tx('Inventory')) +
    '</h2>' +
    '<div class="invNav">' +
    (!isThisMonth
      ? '<button type="button" class="invTodayBtn" id="invToday">' + esc(tx('Today')) + '</button>'
      : '') +
    '<button type="button" id="invPrev" aria-label="' +
    esc(tx('Previous month')) +
    '">‹</button>' +
    '<b>' +
    esc(monthLabel) +
    '</b>' +
    '<button type="button" id="invNext" aria-label="' +
    esc(tx('Next month')) +
    '">›</button>' +
    '</div>' +
    '</div>' +
    '<div class="invSummary">' +
    '<span>' +
    esc(tx('{n} active days', { n: monthActive })) +
    (monthMinutes > 0 ? ' · ' + esc(hmin(monthMinutes)) : '') +
    '</span>' +
    '<span class="invLegend" aria-hidden="true">' +
    esc(tx('less')) +
    ' <i class="lv0"></i><i class="lv1"></i><i class="lv2"></i><i class="lv3"></i><i class="lv4"></i> ' +
    esc(tx('more')) +
    '</span>' +
    '</div>' +
    '<div class="invGrid" role="grid" aria-label="' +
    esc(tx('Calendar & history')) +
    '">' +
    weekdays.map(w => '<span class="invWd">' + esc(w) + '</span>').join('') +
    cellsHtml +
    '</div>' +
    renderDayDetail(selectedDate, selDay, selEvs) +
    '<div class="invFoot">' +
    '<button type="button" id="invExpAll">' +
    esc(tx('Export everything')) +
    '</button>' +
    '<button type="button" id="invMyData">' +
    esc(tx('My data')) +
    '</button>' +
    '</div>'

  const todayBtn = el.querySelector<HTMLButtonElement>('#invToday')
  if (todayBtn)
    todayBtn.onclick = () => {
      calYear = +DATE.slice(0, 4)
      calMonth = +DATE.slice(5, 7)
      selectedDate = DATE
      renderInventory()
    }
  el.querySelector<HTMLButtonElement>('#invPrev')!.onclick = () => {
    const prev = shiftDate(`${calYear}-${String(calMonth).padStart(2, '0')}-01`, -1)
    calYear = +prev.slice(0, 4)
    calMonth = +prev.slice(5, 7)
    renderInventory()
  }
  el.querySelector<HTMLButtonElement>('#invNext')!.onclick = () => {
    const next = shiftDate(`${calYear}-${String(calMonth).padStart(2, '0')}-28`, 5)
    calYear = +next.slice(0, 4)
    calMonth = +next.slice(5, 7)
    renderInventory()
  }
  el.querySelectorAll<HTMLButtonElement>('.invCell').forEach(b => {
    b.onclick = () => {
      const d = b.dataset.d
      if (!d) return
      selectedDate = d
      calYear = +d.slice(0, 4)
      calMonth = +d.slice(5, 7)
      renderInventory()
    }
  })

  el.querySelector<HTMLButtonElement>('#invOpenEdit')!.onclick = () => navigateDay(selectedDate)
  el.querySelector<HTMLButtonElement>('#invExpJson')!.onclick = () => {
    const payload = selDay
      ? JSON.stringify(dayFile(selDay), null, 2)
      : JSON.stringify({ date: selectedDate, events: selEvs }, null, 2)
    void downloadText('doneby ' + selectedDate + '.doneby.json', payload)
  }
  el.querySelector<HTMLButtonElement>('#invExpCsv')!.onclick = () => {
    const days = selDay ? [selDay] : []
    void downloadText('doneby-' + selectedDate + '.csv', historyCsv(days, selEvs), 'text/csv;charset=utf-8')
  }
  const copyBtn = el.querySelector<HTMLButtonElement>('#invCopy')!
  copyBtn.onclick = async () => {
    const text = selDay
      ? md(selDay)
      : selectedDate + '\n' + selEvs.map(e => `${fmtHMS(e.at)} ${e.type} ${e.name || ''}`).join('\n')
    try {
      await navigator.clipboard.writeText(text)
      copyBtn.innerHTML = esc(tx('Copied')) + ' ' + PX_CHECK
    } catch {
      copyBtn.textContent = tx('Copy failed')
    }
  }
  el.querySelector<HTMLButtonElement>('#invExpAll')!.onclick = () => void exportAll()
  el.querySelector<HTMLButtonElement>('#invMyData')!.onclick = () => openData()
}
