// Inventory screen (記録): the days as things kept. One square is one task, filled once it is done; a day with all of
// them is solid. It opens on this week, Monday to Sunday; month and year are beside it. A day opens as a clear
// read-only view, with the raw records & export behind one quiet link. On a wide screen the picked day stands beside.
import { dayHasAny, openClear } from '../clearDay/clearDay'
import { statesOn, type DayState } from '../../core/states'
import { stateText } from '../states/states'
import { historyCsv } from '../../core/csv'
import { aboutTasks, eventsNow, eventsReady, sessionsFrom, type DayEvent } from '../../core/events'
import { dayFile } from '../../core/exchange'
import {
  classifyCalendarDay,
  dayHeat,
  fmtDate,
  monthGrid,
  shiftDate,
  shiftMonth,
  weekDates,
} from '../../core/history'
import { localeTag } from '../../core/i18n'
import { countedOn, counters } from '../../core/modules'
import { fitTree, FREE_PX } from '../../core/fitTree'
import { isFreeTime } from '../../core/freetime'
import { insideOf, topLevel } from '../../core/inside'
import { isOptional } from '../../core/kind'
import { DATE, dur as itemDur, isRep, liveDay, title, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { realTime } from '../../core/stats'
import { listDays } from '../../core/store'
import { tagOf } from '../../core/tags'
import { tierOf } from '../../core/themes'
import { hm, hmin, pad, parseLocalDate } from '../../core/time'
import type { Day, Item } from '../../core/types'
import { esc, q, setHTML } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { slideIn } from '../../fx/slide'
import { openData } from '../data/data'
import { downloadText, exportAll } from '../io/io'
import { addInside } from '../levels'
import { curLang, shortDay, tx } from '../settings/lang'
import { md } from '../settings/settings'
import { setScreen } from '../screens/screens'
import { openChange, putChange } from '../edit/change'
import { endingOf, howFar, type Ending } from '../../core/notDone'
import { lengthChoices } from '../../core/effort'
import { tellLength } from '../../core/honest'
import { wasDone } from '../../core/planEdit'
import { totalMinutes } from '../../core/reps'
import { showUndoToast } from '../spine/rowfx'
import { navigateDay } from '../spine/scale'
import { emptyHTML, soonHTML } from '../../fx/empty'
import { companionSVG, effectiveCompanionId } from '../../core/companions'
import { trophies, type DayTrophy } from '../../core/trophies'
import { trophySVG } from '../../fx/trophyArt'
import { tierName } from '../trophies/trophies'
import { currentXP, isUnlockAll } from '../xp/xp'

/** Quietly paint the equipped companion once in History's header (never covers anything or shifts layout). */
export function paintInventoryCompanion() {
  const slot = el?.querySelector<HTMLElement>('#invComp')
  if (!slot) return
  const id = effectiveCompanionId(S.set.companion, currentXP().level, isUnlockAll())
  if (slot.dataset.comp === id) return
  slot.dataset.comp = id
  slot.innerHTML = companionSVG(id, 'idle')
}

let el: HTMLElement | null = null
type Mode = 'week' | 'month' | 'year'
const MODES: readonly [Mode, string, string, string][] = [
  ['week', 'Week', 'Previous week', 'Next week'],
  ['month', 'Month', 'Previous month', 'Next month'],
  ['year', 'Year', 'Previous year', 'Next year'],
]
let viewMode: Mode = 'week'
/** the day picked; the week, month or year on show is the one it is in */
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
    subView === 'raw' && rawReturn === 'day' ? shortDay(parseLocalDate(selectedDate)) : tx('History'),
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
    el.setAttribute('aria-label', tx('History'))
    q('main').prepend(el)
  }
  el.hidden = false
  if (S.frame) {
    if (!el.childElementCount) shell(el)
    return
  }
  renderInventory()
  if (!loadedEvents) {
    loadedEvents = true
    void eventsReady.then(() => {
      if (el && !el.hidden) renderInventory()
    })
  }
}

/** One day that is over, from anywhere. Back goes to the calendar with that day in it. */
export function openPastDay(date: string) {
  setScreen('inventory')
  viewMode = 'month'
  selectedDate = date
  subView = 'day'
  renderInventory()
}

export function hideInventory() {
  asking = ''
  if (el && !el.hidden) {
    el.hidden = true
    // it stays built for the next time, unless it was on something else than what opens then
    if (subView !== 'cal' || viewMode !== 'week' || selectedDate !== DATE) el.innerHTML = ''
  }
  subView = 'cal'
  // it always opens on this week
  viewMode = 'week'
  selectedDate = DATE
}

/** What counts itself that day: "☕ 2". */
const countedFacts = (day: Day | undefined): string[] =>
  day
    ? counters().flatMap(m => {
        const n = countedOn(day, m).n
        return n ? [(m.icon || m.name) + ' ' + n] : []
      })
    : []

