// The break that is running, said the same way wherever the plan is shown: its own calm look, the word, the time left
// and what comes next. (Focus has it large: now.ts.)
import { breakDef } from '../../core/breaks'
import { LIVE_DATE, D, isViewingToday, title } from '../../core/plan'
import { isRestOver, restRemaining, type RestState } from '../../core/play'
import { repsDoneOf } from '../../core/reps'
import { S } from '../../core/state'
import { fmt } from './now'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'

/** The break going on now, or none (also while it only asks whether to have one). */
export const breakNow = (): RestState | null =>
  S.rest && !S.rest.waiting && S.rest.date === LIVE_DATE && isViewingToday() && !S.drafting ? S.rest : null

/** What the break is called. */
export const breakWord = (r: RestState) => tx(r.kind === 'break' ? breakDef(r.breakKind).name : 'Break')

/** The line that stands for it in the tree, the timeline and the list. The time is filled in by `tickBreak`. */
export function breakRow(): string {
  const r = breakNow(),
    it = r && D().items.find(i => i.id === r.itemId)
  if (!r || !it) return ''
  const next =
    r.kind === 'rep'
      ? tx('round {n}/{m}', { n: Math.min(repsDoneOf(it) + 1, it.reps || 1), m: it.reps || 1 })
      : (it.ic ? it.ic + ' ' : '') + title(it)
  return (
    '<div class="onBreak" data-brk="' +
    esc(it.id) +
    '">' +
    breakDef(r.breakKind).icon +
    '<b>' +
    esc(breakWord(r)) +
    '</b><time></time><span>' +
    esc(tx('then {name}', { name: next })) +
    '</span></div>'
  )
}

/** The time left, in every line that says it. Called once a second and after every redraw. */
export function tickBreak() {
  const r = breakNow()
  document.querySelectorAll<HTMLElement>('.onBreak > time').forEach(e => {
    const s = r ? (isRestOver(r) ? tx('is over') : fmt(restRemaining(r))) : ''
    if (e.textContent !== s) e.textContent = s
  })
}
