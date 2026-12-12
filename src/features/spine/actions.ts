import { q } from '../../core/util'
// Doing things to cards: done, reps, undo, the timer.
import type { Item } from '../../core/types'
import { D, DATE, cur, isRep, tOf, tid } from '../../core/plan'
import { S } from '../../core/state'
import { clearTimer, save, writeTimer } from '../../core/store'
import { ding, unlockAudio } from '../../fx/sound'
import { render } from '../render'

export function stopTimer() {
  S.timer = null
  clearTimer()
}
export function advance() {
  const n = cur()
  if (n && !n.startAt) n.startAt = Date.now()
}
export function markDone(it: Item) {
  S.justDone.add(it.id)
  ding()
  const wasCur = cur()?.id === it.id
  it.status = 'done'
  it.doneAt = Date.now()
  if (isRep(it)) it.repsDone = it.reps
  if (!D().startedAt || !wasCur) {
    it.early = true
    it.startAt = null
  } else if (!it.startAt) it.startAt = it.doneAt
  if (wasCur || tOf(it)) stopTimer()
  advance()
  save()
  render()
}
export function setRep(it: Item, k: number) {
  const rd = it.repsDone || 0
  if (k < rd - 1) return
  if (k < rd) {
    it.repsDone = k
    it.repLog = (it.repLog || []).slice(0, k)
    if (it.status === 'done') {
      it.status = 'todo'
      delete it.doneAt
    }
  } else {
    it.repsDone = k + 1
    it.repLog = it.repLog || []
    while (it.repLog.length < k + 1) it.repLog.push(Date.now())
    if (it.repsDone! >= it.reps!) finishRead(it)
  }
  if (tOf(it)) stopTimer()
  save()
  render()
}
export function finishRead(it: Item) {
  S.justDone.add(it.id)
  ding()
  const wasCur = cur()?.id === it.id
  it.repsDone = it.reps
  it.status = 'done'
  it.doneAt = Date.now()
  if (!D().startedAt || !wasCur) {
    it.early = !wasCur
  }
  if (!it.startAt && !it.early) it.startAt = it.doneAt
  advance()
}
export function repDone(it: Item) {
  it.repsDone = (it.repsDone || 0) + 1
  ;(it.repLog = it.repLog || []).push(Date.now())
  stopTimer()
  if (it.repsDone! >= it.reps!) {
    it.status = 'done'
    it.doneAt = Date.now()
    if (!it.startAt) it.startAt = it.doneAt
    advance()
  }
  save()
  render()
}
export function nope(r: HTMLElement) {
  const it = q('.it', r)
  if (S.RM || !it) return
  it.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-7px)' },
      { transform: 'translateX(6px)' },
      { transform: 'translateX(-4px)' },
      { transform: 'none' },
    ],
    { duration: 360, easing: 'ease-out' },
  )
  try {
    navigator.vibrate && navigator.vibrate([30, 40, 30])
  } catch (e) {}
}
export function undo(it: Item) {
  it.status = 'todo'
  delete it.doneAt
  delete it.early
  it.startAt = null
  if (isRep(it)) {
    it.repsDone = 0
    it.repLog = []
  }
  if (S.timer) stopTimer()
  save()
  render()
}
export function toggleTimer() {
  const c = cur()
  if (!c) return
  unlockAudio()
  if (!S.timer || S.timer.id !== tid(c))
    S.timer = { date: DATE, id: tid(c), acc: 0, run: Date.now(), rang: false }
  else if (S.timer.run) {
    S.timer.acc += Date.now() - S.timer.run
    S.timer.run = null
  } else S.timer.run = Date.now()
  writeTimer()
  render()
}