function quickFacts(day: Day | undefined, evs: DayEvent[]): string[] {
  const items = (day?.items || []).filter(i => !i.draft)
  const doneItems = items.filter(i => i.status === 'done')
  const tally = dayHeat(day)
  const sessions = sessionsFrom(evs)
  const rt = day ? realTime(day) : { total: 0, byItem: new Map<string, number>() }
  const totalMin =
    evs.length > 0 ? Math.round(sessions.reduce((a, s) => a + (s.parent ? 0 : s.minutes), 0)) : rt.total
  const lastDoneAt = Math.max(0, ...doneItems.map(i => i.doneAt || 0))
  const facts: string[] = []
  if (tally.total) facts.push(tx('{n}/{m} done', { n: tally.done, m: tally.total }))
  if (totalMin > 0) facts.push(hmin(totalMin))
  if (lastDoneAt > 0 && tally.done === tally.total) facts.push(tx('done at {t}', { t: hm(lastDoneAt) }))
  return facts.concat(countedFacts(day)).slice(0, 5)
}

/** What a task of a day that is over came to (core/notDone.ts); undefined while its day goes on. */
const overEnding = (day: Day | undefined, it: Item, minutes = 0): Ending | undefined =>
  day && day.date < DATE ? endingOf(it, day, minutes) : undefined
/** "not done", "25 of 60 min", "1 of 3 sets"; what was free and left is only "optional". Nothing for what was done. */
function endingWords(day: Day | undefined, it: Item, minutes = 0): string {
  const e = overEnding(day, it, minutes)
  if (e === 'not') return tx('not done')
  if (e === 'left') return tx('optional')
  if (e !== 'part') return ''
  const f = howFar(it, minutes)
  return tx(
    f.of === 'sets'
      ? '{n} of {m} rounds'
      : f.of === 'steps'
        ? '{n} of {m} steps'
        : f.of === 'count'
          ? '{n} of {m}'
          : '{n} of {m} min',
    { n: f.n, m: f.m },
  )
}
/** The task that was just put right, while its "how long?" is still open. */
let asking = ''
/** Under a task that wasn't finished: it was done after all, only the clock was forgotten. */
function didHTML(day: Day | undefined, it: Item, minutes = 0): string {
  const e = overEnding(day, it, minutes)
  if (e === 'done' && asking === it.id)
    return (
      '<div class="invHow"><span>' +
      esc(tx('How long was it?')) +
      '</span>' +
      lengthChoices(isRep(it) ? totalMinutes(it, 0) : it.m)
        .map(n => '<button type="button" data-how="' + n + '">' + esc(hmin(n)) + '</button>')
        .join('') +
      '<button type="button" data-how="0">' +
      esc(tx('I don’t know')) +
      '</button></div>'
    )
  return e === 'not' || e === 'part'
    ? '<button type="button" class="invDid" data-did="' +
        esc(it.id) +
        '" aria-label="' +
        esc(tx('I did this') + ': ' + title(it)) +
        '">' +
        esc(tx('I did this')) +
        '</button>'
    : ''
}
function bindDid(date: string, day: Day | undefined) {
  if (!el || !day) return
  const change = (fn: (d: Day) => void) => {
    const d: Day = JSON.parse(JSON.stringify(day))
    fn(d)
    const back = putChange(date, d, { why: 'history', go: () => {} })
    renderInventory()
    return back
  }
  el.querySelectorAll<HTMLElement>('[data-did]').forEach(
    b =>
      (b.onclick = () => {
        const id = b.dataset.did!,
          it = day.items.find(i => i.id === id)!
        asking = id
        const back = change(d => wasDone(d, id, true))
        showUndoToast(
          tx('{name} is done', { name: title(it) }),
          () => {
            asking = ''
            back()
            renderInventory()
          },
          'didUndo',
        )
      }),
  )
  el.querySelectorAll<HTMLElement>('[data-how]').forEach(
    b =>
      (b.onclick = () => {
        const id = asking,
          n = Number(b.dataset.how)
        asking = ''
        change(d => {
          const it = d.items.find(i => i.id === id)
          if (it) tellLength(d.items, it, n)
        })
      }),
  )
}
/** What was taken out of the day on purpose: said, quietly, under the rest. */
function skippedHTML(items: Item[], date: string): string {
  const from = parseLocalDate(date).getTime(),
    gone = topLevel(items).filter(i => endingOf(i, {}) === 'skipped' && (i.droppedAt || 0) >= from)
  return gone.length
    ? '<p class="invSkipped"><b>' +
        esc(tx('Skipped')) +
        '</b> ' +
        gone.map(i => esc((i.ic ? i.ic + ' ' : '') + title(i))).join(' · ') +
        '</p>'
    : ''
}

