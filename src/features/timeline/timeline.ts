// The rows of a day's timeline (core/daySlots.ts says what stands where). History shows them as they are; Play and Edit
// add what can be done with them (live.ts).
import type { DaySlot, Entry } from '../../core/daySlots'
import { isFreeTime } from '../../core/freetime'
import { insideOf } from '../../core/inside'
import { title } from '../../core/plan'
import { S } from '../../core/state'
import { tagOf } from '../../core/tags'
import { tierOf } from '../../core/themes'
import { hm, hmin } from '../../core/time'
import type { Item } from '../../core/types'
import { esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { tx } from '../settings/lang'

/** 1.35 px a minute: a quarter of an hour can still be read, an hour is clearly taller, nothing is endless. */
const taskH = (min: number) => Math.round(Math.max(44, Math.min(180, min * 1.35)))
const gapH = (min: number) => Math.round(Math.max(28, Math.min(92, 16 + min * 0.65)))

export interface TimelineParts {
  /** at the right of the name, instead of how long it is */
  words?: (s: DaySlot) => string
  /** what is inside a task, and what stands under it */
  inside?: (it: Item) => string
  under?: (it: Item) => string
  /** the box that ticks it, in front of the name, instead of the mark of a finished one */
  box?: (it: Item) => string
  /** its name as a button */
  name?: (it: Item, html: string) => string
  /** the gap as a button */
  gap?: (e: Entry & { k: 'gap' }, html: string) => string
  /** what stands for now, when it is more than the time: a break that is running */
  now?: () => string
  /** what is over takes less room, so that now is near */
  short?: boolean
}

const CAPS = { wake: 'wake up', bed: 'bedtime' } as const
const capHTML = (e: Entry & { k: 'cap' }) =>
  '<li class="tlCap ' +
  e.what +
  '"><span class="tlDot"></span><b>' +
  (e.what === 'done'
    ? 'done<span class="sl">/</span>'
    : (e.what === 'bed' ? '☾ ' : '') + esc(tx(CAPS[e.what]))) +
  '</b><time>' +
  esc(hm(e.t)) +
  '</time></li>'

function gapHTML(e: Entry & { k: 'gap' }, o: TimelineParts) {
  const min = Math.round((e.t1 - e.t0) / 60_000)
  if (e.brk) return '<li class="tlBrk">' + esc(tx('{n} min', { n: min })) + '</li>'
  const html =
    '<span class="tlGapT">' +
    esc(hm(e.t0)) +
    '–' +
    esc(hm(e.t1)) +
    '</span><span class="tlGapL">' +
    esc(tx(e.soon ? 'free · {t}' : 'gap · {t}', { t: hmin(min) })) +
    '</span>'
  return (
    '<li class="tlGap" style="min-height:' +
    (o.short && !e.soon ? 28 : gapH(min)) +
    'px">' +
    (o.gap?.(e, html) ?? html) +
    '</li>'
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
    (it.kind === 'fill' || isFreeTime(it) ? ' fill' : '') +
    '" data-tier="' +
    tierOf(it) +
    '" style="min-height:' +
    (on ? Math.max(66, taskH(sl.min)) : o.short && done ? 44 : taskH(sl.min)) +
    'px' +
    (on ? ';--at:' + e.now!.toFixed(2) : '') +
    '"><div class="tlTime"><b>' +
    esc(hm(sl.t0)) +
    '</b>' +
    (on ? '<em>' + esc(tx('now')) + '</em>' : '') +
    '<small>' +
    esc(hm(sl.t1)) +
    '</small></div><div class="tlBody"><div class="tlTop">' +
    (o.box?.(it) ?? (done ? '<span class="tlTick">' + PX_CHECK + '</span>' : '')) +
    (o.name?.(it, name) ?? '<b class="tlName">' + name + '</b>') +
    '<span class="tlDur">' +
    esc(o.words?.(sl) ?? hmin(sl.min)) +
    '</span></div>' +
    (tag ? '<div class="tlTag">' + esc(tag) + '</div>' : '') +
    (o.inside?.(it) ?? '') +
    (o.under?.(it) ?? '') +
    '</div></li>'
  )
}

/** The rows, one `li` each. */
export const timelineHTML = (entries: Entry[], o: TimelineParts = {}) =>
  entries
    .map(e =>
      e.k === 'task'
        ? taskHTML(e, o)
        : e.k === 'gap'
          ? gapHTML(e, o)
          : e.k === 'cap'
            ? capHTML(e)
            : o.now?.() ||
              '<li class="tlNow"><b>' + esc(tx('now')) + '</b><time>' + esc(hm(e.t)) + '</time></li>',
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
