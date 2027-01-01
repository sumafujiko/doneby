// The plan as a timeline, one of the three ways to see it in Play and Edit (planView in core/state.ts). The same rows as a day in
// History, with the real times so far and the planned ones to come. Ticking and opening a task are those of the tree.
import {
  D,
  bedOf,
  decides,
  editing,
  finish,
  gap,
  isPlay,
  isRep,
  isViewingPast,
  isViewingToday,
  pinIssues,
  project,
  title,
  wokeOf,
} from '../../core/plan'
import { rowsToScale, timelineEntries, type DaySlot, type Entry } from '../../core/daySlots'
import { effectiveBreakMinutes } from '../../core/breaks'
import { isFreeTime } from '../../core/freetime'
import { insideOf, topLevel } from '../../core/inside'
import { repsDoneOf } from '../../core/reps'
import { S, isTimeline } from '../../core/state'
import { bedTimeFor, wakeTimeFor } from '../../core/usual'
import { DAY_SCALE_MAX_PPM, dayPpm, dayWakeBedBounds } from '../../core/timeline'
import { shiftDate } from '../../core/history'
import { atDate, hm } from '../../core/time'
import type { Item } from '../../core/types'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { emptyHTML } from '../../fx/empty'
import { keepPlaces } from '../../fx/move'
import { lenText } from '../timing'
import { bindHold, tick } from '../list/list'
import { breakRow, tickBreak } from '../now/breakNow'
import { tx } from '../settings/lang'
import { openDur, openLeaf } from '../sheets/sheet'
import { openFree } from '../spine/freeTime'
import { issueText } from '../spine/fromNow'
import { addAtTime } from '../spine/gaps'
import { bindInside, insideHTML } from '../spine/insideRows'
import { placesOf } from '../spine/places'
import { keepSpot, planPane, planSeen, showAt } from '../spine/pane'
import { level, type Level } from '../spine/scaleState'
import { insideChips, timelineHTML } from './timeline'

let drawn = '',
  /** the scale it was drawn in */
  drawnAs: Level | '' = '',
  /** how high it is when it is to scale, else 0 */
  size = 0

/** A row one can read and touch, however short the task was; what is done during it needs a line of its own. */
const LINE = 44,
  KIDS = 30
/** Hours: a quarter of an hour can be read. 24h: lower, the whole day is long enough. */
const DAY_PPM = 1.15
/**
 * Hours (waking up to bedtime) and 24h (midnight to midnight): an hour is the same height everywhere. The scale is the one
 * picked for the tree, with its calculations (core/timeline.ts).
 */
function toScale(lv: Exclude<Level, 'fit'>, entries: Entry[], slots: DaySlot[], date: string) {
  const d = D(),
    t0 = atDate('00:00', date),
    t24 = atDate('00:00', shiftDate(date, 1)),
    b = dayWakeBedBounds({
      dayStartMs: t0,
      wokeAt: wokeOf(d),
      wakeTime: wakeTimeFor(date),
      bedMs: bedOf(d),
      bedtime: bedTimeFor(date),
    }),
    from = lv === 'day' ? t0 : Math.min(b.wakeMs, ...slots.map(s => s.t0)),
    to = lv === 'day' ? t24 : Math.max(b.bedMs, ...slots.map(s => s.t1)),
    seen = planSeen(),
    ppm =
      lv === 'day'
        ? Math.max(DAY_PPM, (seen.bottom - seen.top) / 1440)
        : dayPpm(
            slots.map(s => s.t0),
            DAY_SCALE_MAX_PPM,
            LINE,
          )
  return {
    from,
    to,
    ...rowsToScale(entries, {
      from,
      to,
      ppm,
      line: s =>
        LINE +
        (insideOf(s.it, d.items).some(k => k.status !== 'dropped') ? KIDS : 0) +
        (pinIssues()[s.it.id] ? 18 : 0),
      pad: lv === 'hour' ? 30 : 10,
    }),
  }
}
/** The hours at the side, each with its line. */
function hoursHTML(from: number, to: number, y: (t: number) => number): string {
  const HOUR = 3_600_000,
    d0 = new Date(from)
  d0.setMinutes(0, 0, 0)
  let h = ''
  for (let t = +d0 < from ? +d0 + HOUR : +d0; t <= to; t += HOUR)
    h +=
      '<li class="tlHour" role="presentation" aria-hidden="true" style="top:' +
      y(t).toFixed(1) +
      'px"><span>' +
      (t === to && !new Date(t).getHours() ? '24' : String(new Date(t).getHours()).padStart(2, '0')) +
      '</span></li>'
  return h
}

