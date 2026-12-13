// Preview my day: plays the plan through like a script (play mode starts, each leaf in turn becomes NOW, then
// completes and flips over the spine), then puts everything back exactly as it was. S.preview stops save()
// writing anything while it runs, so closing the page mid-preview loses nothing.
import { cur, D, hasPlan } from '../../core/plan'
import { S } from '../../core/state'
import type { Day } from '../../core/types'
import { $ } from '../../core/util'
import { markDone, nope, stopRest, stopTimer } from '../spine/actions'
import { questSignal } from '../onboarding/quest'
import { render } from '../render'

const STEP_MS = 1100

let timer = 0,
  snap = '',
  bar: HTMLElement | null = null

export function startPreview() {
  if (S.preview) return
  if (!hasPlan()) return nope($('pvBtn'))
  snap = JSON.stringify(D())
  S.preview = true
  document.body.classList.add('previewing')
  const d = D(),
    total = d.items.filter(i => i.status === 'todo').length
  d.startedAt = Date.now()
  d.mode = 'play'
  S.rowCache.clear()
  render()
  scrollTo({ top: 0, behavior: S.RM ? 'auto' : 'smooth' })

  bar = document.createElement('div')
  bar.id = 'pvBar'
  bar.setAttribute('role', 'status')
  document.body.appendChild(bar)
  let n = 0
  const paint = () => {
    bar!.innerHTML =
      '<b>▶ preview</b><span>' + n + '/' + total + ' done</span><button id="pvStop">stop</button>'
    bar!.querySelector<HTMLButtonElement>('#pvStop')!.onclick = () => stopPreview()
  }
  paint()
  timer = window.setInterval(() => {
    const c = cur()
    if (!c) return stopPreview(true)
    markDone(c)
    n++
    paint()
    // follow the action down the tree
    document
      .querySelector('.row[data-id="' + CSS.escape(c.id) + '"]')
      ?.scrollIntoView({ block: 'center', behavior: S.RM ? 'auto' : 'smooth' })
  }, STEP_MS)
}

/** End the preview and put the day back as it was. */
export function stopPreview(finished = false) {
  if (!S.preview) return
  clearInterval(timer)
  const end = () => {
    stopTimer()
    stopRest()
    S.day = JSON.parse(snap) as Day
    S.preview = false
    document.body.classList.remove('previewing')
    bar?.remove()
    bar = null
    S.rowCache.clear()
    render()
    questSignal('preview')
  }
  if (finished && bar) {
    bar.innerHTML = '<b>▶ preview</b><span>that’s your day · putting it back</span>'
    setTimeout(end, 1600)
  } else end()
}

export function bindPreview() {
  $('pvBtn').onclick = () => startPreview()
}
