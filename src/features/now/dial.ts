// The 60-tick scrubbable NOW timer dial: SVG markup, pointer scrubbing, and tick/arc updates.
import type { Item } from '../../core/types'
import { tid } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { $ } from '../../core/util'
import { ding } from '../../fx/sound'
import { rearmTimerForDuration } from './alerts'
import { render } from '../render'
import { tx } from '../settings/lang'

/** Static 60-tick SVG dial geometry mounted inside `.ringbox #ticks`. */
export const DIAL_TICKS_SVG =
  '<circle class="o1" cx="110" cy="110" r="106"/><circle class="o2" cx="110" cy="110" r="84"/>' +
  Array.from(
    { length: 60 },
    (_, i) =>
      '<rect class="tk' +
      (i % 5 ? '' : ' q') +
      '" x="' +
      (i % 5 ? 108.5 : 108) +
      '" y="' +
      (i % 5 ? 13 : 11) +
      '" width="' +
      (i % 5 ? 3 : 4) +
      '" height="' +
      (i % 5 ? 3 : 7) +
      '" transform="rotate(' +
      (i * 6 + 3) +
      ' 110 110)"/>',
  ).join('') +
  [0, 90, 180, 270]
    .map(a => '<line class="cx" x1="110" y1="0" x2="110" y2="8" transform="rotate(' + a + ' 110 110)"/>')
    .join('') +
  [45, 135, 225, 315]
    .map(a => '<path class="br" d="M102 3 L110 0 L118 3" transform="rotate(' + a + ' 110 110)"/>')
    .join('') +
  [
    ['00', 110, 30],
    ['15', 190, 113],
    ['30', 110, 196],
    ['45', 30, 113],
  ]
    .map(([label, x, y]) => '<text class="ql" x="' + x + '" y="' + y + '">' + label + '</text>')
    .join('') +
  '<circle class="arc" id="arc" cx="110" cy="110" r="98" pathLength="60" stroke-dasharray="0 60" transform="rotate(-90 110 110)"/>'

/** Bind hover scrubbing and click-to-set minutes on the 60-tick NOW dial. */
export function bindRing(c: Item): void {
  const rb = $('rb'),
    hv = $('hv'),
    tip = $('tip'),
    sv = $('ticks')
  if (!rb) return
  const at = (e: PointerEvent) => {
    const r = rb.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2
    let a = Math.atan2(x, -y)
    if (a < 0) a += 2 * Math.PI
    return { r, min: Math.max(1, Math.round((a / (2 * Math.PI)) * 60)) || 60 }
  }
  const mv = (e: PointerEvent) => {
    const { r, min } = at(e),
      aa = (min / 60) * 2 * Math.PI
    hv.setAttribute('transform', 'rotate(' + min * 6 + ' 110 110)')
    sv.querySelectorAll<HTMLElement>('.tk').forEach((tk, i) => tk.classList.toggle('pv', i < min))
    tip.innerHTML = '<b>' + tx('{n} min', { n: min }) + '</b>' + tx('set length')
    tip.style.left = r.width / 2 + Math.sin(aa) * r.width * 0.66 + 'px'
    tip.style.top = r.height / 2 - Math.cos(aa) * r.height * 0.66 + 'px'
    rb.classList.add('scrub')
  }
  rb.onpointermove = mv
  rb.onpointerleave = () => {
    rb.classList.remove('scrub')
    sv.querySelectorAll<HTMLElement>('.tk.pv').forEach(tk => tk.classList.remove('pv'))
  }
  rb.onclick = e => {
    if ((e.target as HTMLElement).closest('button')) return
    const { min } = at(e)
    c.m = min
    if (S.timer && S.timer.id === tid(c)) rearmTimerForDuration(c.m)
    rb.classList.remove('scrub')
    ding(true)
    save()
    render()
  }
}

/** Update the lit tick marks and outer progress arc for `rem` remaining milliseconds. */
export function setTicks(rem: number): void {
  const sv = $('ticks')
  if (!sv) return
  const lit = Math.max(0, Math.min(60, Math.ceil(rem / 60000)))
  const a = $('arc')
  if (a) a.setAttribute('stroke-dasharray', Math.max(0, Math.min(60, rem / 60000)) + ' 60')
  sv.querySelectorAll<HTMLElement>('.tk').forEach((tk, i) => {
    tk.classList.toggle('on', i < lit)
    tk.classList.toggle('edge', i === lit - 1)
  })
}