/** When everything is, in the order of the clock; what has no time comes last. */
function slotsNow(p: ReturnType<typeof project>): { slots: DaySlot[]; rest: Item[] } {
  const items = topLevel(D().items).filter(i => i.status !== 'dropped' && (!i.draft || !isPlay())),
    at = placesOf(D().items, p),
    slots = items
      .filter(i => at[i.id])
      .map(it => ({
        it,
        ...at[it.id],
        min: Math.max(1, Math.round((at[it.id].t1 - at[it.id].t0) / 60_000)),
        actual: it.status === 'done',
      }))
  return { slots: slots.sort((a, b) => a.t0 - b.t0), rest: items.filter(i => !at[i.id]) }
}

function html(): string {
  const d = D(),
    p = project(),
    past = isViewingPast(),
    today = isViewingToday() && !S.drafting,
    { slots, rest } = slotsNow(p)
  if (!slots.length && !rest.length)
    return '<li class="lsNone">' + emptyHTML('tree', tx('Nothing planned')) + '</li>'
  const fin = finish(p),
    last = decides(p)?.id ?? (fin.over ? slots.filter(s => s.it.status === 'done').at(-1)?.it.id : undefined),
    warn = pinIssues(p),
    date = d.date || '',
    usual = bedTimeFor(date),
    bed =
      bedOf(d) ??
      (usual && date
        ? dayWakeBedBounds({ dayStartMs: atDate('00:00', date), wokeAt: wokeOf(d), bedtime: usual }).bedMs
        : null),
    ticks = today && !editing(),
    gapMin = gap(),
    brk = today ? breakRow() : ''
  const box = (it: Item) => {
    const done = it.status === 'done',
      in_ = done ? PX_CHECK : isRep(it) ? '<i>' + repsDoneOf(it) + '/' + it.reps + '</i>' : ''
    return ticks && (done || !isFreeTime(it))
      ? '<button type="button" class="tlTick" data-tk="' +
          esc(it.id) +
          '" aria-pressed="' +
          done +
          '" aria-label="' +
          esc(tx(done ? 'Undo {name}' : 'Mark {name} done', { name: title(it) })) +
          '"><span>' +
          in_ +
          '</span></button>'
      : done
        ? '<span class="tlTick">' + PX_CHECK + '</span>'
        : ''
  }
  const entries = timelineEntries(slots, {
    wokeAt: d.wokeAt,
    bed,
    ...(last && !past ? { done: { after: last, t: fin.tasks } } : {}),
    ...(today ? { now: Date.now() } : {}),
    breakOf: it => effectiveBreakMinutes(it, gapMin),
  })
  const lv = level(),
    sc = lv !== 'fit' && date && slots.length ? toScale(lv, entries, slots, date) : null,
    at = sc && new Map(sc.rows.map(r => [r.e, r] as const))
  size = sc ? Math.ceil(sc.height + 12 + rest.length * 52) : 0
  return (
    (sc ? hoursHTML(sc.from, sc.to, sc.y) : '') +
    (sc && today && Date.now() >= sc.from && Date.now() <= sc.to
      ? '<li class="tlNow" style="top:' +
        sc.y(Date.now()).toFixed(1) +
        'px"><time>' +
        esc(hm(Date.now())) +
        '</time><b class="sr">' +
        esc(tx('now')) +
        '</b></li>'
      : '') +
    timelineHTML(sc ? entries.filter(e => e.k !== 'now') : entries, {
      ...(at ? { place: e => at.get(e) } : {}),
      short: today,
      words: s => (s.it.status === 'done' ? '' : lenText(s.it)),
      inside: it => (sc ? insideChips(it, d.items) : insideHTML(it)),
      under: it => (warn[it.id] ? '<em class="tlWarn">' + esc(issueText(warn[it.id])) + '</em>' : ''),
      box,
      name: (it, h) =>
        '<button type="button" class="tlName" data-open="' + esc(it.id) + '">' + h + '</button>',
      // a gap of a plan being made is a place to put something
      ...(!isPlay() && !past
        ? {
            gap: (e, h) =>
              e.soon || !today
                ? '<button type="button" data-at="' +
                  (e.t0 + 60_000) +
                  '" aria-label="' +
                  esc(tx('Add a task at {t}', { t: hm(e.t0) })) +
                  '">' +
                  h +
                  '</button>'
                : h,
          }
        : {}),
      ...(brk && !sc ? { now: () => '<li class="tlBreak">' + brk + '</li>' } : {}),
    }) +
    rest
      .map(
        (it, i) =>
          '<li class="tlItem fill" data-id="' +
          esc(it.id) +
          '"' +
          (sc ? ' style="top:' + (sc.height + 12 + i * 52).toFixed(1) + 'px;height:44px"' : '') +
          '><div class="tlTime"></div><div class="tlBody"><div class="tlTop">' +
          box(it) +
          '<button type="button" class="tlName" data-open="' +
          esc(it.id) +
          '">' +
          (it.ic ? esc(it.ic) + ' ' : '') +
          esc(title(it)) +
          '</button></div></div></li>',
      )
      .join('')
  )
}

