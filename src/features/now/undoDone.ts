// Safe 5-second Undo toast after completing a task in Play mode (reuses the existing snipToast UI).
import { takeMark } from '../../core/doneBy'
import { doneWith, tickKid } from '../../core/inside'
import type { CheckItem, Item, Side, Timer } from '../../core/types'
import { D, isPlay, isRep, keepClock, tid, title } from '../../core/plan'
import { toggleCheck } from '../../core/checklist'
import { usualOf } from '../../core/learn'
import { moduleIdOf } from '../../core/modules'
import { askLength, needsAsking } from '../details/howLong'
import { askOverrun, overrunOf } from './overrun'
import { S } from '../../core/state'
import { save, writeTimer } from '../../core/store'
import { render } from '../render'
import { markDone, noTick, repDone, stopRest, stopTimer } from '../spine/actions'
import { showUndoToast } from '../spine/rowfx'
import { tx } from '../settings/lang'

export interface DoneSnapshot {
  status: Item['status']
  startAt?: number | null
  side?: Side
  repsDone?: number
  reps?: number
  repLog?: number[]
  checks?: CheckItem[]
  /** the clock that ran, to go on with */
  clock?: (() => Timer) | null
  /** what this activity usually took before */
  usual?: number
}

/** Capture pre-completion item state so Undo can restore prior reps, checklist state, and side safely. */
export function snapshotForUndo(it: Item, checksOverride?: CheckItem[]): DoneSnapshot {
  return {
    status: it.status,
    startAt: it.startAt,
    side: it.side,
    clock: S.timer?.id === tid(it) ? keepClock() : null,
    usual: usualOf(moduleIdOf(it))?.usual,
    repsDone: it.repsDone,
    reps: it.reps,
    repLog: it.repLog ? [...it.repLog] : undefined,
    checks: checksOverride
      ? checksOverride.map(x => ({ ...x }))
      : it.checks
        ? it.checks.map(x => ({ ...x }))
        : undefined,
  }
}

/**
 * Tick (or untick) one step of a task's checklist. The last one finishes the task, with an Undo that opens that step
 * again. The one way to do it, from the tree, the NOW card or the task's sheet, in play and while planning.
 */
export function tickStep(it: Item, idx: number) {
  if (noTick()) return 'none' as const
  const before = it.checks?.map(x => ({ ...x })),
    res = toggleCheck(it, idx)
  if (res === 'none') return res
  if (res === 'completed') {
    it.status = 'todo'
    takeMark(D(), it)
    const snap = snapshotForUndo(it, before)
    markDone(it)
    showPlayDoneUndo(it, snap, true)
    return res
  }
  if (res === 'reopened') {
    if (S.timer) stopTimer()
    stopRest()
  }
  save()
  render()
  return res
}

/** A tap on Done or on a task's box: the task, or one of its sets, is done, with Undo. */
export function finishWithUndo(it: Item) {
  const snap = snapshotForUndo(it)
  if (isRep(it)) repDone(it)
  else markDone(it)
  showPlayDoneUndo(it, snap)
}

/** Enough of it: what was done of its rounds counts, and the task is finished with that. With Undo. */
export function stopHere(it: Item) {
  const snap = snapshotForUndo(it)
  it.reps = it.repsDone
  it.stoppedEarly = true
  markDone(it)
  showPlayDoneUndo(it, snap, true)
}

/** Show a 5-second Undo toast when a card finishes in Play mode (`always`: while planning too). */
export function showPlayDoneUndo(it: Item, snap: DoneSnapshot, always = false) {
  // a set, with more to come
  const set = it.status !== 'done' && isRep(it) && (it.repsDone || 0) > (snap.repsDone || 0)
  if (!(always || isPlay()) || (it.status !== 'done' && !set)) return
  const raw = title(it)
  const label = raw.length > 26 ? raw.slice(0, 25).trimEnd() + '…' : raw
  const along = set ? [] : doneWith(it, D().items)
  const undo = () => {
    for (const k of along) tickKid(k, false, 0)
    it.status = snap.status === 'done' ? 'todo' : snap.status
    delete it.doneAt
    delete it.early
    delete it.reported
    it.startAt = snap.startAt ?? null
    if (snap.side !== undefined) it.side = snap.side
    else delete it.side
    if (isRep(it)) {
      if (it.reps !== snap.reps) delete it.stoppedEarly
      it.reps = snap.reps
      it.repsDone = snap.repsDone ?? 0
      it.repLog = snap.repLog ? [...snap.repLog] : []
    }
    if (snap.checks) it.checks = snap.checks.map(x => ({ ...x }))
    if (S.timer) stopTimer()
    stopRest()
    save()
    // it was never done, so its clock goes on from there
    if (snap.clock) {
      S.timer = snap.clock()
      writeTimer()
    }
    render()
  }
  if (set)
    return showUndoToast(tx('Round {n} done: {name}', { n: it.repsDone || 0, name: label }), undo, 'doneUndo')
  if (needsAsking(it)) return askLength(it, undo)
  const over = overrunOf(it)
  if (over) return askOverrun(it, over, undo)
  // an open task taught the app something: one quiet line
  const u = it.kind === 'open' ? usualOf(moduleIdOf(it))?.usual : undefined
  showUndoToast(
    u && u !== snap.usual
      ? tx('Done. {name} now usually {n}m', { name: label, n: u })
      : tx('Done: {name}', { name: [label, ...along.map(title)].join(' + ') }),
    undo,
    'doneUndo',
  )
}
