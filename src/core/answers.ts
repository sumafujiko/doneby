// How doneby answers: the same short vibration for the same thing, everywhere. What each answer looks like and says is
// written down in docs/SPEC.md, "Answers". Pure, zero-DOM.

export type Answer =
  /** a task or set is finished */
  | 'done'
  /** the last must-do of the day is finished */
  | 'big'
  /** put away, added, changed */
  | 'saved'
  | 'undone'
  /** it can't be done here: the thing shakes and one line says why */
  | 'no'
  /** something was picked up with a finger and can be moved */
  | 'hold'
  /** one step while dragging or resizing */
  | 'step'
  /** time is up */
  | 'alarm'

/** Milliseconds on, off, on… Finishing is the strongest answer to a tap; saving is only just felt. */
export const BUZZ: Record<Answer, readonly number[]> = {
  done: [18, 45, 28],
  big: [22, 50, 22, 50, 70],
  saved: [8],
  undone: [8, 60, 8],
  no: [30, 40, 30],
  hold: [12],
  step: [6],
  alarm: [300, 120, 300, 120, 300],
}

interface Finished {
  /** optional tasks and free time never hold the day up */
  optional: boolean
  status: string
}
/** Was that the last must-do? Only when there was more than one: a single task is no whole day. */
export function lastMustDo(just: Finished, all: readonly Finished[]): boolean {
  const musts = all.filter(i => !i.optional && i.status !== 'dropped')
  return !just.optional && musts.length > 1 && musts.every(i => i.status === 'done')
}
