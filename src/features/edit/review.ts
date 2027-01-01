// The one screen before Edit's changes go on today: what is new, gone, different or somewhere else, as a list and on
// the real tree at once, with the done-by time before and after. Only "Save" changes the day.
import { dayChanges, dayFieldChanges, type EditChange } from '../../core/editDraft'
import { isFreeTime } from '../../core/freetime'
import { LIVE_DATE, bedOf, decides, dur, fillOf, isPlay, liveDay, project, title } from '../../core/plan'
import { S } from '../../core/state'
import { asLive, commitEdit, discardEdit, editCount, editDirty, editedDay } from '../../core/store'
import { hm, hmin } from '../../core/time'
import type { Target } from '../../core/exchange'
import type { Day, Item } from '../../core/types'
import { $, esc } from '../../core/util'
import { differences, lenText } from '../io/io'
import { EDIT_SIGN, growTree, treeHTML, withDay } from '../io/treePreview'
import { render } from '../render'
import { tx } from '../settings/lang'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { showNote, showUndoToast } from '../spine/rowfx'
import { setMode } from '../spine/mode'
import { changesText, doneByText } from './editBar'

/** The start times of a day, its done-by time, and its bedtime. */
export const facts = (d: Day, target: Target = LIVE_DATE) =>
  withDay(d, target, () => {
    const p = project(),
      // a day that is over: when its last task was done
      last =
        target !== 'draft' &&
        target < LIVE_DATE &&
        Math.max(0, ...d.items.map(i => (i.status === 'done' && !i.early && i.doneAt) || 0))
    return {
      map: p.map,
      fills: Object.fromEntries(d.items.flatMap(i => (fillOf(i) ? [[i.id, fillOf(i)!.min]] : []))) as Record<
        string,
        number
      >,
      // the task whose end it is
      last: target !== 'draft' && target < LIVE_DATE ? undefined : decides(p)?.id,
      by: last ? hm(last) : target !== 'draft' && target < LIVE_DATE ? '–' : doneByText(),
      bed: bedOf(d),
      over: d.items.filter(
        i =>
          i.status === 'todo' &&
          i.kind !== 'fill' &&
          !isFreeTime(i) &&
          p.map[i.id] &&
          p.map[i.id] + dur(i) * 6e4 > (bedOf(d) || Infinity),
      ),
    }
  })

const DAY_NAME: Record<string, string> = {
  wokeAt: 'wake up',
  planStart: 'start time',
  bed: 'bedtime',
  gap: 'breaks',
  blocks: 'part of the day',
}
const dayValue = (d: Day, k: string) => {
  const v = (d as unknown as Record<string, unknown>)[k]
  return k === 'gap'
    ? hmin((v as number) ?? 5)
    : k === 'blocks'
      ? ((v as { name: string }[]) || []).map(b => tx(b.name)).join(', ') || '–'
      : v
        ? hm(v as number)
        : '–'
}

export type Facts = ReturnType<typeof facts>
function line(c: EditChange, was: Facts, now: Facts) {
  const it = c.item,
    gone = c.kind === 'removed',
    at = gone ? was.map[it.id] : now.map[it.id],
    before = was.map[it.id]
  const more: string[] = []
  if (c.was && !gone) {
    more.push(...differences(c.was, it))
    // it stands somewhere else: when it was, and when it is now
    if (c.moved && !c.fields.includes('at') && before && at && Math.abs(before - at) >= 6e4)
      more.push(hm(before) + ' → ' + hm(at))
    else if (c.moved && !more.length) more.push(tx('other place in the day'))
    if (c.fields.includes('side')) more.push(tx('other side of the tree'))
    if (!more.length) more.push(tx('details'))
  }
  return (
    '<li class="ev-' +
    c.kind +
    '"><i class="evS" aria-hidden="true">' +
    EDIT_SIGN[c.kind] +
    '</i><b class="evT">' +
    (at ? hm(at) : '') +
    '</b><span><b class="sr">' +
    esc(tx(KIND[c.kind])) +
    ': </b>' +
    (it.ic ? esc(it.ic) + ' ' : '') +
    '<b class="evN">' +
    esc(title(it)) +
    '</b>' +
    (more.length ? '<small>' + esc(more.join(' · ')) + '</small>' : '') +
    '</span><b class="evL">' +
    esc(lenText(it)) +
    '</b></li>'
  )
}
const KIND = { added: 'added', removed: 'removed', changed: 'changed', moved: 'moved' } as const

const span = (min: number) => (min > 0 ? '+' : '−') + hmin(Math.abs(min))
const minOf = (a: string, b: string) => {
  const m = (t: string) => +t.slice(-5, -3) * 60 + +t.slice(-2)
  const d = m(b) - m(a)
  // across midnight
  return d > 720 ? d - 1440 : d < -720 ? d + 1440 : d
}

