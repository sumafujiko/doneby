// Free time, tapped: say what it was (gaming, a film …), which goes into the stats with its real time, or change when
// and how long it is. It is not a task: nothing here starts a timer or gives points for finishing it.
import { show } from '../../fx/fold'
import { CATS, FREE_TIME_CATS } from '../../core/content'
import { addEvent } from '../../core/events'
import { freeLeft, isFreeTime, suggestLog } from '../../core/freetime'
import { deriveRecent } from '../../core/library'
import { findModule, moduleIdOf, moduleTemplate } from '../../core/modules'
import { D, dur, isViewingPast, isViewingToday, mkFrom, project, title, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { listDays, save } from '../../core/store'
import { atDate, hm } from '../../core/time'
import type { CardTpl, Item } from '../../core/types'
import { $, esc } from '../../core/util'
import { clockAttrs } from '../clock'
import { render } from '../render'
import { tx } from '../settings/lang'
import { bindPressGroup, box, closeSheet, openDur, openSheet, stepper } from '../sheets/sheet'
import { bindTiming, timingHTML } from '../timing'
import { showNote, showUndoToast } from './rowfx'

const LENGTHS = [15, 30, 45, 60, 90, 120]

/** Things to do in free time: the ones used lately first, then the built-in ones. */
function ideas(): CardTpl[] {
  const own = CATS.filter(([g]) => FREE_TIME_CATS.has(g)).flatMap(([, ids]) => ids),
    used = deriveRecent(S.set.recent, listDays(), 12).filter(id => own.includes(id)),
    order = ['games', 'tv', 'youtube', 'fun-reading', 'music', 'rest']
  return [...new Set([...used, ...order, ...own])]
    .map(id => findModule(id))
    .filter(m => !!m)
    .slice(0, 10)
    .map(moduleTemplate)
}

/** Put what was done on the day, finished, with the time the person gave. */
function log(free: Item, tpl: CardTpl, t0: number, min: number) {
  const d = D(),
    was = d.items.map(i => ({ ...i })),
    t1 = t0 + min * 60_000,
    it = mkFrom({ ...tpl, m: min }, new Set(d.items.map(i => i.id)))
  delete it.at
  delete it.reps
  Object.assign(it, { m: min, status: 'done', startAt: t0, doneAt: t1, prio: 'routine' })
  // what is left of the free time stays; one that takes "the rest" always does
  const left = free.kind === 'fill' ? free : freeLeft(free, { t0, t1 }),
    first = d.items.findIndex(i => i.status === 'todo')
  if (left) Object.assign(free, left)
  d.items.splice(first < 0 ? d.items.length : first, 0, it)
  if (!left) d.items = d.items.filter(i => i !== free)
  save()
  // the person said when it was, so it counts as real time
  addEvent({
    type: 'corrected',
    date: viewDate(),
    itemId: it.id,
    activity: moduleIdOf(it),
    name: it.t,
    data: { start: t0, end: t1, trust: 'sure' },
  })
  S.pendingRender = true
  closeSheet()
  showUndoToast(
    tx('Logged: {name}, {n} min', { name: title(it), n: min }),
    () => {
      const now = D()
      // reopened first: its time leaves the stats, then the entry goes
      it.status = 'todo'
      save()
      // nothing is deleted from the record; a correction to no minutes takes the time back
      addEvent({ type: 'corrected', date: viewDate(), itemId: it.id, data: { minutes: 0 } })
      now.items = now.items.filter(i => i.id !== it.id)
      const before = was.find(i => i.id === free.id)!,
        still = now.items.find(i => i.id === free.id)
      if (still) {
        still.m = before.m
        if (before.at === undefined) delete still.at
        else still.at = before.at
      } else now.items.push(before)
      save()
      render()
    },
    'freeUndo',
  )
}

export function openFree(it: Item) {
  if (isViewingPast()) return showNote(tx('This day is over. To correct it, tap Change this day.'))
  const p = project(),
    t0 = p.map[it.id] ?? Date.now(),
    span = { t0, t1: t0 + dur(it) * 60_000 },
    today = isViewingToday() && !S.drafting,
    sug = suggestLog(span, Math.floor(Date.now() / 60_000) * 60_000),
    list = ideas()
  let from = sug.t0,
    min = sug.min
  const len = stepper(tx('length'), it.m, LENGTHS, 5, tx('min'), v => (it.m = v)),
    took = stepper(tx('how long'), min, LENGTHS, 1, tx('min'), v => (min = v))
  box.innerHTML =
    '<div class="freeSheet"><h4>' +
    (it.ic ? '<span aria-hidden="true">' + esc(it.ic) + '</span> ' : '') +
    esc(title(it)) +
    '</h4><p class="hint">' +
    hm(span.t0) +
    '–' +
    hm(span.t1) +
    ' · ' +
    tx('never moves “done by”') +
    '</p>' +
    (today
      ? '<div class="lab">' +
        tx('What did you do?') +
        '</div><div class="fg chips" id="frI">' +
        list
          .map(
            (x, i) =>
              '<button type="button" data-i="' +
              i +
              '" aria-pressed="false">' +
              (x.ic ? esc(x.ic) + ' ' : '') +
              esc(x.t) +
              '</button>',
          )
          .join('') +
        '</div><div class="exF"><input class="tin" id="frN" maxlength="80" placeholder="' +
        tx('something else') +
        '" aria-label="' +
        tx('something else') +
        '"></div><div id="frMore" hidden><label class="frAt">' +
        tx('started at') +
        ' <input id="frT" ' +
        clockAttrs() +
        ' value="' +
        hm(from) +
        '"></label><div id="frM">' +
        took.h +
        '</div><div class="fg opts"><button type="button" class="p" id="frL">' +
        tx('Log it') +
        '<small>' +
        tx('counts in your stats') +
        '</small></button></div></div>'
      : '') +
    '<div class="lab">' +
    tx('When it is') +
    '</div>' +
    timingHTML(it, 'frAt') +
    '<div id="frLen">' +
    len.h +
    '</div><div class="fg opts"><button id="cx">' +
    tx('OK') +
    '</button><button id="frE">' +
    tx('Make it a task') +
    '<small>' +
    tx('give it a name of its own') +
    '</small></button><button id="frX">' +
    tx('Take it off the day') +
    '</button></div></div>'
  openSheet()
  box.scrollTop = 0
  len.bind($('frLen'))
  bindTiming(it, 'frAt')
  $('cx').onclick = closeSheet
  $('frE').onclick = () => openDur(it)
  $('frX').onclick = () => {
    const d = D(),
      at = d.items.indexOf(it)
    d.items.splice(at, 1)
    save()
    S.pendingRender = true
    closeSheet()
    showUndoToast(
      tx('Removed {name}', { name: title(it) }),
      () => {
        D().items.splice(at, 0, it)
        save()
        render()
      },
      'freeUndo',
    )
  }
  if (!today) return
  took.bind($('frM'))
  const name = $('frN') as unknown as HTMLInputElement
  let pick: CardTpl | null = null
  const ready = () => show($('frMore'), !!pick || !!name.value.trim())
  bindPressGroup('#frI button', b => {
    pick = list[+b.dataset.i!]
    name.value = ''
    ready()
  })
  name.oninput = () => {
    pick = null
    box.querySelectorAll('#frI button').forEach(b => b.setAttribute('aria-pressed', 'false'))
    ready()
  }
  const at = $('frT') as unknown as HTMLInputElement
  at.onchange = () => {
    if (at.value) from = atDate(at.value, viewDate())
  }
  $('frL').onclick = () => {
    const tpl = pick ?? { t: name.value.trim(), m: min, w: 'mid' as const, ic: '' }
    if (!tpl.t || isFreeTime(tpl)) return name.focus()
    // it can't have ended later than now
    log(it, tpl, Math.min(from, Date.now() - min * 60_000), min)
  }
}
