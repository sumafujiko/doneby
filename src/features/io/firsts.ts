// How a day starts, tapped together before the AI plans the rest: a few things this person usually begins with
// (core/handover.ts). A tap puts one on the day at once, another tap takes it off again.
import { kindOf } from '../../core/filter'
import type { FirstThing } from '../../core/handover'
import { D, LIVE_DATE, mkAll, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { asLive, save, syncEdit } from '../../core/store'
import { hm, today } from '../../core/time'
import { wokeToday } from '../../core/today'
import { esc } from '../../core/util'
import { withUsual } from '../../core/usual'
import type { Day } from '../../core/types'
import { tx } from '../settings/lang'

/** Not for a plan without a date: that one has no morning. */
export const wantsFirsts = () => !S.drafting
const onToday = () => viewDate() === LIVE_DATE
/** Change the day itself, also from Edit: a day that hasn't begun has nothing to review. */
const onDay = (fn: (d: Day) => void) => {
  if (onToday()) {
    asLive(() => {
      fn(D())
      save()
    })
    syncEdit()
  } else {
    fn(D())
    save()
  }
  S.pendingRender = true
  S.rowCache.clear()
}
const has = (f: FirstThing) => D().items.find(i => !i.draft && i.status === 'todo' && kindOf(i) === f.id)

/** Taking a wake-up time back, as long as the sheet is open. */
let unwake: ((d: Day) => void) | null = null
const canWake = () => onToday() && S.set.wake !== false && LIVE_DATE === today()

export function firstsHTML(list: FirstThing[]) {
  const up = D().wokeAt,
    chip = (id: string, on: boolean, ic: string, name: string, off = false) =>
      '<button type="button" data-first="' +
      esc(id) +
      '" aria-pressed="' +
      on +
      '"' +
      (off ? ' disabled' : '') +
      '>' +
      (ic ? '<span aria-hidden="true">' + esc(ic) + '</span> ' : '') +
      esc(name) +
      '</button>'
  return (
    '<p class="tkQ" id="tkF">' +
    esc(tx('How does the day start?')) +
    '</p><p class="tkHint">' +
    esc(tx('Tap two or three. They go on your day at once.')) +
    '</p><div class="chips" role="group" aria-labelledby="tkF">' +
    (canWake()
      ? chip('@up', !!up, '☀️', up ? tx('Up at {t}', { t: hm(up) }) : tx('I’m awake now'), !!up && !unwake)
      : '') +
    list.map(f => chip(f.id, !!has(f), f.tpl.ic || '', tx(f.name))).join('') +
    '</div>'
  )
}

export function bindFirsts(root: HTMLElement, list: FirstThing[], redraw: () => void) {
  root.querySelectorAll<HTMLButtonElement>('[data-first]').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.first!,
        f = list.find(x => x.id === id)
      onDay(d => {
        if (id === '@up') {
          if (unwake) unwake(d)
          unwake = d.wokeAt || unwake ? null : wokeToday(d, Date.now()).undo
        } else if (f) {
          const it = has(f)
          if (it) d.items = d.items.filter(i => i !== it && i.parent !== it.id)
          else d.items.push(...mkAll(withUsual(f.tpl), new Set(d.items.map(i => i.id)), d.date))
        }
      })
      redraw()
      document.querySelector<HTMLElement>('[data-first="' + CSS.escape(id) + '"]')?.focus()
    }
  })
}
