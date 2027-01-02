// The list in the centre of the first three steps of My day: what was done, what is to come, which one is the big one.
// Icon and name, nothing more; the times come in the fourth step, where the list is the timeline (timeline/live.ts).
import { kindOf } from '../../core/filter'
import { keepColour, ownColour } from '../../core/colours'
import { thingOut } from '../../core/bundle'
import { setDone } from '../../core/start'
import { thingsOn } from '../../core/useDetails'
import { paint, setBig, usualBig } from '../../core/doneBy'
import { insideOf, isInside, leadOf } from '../../core/inside'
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
import { timeHere } from '../timeline/pick'
import { endSign } from '../timeline/timeline'
import { redrawTimeline } from '../timeline/live'
import { render } from '../render'
import { PX_CHECK } from '../../fx/icons'
import { isMeal, isQuick, madeWord, outOf } from '../../core/meal'
import { bindMade, madeHTML } from './made'
import { takeOff } from './myDay'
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
let said = '',
  /** the meal that is asked how it was made */
  how = ''

/** What stands in the list of this step. */
export const rowsNow = (): Item[] => {
  const all = D().items.filter(
      i => !i.draft && i.status !== 'dropped' && (!isInside(i, D().items) || isPutIn(i)),
    ),
    open = all.filter(i => i.status === 'todo'),
    done = all.filter(i => i.status === 'done')
  if (step() < 3) return step() === 2 ? open : done
  // with nothing to come the big one was one of those that are done; what is only ticked is never the big one
  const l = open.length ? open : done,
    real = l.filter(i => !isQuick(i))
  return real.length ? real : l
}

const name = (it: Item) =>
  '<span class="stIc" aria-hidden="true">' + esc(it.ic || '•') + '</span><b>' + esc(title(it)) + '</b>'
function rowHTML(it: Item, last: string | undefined) {
  const t = title(it),
    id = esc(it.id),
    tier = tierOf(it)
  if (step() < 3)
    return (
      '<li class="stRow ' +
      (it.status === 'done' ? 'dn' : 'open') +
      (isQuick(it) ? ' quick' : '') +
      '" data-id="' +
      id +
      '"><div class="stName">' +
      (isQuick(it)
        ? '<span class="stTick" aria-hidden="true">' + (it.status === 'done' ? PX_CHECK : '') + '</span>'
        : '') +
      name(it) +
      inHTML(it) +
      (isMeal(it) && !leadOf(it, D().items)
        ? '<button type="button" class="stHow" data-how="' +
          id +
          '" aria-expanded="' +
          (how === it.id) +
          '">' +
          esc(tx(madeWord(it, D().items) || 'How?')) +
          '</button>'
        : '') +
      '</div><button type="button" class="stMore" data-off="' +
      id +
      '" aria-label="' +
      esc(tx('Take off {name}', { name: t })) +
      '">✕</button></li>' +
      (how === it.id && isMeal(it) ? '<li class="stHowTo">' + madeHTML(it) + '</li>' : '')
    )
  return (
    '<li class="stRow ' +
    (it.status === 'done' ? 'dn' : 'open') +
    '" data-id="' +
    id +
    '" data-tier="' +
    tier +
    '"><button type="button" class="stName" data-big="' +
    id +
    '" aria-pressed="' +
    (tier === 'anchor') +
    '">' +
    name(it) +
    inHTML(it, false) +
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
/** In the middle under the question: the sun and the time, there to be tapped. */
const wakeHTML = () => {
  const w = step() === 1 && wake()
  if (!w) return ''
  const words = endSign('wake') + '<b>' + esc(tx('Woke up')) + '</b>',
    set = timeHere('@up')
  return (
    '<li class="stWake" data-id="@up">' +
    (set
      ? '<span>' + words + set + '</span>'
      : '<button type="button" data-tm="@up">' +
        words +
        '<time' +
        (w.guess ? ' class="soft"' : '') +
        '>' +
        hm(w.at) +
        '</time></button>') +
    '</li>'
  )
}
/** What goes on inside it or along with it: a tag each, with its sign and its name. A tap takes it out (`tap`). */
export const inHTML = (it: Item, tap = true) => {
  const calm = step() < 4,
    l = [
      ...thingsOn(it).map(t => ({
        at: 'data-thing="' + esc(t.m.id) + '"',
        ic: t.m.icon || '☕',
        t: tx(t.m.name) + (t.n > 1 ? ' ×' + t.n : ''),
      })),
      // lunch the app put into a long day of work has a row of its own in the steps
      ...insideOf(it, D().items)
        .filter(k => !k.draft && !(calm ? isPutIn(k) : k.lead))
        .map(k => ({
          at: 'data-kid="' + esc(k.id) + '"',
          ic: k.ic || '•',
          t: k.lead ? tx('cooked') : title(k),
        })),
    ]
  return l.length
    ? '<span class="tlTags">' +
        l
          .map(x => {
            const h = '<span aria-hidden="true">' + esc(x.ic) + '</span> ' + esc(x.t)
            return tap
              ? '<button type="button" class="tlInC" data-outof="' +
                  esc(it.id) +
                  '" ' +
                  x.at +
                  ' aria-label="' +
                  esc(tx('Take {what} out of {name}', { what: x.t, name: title(it) })) +
                  '">' +
                  h +
                  '<i aria-hidden="true">✕</i></button>'
              : '<span class="tlInC">' + h + '</span>'
          })
          .join('') +
        '</span>'
    : ''
}
export function bindIn(ol: HTMLElement) {
  ol.querySelectorAll<HTMLElement>('[data-outof]').forEach(b => {
    b.onclick = e => {
      e.stopPropagation()
      feel('undone')
      change(d => {
        const host = d.items.find(i => i.id === b.dataset.outof),
          kid = d.items.find(i => i.id === b.dataset.kid)
        if (kid) {
          // the app put it there: now somebody says otherwise
          if (isPutIn(kid)) delete d.tapped
          return void outOf(d, kid)
        }
        const had = new Set(d.items)
        if (!host || !thingOut(d, host, b.dataset.thing!)) return
        // had during something that is over, so it is over too
        const it = d.items.find(i => !had.has(i))
        if (it && host.status === 'done') setDone(d.items, it, true, Date.now())
      })
    }
  })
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
  bindIn(ol)
  all('[data-off]', (it, b) => takeOff(it, b))
  all('[data-how]', it => {
    how = how === it.id ? '' : it.id
    feel('step')
    redrawTimeline()
    render()
  })
  bindMade(ol)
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
export const forgetSaid = () => void (said = how = '')
export const isCalm = () => S.myDay && step() < 4
