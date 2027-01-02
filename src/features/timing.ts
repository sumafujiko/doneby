// How a task gets its start time, in one place for every editor: it follows the task before it, or it has a fixed
// time. And "just this one": when this task alone would be finished.
import { leadOf } from '../core/inside'
import {
  D,
  clockAtForDay,
  fillOf,
  isRep,
  isViewingToday,
  project,
  soloEnd,
  viewDate,
  rough,
} from '../core/plan'
import { about, knownBy } from '../core/honest'
import { daySessions } from '../core/learn'
import { S } from '../core/state'
import { save } from '../core/store'
import { hmin, hm } from '../core/time'
import type { Item } from '../core/types'
import { esc } from '../core/util'
import { clockAttrs } from './clock'
import { render } from './render'
import { tx } from './settings/lang'

export const isFixed = (it: Item) => typeof it.at === 'number' && isFinite(it.at)

/** "around 19:00", as a card said it. */
const soft = (it: Item) => !!it.around && !isFixed(it)

/** The two choices (and a soft time that is there) and, for a fixed time, the time itself. `id` is the time field's id. */
export const timingHTML = (it: Item, id: string) =>
  '<div class="timing' +
  (isFixed(it) ? ' fixed' : '') +
  '" data-for="' +
  id +
  '"><button type="button" data-v="flow" aria-pressed="' +
  (!isFixed(it) && !soft(it)) +
  '">' +
  esc(tx('follows on')) +
  '</button><button type="button" data-v="fixed" aria-pressed="' +
  isFixed(it) +
  '">' +
  esc(tx('fixed time')) +
  '</button>' +
  (soft(it)
    ? '<button type="button" data-v="soft" aria-pressed="true">' +
      esc(tx('around {t}', { t: hm(it.around) })) +
      '</button>'
    : '') +
  '<input id="' +
  id +
  '" ' +
  clockAttrs() +
  ' value="' +
  (isFixed(it) ? hm(it.at) : '') +
  '" aria-label="' +
  esc(tx('Fixed start time')) +
  '"></div>'

/** Bring the control in step with the task (the field being typed in is left alone). */
export function syncTiming(it: Item, id: string) {
  const inp = document.getElementById(id) as HTMLInputElement | null,
    box = inp?.closest<HTMLElement>('.timing')
  if (!inp || !box) return
  box.classList.toggle('fixed', isFixed(it))
  box.querySelectorAll('button').forEach(b => {
    const on = isFixed(it) ? 'fixed' : soft(it) ? 'soft' : 'flow'
    if (b.dataset.v === 'soft' && !soft(it)) return b.remove()
    b.setAttribute('aria-pressed', String(b.dataset.v === on))
  })
  if (document.activeElement !== inp) inp.value = isFixed(it) ? hm(it.at) : ''
}

export function bindTiming(it: Item, id: string, changed: () => void = () => {}) {
  const inp = document.getElementById(id) as HTMLInputElement,
    box = inp.closest<HTMLElement>('.timing')!
  const done = () => {
    save()
    render()
    syncTiming(it, id)
    changed()
  }
  inp.onchange = () => {
    if (inp.value) it.at = clockAtForDay(inp.value, it.id)
    else delete it.at
    delete it.around
    done()
  }
  box.querySelectorAll('button').forEach(b => {
    b.onclick = () => {
      if (b.dataset.v === 'soft') return
      const t = project().map[it.id] ?? Date.now()
      delete it.around
      if (b.dataset.v === 'flow') delete it.at
      else if (!isFixed(it)) {
        // fixed where it is now, to the next five minutes; the field is ready to change it
        it.at = Math.ceil(t / 3e5) * 3e5
      }
      done()
      if (b.dataset.v === 'fixed') {
        inp.focus()
        inp.select()
      }
    }
  })
}

/** "this one ends 15:33 if you start now"; nothing on other days. "Done by" only ever means the whole day. */
export function soloText(it: Item) {
  if (!isViewingToday() || S.drafting || it.status !== 'todo') return ''
  const running = !!D().startedAt && S.timer?.id.split('#')[0] === it.id && !!S.timer.run
  return tx(running ? 'this one ends {t}' : 'this one ends {t} if you start now', {
    t: hm(soloEnd(it)),
  })
}

/** A task's length in short: "25m", "3×25m", "~15m" for an open one, and what a filling one has room for. */
export function lenText(it: Item): string {
  if (it.parent || it.quick) return ''
  const lead = leadOf(it, D().items)
  if (lead && it.status === 'todo') return tx('cooking {a} + {b}', { a: hmin(lead), b: hmin(it.m) })
  if (isRep(it))
    return (it.status !== 'done' && it.repsDone ? it.repsDone + '/' + it.reps : it.reps) + '×' + it.m + 'm'
  const real = it.kind && it.status === 'done' ? daySessions(viewDate()).filter(r => r.itemId === it.id) : []
  if (real.length) return Math.max(1, Math.round(real.reduce((s, r) => s + r.minutes, 0))) + 'm'
  if (it.status === 'done' && knownBy(it, 'm') === 'unknown') return ''
  if (it.status !== 'todo') return about(it, 'm') + it.m + 'm'
  // "until about 14:00": what is left until then
  if (it.until && it.kind !== 'fill' && fillOf(it)) return rough() + hmin(fillOf(it)!.min)
  if (it.kind === 'open') return rough() + it.m + 'm'
  if (it.kind !== 'fill') return about(it, 'm') + it.m + 'm'
  const f = fillOf(it)
  if (!f) return tx('fills the gap')
  if (f.end === 'open') return tx('open end')
  if (f.end === 'bed') return f.min > 0 ? tx('until bed') : tx('no room left')
  return f.min > 0 ? hmin(f.min) : tx('no room left')
}
