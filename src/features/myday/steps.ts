// The list in the centre of the first three steps of My day: what was done, what is to come, which one is the big one.
// Icon and name, nothing more; the times come in the fourth step, where the list is the timeline (timeline/live.ts).
import { kindOf } from '../../core/filter'
import { keepColour, ownColour } from '../../core/colours'
import { paint, setBig, usualBig } from '../../core/doneBy'
import { isInside } from '../../core/inside'
import { D, LIVE_DATE, decides, title } from '../../core/plan'
import { isPutIn } from '../../core/sense'
import { S } from '../../core/state'
import { listDays, saveSet } from '../../core/store'
import { tierOf } from '../../core/themes'
import { hm } from '../../core/time'
import type { Item } from '../../core/types'
import { esc } from '../../core/util'
import { feel } from '../../fx/feel'
import { tx } from '../settings/lang'
import { putAgain, takeOff } from './myDay'
import { change, step, suggestOnce, wake } from './state'

/** The colours one can tap through; gold is the big one, and that is the row itself. */
const ROUND = ['routine', 'steady', 'keystone'] as const
export const COLOUR_NAMES: Record<string, string> = {
  routine: 'Everyday',
  steady: 'Normal',
  keystone: 'Bigger',
  anchor: 'The big one',
}
/** The colour that was just changed says its name until the next tap. */
let said = ''

/** What stands in the list of this step. */
export const rowsNow = (): Item[] => {
  const all = D().items.filter(
      i => !i.draft && i.status !== 'dropped' && (!isInside(i, D().items) || isPutIn(i)),
    ),
    open = all.filter(i => i.status === 'todo'),
    done = all.filter(i => i.status === 'done')
  // with nothing to come the big one was one of those that are done
  return step() === 1 ? done : step() === 2 || open.length ? open : done
}

const name = (it: Item) =>
  '<span class="stIc" aria-hidden="true">' + esc(it.ic || '•') + '</span><b>' + esc(title(it)) + '</b>'
function rowHTML(it: Item, last: string | undefined) {
  const t = title(it),
    id = esc(it.id),
    tier = tierOf(it)
  if (step() < 3)
    return (
      '<li class="stRow" data-id="' +
      id +
      '"><button type="button" class="stName" data-off="' +
      id +
      '" aria-label="' +
      esc(tx('Take off {name}', { name: t })) +
      '">' +
      name(it) +
      '</button><button type="button" class="stMore" data-again="' +
      id +
      '" aria-label="' +
      esc(tx('{name} once more', { name: t })) +
      '">+</button></li>'
    )
  return (
    '<li class="stRow" data-id="' +
    id +
    '" data-tier="' +
    tier +
    '"><button type="button" class="stName" data-big="' +
    id +
    '" aria-pressed="' +
    (tier === 'anchor') +
    '">' +
    name(it) +
    (it.id === last ? '<span class="stDone">done<i>/</i></span>' : '') +
    '</button><button type="button" class="stCol" data-col="' +
    id +
    '" aria-label="' +
    esc(tx('{name}: {colour}. Change the colour', { name: t, colour: tx(COLOUR_NAMES[tier]) })) +
    '">' +
    (said === it.id ? '<em>' + esc(tx(COLOUR_NAMES[tier])) + '</em>' : '') +
    '<i></i></button></li>'
  )
}
const wakeHTML = () => {
  const w = step() === 1 && wake()
  return w
    ? '<li class="stRow stWake" data-id="@up"><button type="button" class="stName" data-tm="@up"><span class="stIc" aria-hidden="true">☀️</span><b>' +
        esc(tx('Woke up')) +
        '</b><time' +
        (w.guess ? ' class="soft"' : '') +
        '>' +
        (w.guess ? '~' : '') +
        hm(w.at) +
        '</time></button></li>'
    : ''
}
/** `under`: what opens under waking up. */
export function stepHTML(under: string): string {
  const last = step() === 3 ? decides()?.id : undefined
  return (
    wakeHTML() +
    under +
    rowsNow()
      .map(it => rowHTML(it, last))
      .join('')
  )
}

/** When the days make it clear, the usual big one is gold already. Said once a day: taken off, it stays off. */
export function suggestBig() {
  if (D().items.some(i => i.prio === 'anchor' && i.status !== 'dropped') || D().doneAfter) return
  const it = usualBig(
    D(),
    listDays()
      .filter(d => d.date < LIVE_DATE)
      .slice(-28),
    kindOf,
  )
  if (it && suggestOnce()) change(d => setBig(d, it.id, true, true))
}

export function bindSteps(ol: HTMLElement) {
  ol.style.setProperty('--rows', String(ol.childElementCount))
  const find = (id?: string) => D().items.find(i => i.id === id),
    all = (sel: string, fn: (it: Item, b: HTMLElement) => void) =>
      ol.querySelectorAll<HTMLElement>(sel).forEach(b => {
        b.onclick = () => {
          const it = find(Object.values(b.dataset)[0])
          if (it) fn(it, b)
        }
      })
  all('[data-off]', (it, b) => takeOff(it, b))
  all('[data-again]', it => putAgain(it))
  all('[data-big]', it => {
    const on = it.prio !== 'anchor'
    said = ''
    suggestOnce()
    feel(on ? 'saved' : 'undone')
    change(d => setBig(d, it.id, on))
  })
  all('[data-col]', it => {
    const at = ROUND.indexOf(tierOf(it) as (typeof ROUND)[number]),
      to = at < 0 ? ownColour(it) : ROUND[(at + 1) % ROUND.length]
    said = it.id
    feel('step')
    keepColour(it, to)
    saveSet()
    change(d => paint(d, it, to))
  })
}
/** Another step: nothing says its name any more. */
export const forgetSaid = () => void (said = '')
export const isCalm = () => S.myDay && step() < 4
