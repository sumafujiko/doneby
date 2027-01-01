// The row of buttons that adds or removes a task's parts in one tap (core/parts.ts), and the fields of the ones it has.
// Shared by the list's editor and the edit sheet.
import { findModule, moduleIdOf } from '../core/modules'
import { addPart, hasPart, removePart, restoreParts, saveParts, type Part } from '../core/parts'
import { D } from '../core/plan'
import { save } from '../core/store'
import type { Item } from '../core/types'
import { esc } from '../core/util'
import { render } from './render'
import { tx } from './settings/lang'
import { showUndoToast } from './spine/rowfx'

const NAMES: Record<Part, string> = { sets: 'rounds', counter: 'counter', details: 'details' }
export const PART_LIST: Part[] = ['sets', 'counter', 'details']
/** the task whose empty details are open, waiting for a first one */
let detailsFor = ''

export const shows = (it: Item, p: Part) => hasPart(it, p) || (p === 'details' && detailsFor === it.id)

export const partsHTML = (it: Item) =>
  '<div class="parts" role="group" aria-label="' +
  esc(tx('Parts of this task')) +
  '">' +
  PART_LIST.map(p => {
    const on = shows(it, p),
      name = tx(NAMES[p])
    return (
      '<button type="button" data-p="' +
      p +
      '" aria-pressed="' +
      on +
      '" aria-label="' +
      esc(tx(on ? 'Remove {name}' : 'Add {name}', { name })) +
      '">' +
      (on ? esc(name) + ' <i aria-hidden="true">✕</i>' : '+ ' + esc(name)) +
      '</button>'
    )
  }).join('') +
  '</div>'

/** The counter's goal and unit ("50 cards"). */
export const counterHTML = (it: Item) =>
  '<div class="cntF"><input class="ptGoal" type="number" min="1" max="9999" inputmode="numeric" value="' +
  (it.goal || '') +
  '" aria-label="' +
  esc(tx('Counter goal')) +
  '"><input class="ptUnit" maxlength="24" value="' +
  esc(it.unit || '') +
  '" aria-label="' +
  esc(tx('Counter unit')) +
  '" placeholder="' +
  esc(tx('cards')) +
  '"></div>'

/** `redraw` shows the editor again after a part came or went; `why` says why one can't. */
export function bindParts(
  host: HTMLElement,
  it: Item,
  redraw: (added?: Part) => void,
  why: (text: string) => void,
) {
  host.querySelectorAll<HTMLButtonElement>('.parts button').forEach(b => {
    b.onclick = () => {
      const p = b.dataset.p as Part,
        had = hasPart(it, p),
        was = saveParts(it)
      if (p === 'details' && !had) {
        detailsFor = detailsFor === it.id ? '' : it.id
        return redraw(detailsFor ? p : undefined)
      }
      const m = findModule(moduleIdOf(it)),
        r = had ? removePart(it, p) : addPart(it, p as 'sets' | 'counter', m)
      if (r === 'ticked') return why(tx('finished rounds stay'))
      if (r === 'finished') return why(tx('finished: undo it first to change it'))
      if (r === 'none') return
      detailsFor = ''
      save()
      render()
      redraw(had ? undefined : p)
      // what goes away can come back
      if (had || was.goal || was.reps)
        showUndoToast(
          tx('{part} removed', { part: tx(NAMES[had ? p : was.reps ? 'sets' : 'counter']) }),
          () => {
            if (!D().items.includes(it)) return
            restoreParts(it, was)
            save()
            render()
            if (host.querySelector('.parts')) redraw()
          },
        )
    }
  })
  const goal = host.querySelector<HTMLInputElement>('.ptGoal'),
    unit = host.querySelector<HTMLInputElement>('.ptUnit')
  if (goal)
    goal.onchange = () => {
      const v = Math.round(+goal.value)
      if (v >= 1 && v <= 9999) it.goal = v
      goal.value = String(it.goal)
      save()
      render()
    }
  if (unit)
    unit.onchange = () => {
      it.unit = unit.value.trim() || undefined
      save()
      render()
    }
}
