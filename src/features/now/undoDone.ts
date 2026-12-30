// Safe 5-second Undo toast after completing a task in Play mode (reuses the existing snipToast UI).
import type { CheckItem, Item, Side } from '../../core/types'
import { isPlay, isRep, title } from '../../core/plan'
import { usualOf } from '../../core/learn'
import { moduleIdOf } from '../../core/modules'
import { askOverrun, overrunOf } from './overrun'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { render } from '../render'
import { stopRest, stopTimer } from '../spine/actions'
import { showUndoToast } from '../spine/rowfx'
import { tx } from '../settings/lang'

export interface DoneSnapshot {
  status: Item['status']
  startAt?: number | null
  side?: Side
  repsDone?: number
  repLog?: number[]
  checks?: CheckItem[]
  /** what this activity usually took before */
  usual?: number
}

/** Capture pre-completion item state so Undo can restore prior reps, checklist state, and side safely. */
export function snapshotForUndo(it: Item, checksOverride?: CheckItem[]): DoneSnapshot {
  return {
    status: it.status,
    startAt: it.startAt,
    side: it.side,
    usual: usualOf(moduleIdOf(it))?.usual,
    repsDone: it.repsDone,
    repLog: it.repLog ? [...it.repLog] : undefined,
    checks: checksOverride
      ? checksOverride.map(x => ({ ...x }))
      : it.checks
        ? it.checks.map(x => ({ ...x }))
        : undefined,
  }
}

/** Show a 5-second Undo toast when a card finishes in Play mode. */
export function showPlayDoneUndo(it: Item, snap: DoneSnapshot) {
  if (!isPlay() || it.status !== 'done') return
  const raw = title(it)
  const label = raw.length > 26 ? raw.slice(0, 25).trimEnd() + '…' : raw
  const undo = () => {
    it.status = snap.status === 'done' ? 'todo' : snap.status
    delete it.doneAt
    delete it.early
    it.startAt = snap.startAt ?? null
    if (snap.side !== undefined) it.side = snap.side
    else delete it.side
    if (isRep(it)) {
      it.repsDone = snap.repsDone ?? 0
      it.repLog = snap.repLog ? [...snap.repLog] : []
    }
    if (snap.checks) it.checks = snap.checks.map(x => ({ ...x }))
    if (S.timer) stopTimer()
    stopRest()
    save()
    render()
  }
  const over = overrunOf(it)
  if (over) return askOverrun(it, over, undo)
  // an open task taught the app something: one quiet line
  const u = it.kind === 'open' ? usualOf(moduleIdOf(it))?.usual : undefined
  showUndoToast(
    u && u !== snap.usual
      ? tx('Done. {name} now usually {n}m', { name: label, n: u })
      : tx('Done: {name}', { name: label }),
    undo,
    'doneUndo',
  )
}
