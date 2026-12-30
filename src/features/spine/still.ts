// The tree is never seen while it is being put together. When another picture comes up (first load, another screen, day,
// scale or side) everything is laid out in one go with nothing moving, then shown complete with a short fade.
// Changes inside the same picture (a task added, moved, finished) keep their own small movements.
import { viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { isPhone, isWide } from './dom'
import { level } from './scaleState'

const FADE_MS = 120
let shown = '',
  scale = '',
  drawing = false
/** True while another picture is being laid out: nothing may start to move. */
export const isStill = () => drawing || S.RM

/** Run `draw`; when it brings up another picture, do it without movement and fade the finished result in. */
export function inOneGo(draw: () => void): void {
  const lv = level(),
    key = [viewDate(), S.drafting, S.screen, S.preview, isPhone(), isWide()].join('|')
  if (drawing || (key === shown && lv === scale)) return draw()
  const first = !shown,
    onlyScale = key === shown,
    root = document.documentElement
  shown = key
  scale = lv
  drawing = true
  root.classList.add('still')
  try {
    draw()
    // take the finished layout in while nothing may glide, so nothing starts to afterwards
    void document.body.offsetHeight
  } finally {
    drawing = false
    root.classList.remove('still')
  }
  if (first || S.RM) return
  const parts = onlyScale ? '.planSec' : '#hero, main'
  document.querySelectorAll<HTMLElement>(parts).forEach(e => {
    fades.get(e)?.cancel()
    fades.set(e, e.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: FADE_MS, easing: 'linear' }))
  })
}
const fades = new WeakMap<HTMLElement, Animation>()

/** The page stays blank (html.boot) until the first picture is complete, its fonts included, unless they are slow. */
export function reveal(redraw: () => void): void {
  let up = false
  const again = () => {
    drawing = true
    document.documentElement.classList.add('still')
    try {
      redraw()
      void document.body.offsetHeight
    } finally {
      drawing = false
      document.documentElement.classList.remove('still')
    }
  }
  const show = () => {
    if (up) return
    up = true
    again()
    document.documentElement.classList.remove('boot')
    if (!S.RM) document.body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS })
  }
  if (!document.fonts || document.fonts.status === 'loaded') return show()
  document.fonts.ready.then(() => (up ? again() : show()))
  setTimeout(show, 500)
}
