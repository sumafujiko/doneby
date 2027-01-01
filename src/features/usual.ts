// The line under a length that says how long this usually takes: from how many times, one tap to use it, or that there
// isn't enough yet. It only ever offers; the length somebody typed stays until they tap.
import { ENOUGH } from '../core/learn'
import { lengthOf } from '../core/usual'
import { esc } from '../core/util'
import { tx } from './settings/lang'

export interface UsualLine {
  activity: string
  /** learned per set */
  sets: boolean
  m: number
  /** the app filled this length in */
  filled?: boolean
}

export function usualHTML(o: UsualLine): string {
  const u = lengthOf(o.activity, o.sets),
    n = u?.times.length ?? 0
  let text: string,
    use = ''
  if (!u) text = tx('Your usual shows here once you have done it {n} times.', { n: ENOUGH })
  else if (n < ENOUGH) text = tx('Usual: not enough yet, {n} of {of} times.', { n, of: ENOUGH })
  else {
    text =
      tx(o.sets ? 'Usually {t} min a round' : 'Usually {t} min', { t: u.usual }) +
      ' · ' +
      tx('from the last {n} times', { n })
    if (u.usual === o.m) text += ' · ' + tx(o.filled ? 'filled in for you' : 'same as here')
    else
      use =
        '<button type="button" data-u="' +
        u.usual +
        '">' +
        esc(tx('Use {n} min', { n: u.usual })) +
        '</button>'
  }
  return (
    '<div class="usualLn' + (n >= ENOUGH ? ' on' : '') + '"><span>' + esc(text) + '</span>' + use + '</div>'
  )
}

/** Draw the line into `host` and again whenever the length changes: call what comes back with the new line. */
export function mountUsual(host: HTMLElement | null, get: () => UsualLine, use: (m: number) => void) {
  const paint = () => {
    if (!host) return
    host.innerHTML = usualHTML(get())
    const b = host.querySelector<HTMLButtonElement>('button')
    if (b)
      b.onclick = () => {
        use(+b.dataset.u!)
        paint()
      }
  }
  paint()
  return paint
}
