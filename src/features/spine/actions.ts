// Doing things to cards: done, reps, undo, the timer.
import { taskBegins } from '../now/moments'
import { closePick } from '../timeline/pick'
import { isOptional } from '../../core/kind'
import { lastMustDo } from '../../core/answers'
import { feel } from '../../fx/feel'
import { doneWith, finishInside, insideOf, tickKid } from '../../core/inside'
import type { Item } from '../../core/types'
import {
  clockFor,
  D,
  DATE,
  cur,
  keepAfter,
  decidingNow,
  editing,
  finish,
  gap,
  isOpenTask,
  isPlay,
  isRep,
  isViewingPast,
  isViewingToday,
  lastDone,
  liveDay,
  rest,
  tOf,
  tid,
  title,
  waitsForStart,
} from '../../core/plan'
import { passMark, takeMark } from '../../core/doneBy'
import { isFreeTime } from '../../core/freetime'
import { asked, makeBreakRest, makeRepRest, resetDayClock, type RestState } from '../../core/play'
import { nextRep, tapRep, type RepResult } from '../../core/reps'
import { S } from '../../core/state'
import { asLive, clearRest, clearTimer, save, writeRest, writeTimer } from '../../core/store'
import { autoSideId, completedFlipSide } from '../../core/timeline'
import { q } from '../../core/util'
import { celebrateDay, celebrateTask } from '../../fx/celebrate'
import { unlockAudio } from '../../fx/sound'
import { render } from '../render'
import { beforeClock } from '../now/rounds'
import { tx } from '../settings/lang'
import { syncAlertSchedule, syncTabTitle } from '../now/alerts'
import { currentXP, popXP, xpForTodayItem } from '../xp/xp'
import { showNote, showUndoToast } from './rowfx'

/** Apply auto-side completion flip when a non-alternating auto-side mode is active. */
function applyDoneSide(it: Item) {
  const mode = autoSideId(S.set.autoSide)
  if (mode !== 'alt') it.side = completedFlipSide(it.side || 'R', mode)
}

/** Reset a finished item's completion timestamps and rep progress back to open (`todo`). */
export function resetToTodo(it: Item) {
  it.status = 'todo'
  delete it.doneAt
  delete it.early
  delete it.aft
  delete it.reported
  delete it.held
  delete it.logged
  takeMark(D(), it)
  it.startAt = null
  if (isRep(it)) {
    it.repsDone = 0
    it.repLog = []
  }
  if (it.goal) it.count = 0
}

/** Snapshot XP before completing `it` (handles `toggleCheck` setting `status = 'done'` right before `markDone`). */
function xpBeforeComplete(it: Item) {
  if (S.preview) return null
  if (it.status === 'done' && !it.doneAt) {
    it.status = 'todo'
    const snap = currentXP()
    it.status = 'done'
    return snap
  }
  return currentXP()
}

/** Pop earned weighted XP (rarity + reps + checklist + full-day/streak delta) and any level-up. */
function announceXP(it: Item, before: ReturnType<typeof currentXP> | null) {
  if (!before) return
  const after = currentXP()
  const delta = after.xp - before.xp
  const gained = delta > 0 ? delta : xpForTodayItem(it)
  if (gained > 0) popXP(gained, after.level > before.level ? after.level : false)
}

