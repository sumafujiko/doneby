// "Start from now": the unfinished tasks run on from this moment. What is done stays done and fixed times stay put;
// a fixed time that is over, or that something else is still running into, is pointed out, here and on the task.
import { finish, D, cur, isPlay, isViewingToday, pinIssues, project, tid, title, todo } from '../../core/plan'
import { S } from '../../core/state'
import { save, writeTimer } from '../../core/store'
import { hm } from '../../core/time'
import type { Item } from '../../core/types'
import { $, esc } from '../../core/util'
import { syncAlertSchedule, syncTabTitle } from '../now/alerts'
import { render } from '../render'
import { tx } from '../settings/lang'
import { closePopover, openPopover } from '../sheets/popover'
import { openDur } from '../sheets/sheet'
import { stopTimer } from './actions'
import { showUndoToast } from './rowfx'

type Issue = ReturnType<typeof pinIssues>[string]
/** What is wrong with a task's fixed time, in a few words. */
export const issueText = (w: Issue) =>
  w.kind === 'passed'
    ? tx('{t} has passed', { t: hm(w.at) })
    : w.by
      ? tx('clashes: {name} runs until {t}', { name: title(w.by), t: hm(w.until) })
      : tx('clashes: starts at {t}', { t: hm(w.until) })

const isFixed = (i: Item) => typeof i.at === 'number'

export function startFromNow() {
  const d = D()
  if (!isViewingToday() || isPlay() || !todo().length) return
  const was = { planStart: d.planStart, plannedEnd: d.plannedEnd, timer: S.timer && { ...S.timer } }
  delete d.planStart
  // a timer that ran out while its task isn't finished starts again; one still going is that task being done
  const c = cur()
  if (c && S.timer?.id === tid(c)) {
    const run = S.timer.acc + (S.timer.run ? Date.now() - S.timer.run : 0)
    if (run >= c.m * 60_000) {
      S.timer = { ...S.timer, acc: 0, run: S.timer.run && Date.now(), warned: false, rang: false }
      writeTimer()
      c.startAt = Date.now()
    }
  }
  if (d.startedAt) d.plannedEnd = finish().end
  const redraw = () => {
    save()
    S.rowCache.clear()
    S.scanNext = true
    syncAlertSchedule()
    syncTabTitle()
    render()
  }
  redraw()
  const undo = () => {
    if (was.planStart) d.planStart = was.planStart
    if (was.plannedEnd) d.plannedEnd = was.plannedEnd
    if (was.timer) {
      S.timer = was.timer
      writeTimer()
    } else stopTimer()
    redraw()
  }
  const flow = todo().filter(i => !isFixed(i)),
    msg = flow.length
      ? tx(flow.length === 1 ? '1 task now runs from {t}' : '{n} tasks now run from {t}', {
          n: flow.length,
          t: hm(Date.now()),
        })
      : tx('Every task left has a fixed time, so nothing moved')
  const bad = todo().filter(i => pinIssues()[i.id])
  if (!bad.length) return showUndoToast(msg, undo)
  showIssues($('fromNow'), bad, msg, undo)
}

/** The fixed times that need a decision, each with its ways out. */
function showIssues(anchor: HTMLElement | null, items: Item[], msg = '', undo?: () => void) {
  const all = pinIssues()
  const body = openPopover(anchor, {
    id: 'fixed-times',
    label: tx('fixed times'),
    width: 340,
    html:
      (msg ? '<h4>' + esc(msg) + '</h4><p>' + esc(tx('Fixed times stay where they are.')) + '</p>' : '') +
      items
        .filter(i => all[i.id])
        .map(
          i =>
            '<div class="fxRow" data-id="' +
            esc(i.id) +
            '"><b>' +
            esc(title(i)) +
            ' · ' +
            hm(i.at) +
            '</b><span class="pinW">' +
            esc(issueText(all[i.id])) +
            '</span><div class="fxActs"><button type="button" data-a="flow">' +
            esc(tx('Let it move')) +
            '</button><button type="button" data-a="time">' +
            esc(tx('Change the time')) +
            '</button></div></div>',
        )
        .join('') +
      (undo ? '<button type="button" class="fxUndo">' + esc(tx('Undo')) + '</button>' : ''),
  })
  body.querySelectorAll<HTMLButtonElement>('.fxActs button').forEach(b => {
    b.onclick = () => {
      const row = b.closest<HTMLElement>('.fxRow')!,
        it = D().items.find(i => i.id === row.dataset.id)
      if (!it) return
      if (b.dataset.a === 'time') {
        closePopover(false)
        openDur(it)
        return document.getElementById('eAt')?.focus()
      }
      delete it.at
      save()
      render()
      row.remove()
      if (!body.querySelector('.fxRow')) closePopover()
    }
  })
  const u = body.querySelector<HTMLButtonElement>('.fxUndo')
  if (u)
    u.onclick = () => {
      closePopover(false)
      undo!()
    }
}

/** The warning on a leaf: tap it (edit mode) for what can be done about it. */
export function bindPinWarning(r: HTMLElement, it: Item) {
  const b = r.querySelector<HTMLElement>('.nm > button.pinW')
  if (b)
    b.onclick = e => {
      e.stopPropagation()
      showIssues(b, [it])
    }
}
export const pinWarningHTML = (w: Issue | undefined, edit: boolean) =>
  !w
    ? ''
    : edit
      ? '<button type="button" class="pinW">' + esc(issueText(w)) + '</button>'
      : '<span class="pinW">' + esc(issueText(w)) + '</span>'
