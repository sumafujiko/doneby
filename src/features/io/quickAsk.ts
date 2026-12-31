// The quick check on the import preview: one short question at a time about what is unsure or missing, with answers to
// tap (core/ask.ts). The answer fills in the leaf below at once. "I don't know" and "Skip all" leave things as they are:
// marked as a guess or as unknown, and a tap on the task asks again later.
import { MOST, answer, asksClock, asksFor, typedAnswer, type Ask } from '../../core/ask'
import { title } from '../../core/plan'
import { hm, hmin } from '../../core/time'
import type { Day } from '../../core/types'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'

export interface AskState {
  /** the tasks the plan is about */
  ids: Set<string>
  guessed: Map<string, string[]>
  skipped: Set<string>
  /** how many were answered */
  told: number
  off?: boolean
}
export const askState = (ids: Iterable<string>, guessed: Map<string, string[]>): AskState => ({
  ids: new Set(ids),
  guessed,
  skipped: new Set(),
  told: 0,
})

const next = (st: AskState, day: Day, now: number) => {
  const past = st.told + st.skipped.size
  if (st.off || past >= MOST) return null
  const left = asksFor(day, st.ids, st.guessed, now).filter(a => !st.skipped.has(a.key))
  return left.length ? { ask: left[0], n: past + 1, of: Math.min(MOST, past + left.length) } : null
}
const words = (a: Ask) => {
  const name = a.item ? title(a.item) : ''
  return a.kind === 'length'
    ? tx('How long was {name}?', { name })
    : a.kind === 'plan'
      ? tx('How long will {name} take?', { name })
      : a.kind === 'end'
        ? tx('When did {name} end?', { name })
        : a.kind === 'start'
          ? tx('When is {name}?', { name })
          : tx('When did you get up?')
}

/** Draw the question that is due into `el`, or nothing. Returns the task it is about. */
export function drawAsk(
  el: HTMLElement,
  st: AskState,
  day: Day,
  act: (fn: (d: Day) => void, about?: string) => void,
  redraw: () => void,
): string | undefined {
  const q = next(st, day, Date.now())
  if (!q) {
    el.innerHTML = ''
    return
  }
  const { ask: a, n, of } = q,
    clock = asksClock(a),
    face = (v: number) => (clock ? hm(v) : hmin(v).replace(/ 00m$/, ''))
  el.innerHTML =
    '<section class="qAsk" aria-label="' +
    esc(tx('Quick check')) +
    '"><p class="qAskH"><i>' +
    esc(tx('Quick check')) +
    (of > 1 ? ' ' + n + '/' + of : '') +
    '</i><button type="button" class="qAskX">' +
    esc(tx('Skip all')) +
    '</button></p><p class="qAskQ" aria-live="polite">' +
    esc(words(a)) +
    '</p><div class="qAskB">' +
    a.choices.map(v => '<button type="button" data-v="' + v + '">' + esc(face(v)) + '</button>').join('') +
    '<button type="button" class="qAskNo">' +
    esc(tx('I don’t know')) +
    '</button><form><input autocomplete="off" maxlength="8" inputmode="' +
    (clock ? 'text' : 'numeric') +
    '" placeholder="' +
    esc(clock ? '13:15' : tx('min')) +
    '" aria-label="' +
    esc(clock ? tx('Another time') : tx('Other length')) +
    '"></form></div></section>'
  const say = (v: number) => {
    st.told++
    if (a.item && (a.kind === 'start' || a.kind === 'plan')) {
      const left = (st.guessed.get(a.item.id) || []).filter(
        f => f !== (a.kind === 'start' ? 'start' : 'minutes'),
      )
      if (left.length) st.guessed.set(a.item.id, left)
      else st.guessed.delete(a.item.id)
    }
    act(d => answer(d, a, v), a.item?.id)
  }
  el.querySelectorAll<HTMLButtonElement>('[data-v]').forEach(
    b => (b.onclick = () => say(Number(b.dataset.v))),
  )
  el.querySelector<HTMLButtonElement>('.qAskNo')!.onclick = () => {
    st.skipped.add(a.key)
    redraw()
  }
  el.querySelector<HTMLButtonElement>('.qAskX')!.onclick = () => {
    st.off = true
    redraw()
  }
  const input = el.querySelector('input')!
  el.querySelector('form')!.onsubmit = e => {
    e.preventDefault()
    const v = typedAnswer(a, input.value, day.date)
    if (v !== null) return say(v)
    input.classList.add('bad')
    input.select()
  }
  return a.item?.id
}
