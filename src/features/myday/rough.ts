// "4 times are rough" in the last step: a tap goes through them, one question at a time. Nobody has to.
import { D, title } from '../../core/plan'
import { roughTimes, tellRough } from '../../core/rough'
import { hm, hmin } from '../../core/time'
import { esc } from '../../core/util'
import { feel } from '../../fx/feel'
import { render } from '../render'
import { tx } from '../settings/lang'
import { change, step } from './state'

let asking = false
export const stopRough = () => void (asking = false)
export function roughHTML(): string {
  const l = step() === 4 ? roughTimes(D()) : []
  if (!l.length) asking = false
  const r = l[0]
  if (!r) return ''
  if (!asking)
    return (
      '<button type="button" class="myRough" id="myRough">' +
      esc(tx(l.length === 1 ? '1 time is rough' : '{n} times are rough', { n: l.length })) +
      '</button>'
    )
  const it = D().items.find(i => i.id === r.id),
    name = it ? title(it) : ''
  return (
    '<div class="myAsk" role="group"><p>' +
    esc(
      r.ask === 'up'
        ? tx('When did you get up?')
        : tx(
            r.ask === 'end'
              ? 'When did {name} end?'
              : it?.status === 'done'
                ? 'How long was {name}?'
                : 'How long will {name} take?',
            { name },
          ),
    ) +
    '</p><div class="fg">' +
    r.answers
      .map(
        v =>
          '<button type="button" data-rough="' +
          v +
          '">' +
          esc(r.ask === 'len' ? hmin(v) : hm(v)) +
          '</button>',
      )
      .join('') +
    '</div></div>'
  )
}
export function bindRough(head: HTMLElement) {
  const b = head.querySelector<HTMLElement>('#myRough')
  if (b)
    b.onclick = () => {
      asking = true
      feel('step')
      render()
    }
  head.querySelectorAll<HTMLElement>('[data-rough]').forEach(x => {
    x.onclick = () => {
      const r = roughTimes(D())[0]
      if (!r) return
      feel('saved')
      change(d => tellRough(d, r, +x.dataset.rough!))
    }
  })
}