/** The clock belongs to the day as it is lived: nothing in Edit's copy of today starts or stops it. */
export function stopTimer() {
  if (editing()) return
  S.timer = null
  clearTimer()
  syncAlertSchedule()
  syncTabTitle()
}
/** Stop any running timer/rest and return today to "not started", keeping all tasks and completed reps. */
export function restartClock() {
  asLive(() => {
    stopTimer()
    stopRest()
    resetDayClock(liveDay())
    save()
  })
}
export function stopRest() {
  if (!S.rest || editing()) return
  S.rest = null
  clearRest()
  syncAlertSchedule()
  syncTabTitle()
}
export function startRest(r: RestState | null) {
  S.rest = r
  writeRest()
  syncAlertSchedule()
  syncTabTitle()
}
/** The break is over. The next one begins at `at`, in one go: a clock that is set twice is two starts in the log. */
export function dismissRest(startNextTimer = false, at = Date.now()) {
  const c = cur()
  if (startNextTimer && c && S.timer?.id !== tid(c)) {
    const from = Date.now()
    unlockAudio()
    // answered later than it was tapped: the clock runs from the answer on
    return beforeClock(c, () => endRest(true, at + Date.now() - from))
  }
  endRest(startNextTimer, at)
}
function endRest(startNextTimer: boolean, at: number) {
  stopRest()
  const c = cur()
  if (startNextTimer && c) {
    unlockAudio()
    planHolds()
    // after the break between two rounds the same task goes on
    if (S.timer?.id === tid(c)) S.timer.run ||= at
    else S.timer = { ...clockFor(c), run: at }
    writeTimer()
  }
  syncAlertSchedule()
  syncTabTitle()
  render()
}
/** A task of the running day is finished: ask whether to take the break or start the next one. Nothing starts by itself. */
function askNext() {
  const c = cur()
  if (c && (isPlay() || (isViewingToday() && D().startedAt)))
    startRest(asked(makeBreakRest(DATE, c, gap()) ?? makeBreakRest(DATE, { ...c, gb: 5 }, 5)))
  else stopRest()
}
/** Finishing is felt at once; the last must-do of the day is felt more (core/answers.ts). */
function celebrate(it: Item) {
  const d = D(),
    // after the big one nothing decides any more when the day is done
    past = (i: Item) =>
      i.prio !== 'anchor' &&
      d.doneAfter !== i.id &&
      d.items.some(x => x !== i && x.prio === 'anchor' && x.status === 'done' && !x.logged),
    counts = new Set(decidingNow(d.items.filter(i => isOpenTask(i))).open),
    as = (i: Item) => ({
      optional:
        isOptional(i) || isFreeTime(i) || (i.status === 'todo' ? !counts.has(i) : i === it && past(i)),
      status: i.status,
    })
  if (
    lastMustDo(
      as(it),
      D()
        .items.filter(i => !i.draft && !i.parent)
        .map(as),
    )
  )
    celebrateDay()
  else celebrateTask()
}

/** Edit plans the day: something new is ticked in Play. Says so, and returns true, when that is tried there. Taking a tick
 *  back, or a finished task off the day, works in Edit too (undo and takeOff). */
export function noTick(): boolean {
  if (!editing()) return false
  feel('no')
  showNote(tx('Edit is for planning. Tick things off in Play.'))
  return true
}

