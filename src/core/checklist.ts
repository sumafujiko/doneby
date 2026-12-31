// Checklist logic on leaves (an alternative to reps): pure data operations, zero DOM.
// Only type imports here, so `node --test` can run this file directly.
import type { Item } from './types'

export type CheckResult = 'none' | 'changed' | 'completed' | 'reopened'

const isRep = (x: Item | null | undefined) =>
  !!x && ((x.k === 'read' && x.reps == null) || (x.reps || 0) > 0 || (x.repsDone || 0) > 0)

function reopen(it: Item) {
  it.status = 'todo'
  delete it.doneAt
  delete it.early
  delete it.reported
  it.startAt = null
}

/** True when the card has at least one checklist step (and is not a rep card). */
export const hasChecks = (it: Item | null | undefined): boolean =>
  !!it && !isRep(it) && Array.isArray(it.checks) && it.checks.length > 0

/** Number of ticked steps. A finished card counts all steps as done. */
export function checksDone(it: Item | null | undefined): number {
  if (!hasChecks(it)) return 0
  if (it!.status === 'done') return it!.checks!.length
  return it!.checks!.filter(c => !!c.ok).length
}

/** Progress from 0 to 1. Reaches 1 when all steps are ticked or the card is done. */
export function checksProgress(it: Item | null | undefined): number {
  if (!hasChecks(it)) return 0
  if (it!.status === 'done') return 1
  return Math.min(1, checksDone(it) / it!.checks!.length)
}

/** Append a checklist step. No-op on rep cards or empty/whitespace text. */
export function addCheck(it: Item, text: string): boolean {
  if (!it || isRep(it)) return false
  const t = text.trim()
  if (!t) return false
  it.checks = it.checks || []
  it.checks.push({ t })
  return true
}

/** Remove checklist step at `idx`. Cleans up `it.checks` when empty. */
export function removeCheck(it: Item, idx: number): boolean {
  if (!it || !Array.isArray(it.checks) || idx < 0 || idx >= it.checks.length) return false
  it.checks.splice(idx, 1)
  if (!it.checks.length) delete it.checks
  return true
}

/**
 * Toggle checklist step at `idx`.
 * - Ticking the last unchecked step marks `it.status = 'done'` and returns `'completed'`.
 * - Unticking a step on a done card reopens it cleanly and returns `'reopened'`.
 */
export function toggleCheck(it: Item, idx: number): CheckResult {
  if (!hasChecks(it) || it.status === 'dropped') return 'none'
  const checks = it.checks!
  if (idx < 0 || idx >= checks.length) return 'none'

  if (it.status === 'done') {
    for (let i = 0; i < checks.length; i++) {
      if (i === idx) delete checks[i].ok
      else checks[i].ok = true
    }
    reopen(it)
    return 'reopened'
  }

  if (checks[idx].ok) delete checks[idx].ok
  else checks[idx].ok = true

  if (checks.every(c => !!c.ok)) {
    it.status = 'done'
    return 'completed'
  }
  return 'changed'
}
