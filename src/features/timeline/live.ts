// The plan as a timeline, one of the three ways to see it in Play and Edit (planView in core/state.ts). The same rows as a day in
// History, with the real times so far and the planned ones to come. Ticking and opening a task are those of the tree.
import {
  viewDate,
  D,
  bedOf,
  decides,
  editing,
  finish,
  finishedWith,
  gap,
  isPlay,
  isRep,
  isViewingPast,
  isViewingToday,
  pinIssues,
  project,
  title,
  wokeOf,
  rough,
} from '../../core/plan'
import { rowsToScale, timelineEntries, type DaySlot, type Entry } from '../../core/daySlots'
import { effectiveBreakMinutes } from '../../core/breaks'
import { isFreeTime } from '../../core/freetime'
import { insideOf, leadOf, topLevel } from '../../core/inside'
import { repsDoneOf, roundsShown } from '../../core/reps'
import { S, isTimeline } from '../../core/state'
import { bedTimeFor, wakeTimeFor } from '../../core/usual'
import { DAY_SCALE_MAX_PPM, dayPpm, dayWakeBedBounds } from '../../core/timeline'
import { shiftDate } from '../../core/history'
import { atDate, hm, hmin } from '../../core/time'
import type { Item } from '../../core/types'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { emptyHTML } from '../../fx/empty'
import { SETTLE, SPEED, keepPlaces } from '../../fx/move'
import { lenText } from '../timing'
import { tick } from '../list/list'
import { breakRow, tickBreak } from '../now/breakNow'
import { tx } from '../settings/lang'
import { openDur, openLeaf } from '../sheets/sheet'
import { openFree } from '../spine/freeTime'
import { bedTap, wakeTap } from '../times/times'
import { issueText } from '../spine/fromNow'
import { addAtTime } from '../spine/gaps'
import { bindInside, insideHTML } from '../spine/insideRows'
import { placesOf } from '../spine/places'
import { keepSpot, planPane, planSeen, showAt } from '../spine/pane'
import { level, type Level } from '../spine/scaleState'
import { bindDrag, canMove } from './drag'
import { END, UP, bindPick, closePick, timeHere, pickHTML, pickOpen, togglePick, type Part } from './pick'
import { emptySlot, fillEmpty } from '../spine/tree'
import { signsHTML } from '../details/signs'
import { endSign, insideChips, nowIn, timelineHTML } from './timeline'
import { askHTML, bindAsk, markHTML } from '../myday/answer'
import { change, step, wake } from '../myday/state'
import { bindIn, bindSteps, inHTML, isCalm, stepHTML } from '../myday/steps'
import { setDone } from '../../core/start'
import { isQuick } from '../../core/meal'
import { timeState, wokeGuess } from '../../core/honest'

/** Was the day done when it was last drawn? */
let reachedOn: boolean | undefined
let drawn = '',
  /** the tasks its rows were bound to */
  of: Item[] = [],
  /** another screen is on show: the rows are kept for coming back */
  away = false,
  /** what it was drawn for */
  drawnFor = '',
  /** the scale it was drawn in */
  drawnAs: Level | '' = '',
  /** how high it is when it is to scale, else 0 */
  size = 0,
  /** the time at a height of it, in Hours and 24h */
  timeAt: (y: number) => number = () => 0
