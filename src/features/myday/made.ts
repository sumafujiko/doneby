// How a meal was made, or will be: cooked, takeaway or eating out. Nobody has to say it, and nothing said means nothing known.
import { leadOf } from '../../core/inside'
import { MADE, isMeal, madeOf, setMade } from '../../core/meal'
import { D } from '../../core/plan'
import type { Item, Made } from '../../core/types'
import { esc } from '../../core/util'
import { feel } from '../../fx/feel'
import { tx } from '../settings/lang'
import { edit } from '../timeline/drag'

const SIGN: Record<Made, string> = { cooked: '🍳', takeaway: '🥡', out: '🍽️' }
export const madeHTML = (it: Item) =>
  isMeal(it)
    ? '<div class="fg tlMade" role="group">' +
      (Object.entries(MADE) as [Made, string][])
        .map(
          ([m, w]) =>
            '<button type="button" data-made="' +
            m +
            '" data-of="' +
            esc(it.id) +
            '" aria-pressed="' +
            (madeOf(it, D().items) === m) +
            '"><span aria-hidden="true">' +
            SIGN[m] +
            '</span> ' +
            esc(tx(w)) +
            '</button>',
        )
        .join('') +
      '</div>' +
      (leadOf(it, D().items)
        ? '<div class="tlTimes"><span>' +
          esc(tx('cooking')) +
          '</span><div class="tlNum" role="group"><button type="button" data-cook="-5" data-of="' +
          esc(it.id) +
          '" aria-label="' +
          esc(tx('One less')) +
          '">−</button><output><b>' +
          leadOf(it, D().items) +
          '</b> ' +
          esc(tx('min')) +
          '</output><button type="button" data-cook="5" data-of="' +
          esc(it.id) +
          '" aria-label="' +
          esc(tx('One more')) +
          '">+</button></div></div>'
        : '')
    : ''
export function bindMade(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('[data-made]').forEach(b => {
    b.onclick = e => {
      e.stopPropagation()
      const m = b.dataset.made as Made,
        on = b.getAttribute('aria-pressed') !== 'true'
      feel(on ? 'saved' : 'undone')
      edit(d => setMade(d, b.dataset.of!, on ? m : undefined))
    }
  })
  root.querySelectorAll<HTMLElement>('[data-cook]').forEach(b => {
    b.onclick = e => {
      e.stopPropagation()
      feel('step')
      edit(d => {
        const k = d.items.find(i => i.parent === b.dataset.of && i.lead)
        if (k) k.m = k.lead = Math.max(5, k.lead! + +b.dataset.cook!)
      }, 'cook' + b.dataset.of)
    }
  })
}