/** Done by before and after, and how much is new, gone, different or somewhere else. */
export function reviewTop(was: Facts, now: Facts, changes: EditChange[], fields: string[]) {
  const count = (k: EditChange['kind']) =>
      changes.filter(c => c.kind === k).length + (k === 'changed' ? fields.length : 0),
    diff = was.by !== '–' && now.by !== '–' ? minOf(was.by, now.by) : 0
  return (
    '<div class="evTop">' +
    // nothing is to come: there is no time to say
    (now.by === '–' && was.by === '–'
      ? ''
      : '<p class="evBy"><small>' +
        esc(tx('done by')) +
        '</small> ' +
        (was.by === now.by || was.by === '–' ? '' : '<s>' + esc(was.by) + '</s><i aria-hidden="true">→</i>') +
        '<b>' +
        esc(now.by) +
        '</b>' +
        (diff ? '<em>' + esc(span(diff)) + '</em>' : '') +
        '</p>') +
    '<ul class="evSum">' +
    (['added', 'removed', 'changed', 'moved'] as const)
      .filter(k => count(k))
      .map(
        k =>
          '<li class="ev-' +
          k +
          '"><i class="evS" aria-hidden="true">' +
          EDIT_SIGN[k] +
          '</i>' +
          count(k) +
          ' ' +
          esc(tx(KIND[k])) +
          '</li>',
      )
      .join('') +
    '</ul></div>'
  )
}
/** The tasks that end after bedtime, by name. */
export const lateHTML = (late: Item[]) =>
  late.length
    ? '<p class="evLate">! ' +
      esc(
        tx(
          late.length === 1
            ? '{name} no longer fits before bed.'
            : '{n} tasks no longer fit before bed: {name}',
          { n: late.length, name: late.map(title).join(', ') },
        ),
      ) +
      '</p>'
    : ''
/** Every change as a line. */
export const linesHTML = (
  wasDay: Day,
  nowDay: Day,
  was: Facts,
  now: Facts,
  changes: EditChange[],
  fields: string[],
) =>
  '<ol class="evList">' +
  fields
    .map(
      k =>
        '<li class="ev-changed"><i class="evS" aria-hidden="true">~</i><b class="evT"></b><span><b class="evN">' +
        esc(tx(DAY_NAME[k])) +
        '</b><small>' +
        esc(dayValue(wasDay, k) + ' → ' + dayValue(nowDay, k)) +
        '</small></span></li>',
    )
    .join('') +
  changes.map(c => line(c, was, now)).join('') +
  '</ol>'

/** The copy becomes today, with Undo. The one way it is saved: from the review, and from Play's line about it. */
export function putOnToday(n = editCount()) {
  if (!editDirty()) return
  const back = commitEdit(),
    again = () => {
      S.rowCache.clear()
      render()
    }
  again()
  asLive(() =>
    showUndoToast(
      tx('Saved: {changes} on today', { changes: changesText(n) }),
      () => {
        back()
        again()
      },
      'editUndo',
      15000,
      isPlay() ? undefined : { id: 'evPlay', label: tx('Play'), go: () => setMode('play') },
    ),
  )
}

export function openReview() {
  if (!editDirty()) return
  const wasDay = JSON.parse(JSON.stringify(liveDay())) as Day,
    nowDay = editedDay(),
    changes = dayChanges(wasDay, nowDay),
    fields = dayFieldChanges(wasDay, nowDay),
    was = facts(wasDay),
    now = facts(nowDay),
    n = changes.length + fields.length
  if (!n) {
    // what was planned here has happened on the day itself meanwhile
    discardEdit()
    showNote(tx('Today is already like this.'))
    return render()
  }
  box.innerHTML =
    '<div class="evBox"><h4>' +
    esc(tx('Review your changes')) +
    '</h4>' +
    reviewTop(was, now, changes, fields) +
    lateHTML(now.over) +
    '<div class="evCols"><section class="evCol">' +
    linesHTML(wasDay, nowDay, was, now, changes, fields) +
    '</section><section class="evCol evTree">' +
    treeHTML({ day: nowDay, changes: [] }, LIVE_DATE, { was: wasDay, changes }) +
    '</section></div><div class="iActs"><button type="button" class="p" id="evGo">' +
    esc(tx('Save')) +
    '</button><button type="button" id="cx">' +
    esc(tx('Keep editing')) +
    '</button></div></div>'
  box.classList.remove('obBox')
  box.classList.add('iWide')
  openSheet()
  box.scrollTop = 0
  growTree(box)
  $('cx').onclick = closeSheet
  $('evGo').onclick = () => {
    S.pendingRender = true
    closeSheet()
    putOnToday(n)
  }
  $('evGo').focus({ preventScroll: true })
}
