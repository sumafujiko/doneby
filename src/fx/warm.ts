// The first time a letter or an emoji is drawn in a size, a phone has to prepare it, which made the first look at Edit
// slow. This does it while nothing else is going on: today's names, in the sizes the tree uses, where nobody sees them.
import { liveDay, title } from '../core/plan'
import { esc } from '../core/util'

const DIGITS = '0123456789:~–·%+−✓/ h min'
const SIZES: [string, number, number][] = [
  ['Space Grotesk', 700, 17],
  ['Space Grotesk', 700, 15],
  ['Space Grotesk', 500, 14],
  ['Space Grotesk', 400, 14],
  ['Space Mono', 400, 12],
  ['Space Mono', 700, 12],
  ['Space Mono', 400, 13],
  ['Space Mono', 700, 14],
]
export function warmLetters() {
  // one size at a time: a tap in between never waits for the rest
  let at = 0
  const idle = () =>
    'requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 8000 }) : setTimeout(go, 900)
  const go = () => {
    if (document.hidden || document.body.dataset.scr !== 'play') return
    const items = liveDay().items,
      names = esc(items.map(i => title(i)).join(' ')),
      icons = esc([...new Set(items.map(i => i.ic || ''))].join('')),
      e = document.createElement('div')
    e.setAttribute('aria-hidden', 'true')
    e.style.cssText =
      'position:fixed;left:0;top:0;width:300px;height:1px;overflow:hidden;visibility:hidden;contain:strict'
    const [f, w, s] = SIZES[at++]
    e.innerHTML = `<p style="font:${w} ${s}px '${f}',sans-serif">${icons} ${names} ${DIGITS}</p>`
    document.documentElement.append(e)
    void e.offsetHeight
    e.remove()
    if (at < SIZES.length) idle()
  }
  idle()
}