const find = (id?: string) => D().items.find(i => i.id === id)

/** What a tap on a task does, the same as on its leaf. */
function open(it: Item) {
  if (it.status === 'todo' && isFreeTime(it) && !isViewingPast()) return openFree(it)
  if (isPlay() || isViewingPast() || it.status === 'done') return openLeaf(it)
  openDur(it)
}

const rowTops = (ol: HTMLElement) =>
  [...ol.querySelectorAll<HTMLElement>('li[data-id]')].map(e => ({
    id: e.dataset.id!,
    y: e.getBoundingClientRect().top,
  }))

/** Draws the timeline if it is the one on show. Called on every render and as the minutes pass. */
export function renderTimeline() {
  const ol = $('tline')
  ol.hidden = !isTimeline()
  if (ol.hidden) {
    if (drawn) ol.innerHTML = drawn = ''
    return
  }
  if (S.dragging) return
  const h = html()
  if (h !== drawn) {
    const first = !drawn,
      // beside Focus the plan goes along as the day goes on, for as long as nobody has scrolled it away from now
      along = !!planPane() && !first && nowSeen()
    const on = document.activeElement as HTMLElement | null,
      back = on && ol.contains(on) ? (['tk', 'open'] as const).find(k => on.dataset[k]) : undefined,
      id = back && on!.dataset[back],
      // another scale: every row goes to its new place, and what was looked at stays where it is
      moved = !!drawn && drawnAs !== level(),
      spot = moved && keepSpot(() => rowTops(ol)),
      settle = keepPlaces(ol, 'li[data-id]')
    drawn = h
    drawnAs = level()
    ol.classList.toggle('toScale', !!size)
    ol.style.height = size ? size + 'px' : ''
    ol.innerHTML = h
    if (spot) spot()
    settle()
    if (id)
      ol.querySelector<HTMLElement>('[data-' + back + '="' + CSS.escape(id) + '"]')?.focus({
        preventScroll: true,
      })
    bind(ol)
    if (planPane() && (first || (along && !moved && !nowSeen()))) toTimelineNow()
  }
  tickBreak()
}

function bind(ol: HTMLElement) {
  ol.setAttribute('aria-label', tx('Timeline'))
  bindInside(ol)
  ol.querySelectorAll<HTMLElement>('li[data-id]').forEach(li => {
    const it = find(li.dataset.id)
    if (!it) return
    li.onclick = e => {
      const at = e.target as Element
      if (at.closest('[data-tk]')) return tick(it, li)
      if (at.closest('button:not(.tlName), a, input')) return
      open(it)
    }
    if (!isPlay() && !isViewingPast() && it.status === 'todo' && !isFreeTime(it) && level() === 'fit')
      bindHold(li)
  })
  ol.querySelectorAll<HTMLElement>('[data-at]').forEach(b => (b.onclick = () => addAtTime(+b.dataset.at!)))
}

/** Where now is on the screen. */
function nowAt(): number | null {
  const ol = $('tline'),
    // the one going on, or to scale the line itself
    e =
      isViewingToday() &&
      ol.querySelector(ol.classList.contains('toScale') ? '.tlNow' : '.tlBreak, .tlNow, .tlItem.cur')
  return e ? e.getBoundingClientRect().top : null
}
const nowSeen = () => {
  const y = nowAt(),
    { top, bottom } = planSeen()
  return y !== null && y >= top && y < bottom - 40
}
/** Shows now in the upper part of the plan, when it isn't there anyway. */
export const toTimelineNow = () => showAt(nowAt())
