// Changing a time right in the timeline: a tap on it opens one row under it with big steps and the clock. The steps go to
// whole hours and quarters, so 9:00 is never far away.
import { onApple } from '../../core/home'
import { D, project, title } from '../../core/plan'
import { setStart } from '../../core/start'
import { hm, parseClock, stepTime } from '../../core/time'
import { esc } from '../../core/util'
import { clockAttrs } from '../clock'
import { change, momentOf, wake, wakeMoment } from '../myday/state'
import { tx } from '../settings/lang'

const MIN = 60_000
/** Waking up, among the tasks. */
export const UP = '@up'
let open: string | null = null
export const pickOpen = () => open
export const closePick = () => void (open = null)
export const togglePick = (id: string) => void (open = open === id ? null : id)

const find = (id: string) => D().items.find(i => i.id === id)
const startOf = (id: string): number | undefined => {
  if (id === UP) return wake()?.at
  const it = find(id)
  return it && (it.status === 'done' ? (it.startAt ?? undefined) : (it.at ?? project().map[id]))
}

const STEPS = [-60, -15, 15, 60]
const word = (by: number) =>
  (by < 0 ? '−' : '+') + (Math.abs(by) === 60 ? tx('{n} h', { n: 1 }) : Math.abs(by))
/** The row under the one whose time was tapped. */
export function pickHTML(id: string): string {
  const at = startOf(id)
  if (open !== id || !at) return ''
  const step = (by: number) =>
    '<button type="button" data-step="' +
    by +
    '" aria-label="' +
    esc(tx(by < 0 ? '{t} earlier' : '{t} later', { t: word(Math.abs(by)).slice(1) })) +
    '">' +
    esc(word(by)) +
    '</button>'
  return (
    '<li class="tlPick" data-pick="' +
    esc(id) +
    '">' +
    STEPS.slice(0, 2).map(step).join('') +
    '<label class="tlClk"><input data-clk ' +
    clockAttrs() +
    ' value="' +
    hm(at) +
    '" aria-label="' +
    esc(tx('When: {name}', { name: id === UP ? tx('Woke up') : title(find(id)!) })) +
    '"><b aria-hidden="true">' +
    hm(at) +
    '</b></label>' +
    STEPS.slice(2).map(step).join('') +
    '</li>'
  )
}

/** Says when it was, or when it will be. Steps never take a thing over the now line; a time from the clock may. */
function setTime(id: string, at: number, clock = false) {
  const now = Date.now()
  if (id === UP)
    return change(d => {
      d.wokeAt = Math.min(at, now)
      delete d.wokeBy
    }, 'time' + id)
  const done = find(id)?.status === 'done'
  if (!clock) at = done ? Math.min(at, now - MIN) : Math.max(at, Math.ceil(now / MIN) * MIN + MIN)
  change(d => {
    const it = d.items.find(i => i.id === id)
    if (it) setStart(d, it, at, now)
  }, 'time' + id)
}
export function bindPick(root: HTMLElement) {
  const li = root.querySelector<HTMLElement>('.tlPick')
  if (!li) return
  const id = li.dataset.pick!,
    inp = li.querySelector<HTMLInputElement>('[data-clk]')!
  for (const b of li.querySelectorAll<HTMLElement>('[data-step]'))
    b.onclick = () => {
      const t = startOf(id)
      if (t) setTime(id, stepTime(t, +b.dataset.step!))
    }
  const take = () => {
    const v = parseClock(inp.value)
    if (v && v !== hm(startOf(id)!)) setTime(id, id === UP ? wakeMoment(v) : momentOf(v, id), true)
  }
  // an iPhone says every turn of its wheel: there it counts once the wheel is closed
  if (onApple() && inp.type === 'time') inp.onblur = take
  else inp.onchange = take
}
