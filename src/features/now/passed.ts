// Says which tasks lost a time that has gone by, when a plan was put on today (core/ahead.ts).
import type { Passed } from '../../core/ahead'
import { title } from '../../core/plan'
import { tx } from '../settings/lang'
import { showNote } from '../spine/rowfx'

export function sayPassed(passed: Passed[]) {
  if (!passed.length) return
  const names = passed.map(p => title(p.item)).join(', ')
  setTimeout(
    () => showNote(tx('{names}: that time is over, so it comes when it is its turn.', { names })),
    60,
  )
}
