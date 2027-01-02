// The rows of a day's timeline (core/daySlots.ts says what stands where). History shows them as they are; Play and Edit
// add what can be done with them (live.ts).
import type { DaySlot, Entry, RowPlace } from '../../core/daySlots'
import { isFreeTime } from '../../core/freetime'
import { timeState } from '../../core/honest'
import { insideOf } from '../../core/inside'
import { D, LIVE_DATE, title } from '../../core/plan'
import { S } from '../../core/state'
import { tagOf } from '../../core/tags'
import { tierOf } from '../../core/themes'
import { atDate, hm, hmin } from '../../core/time'
import type { Item } from '../../core/types'
import { esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { tx } from '../settings/lang'

/** 1.35 px a minute: a quarter of an hour can still be read, an hour is clearly taller, nothing is endless. */
const taskH = (min: number) => Math.round(Math.max(44, Math.min(180, min * 1.35)))
const gapH = (min: number) => Math.round(Math.max(28, Math.min(92, 16 + min * 0.65)))

export interface TimelineParts {
  /** when they got up is only a guess */
  wokeGuess?: boolean
  /** at the right of the name, instead of how long it is */
  words?: (s: DaySlot) => string
  /** what is inside a task, and what stands under it */
  inside?: (it: Item) => string
  under?: (it: Item) => string
  /** the box that ticks it, in front of the name, instead of the mark of a finished one */
  box?: (it: Item) => string
  /** its name as a button */
  name?: (it: Item, html: string) => string
  /** small signs for its details, before its length */
  signs?: (it: Item) => string
  /** how long it is, as a button */
  len?: (s: DaySlot, words: string) => string
  /** waking up, done by and bedtime can be tapped */
  caps?: boolean
  /** its times as a button, or said otherwise; also those of waking up */
  time?: (e: Entry & ({ k: 'task' } | { k: 'cap' })) => string | undefined
  /** it comes after done by: a note of the day, no part of the plan */
  after?: (it: Item) => boolean
  /** the day is done once this one is: done by is the lower part of its card */
  holds?: (it: Item) => boolean
  /** its rounds as parts of the card */
  parts?: (it: Item) => string
  /** the day is done: the finish line is full */
  reached?: boolean
  /** the gap as a button */
  gap?: (e: Entry & { k: 'gap' }, html: string) => string
  /** what stands for now, when it is more than the time: a break that is running */
  now?: () => string
  /** a gap says only how long it is */
  bare?: boolean
  /** what is over takes less room, so that now is near */
  short?: boolean
  /** how high a task is, when not as high as its time */
  high?: (s: DaySlot) => number
  /** true to scale: where a row stands, or undefined when it isn't on the scale (rowsToScale in core/daySlots.ts) */
  place?: (e: Entry) => RowPlace | undefined
}
const px = (n: number) => Math.round(n * 10) / 10 + 'px'
/** How high a row is: as high as it needs, or exactly its time. */
const size = (e: Entry, o: TimelineParts, least: number) => {
  const p = o.place?.(e)
  return p ? 'top:' + px(p.top) + ';height:' + px(p.h) : 'min-height:' + least + 'px'
}
/** To scale a short task may be drawn longer than it was: this says at the side how long it really was. */
const trueTime = (e: Entry, o: TimelineParts) => {
  const p = o.place?.(e)
  return p
    ? '<i class="tlTrue" aria-hidden="true" style="top:' +
        px(p.y0 - p.top) +
        ';height:' +
        px(Math.max(3, p.y1 - p.y0)) +
        '"></i>'
    : ''
}

const CAPS = { wake: 'wake up', bed: 'bedtime' } as const
/** The two ends of the day, in the app's own dots. */
const dots = (rows: string[]) =>
  '<svg class="tlEnd" viewBox="0 0 9 9" aria-hidden="true" shape-rendering="crispEdges"><path d="' +
  rows
    .flatMap((r, y) => [...r].flatMap((c, x) => (c === '#' ? 'M' + x + ' ' + y + 'h1v1h-1z' : [])))
    .join('') +
  '"/></svg>'
const SUN = dots([
  '....#....',
  '.#.....#.',
  '...###...',
  '..#####..',
  '#.#####.#',
  '..#####..',
  '...###...',
  '.#.....#.',
  '....#....',
])
const MOON = dots([
  '...###...',
  '..##.....',
  '.##....#.',
  '.##......',
  '.##......',
  '.###...#.',
  '..######.',
  '...####..',
  '.........',
])
export const endSign = (what: 'wake' | 'bed') => (what === 'wake' ? SUN : MOON)

const capHTML = (e: Entry & { k: 'cap' }, o: TimelineParts) =>
  (e.what === 'wake' && o.time?.(e)) ||
  '<li class="tlCap ' +
    e.what +
    (e.what === 'done' && o.reached ? ' reached' : '') +
    '"' +
    (o.place ? ' style="' + size(e, o, 0) + '"' : '') +
    (o.caps ? ' data-cap="' + e.what + '" role="button" tabindex="0"' : '') +
    '>' +
    (e.what === 'done' ? '' : endSign(e.what)) +
    '<b>' +
    (e.what === 'done' ? 'done<span class="sl">/</span>by' : esc(tx(CAPS[e.what]))) +
    '</b><time' +
    (e.what === 'wake' && o.wokeGuess ? ' class="soft"' : '') +
    '>' +
    esc(hm(e.t)) +
    '</time></li>'

function gapHTML(e: Entry & { k: 'gap' }, o: TimelineParts) {
  const min = Math.round((e.t1 - e.t0) / 60_000)
  if (e.now !== undefined) {
    const left = Math.max(1, Math.ceil((e.t1 - e.now) / 60_000)),
      words =
        '<span class="tlGapL">' +
        esc(
          tx('free until {t} · {n}', {
            t: hm(e.t1),
            n: left < 60 ? tx('{n} min', { n: left }) : hmin(left),
          }),
        ) +
        '</span>'
    return (
      '<li class="tlGap now" style="' +
      size(e, o, Math.max(56, gapH(min))) +
      ';--at:' +
      ((e.now - e.t0) / (e.t1 - e.t0)).toFixed(2) +
      '">' +
      (o.place
        ? ''
        : '<span class="tlAt"><time>' + esc(hm(e.now)) + '</time><b>' + esc(tx('now')) + '</b></span>') +
      (o.gap?.(e, words) ?? words) +
      '</li>'
    )
  }
  if (e.brk)
    return (
      '<li class="tlBrk"' +
      (o.place ? ' style="' + size(e, o, 0) + '"' : '') +
      '>' +
      esc(tx('{n} min', { n: min })) +
      '</li>'
    )
  const html =
    (o.bare ? '' : '<span class="tlGapT">' + esc(hm(e.t0)) + '–' + esc(hm(e.t1)) + '</span>') +
    '<span class="tlGapL">' +
    esc(tx(e.soon ? 'free · {t}' : 'gap · {t}', { t: hmin(min) })) +
    '</span>'
  return (
    '<li class="tlGap" style="' +
    size(e, o, o.short && !e.soon ? 28 : gapH(min)) +
    '">' +
    (o.gap?.(e, html) ?? html) +
    '</li>'
  )
}

/** Now, among the times of the task that is going on. */
export function nowIn(e: Entry & { k: 'task' }) {
  const t = hm(e.slot.t0 + (e.now ?? 0) * (e.slot.t1 - e.slot.t0)),
    word = '<span class="sr">' + esc(tx('now')) + '</span>'
  // it has just begun or is just over: the same time twice says nothing
  return t === hm(e.slot.t0) || t === hm(e.slot.t1) ? word : '<em>' + word + ' ' + t + '</em>'
}

/** From when to when: what is set or measured is clear, an estimate is soft, and what nobody knows has no number. */
function timeCell(e: Entry & { k: 'task' }) {
  const sl = e.slot,
    begun = !!D().startedAt || sl.t0 < atDate('00:00', LIVE_DATE),
    one = (k: 's' | 'e', tag: string, t: number) => {
      const s = timeState(sl.it, k, begun)
      return s === 'none' || (sl.it.quick && s === 'rough')
        ? ''
        : '<' + tag + (s === 'rough' ? ' class="soft"' : '') + '>' + esc(hm(t)) + '</' + tag + '>'
    }
  return (
    '<div class="tlTime">' +
    one('s', 'b', sl.t0) +
    (e.now !== undefined ? nowIn(e) : '') +
    (sl.it.quick ? '' : one('e', 'small', sl.t1)) +
    '</div>'
  )
}

function taskHTML(e: Entry & { k: 'task' }, o: TimelineParts) {
  const sl = e.slot,
    it = sl.it,
    done = it.status === 'done',
    tag = tagOf(S.set.tags, it)?.t,
    name = (it.ic ? esc(it.ic) + ' ' : '') + esc(title(it)),
    on = e.now !== undefined
  return (
    '<li data-id="' +
    esc(it.id) +
    '" class="tlItem' +
    (done ? ' dn' : ' open') +
    (on ? ' cur' : '') +
    (it.quick ? ' quick' : '') +
    (it.kind === 'fill' || isFreeTime(it) ? ' fill' : '') +
    (o.after?.(it) ? ' aft' : '') +
    (o.holds?.(it) ? ' holds' + (o.reached ? ' reached' : '') : '') +
    '" data-tier="' +
    tierOf(it) +
    '" style="' +
    size(
      e,
      o,
      o.high ? o.high(sl) : on ? Math.max(66, taskH(sl.min)) : o.short && done ? 44 : taskH(sl.min),
    ) +
    (on ? ';--at:' + e.now!.toFixed(2) : '') +
    '">' +
    trueTime(e, o) +
    (o.time?.(e) ?? timeCell(e)) +
    '<div class="tlBody"><div class="tlTop">' +
    (o.box?.(it) ?? (done ? '<span class="tlTick">' + PX_CHECK + '</span>' : '')) +
    (o.name?.(it, name) ?? '<b class="tlName">' + name + '</b>') +
    (o.signs?.(it) ?? '') +
    (o.len?.(sl, o.words?.(sl) ?? hmin(sl.min)) ??
      '<span class="tlDur">' + esc(o.words?.(sl) ?? hmin(sl.min)) + '</span>') +
    '</div>' +
    (tag && !o.signs ? '<div class="tlTag">' + esc(tag) + '</div>' : '') +
    (o.parts?.(it) ?? '') +
    (o.inside?.(it) ?? '') +
    (o.under?.(it) ?? '') +
    '</div></li>'
  )
}

/** The rows, one `li` each. */
export const timelineHTML = (entries: Entry[], o: TimelineParts = {}) =>
  entries
    .filter(e => !o.place || e.k === 'now' || o.place(e))
    .map(e =>
      e.k === 'task'
        ? taskHTML(e, o)
        : e.k === 'gap'
          ? gapHTML(e, o)
          : e.k === 'cap'
            ? capHTML(e, o)
            : o.now?.() ||
              '<li class="tlNow"><time>' + esc(hm(e.t)) + '</time><b>' + esc(tx('now')) + '</b></li>',
    )
    .join('')

/** What is done during a task, only to read. */
export function insideChips(host: Item, all: Item[]): string {
  const kids = insideOf(host, all).filter(k => k.status !== 'dropped' && !k.draft)
  return kids.length
    ? '<div class="tlKids">' +
        kids
          .map(
            k =>
              '<span class="tlKid' +
              (k.status === 'done' ? ' dn' : '') +
              '">' +
              (k.ic ? esc(k.ic) + ' ' : '') +
              esc(title(k)) +
              '</span>',
          )
          .join('') +
        '</div>'
    : ''
}