export function markDone(it: Item) {
  if (noTick()) return
  const before = xpBeforeComplete(it)
  keepAfter(it)
  S.justDone.add(it.id)
  const wasCur = cur()?.id === it.id
  it.status = 'done'
  it.doneAt = Date.now()
  finishInside(it, D().items, it.doneAt)
  passMark(D(), it)
  applyDoneSide(it)
  if (isRep(it)) it.repsDone = it.reps
  if (!D().startedAt || !wasCur) {
    it.early = true
    it.startAt = null
  }
  if (wasCur || tOf(it)) stopTimer()
  if (wasCur) askNext()
  else stopRest()
  save()
  render()
  celebrate(it)
  announceXP(it, before)
}
/** After any rep change from core/reps.ts: finish the card if it's complete, then save and redraw. */
export function applyRep(it: Item, r: RepResult) {
  if (r === 'none' || r === 'locked') return
  if (r === 'completed') finishRead(it)
  if (tOf(it)) stopTimer()
  save()
  render()
}
export function setRep(it: Item, k: number) {
  if (noTick()) return
  const had = it.repsDone || 0,
    r = tapRep(it, k)
  // the last set is the task itself: finishRead answers for it
  if (r === 'changed') {
    if ((it.repsDone || 0) > had) celebrateTask()
    else feel('undone')
  }
  applyRep(it, r)
}
export function finishRead(it: Item) {
  // fewer sets than are done already: in Edit it only says so, nothing was finished just now
  if (editing()) {
    it.repsDone = it.reps
    it.status = 'done'
    it.doneAt = Date.now()
    return
  }
  const before = xpBeforeComplete(it)
  keepAfter(it)
  S.justDone.add(it.id)
  const wasCur = cur()?.id === it.id
  it.repsDone = it.reps
  it.status = 'done'
  it.doneAt = Date.now()
  finishInside(it, D().items, it.doneAt)
  passMark(D(), it)
  applyDoneSide(it)
  if (!D().startedAt || !wasCur) {
    it.early = !wasCur
  }
  celebrate(it)
  announceXP(it, before)
}
export function repDone(it: Item) {
  if (noTick()) return
  stopTimer()
  const r = nextRep(it)
  if (r === 'none' || r === 'locked') return
  // the last set is the task itself: finishRead answers for it
  if (r !== 'completed') celebrateTask()
  if (r === 'completed') {
    finishRead(it)
    askNext()
  } else if (isPlay() || (isViewingToday() && D().startedAt)) {
    startRest(asked(makeRepRest(DATE, it, rest(it))))
  } else {
    stopRest()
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
  feel('no')
}
/** Refuse an edit on a leaf: shake it and say why in a short note on the card. */
export function refuse(r: HTMLElement, why: string) {
  nope(r)
  const it = q('.it', r)
  if (!it) return
  q('.ltip', it)?.remove()
  const t = document.createElement('div')
  t.className = 'ltip'
  t.setAttribute('role', 'status')
  t.textContent = why
  it.appendChild(t)
  setTimeout(() => t.remove(), 2600)
}
/** Can this finished task be opened again here? In Edit any one can; in Play only the one finished last. */
export const canReopen = (it: Item) =>
  it.status === 'done' && !isViewingPast() && (editing() || lastDone()?.id === it.id)

/** The tasks as they are now, and what puts them back like that again. */
function before(items: Item[]) {
  const day = D(),
    order = day.items.map(i => i.id),
    was = items.map(i => [i, JSON.stringify(i)] as const)
  return () => {
    const now = D().items
    for (const [i, json] of was) {
      const it = now.find(x => x.id === i.id) || (now.push(i), i),
        old = JSON.parse(json) as Item
      for (const k of Object.keys(it)) if (!(k in old)) delete (it as unknown as Record<string, unknown>)[k]
      Object.assign(it, old)
    }
    const at = new Map(order.map((id, n) => [id, n]))
    now.sort((a, b) => (at.get(a.id) ?? 1e4) - (at.get(b.id) ?? 1e4))
    save()
    S.rowCache.clear()
    render()
  }
}

/** Not done after all: it is open again, and so is what was finished along with it. Its measured time stays in history. */
export function undo(it: Item) {
  const items = D().items,
    along = doneWith(it, items),
    back = before([it, ...along])
  for (const k of along) tickKid(k, false, 0)
  resetToTodo(it)
  if (editing()) {
    // finished tasks stand on top: this one is the first of the open ones now
    const last = items.reduce((at, i, n) => (i.status === 'done' && !i.parent ? n : at), -1),
      from = items.indexOf(it)
    if (from < last) items.splice(last, 0, ...items.splice(from, 1))
    save()
    render()
    return showUndoToast(tx('{name} is open again', { name: title(it) }), back, 'reopenUndo')
  }
  if (S.timer) stopTimer()
  stopRest()
  save()
  render()
}

/** Take a task off the day in one tap, with what is inside it, and a few seconds to undo. What was timed stays in history. */
export function takeOff(it: Item) {
  const inside = insideOf(it, D().items),
    back = before([it, ...inside])
  for (const i of [it, ...inside]) {
    i.status = 'dropped'
    i.droppedAt = Date.now()
    if (tOf(i)) stopTimer()
  }
  save()
  render()
  showUndoToast(tx('Removed {name}', { name: title(it) }), back, 'snipUndo')
}
/** Until the first clock of the day runs the plan moves along with the time. From then on it is the one to hold to. */
function planHolds() {
  const d = D()
  if (waitsForStart(d) && d.plannedEnd) d.plannedEnd = finish().end
}
/** The clock of the task whose turn it is begins now. */
export function runClock(c: Item) {
  if (cur()?.id !== c.id || S.timer?.id === tid(c)) return
  unlockAudio()
  closePick()
  planHolds()
  if (S.rest?.itemId === c.id) stopRest()
  S.timer = clockFor(c)
  clockChanged()
  taskBegins()
}
export function toggleTimer() {
  const c = cur()
  if (!c) return
  unlockAudio()
  if (S.timer?.id !== tid(c)) return beforeClock(c, () => runClock(c))
  if (S.rest?.itemId === c.id) stopRest()
  if (S.timer.run) {
    S.timer.acc += Date.now() - S.timer.run
    S.timer.run = null
  } else S.timer.run = Date.now()
  clockChanged()
  if (S.timer?.run) {
    closePick()
    taskBegins()
  }
}
function clockChanged() {
  writeTimer()
  syncAlertSchedule()
  syncTabTitle()
  render()
}
