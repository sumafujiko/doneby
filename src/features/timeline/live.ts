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
import { timelineEntries, type DaySlot } from '../../core/daySlots'
import { effectiveBreakMinutes } from '../../core/breaks'
import { isFreeTime } from '../../core/freetime'
import { topLevel } from '../../core/inside'
import { repsDoneOf } from '../../core/reps'
import { S, isTimeline } from '../../core/state'
import { bedTimeFor } from '../../core/usual'
import { dayWakeBedBounds } from '../../core/timeline'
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
import { headH, jumpTo } from '../spine/wall'
import { timelineHTML } from './timeline'

let drawn = ''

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
  return (
    timelineHTML(entries, {
      short: today,
      words: s => (s.it.status === 'done' ? '' : lenText(s.it)),
      inside: it => insideHTML(it),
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
      ...(brk ? { now: () => '<li class="tlBreak">' + brk + '</li>' } : {}),
    }) +
    rest
      .map(
        it =>
          '<li class="tlItem fill" data-id="' +
          esc(it.id) +
          '"><div class="tlTime"></div><div class="tlBody"><div class="tlTop">' +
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

/** Draws the timeline if it is the one on show. Called on every render and as the minutes pass. */
export function renderTimeline() {
  const ol = $('tline')
  ol.hidden = !isTimeline()
  if (ol.hidden) return void (drawn = '')
  if (S.dragging) return
  const h = html()
  if (h !== drawn) {
    const on = document.activeElement as HTMLElement | null,
      back = on && ol.contains(on) ? (['tk', 'open'] as const).find(k => on.dataset[k]) : undefined,
      id = back && on!.dataset[back],
      settle = keepPlaces(ol, 'li[data-id]')
    drawn = h
    ol.innerHTML = h
    settle()
    if (id)
      ol.querySelector<HTMLElement>('[data-' + back + '="' + CSS.escape(id) + '"]')?.focus({
        preventScroll: true,
      })
    bind(ol)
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
    if (!isPlay() && !isViewingPast() && it.status === 'todo' && !isFreeTime(it)) bindHold(li)
  })
  ol.querySelectorAll<HTMLElement>('[data-at]').forEach(b => (b.onclick = () => addAtTime(+b.dataset.at!)))
}

/** Where now is on the page, or null. */
const nowTop = () => {
  const e = isViewingToday() && $('tline').querySelector<HTMLElement>('.tlBreak, .tlNow, .tlItem.cur')
  return e ? e.getBoundingClientRect().top + scrollY : null
}
/** Shows now in the upper part of the screen, when it isn't there anyway. */
export function toTimelineNow() {
  const y = nowTop()
  jumpTo(y === null || y < innerHeight * 0.7 ? 0 : Math.round(y - headH() - innerHeight * 0.2))
}
