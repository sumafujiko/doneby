// In one go, or in rounds of focus with short breaks: the person's choice, never the app's. Asked the first time a long
// task of an activity begins; the answer is kept for that activity (Settings.inRounds) and changed with one tap in the task.
import { canRound, inRounds, info } from '../../core/plan'
import { moduleIdOf } from '../../core/modules'
import { pomoLens } from '../../core/pomodoro'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import type { Item } from '../../core/types'
import { $, esc } from '../../core/util'
import { syncAlertSchedule } from './alerts'
import { render } from '../render'
import { tx } from '../settings/lang'
import { stopRest } from '../spine/actions'
import { box, closeSheet, openSheet } from '../sheets/sheet'

/** From this many minutes on it is worth asking. */
export const LONG = 50

function keep(it: Item, yes: boolean) {
  S.set.inRounds = { ...S.set.inRounds, [moduleIdOf(it)]: yes }
  // taken out of its rounds while it runs: the clock goes on as one
  if (!yes && S.timer?.id.split('#')[0] === it.id) delete S.timer.rounds
  if (!yes && it.held) delete it.held.rounds
  // and the break between two rounds is over with them
  if (!yes && S.rest?.itemId === it.id && S.rest.kind === 'rep') stopRest()
  saveSet()
  syncAlertSchedule()
}

/** A long task has just begun: its clock runs already, so nothing waits for the answer. Closed, it is asked next time. */
export function askRounds(it: Item) {
  if (it.m < LONG || !canRound(it) || S.set.inRounds?.[moduleIdOf(it)] !== undefined || S.edit) return
  const n = pomoLens(S.set.pomo).focus
  box.innerHTML =
    '<h4>' +
    (it.ic ? '<span aria-hidden="true">' + esc(it.ic) + '</span> ' : '') +
    esc(info(it).t) +
    '</h4><p class="askQ">' +
    esc(tx('In one go, or in rounds of {n} minutes with short breaks?', { n })) +
    '</p><p class="hint">' +
    esc(tx('Short breaks make it easier to stay focused for a long time.')) +
    '</p><div class="fg opts"><button type="button" id="rnOne">' +
    esc(tx('In one go')) +
    '</button><button type="button" id="rnMany">' +
    esc(tx('In rounds')) +
    '</button></div><p class="hint">' +
    esc(
      tx(
        'The clock is running. Your answer also counts for the next time, and you can change it in the task.',
      ),
    ) +
    '</p>'
  openSheet()
  const pick = (yes: boolean) => () => {
    keep(it, yes)
    S.pendingRender = true
    closeSheet()
  }
  $('rnOne').onclick = pick(false)
  $('rnMany').onclick = pick(true)
}

/** The choice in the task itself; '' for a task that is too short for it. */
export const roundsHTML = (it: Item, label = '<div class="lab">' + esc(tx('how')) + '</div>') =>
  it.status === 'todo' && canRound(it)
    ? label +
      '<div class="timing rnds"><button type="button" data-rn="" aria-pressed="' +
      !inRounds(it) +
      '">' +
      esc(tx('in one go')) +
      '</button><button type="button" data-rn="1" aria-pressed="' +
      inRounds(it) +
      '">' +
      esc(tx('rounds of {n} min', { n: pomoLens(S.set.pomo).focus })) +
      '</button></div>'
    : ''
export function bindRounds(it: Item, root: ParentNode) {
  const all = root.querySelectorAll<HTMLElement>('[data-rn]')
  all.forEach(
    b =>
      (b.onclick = () => {
        keep(it, !!b.dataset.rn)
        all.forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        render()
      }),
  )
}