/** The time at a height of the screen. */
export const timeAtY = (y: number) => timeAt(y - $('tline').getBoundingClientRect().top)
/** The next render draws it anew, also when nothing changed. */
export const redrawTimeline = () => void (drawn &&= '-')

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
  if (isCalm()) {
    size = 0
    return stepHTML(pickHTML(UP))
  }
  const d = D(),
    p = project(),
    past = isViewingPast(),
    today = isViewingToday() && !S.drafting,
    { slots, rest } = slotsNow(p)
  if (!slots.length && !rest.length && !S.myDay)
    return !isPlay() && !past
      ? emptySlot()
      : '<li class="lsNone">' + emptyHTML('tree', tx('Nothing planned')) + '</li>'
  const fin = finish(p),
    last =
      decides(p)?.id ??
      (fin.over ? (finishedWith() ?? slots.filter(s => s.it.status === 'done').at(-1)?.it.id) : undefined),
    warn = pinIssues(p),
    date = d.date || '',
    usual = bedTimeFor(date),
    bed =
      bedOf(d) ??
      (usual && date
        ? dayWakeBedBounds({ dayStartMs: atDate('00:00', date), wokeAt: wokeOf(d), bedtime: usual }).bedMs
        : null),
    // in My day it is ticked where it is opened
    ticks = today && !editing() && !S.myDay,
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
  const up = S.myDay ? wake() : null
  // My day is there to tap together: a planned break is no row of its own
  const entries = (S.myDay ? noBreaks : (x: Entry[]) => x)(
    timelineEntries(slots, {
      wokeAt: up ? up.at : d.wokeAt,
      // the evening is there once something is planned
      bed: S.myDay && !slots.some(s => s.it.status === 'todo') ? null : bed,
      split: S.myDay,
      apart: !!brk,
      ...(last && !past ? { done: { after: last, t: fin.tasks } } : {}),
      ...(today ? { now: Date.now() } : {}),
      breakOf: it => effectiveBreakMinutes(it, gapMin),
    }),
  )
  const mark = entries.findIndex(e => e.k === 'cap' && e.what === 'done'),
    after = new Set(mark < 0 ? [] : entries.slice(mark).flatMap(e => (e.k === 'task' ? [e.slot.it.id] : [])))
  const lv = level(),
    sc = lv !== 'fit' && date && slots.length ? toScale(lv, entries, slots, date) : null,
    at = sc && new Map(sc.rows.map(r => [r.e, r] as const))
  timeAt = sc
    ? y => sc.from + ((y - sc.y(sc.from)) / (sc.y(sc.from + 60_000) - sc.y(sc.from))) * 60_000
    : () => 0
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
    drawRows(sc ? entries.filter(e => e.k !== 'now') : entries, {
      wokeGuess: wokeGuess(D()),
      ...(canMove() ? { time: e => timeHTML(e, !!up?.guess), len: lenHTML, caps: true } : {}),
      ...(at ? { place: e => at.get(e) } : {}),
      short: today,
      after: it => after.has(it.id),
      reached: fin.over,
      holds: it => mark >= 0 && it.id === last,
      ...(sc ? {} : { parts: partsHTML }),
      bare: S.myDay,
      ...(S.myDay
        ? { high: s => Math.round(44 + Math.min(28, s.min / 12) + (roundsShown(s.it) > 1 ? 30 : 0)) }
        : {}),
      words: s =>
        isQuick(s.it)
          ? ''
          : S.myDay
            ? cookWords(s.it) || hmin(s.min)
            : s.it.status === 'done'
              ? ''
              : lenText(s.it),
      inside: it => (S.myDay ? '' : sc ? insideChips(it, d.items) : insideHTML(it)),
      ...(S.myDay ? { signs: it => inHTML(it) + markHTML(it) + signsHTML(it, d.items, true) } : {}),
      under: it =>
        (warn[it.id] ? '<em class="tlWarn">' + esc(issueText(warn[it.id])) + '</em>' : '') +
        (S.myDay ? askHTML(it) : ''),
      box,
      name: (it, h) =>
        '<button type="button" class="tlName" data-open="' + esc(it.id) + '">' + h + '</button>',
      // a gap of a plan being made is a place to put something
      ...(!isPlay() && !past
        ? {
            // to the minute: with its seconds the whole timeline would be another one each time it is drawn
            gap: (e, h) =>
              e.soon || !today
                ? '<button type="button" data-at="' +
                  (Math.floor((e.now ?? e.t0) / 60_000) + 1) * 60_000 +
                  '" aria-label="' +
                  esc(tx('Add a task at {t}', { t: hm(e.now ?? e.t0) })) +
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

/** "cooking 45m + 30m": a meal says both. */
export const cookWords = (it: Item) => {
  const n = leadOf(it, D().items)
  return n ? tx('cooking {a} + {b}', { a: hmin(n), b: hmin(it.m) }) : ''
}
/** Small things one ticks stand two and two; one that is left over takes the whole row. */
function pairQuick(ol: HTMLElement) {
  let run: Element[] = []
  const close = () => {
    if (run.length % 2) run.at(-1)!.classList.add('alone')
    run = []
  }
  for (const li of ol.children) {
    if (li.classList.contains('quick')) run.push(li)
    else close()
  }
  close()
}
/** One part for each round, the finished ones full. */
const partsHTML = (it: Item) => {
  const n = roundsShown(it),
    done = it.status === 'done' ? n : repsDoneOf(it)
  return n < 2 || it.status === 'done'
    ? ''
    : '<div class="tlParts" aria-hidden="true">' +
        Array.from(
          { length: n },
          (_, i) => '<i' + (i < done ? ' class="on"' : '') + '>' + (n < 9 ? it.m : '') + '</i>',
        ).join('') +
        '</div>'
}
const noBreaks = (l: Entry[]) => l.filter(e => e.k !== 'gap' || !e.brk)
/** In My day a time is a button; one that nobody set looks like a guess. */
function timeHTML(e: Entry & ({ k: 'task' } | { k: 'cap' }), guess: boolean) {
  if (e.k === 'cap' && !S.myDay) return
  const id = e.k === 'cap' ? UP : e.slot.it.id,
    it = e.k === 'task' ? e.slot.it : null,
    state = it ? timeState(it, 's', !!D().startedAt) : guess ? 'rough' : 'sure',
    soft = state === 'rough',
    t = hm(e.k === 'cap' ? e.t : e.slot.t0),
    name = it ? title(it) : tx('Woke up'),
    // not known, or only ticked: no number
    bare = state === 'none' || (!!it && isQuick(it) && soft),
    b =
      timeHere(id) ||
      (bare && '<div class="tlTime"></div>') ||
      '<button type="button" class="tlTime' +
        (soft ? ' soft' : '') +
        '" data-tm="' +
        esc(id) +
        '" aria-expanded="' +
        (pickOpen()?.id === id && pickOpen()!.part === 'time') +
        '" aria-label="' +
        esc(tx('{name}: {t}. Change the time', { name, t })) +
        '"><b>' +
        t +
        '</b>' +
        (e.k === 'task' && e.now !== undefined ? nowIn(e) : '') +
        (e.k === 'task' && !S.myDay
          ? '<small' +
            (timeState(e.slot.it, 'e', !!D().startedAt) === 'rough' ? ' class="soft"' : '') +
            '>' +
            esc(hm(e.slot.t1)) +
            '</small>'
          : '') +
        '</button>'
  return it
    ? b
    : '<li class="tlItem tlUp dn" data-id="' +
        UP +
        '">' +
        b +
        '<div class="tlBody"><div class="tlTop"><span class="tlName">' +
        endSign('wake') +
        esc(name) +
        '</span></div></div></li>'
}
/** Its length as a button. Free time and what fills a gap have none of their own. */
const lenHTML = (s: DaySlot, words: string) =>
  isQuick(s.it)
    ? ''
    : s.it.kind === 'fill' || isFreeTime(s.it)
      ? '<span class="tlDur">' + esc(words) + '</span>'
      : '<button type="button" class="tlDur" data-ln="' +
        esc(s.it.id) +
        '" aria-expanded="' +
        (pickOpen()?.id === s.it.id && pickOpen()!.part === 'len') +
        '" aria-label="' +
        esc(tx('{name}: {t}. Change how long', { name: title(s.it), t: hmin(s.min) })) +
        '">' +
        esc(words || hmin(s.min)) +
        '</button>'
/** What opens under a row: for the task, or for what goes on inside it. */
const pickUnder = (e: Entry, o: Parameters<typeof timelineHTML>[1]) => {
  const p = o?.place?.(e),
    // to scale there is no room between the rows: it lies over the next ones
    at = p ? 'top:' + Math.round(p.top + p.h + 2) + 'px' : ''
  return e.k === 'task'
    ? pickHTML(e.slot.it.id, at) +
        insideOf(e.slot.it, D().items)
          .map(k => pickHTML(k.id, at))
          .join('')
    : e.k === 'cap' && e.what !== 'bed'
      ? pickHTML(e.what === 'wake' ? UP : END, at)
      : ''
}
const drawRows = (entries: Entry[], o: Parameters<typeof timelineHTML>[1]) =>
  entries.map(e => timelineHTML([e], o) + pickUnder(e, o)).join('')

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

const place = () => [S.screen, viewDate(), !!S.drafting, level()].join()
/** The rows of the screen that is opened are still there from before. */
export const isKept = () => !!drawn && away && !S.myDay && isTimeline() && drawnFor === place()
/** Shows them at once. render() checks them, and draws them again when something has changed. */
export function keptTimeline(): boolean {
  if (!isKept()) return false
  $('tline').hidden = false
  return true
}
/** How often the rows were drawn. */
export let draws = 0
const sameTasks = (a: Item[], b: Item[]) => a.length === b.length && a.every((it, i) => it === b[i])
/** Draws the timeline if it is the one on show. Called on every render and as the minutes pass. */
export function renderTimeline() {
  const ol = $('tline')
  ol.hidden = !isTimeline()
  if (ol.hidden) {
    // My day draws its own
    if (drawn && S.myDay) ol.innerHTML = drawn = ''
    away = true
    closePick()
    return
  }
  if (S.dragging) return
  const h = html(),
    items = D().items,
    cameBack = away
  away = false
  if (h !== drawn || !sameTasks(items, of)) {
    if (cameBack) ol.innerHTML = ''
    const first = !drawn || cameBack,
      // beside Focus the plan goes along as the day goes on, for as long as nobody has scrolled it away from now
      along = !!planPane() && !first && nowSeen()
    const on = document.activeElement as HTMLElement | null,
      back =
        on && ol.contains(on)
          ? (['tk', 'open', 'tm', 'step', 'ln', 'len', 'do'] as const).find(k => on.dataset[k])
          : undefined,
      id = back && on!.dataset[back],
      // another scale: every row goes to its new place, and what was looked at stays where it is
      moved = !first && drawnAs !== level(),
      spot = moved && keepSpot(() => rowTops(ol)),
      settle = keepPlaces(ol, 'li[data-id], .tlNow, .tlCap, .tlGap')
    const over = h.includes('tlCap done reached')
    drawn = h
    draws++
    of = items.slice()
    drawnFor = place()
    drawnAs = level()
    ol.classList.toggle('toScale', !!size)
    ol.style.height = size ? size + 'px' : ''
    ol.innerHTML = h
    pairQuick(ol)
    if (spot) spot()
    settle()
    // the line is reached: it fills, once
    if (over && reachedOn === false && !S.RM)
      ol.querySelector('.tlCap.done')?.animate(
        [{ backgroundSize: '0% 100%' }, { backgroundSize: '100% 100%' }],
        { duration: SPEED.long * 2, easing: SETTLE },
      )
    reachedOn = over
    if (id)
      ol.querySelector<HTMLElement>('[data-' + back + '="' + CSS.escape(id) + '"]')?.focus({
        preventScroll: true,
      })
    bind(ol)
    if (planPane() && !S.myDay && (first || (along && !moved && !nowSeen()))) toTimelineNow()
  } else if (cameBack && planPane() && !S.myDay) toTimelineNow()
  tickBreak()
}

function toggle(id: string, part: Part) {
  togglePick(id, part)
  renderTimeline()
  const li = document.querySelector('#tline .tlPick'),
    next = li?.nextElementSibling
  // done by is the lower part of its card, so it is seen with it
  ;(next?.matches('.tlCap.done') ? next : li)?.scrollIntoView({
    block: 'nearest',
    behavior: S.RM ? 'auto' : 'smooth',
  })
}
function bind(ol: HTMLElement) {
  ol.setAttribute('aria-label', tx('Timeline'))
  const none = ol.querySelector<HTMLElement>('[data-empty]')
  if (none) return fillEmpty(none)
  if (isCalm()) {
    bindSteps(ol)
    if (step() > 0) bindDrag(ol)
    ol.querySelectorAll<HTMLElement>('[data-tm]').forEach(b => (b.onclick = () => toggle(UP, 'time')))
    return bindPick(ol)
  }
  bindInside(ol)
  ol.querySelectorAll<HTMLElement>('li[data-id]').forEach(li => {
    const it = find(li.dataset.id)
    if (!it) return
    li.onclick = e => {
      const at = e.target as Element
      if (at.closest('[data-tk]'))
        return S.myDay ? change(d => setDone(d.items, it, it.status !== 'done', Date.now())) : tick(it, li)
      if (at.closest('button:not(.tlName), a, input')) return
      if (S.myDay) return toggle(it.id, 'all')
      open(it)
    }
  })
  ol.querySelectorAll<HTMLElement>('[data-tm]').forEach(
    b => (b.onclick = () => toggle(b.dataset.tm!, 'time')),
  )
  ol.querySelectorAll<HTMLElement>('[data-ln]').forEach(b => (b.onclick = () => toggle(b.dataset.ln!, 'len')))
  ol.querySelectorAll<HTMLElement>('[data-cap]').forEach(b => {
    const go = () =>
      b.dataset.cap === 'done' ? toggle(END, 'all') : b.dataset.cap === 'wake' ? wakeTap() : bedTap()
    b.onclick = go
    b.onkeydown = e => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      go()
    }
  })
  if (S.myDay)
    ol.querySelectorAll<HTMLElement>('[data-kn]').forEach(
      b =>
        (b.onclick = e => {
          e.stopPropagation()
          toggle(b.dataset.kn!, 'all')
        }),
    )
  if (S.myDay) bindAsk(ol)
  if (S.myDay) bindIn(ol)
  bindDrag(ol)
  bindPick(ol)
  ol.querySelectorAll<HTMLElement>('[data-at]').forEach(b => (b.onclick = () => addAtTime(+b.dataset.at!)))
}

/** Where now is on the screen. */
function nowAt(): number | null {
  const ol = $('tline'),
    // the one going on, or to scale the line itself
    e =
      isViewingToday() &&
      ol.querySelector(ol.classList.contains('toScale') ? '.tlNow' : '.tlBreak, .tlNow, .tlAt, .tlItem.cur')
  return e ? e.getBoundingClientRect().top : null
}
const nowSeen = () => {
  const y = nowAt(),
    { top, bottom } = planSeen()
  return y !== null && y >= top && y < bottom - 40
}
/** Shows now in the upper part of the plan, when it isn't there anyway. */
export const toTimelineNow = () => showAt(nowAt())
