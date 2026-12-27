// Safe 5-second Undo toast after completing a task in Play mode (reuses the existing snipToast UI).
import type { CheckItem, Item, Side } from '../../core/types'
import { isPlay, isRep, title } from '../../core/plan'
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
}

/** Capture pre-completion item state so Undo can restore prior reps, checklist state, and side safely. */
export function snapshotForUndo(it: Item, checksOverride?: CheckItem[]): DoneSnapshot {
  return {
    status: it.status,
    startAt: it.startAt,
    side: it.side,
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
  showUndoToast(
    tx('Done: {name}', { name: label }),
    () => {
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
    },
    'doneUndo',
  )
}