/** Small visual tree preview for the tapped day: solid leaves for done, an outline for the rest. */
function miniTreeHTML(day: Day | undefined): string {
  const items = (day?.items || []).filter(i => !i.draft)
  if (!items.length) {
    return emptyHTML('day', tx('Nothing recorded'))
  }
  // on a PC the card stands beside the calendar and has the height of the window
  const room = innerWidth < 900 ? 6 : Math.max(6, Math.floor((innerHeight - 420) / 32)),
    shown = items.length <= room + 1 ? items : items.slice(0, room)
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
  const facts = statesOn(date).map(stateText).concat(quickFacts(day, evs))
  return (
    '<button type="button" class="invPreview" id="invPreview" aria-label="' +
    esc(tx('Open day view for {day}', { day: shortDay(dt) })) +
    '">' +
    '<div class="invPrevHead">' +
    '<div><b>' +
    esc(shortDay(dt)) +
    '</b></div>' +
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

interface DaySlot {
  it: Item
  t0: number
  t1: number
  min: number
  actual: boolean
}

/** Build chronological timed slots for one day (real sessions first, then startAt/doneAt/pinned, then flow). */
function dayTimelineSlots(
  day: Day | undefined,
  items: Item[],
  sessByItem: Map<string, { minutes: number; start: number; end: number }>,
  rtByItem: Map<string, number>,
): { slots: DaySlot[]; untimed: Item[] } {
  const slots: DaySlot[] = []
  const untimed: Item[] = []
  const top = topLevel(items).filter(i => i.status !== 'dropped')
  const gapMs = (day?.gap ?? 5) * 60_000
  let cursor = day?.startedAt || day?.planStart || day?.wokeAt || 0

  for (const it of top) {
    const s = sessByItem.get(it.id)
    // done without its clock: what was said, else what was planned
    const plannedMin = Math.max(
      1,
      it.status === 'done' ? it.reported || totalMinutes(it, it.rest ?? 5) : itemDur(it),
    )
    const rtMin = rtByItem.get(it.id)
    if (s && s.end > s.start) {
      const m = Math.max(1, Math.round(s.minutes || (s.end - s.start) / 60_000))
      slots.push({ it, t0: s.start, t1: s.end, min: m, actual: true })
      cursor = Math.max(cursor, s.end + gapMs)
      continue
    }
    if (it.startAt && it.doneAt && it.doneAt > it.startAt) {
      const m = Math.max(1, Math.round((it.doneAt - it.startAt) / 60_000))
      slots.push({ it, t0: it.startAt, t1: it.doneAt, min: m, actual: true })
      cursor = Math.max(cursor, it.doneAt + gapMs)
      continue
    }
    if (it.doneAt && !it.early) {
      const m = Math.max(1, rtMin && rtMin > 0 ? Math.round(rtMin) : plannedMin)
      const t0 = it.doneAt - m * 60_000
      slots.push({ it, t0, t1: it.doneAt, min: m, actual: true })
      cursor = Math.max(cursor, it.doneAt + gapMs)
      continue
    }
    if (typeof it.at === 'number' && isFinite(it.at)) {
      const t1 = it.at + plannedMin * 60_000
      slots.push({ it, t0: it.at, t1, min: plannedMin, actual: false })
      cursor = Math.max(cursor, t1 + gapMs)
      continue
    }
    if (it.startAt) {
      const t1 = it.startAt + plannedMin * 60_000
      slots.push({ it, t0: it.startAt, t1, min: plannedMin, actual: false })
      cursor = Math.max(cursor, t1 + gapMs)
      continue
    }
    if (cursor > 0 && !it.doneAbout) {
      const t0 = cursor
      const t1 = t0 + plannedMin * 60_000
      slots.push({ it, t0, t1, min: plannedMin, actual: false })
      cursor = t1 + gapMs
      continue
    }
    untimed.push(it)
  }
  slots.sort((a, b) => a.t0 - b.t0)
  return { slots, untimed }
}

/** Render the left-column to-scale timeline list with gaps filled in. */
function renderScaleListHTML(
  day: Day | undefined,
  allItems: Item[],
  slots: DaySlot[],
  untimed: Item[],
  minutes: Map<string, number>,
): string {
  if (!slots.length && !untimed.length) return skippedHTML(allItems, day?.date || DATE)
  // 1.35 px/min keeps 15m readable (~44px floor) and 1h clearly taller (~81px) without endless scroll
  const PPM = 1.35
  const taskH = (min: number) => Math.round(Math.max(44, Math.min(180, min * PPM)))
  const gapH = (min: number) => Math.round(Math.max(28, Math.min(92, 16 + min * 0.65)))
  const gapBlock = (t0: number, t1: number) => {
    const mins = Math.round((t1 - t0) / 60_000)
    if (mins < 5) return ''
    return (
      '<li class="invGap" style="min-height:' +
      gapH(mins) +
      'px"><span class="invGapT">' +
      esc(hm(t0)) +
      '–' +
      esc(hm(t1)) +
      '</span><span class="invGapL">' +
      esc(tx('gap · {t}', { t: hmin(mins) })) +
      '</span></li>'
    )
  }

  let rows = ''
  if (day?.wokeAt && slots.length) {
    rows +=
      '<li class="invCapRow"><span class="invCapDot"></span><b>' +
      esc(tx('wake up')) +
      '</b><time>' +
      esc(hm(day.wokeAt)) +
      '</time></li>'
    if (slots[0].t0 - day.wokeAt >= 5 * 60_000) rows += gapBlock(day.wokeAt, slots[0].t0)
  }

  slots.forEach((sl, idx) => {
    if (idx > 0 && sl.t0 - slots[idx - 1].t1 >= 5 * 60_000) {
      rows += gapBlock(slots[idx - 1].t1, sl.t0)
    }
    const it = sl.it
    const done = it.status === 'done'
    const fill = it.kind === 'fill' || isFreeTime(it)
    const tier = tierOf(it)
    const real = minutes.get(it.id) || 0
    const end = endingWords(day, it, real)
    const tag = tagOf(S.set.tags, it)?.t
    const kids = insideOf(it, allItems).filter(k => k.status !== 'dropped' && !k.draft)
    const kidsHtml = kids.length
      ? '<div class="invKids">' +
        kids
          .map(
            k =>
              '<span class="invKid' +
              (k.status === 'done' ? ' dn' : '') +
              '">' +
              (k.ic ? esc(k.ic) + ' ' : '') +
              esc(title(k)) +
              '</span>',
          )
          .join('') +
        '</div>'
      : ''
    rows +=
      '<li class="invSlItem' +
      (done ? ' dn' : ' open') +
      (fill ? ' fill' : '') +
      '" data-tier="' +
      tier +
      '" style="min-height:' +
      taskH(sl.min) +
      'px">' +
      '<div class="invSlTime"><b>' +
      esc(hm(sl.t0)) +
      '</b><small>' +
      esc(hm(sl.t1)) +
      '</small></div>' +
      '<div class="invSlBody">' +
      '<div class="invSlTop"><span class="invTkM">' +
      (done ? PX_CHECK : '') +
      '</span><b class="invSlName">' +
      (it.ic ? esc(it.ic) + ' ' : '') +
      esc(title(it)) +
      '</b><span class="invSlDur">' +
      esc(end || (done && it.reported ? hmin(it.reported) : hmin(sl.min))) +
      '</span></div>' +
      (tag ? '<div class="invSlTag">' + esc(tag) + '</div>' : '') +
      kidsHtml +
      didHTML(day, it, real) +
      '</div></li>'
  })

  if (day?.bed && slots.length) {
    const lastEnd = slots[slots.length - 1].t1
    if (day.bed - lastEnd >= 5 * 60_000) rows += gapBlock(lastEnd, day.bed)
    rows +=
      '<li class="invCapRow bed"><span class="invCapDot"></span><b>☾ ' +
      esc(tx('bedtime')) +
      '</b><time>' +
      esc(hm(day.bed)) +
      '</time></li>'
  }

  const untimedHtml = untimed.length
    ? '<div class="invSubLab">' +
      esc(tx('Untimed')) +
      ' (' +
      untimed.length +
      ')</div><ul class="invTasks other">' +
      untimed
        .map(it => {
          const done = it.status === 'done'
          const when = it.doneAbout ? tx(it.doneAbout) : ''
          const plannedMin = it.m * (isRep(it) ? it.reps || 1 : 1)
          return (
            '<li class="invTask' +
            (done ? ' dn' : ' drop') +
            '"><span class="invTkM">' +
            (done ? PX_CHECK : '') +
            '</span><span class="invTkN"><b>' +
            (it.ic ? esc(it.ic) + ' ' : '') +
            esc(title(it)) +
            '</b></span><span class="invTkT"><b>' +
            esc(endingWords(day, it) || hmin(plannedMin)) +
            '</b>' +
            (when ? '<small>' + esc(when) + '</small>' : '') +
            '</span>' +
            didHTML(day, it) +
            '</li>'
          )
        })
        .join('') +
      '</ul>'
    : ''

  return (
    '<div class="invColHead"><span>' +
    esc(tx('Timeline')) +
    '</span></div>' +
    (rows
      ? '<ol class="invScaleList" aria-label="' + esc(tx('Timeline')) + '">' + rows + '</ol>'
      : '<p class="invQuietNote">' + esc(tx('No timed tasks')) + '</p>') +
    untimedHtml +
    skippedHTML(allItems, day?.date || DATE)
  )
}

/** Render the right-column read-only Activity view tree using core/fitTree.ts bounds. */
function renderActivityTreeHTML(
  day: Day | undefined,
  allItems: Item[],
  slots: DaySlot[],
  untimed: Item[],
): string {
  const ordered: { it: Item; min: number; t0?: number; t1?: number }[] = [
    ...slots.map(s => ({ it: s.it, min: s.min, t0: s.t0, t1: s.t1 })),
    ...untimed.map(it => ({ it, min: Math.max(1, itemDur(it)) })),
  ]
  if (!ordered.length) return ''

  const heights = fitTree(
    ordered.map(({ it, min }) => ({
      min,
      done: it.status === 'done',
      fill: it.kind === 'fill' && !isFreeTime(it),
      free: isFreeTime(it),
    })),
    560,
  )

  // Find index of last must-do for the floating done/ sign
  let lastMustIdx = -1
  ordered.forEach(({ it }, idx) => {
    if (!isOptional(it, day?.blocks) && !isFreeTime(it)) lastMustIdx = idx
  })
  const doneTimeMs =
    lastMustIdx >= 0
      ? ordered[lastMustIdx].t1 || ordered[lastMustIdx].it.doneAt || 0
      : Math.max(0, ...ordered.map(o => o.t1 || o.it.doneAt || 0))

  const doneSign = (ms: number) =>
    '<div class="invDoneFloat"><b class="doneMk">done<span class="sl">/</span></b>' +
    (ms > 0 ? '<small>' + esc(hm(ms)) + '</small>' : '') +
    '</div>'

  let body = ''
  if (day?.wokeAt) {
    body +=
      '<div class="invTreeCap"><i></i><b>' +
      esc(tx('wake up')) +
      '</b><small>' +
      esc(hm(day.wokeAt)) +
      '</small></div>'
  }

  ordered.forEach(({ it, min, t0, t1 }, idx) => {
    const h = heights[idx]
    if (isFreeTime(it)) {
      const fh = Math.max(FREE_PX[0], Math.min(FREE_PX[1], h))
      body +=
        '<div class="invAtFree" style="min-height:' +
        fh +
        'px"><span>' +
        esc(title(it)) +
        (t0 && t1 ? ' · ' + esc(hm(t0)) + '–' + esc(hm(t1)) : ' · ' + esc(hmin(min))) +
        '</span></div>'
    } else {
      const done = it.status === 'done'
      const fill = it.kind === 'fill'
      const side = it.side === 'L' || it.side === 'R' ? it.side : idx % 2 === 0 ? 'L' : 'R'
      const tier = tierOf(it)
      const kids = insideOf(it, allItems).filter(k => k.status !== 'dropped' && !k.draft)
      const shownKids = kids.slice(0, 2)
      const moreKids = kids.length - shownKids.length
      const kidsHtml = kids.length
        ? '<div class="invAtKids">' +
          shownKids
            .map(k => '<span class="invAtKid">' + (k.ic ? esc(k.ic) + ' ' : '') + esc(title(k)) + '</span>')
            .join('') +
          (moreKids > 0 ? '<span class="invAtKid more">+' + moreKids + '</span>' : '') +
          '</div>'
        : ''
      const timeLabel = t0 ? hm(t0) : it.doneAt ? hm(it.doneAt) : it.doneAbout ? tx(it.doneAbout) : ''
      body +=
        '<div class="invAtRow ' +
        side +
        (done ? ' dn' : '') +
        (fill ? ' fill' : '') +
        '" data-tier="' +
        tier +
        '">' +
        '<div class="invAtLeaf" style="min-height:' +
        h +
        'px">' +
        '<div class="invAtMain">' +
        '<span class="invAtName">' +
        (it.ic ? '<i class="invAtIc">' + esc(it.ic) + '</i>' : '') +
        '<b>' +
        esc(title(it)) +
        '</b></span>' +
        '<span class="invAtTime">' +
        (timeLabel ? '<b>' + esc(timeLabel) + '</b>' : '') +
        '<small>' +
        esc(hmin(min)) +
        '</small></span>' +
        (done ? '<span class="invAtChk" aria-hidden="true">' + PX_CHECK + '</span>' : '') +
        '</div>' +
        kidsHtml +
        '</div>' +
        '<span class="invAtBr" aria-hidden="true"></span>' +
        '<span class="invAtNode" aria-hidden="true"></span>' +
        '</div>'
    }
    if (idx === lastMustIdx) body += doneSign(doneTimeMs)
  })

  if (lastMustIdx < 0 && ordered.length) body += doneSign(doneTimeMs)

  if (day?.bed) {
    body +=
      '<div class="invTreeCap bed"><i></i><b>☾ ' +
      esc(tx('bedtime')) +
      '</b><small>' +
      esc(hm(day.bed)) +
      '</small></div>'
  }

  return (
    '<div class="invColHead"><span>' +
    esc(tx('Activity')) +
    '</span></div>' +
    '<div class="invActTree" aria-label="' +
    esc(tx('Activity')) +
    '"><i class="invAtTrunk" aria-hidden="true"></i>' +
    body +
    '</div>'
  )
}

/** Render the clear inline read-only view of one day inside #inventory (slides in from right). */
function renderDayReadOnly(date: string, day: Day | undefined, evs: DayEvent[], trophy?: DayTrophy) {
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
  const items = (day?.items || []).filter(i => !i.draft)
  const facts = statesOn(date).map(stateText).concat(quickFacts(day, evs))
  const noteText = day?.wrap?.tidy || day?.wrap?.raw || day?.wrap?.note || ''
  const counted = countedFacts(day)
  const { slots, untimed } = dayTimelineSlots(day, items, sessByItem, rt.byItem)
  const hasAny = slots.length > 0 || untimed.length > 0 || items.length > 0

  el.innerHTML =
    '<div class="invRoSheet invSubPane">' +
    '<div class="invRoHead invRoInline"><button type="button" class="invBackBtn" id="invRoClose">‹ ' +
    esc(tx('Back')) +
    '</button><div><h4>' +
    esc(shortDay(dt)) +
    '</h4><small>' +
    esc(date) +
    (day?.wokeAt ? ' · ' + esc(tx('woke {t}', { t: hm(day.wokeAt) })) : '') +
    esc(counted.map(c => ' · ' + c).join('')) +
    esc(trophy ? ' · ' + trophyWords(trophy) : '') +
    '</small></div>' +
    trophyMark(trophy) +
    '</div>' +
    (facts.length
      ? '<div class="invFacts">' + facts.map(f => '<span>' + esc(f) + '</span>').join('') + '</div>'
      : '') +
    (hasAny
      ? '<div class="invDaySplit">' +
        '<div class="invDayList">' +
        renderScaleListHTML(
          day,
          items,
          slots,
          untimed,
          new Map([...sessByItem].map(([id, s]) => [id, s.minutes])),
        ) +
        (noteText ? '<p class="invNote">' + esc(noteText) + '</p>' : '') +
        '</div>' +
        '<div class="invDayTree">' +
        renderActivityTreeHTML(day, items, slots, untimed) +
        '</div>' +
        '</div>'
      : emptyHTML('day', tx('Nothing recorded')) +
        (noteText ? '<p class="invNote">' + esc(noteText) + '</p>' : '')) +
    '<div class="invRoFoot">' +
    '<button type="button" class="invEditBtn" id="invRoEdit">' +
    esc(tx(date < DATE ? 'Change this day' : 'Open in Edit')) +
    '</button>' +
    '<button type="button" class="invQuietLink" id="invRoRaw">' +
    esc(tx('Raw records & export')) +
    '</button>' +
    (dayHasAny(date)
      ? '<button type="button" class="invQuietLink" id="invRoClear">' + esc(tx('Clear day')) + '</button>'
      : '') +
    '</div></div>'

  bindDid(date, day)
  const clear = el.querySelector<HTMLElement>('#invRoClear')
  if (clear) clear.onclick = () => openClear(date, () => S.screen === 'inventory' && renderInventory())
  q('#invRoClose', el).onclick = up
  q('#invRoEdit', el).onclick = () => {
    if (date < DATE) return openChange({ target: date })
    subView = 'cal'
    if (date !== viewDate()) navigateDay(date)
    if (S.screen !== 'edit') setScreen('edit')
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
    : emptyHTML('day', tx('Nothing recorded'))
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

/** The day's trophies: the mark at its top right. */
const trophyMark = (t: DayTrophy | undefined, best = false) =>
  t
    ? '<span class="trMark" aria-hidden="true">' +
      (best ? t.tiers.slice(-1) : t.tiers).map(trophySVG).join('') +
      '</span>'
    : ''
const trophyWords = (t?: DayTrophy) =>
  t ? tx('Trophy: {what}', { what: t.tiers.map(tierName).join(' + ') }) : ''

interface DayBox {
  date: string
  done: number
  total: number
  minutes: number
  level: number
  future: boolean
  trophy?: DayTrophy
  states?: DayState[]
}
/** What the day was like, as its icons. */
const stateMark = (b: DayBox) =>
  b.states?.length
    ? '<span class="invSt" aria-hidden="true">' + b.states.map(s => esc(s.icon || '◌')).join('') + '</span>'
    : ''
type Box = (date: string) => DayBox

/** One square per task: the done ones filled. */
function squares(b: DayBox, max: number) {
  const n = Math.min(max, b.total),
    done = b.total > max ? Math.round((b.done / b.total) * max) : b.done
  return (
    '<span class="invSq" aria-hidden="true">' +
    Array.from({ length: n }, (_, i) => '<i' + (i < done ? ' class="on"' : '') + '></i>').join('') +
    '</span>'
  )
}
const boxClass = (b: DayBox) =>
  (b.total > 0 && b.done >= b.total ? ' full' : '') +
  (b.date === DATE ? ' today' : '') +
  (b.date === selectedDate ? ' sel' : '') +
  (b.future ? ' future' : '') +
  (b.total ? '' : ' none')
const boxLabel = (b: DayBox) =>
  esc(
    [
      shortDay(parseLocalDate(b.date)),
      b.future ? tx('Open in Edit') : '',
      b.total ? tx('{n}/{m} done', { n: b.done, m: b.total }) : '',
      b.minutes ? hmin(b.minutes) : '',
      trophyWords(b.trophy),
      ...(b.states || []).map(stateText),
    ]
      .filter(Boolean)
      .join(' · '),
  )
const weekday = (date: string, locale: string) =>
  parseLocalDate(date).toLocaleDateString(locale, { weekday: 'short' })

function weekHTML(dates: string[], box: Box, locale: string) {
  return (
    '<div class="invWeek">' +
    dates
      .map(date => {
        const b = box(date)
        return (
          '<button type="button" class="invDay' +
          boxClass(b) +
          '" data-d="' +
          date +
          '" aria-label="' +
          boxLabel(b) +
          '"><span class="invDate"><small>' +
          esc(weekday(date, locale)) +
          '</small><b>' +
          +date.slice(8) +
          '</b>' +
          stateMark(b) +
          '</span>' +
          squares(b, 12) +
          '<span class="invNum">' +
          (b.total ? '<b>' + b.done + '<i>/' + b.total + '</i></b>' : '<b>–</b>') +
          '<small>' +
          (b.minutes ? esc(hmin(b.minutes)) : '') +
          '</small></span>' +
          trophyMark(b.trophy) +
          '</button>'
        )
      })
      .join('') +
    '</div>'
  )
}

function monthHTML(year: number, month: number, box: Box, locale: string) {
  return (
    '<div class="invGrid">' +
    weekDates(DATE)
      .map(d => '<span class="invWd" aria-hidden="true">' + esc(weekday(d, locale)) + '</span>')
      .join('') +
    monthGrid(year, month)
      .map(cell => {
        const b = box(cell.date)
        return (
          '<button type="button" class="invCell' +
          (cell.inMonth ? '' : ' out') +
          boxClass(b) +
          '" data-d="' +
          cell.date +
          '" aria-label="' +
          boxLabel(b) +
          '"><b>' +
          cell.day +
          '</b>' +
          stateMark(b) +
          squares(b, 8) +
          (cell.inMonth ? trophyMark(b.trophy, true) : '') +
          '</button>'
        )
      })
      .join('') +
    '</div>'
  )
}

function yearHTML(year: number, box: Box, locale: string) {
  return (
    '<div class="invYear">' +
    Array.from({ length: 12 }, (_, i) => {
      const pads = (new Date(year, i, 1).getDay() + 6) % 7,
        days = new Date(year, i + 1, 0).getDate()
      return (
        '<div class="invYCard"><button type="button" class="invYHead" data-ym="' +
        fmtDate(year, i + 1, 1) +
        '">' +
        esc(new Date(year, i, 1).toLocaleDateString(locale, { month: 'short' })) +
        '</button><div class="invYGrid">' +
        '<i></i>'.repeat(pads) +
        Array.from({ length: days }, (_, d) => {
          const b = box(fmtDate(year, i + 1, d + 1))
          return (
            '<button type="button" class="invYCell lv' +
            b.level +
            boxClass(b) +
            '" data-d="' +
            b.date +
            '" aria-label="' +
            boxLabel(b) +
            '"></button>'
          )
        }).join('') +
        '</div></div>'
      )
    }).join('') +
    '</div><p class="invLeg">' +
    esc(tx('less done')) +
    [0, 1, 2, 3, 4].map(n => '<i class="invYCell lv' + n + '"></i>').join('') +
    esc(tx('more done')) +
    '<i class="invYCell today"></i>' +
    esc(tx('Today')) +
    '</p>'
  )
}

/** The days on show, and what the place between the arrows says. */
function period(locale: string): { dates: string[]; label: string } {
  const y = +selectedDate.slice(0, 4),
    m = +selectedDate.slice(5, 7)
  if (viewMode === 'week') {
    const dates = weekDates(selectedDate),
      d = (date: string) =>
        parseLocalDate(date).toLocaleDateString(locale, { month: 'short', day: 'numeric' })
    return { dates, label: d(dates[0]) + ' – ' + d(dates[6]) }
  }
  const from = viewMode === 'year' ? 1 : m,
    to = viewMode === 'year' ? 12 : m,
    dates: string[] = []
  for (let k = from; k <= to; k++)
    for (let d = 1; d <= new Date(y, k, 0).getDate(); d++) dates.push(fmtDate(y, k, d))
  return {
    dates,
    label:
      viewMode === 'year'
        ? String(y)
        : new Date(y, m - 1, 1).toLocaleDateString(locale, { year: 'numeric', month: 'short' }),
  }
}

/** The controls are built once and only change their words, so nothing about them can move. */
function shell(root: HTMLElement) {
  if (root.querySelector('.invBody')) return
  root.innerHTML =
    '<div class="invHead"><h2><span class="sl2">//</span> ' +
    esc(tx('History')) +
    '<span class="invComp" id="invComp" aria-hidden="true"></span></h2><div class="invModeSw" role="group" aria-label="' +
    esc(tx('Calendar range')) +
    '">' +
    MODES.map(
      ([id, name]) => '<button type="button" data-im="' + id + '">' + esc(tx(name)) + '</button>',
    ).join('') +
    '</div><div class="invNav"><button type="button" id="invPrev">‹</button><b id="invLabel" aria-live="polite"></b>' +
    '<button type="button" id="invNext">›</button></div><button type="button" class="invTodayBtn" id="invToday">' +
    esc(tx('Today')) +
    '</button></div><div class="invBody"></div>'
  const go = (to: string, dir: -1 | 1) => {
    // History stops at today; future dates belong to Edit.
    selectedDate = to > DATE ? DATE : to
    if (period('en').dates.includes(DATE)) selectedDate = DATE
    slideTarget = 'cal'
    slideDir = dir
    renderInventory()
  }
  const step = (n: -1 | 1) =>
    go(
      viewMode === 'week'
        ? shiftDate(selectedDate, 7 * n)
        : shiftMonth(selectedDate, viewMode === 'year' ? 12 * n : n),
      n,
    )
  q('#invPrev', root).onclick = () => step(-1)
  q('#invNext', root).onclick = () => step(1)
  q('#invToday', root).onclick = () => go(DATE, DATE > selectedDate ? 1 : -1)
  root.querySelectorAll<HTMLButtonElement>('[data-im]').forEach(b => {
    b.onclick = () => {
      const ix = (m: string) => MODES.findIndex(x => x[0] === m),
        to = b.dataset.im as Mode
      if (to === viewMode) return
      slideTarget = 'cal'
      slideDir = ix(to) > ix(viewMode) ? 1 : -1
      viewMode = to
      renderInventory()
    }
  })
}

export function renderInventory() {
  if (!el || el.hidden) return
  const map = allSavedDays(),
    evsByDate = new Map<string, DayEvent[]>()
  for (const e of eventsNow().filter(aboutTasks)) {
    const list = evsByDate.get(e.date)
    if (list) list.push(e)
    else evsByDate.set(e.date, [e])
  }
  if (selectedDate > DATE) selectedDate = DATE
  const selDay = map.get(selectedDate),
    selEvs = evsByDate.get(selectedDate) || [],
    tgt = slideTarget,
    dir = slideDir
  slideTarget = null
  slideDir = 0
  el.classList.toggle('sub', subView !== 'cal')
  el.classList.toggle('invDayView', subView === 'day')
  if (subView !== 'cal') {
    if (subView === 'day')
      renderDayReadOnly(selectedDate, selDay, selEvs, trophies(map.values(), DATE).get(selectedDate))
    else renderRawAndExport(selectedDate, selDay, selEvs)
    slideIn(el.querySelector<HTMLElement>('.invSubPane'), dir)
    return
  }

  const lang = curLang(),
    locale = localeTag(lang)
  if (el.dataset.lang !== lang) el.innerHTML = ''
  el.dataset.lang = lang
  shell(el)
  const won = trophies(map.values(), DATE)
  const box: Box = date => {
    const day = map.get(date),
      c = classifyCalendarDay(
        date,
        DATE,
        day,
        date <= DATE ? recordedMinutesForDay(date, day, evsByDate) : undefined,
      )
    return {
      date,
      done: c.heat.done,
      total: c.planned,
      minutes: c.heat.minutes,
      level: c.heat.level,
      future: c.isFuture,
      states: statesOn(date),
      trophy: won.get(date),
    }
  }
  // nothing at all yet: what will be here, instead of a week of empty boxes
  const none = !evsByDate.size && ![...map.values()].some(d => d.items.some(i => !i.draft))
  el.classList.toggle('invNone', none)
  if (none) {
    setHTML(
      q('.invBody', el),
      soonHTML('day', tx('Every day you plan stays here, with what you got done.'), tx('Plan today')),
    )
    return
  }
  const { dates, label } = period(locale),
    boxes = dates.map(box),
    sum = (f: (b: DayBox) => number) => boxes.reduce((a, b) => a + f(b), 0),
    // what is still to come isn't missing
    done = sum(b => b.done),
    total = sum(b => (b.future ? 0 : b.total)),
    minutes = sum(b => b.minutes),
    [, , prev, next] = MODES.find(m => m[0] === viewMode)!
  el.dataset.mode = viewMode
  paintInventoryCompanion()
  q('#invLabel', el).textContent = label
  q('#invPrev', el).setAttribute('aria-label', tx(prev))
  const nextBtn = q<HTMLButtonElement>('#invNext', el)
  nextBtn.setAttribute('aria-label', tx(next))
  nextBtn.disabled = dates[dates.length - 1] >= DATE
  q<HTMLButtonElement>('#invToday', el).disabled = dates.includes(DATE) && selectedDate === DATE
  el.querySelectorAll<HTMLElement>('[data-im]').forEach(b =>
    b.setAttribute('aria-pressed', String(b.dataset.im === viewMode)),
  )
  const body = q('.invBody', el)
  setHTML(
    body,
    '<div class="invMain"><div class="invSum">' +
      (done || total || minutes
        ? '<b>' +
          done +
          '<i>/' +
          total +
          '</i></b><span>' +
          esc(tx('Done')) +
          '</span><b>' +
          esc(hmin(minutes)) +
          '</b>'
        : emptyHTML('day', tx('Nothing recorded'), true)) +
      '</div>' +
      (viewMode === 'week'
        ? weekHTML(dates, box, locale)
        : viewMode === 'month'
          ? monthHTML(+selectedDate.slice(0, 4), +selectedDate.slice(5, 7), box, locale)
          : yearHTML(+selectedDate.slice(0, 4), box, locale)) +
      '</div><div class="invSide">' +
      dayPreviewHTML(selectedDate, selDay, selEvs) +
      '<button type="button" class="invQuietLink" id="invRawLink">' +
      esc(tx('Raw records & export')) +
      '</button></div>',
  )

  const open = (to: 'day' | 'raw') => {
    if (to === 'raw') rawReturn = 'cal'
    subView = to
    slideTarget = 'all'
    slideDir = 1
    renderInventory()
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
  body.querySelectorAll<HTMLElement>('.invYCard').forEach(card => {
    card.onclick = e => {
      if ((e.target as HTMLElement).closest('[data-d]')) return
      const to = q('[data-ym]', card).dataset.ym!
      selectedDate = to.slice(0, 7) === DATE.slice(0, 7) ? DATE : to
      viewMode = 'month'
      slideTarget = 'cal'
      slideDir = -1
      renderInventory()
    }
  })
  body.querySelectorAll<HTMLButtonElement>('[data-d]').forEach(b => {
    b.onclick = () => {
      const d = b.dataset.d!,
        same = d === selectedDate
      if (d > DATE) {
        subView = 'cal'
        if (d !== viewDate()) navigateDay(d)
        if (S.screen !== 'edit') setScreen('edit')
        return
      }
      // on a phone the week has no room for a preview: a day opens straight away
      if (viewMode === 'week' && !q('.invSide .invPreview', body).checkVisibility()) {
        selectedDate = d
        return open('day')
      }
      if (same) return open('day')
      slideTarget = 'preview'
      slideDir = d > selectedDate ? 1 : -1
      selectedDate = d
      renderInventory()
      el!.querySelector<HTMLElement>('[data-d="' + d + '"]')?.focus({ preventScroll: true })
    }
  })
  q('#invPreview', body).onclick = () => open('day')
  q('#invRawLink', body).onclick = () => open('raw')
  if (tgt === 'all') slideIn(el, dir)
  else if (tgt === 'cal') slideIn(body.querySelector<HTMLElement>('.invWeek, .invGrid, .invYear'), dir)
  else if (tgt === 'preview') slideIn(q('#invPreview', body), dir, 22, 130)
}
