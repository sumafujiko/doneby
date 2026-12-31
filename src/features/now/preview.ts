// Preview my day: plays the plan through like a script (play mode starts, each leaf in turn becomes NOW, then
// completes and flips over the spine), then puts everything back exactly as it was. S.preview stops save()
// writing anything while it runs, so closing the page mid-preview loses nothing.
import { cur, D, dur, hasTasks, project } from '../../core/plan'
import { S } from '../../core/state'
import type { Day } from '../../core/types'
import { $ } from '../../core/util'
import { markDone, nope, stopRest, stopTimer } from '../spine/actions'
import { render } from '../render'
import { tx } from '../settings/lang'

const STEP_MS = 1100

let timer = 0,
  snap = '',
  back = () => {},
  bar: HTMLElement | null = null

export function startPreview() {
  if (S.preview) return
  if (!hasTasks()) return nope($('pvBtn'))
  snap = JSON.stringify(D())
  // each task's planned finish, worked out before the preview starts the clock
  const plan = project().map,
    ends: Record<string, number> = {}
  D().items.forEach(i => {
    if (plan[i.id] !== undefined) ends[i.id] = plan[i.id] + dur(i) * 60000
  })
  // a copy is played; the day (in Edit: its copy of today), the timer and the break wait as they are
  const real = { day: S.day, draft: S.draft, timer: S.timer, rest: S.rest }
  back = () => Object.assign(S, real)
  if (S.drafting) S.draft = JSON.parse(snap) as Day
  else S.day = JSON.parse(snap) as Day
  S.timer = S.rest = null
  S.preview = true
  document.body.classList.add('previewing')
  const d = D(),
    total = d.items.filter(i => i.status === 'todo').length
  d.startedAt = Date.now()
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
      '<b>' +
      '▶ ' +
      tx('preview') +
      '</b><span>' +
      n +
      '/' +
      total +
      ' ' +
      tx('done') +
      '</span><button id="pvStop">' +
      tx('stop') +
      '</button>'
    bar!.querySelector<HTMLButtonElement>('#pvStop')!.onclick = () => stopPreview()
  }
  paint()
  timer = window.setInterval(() => {
    const c = cur()
    if (!c) return stopPreview(true)
    markDone(c)
    // show the time it would really finish, not the moment the preview ticked it
    if (ends[c.id]) {
      c.doneAt = ends[c.id]
      S.rowCache.delete(c.id)
      render()
    }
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
    back()
    S.preview = false
    document.body.classList.remove('previewing')
    bar?.remove()
    bar = null
    S.rowCache.clear()
    render()
  }
  if (finished && bar) {
    bar.innerHTML =
      '<b>' + '▶ ' + tx('preview') + '</b><span>' + tx('that’s your day · putting it back') + '</span>'
    setTimeout(end, 1600)
  } else end()
}

export function bindPreview() {
  $('pvBtn').onclick = () => startPreview()
}
