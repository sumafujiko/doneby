// The landing page: a short pitch on the left and, on the right, a small working copy of the app: a mini top bar
// with the live done/by time and a tree you can drag (reorder), swipe (tick done) and stretch (change length).
// Shown on a first visit until Get started is pressed (Settings.landed), or when revisited from the done/by menu.
// Interacting with the demo never touches localStorage or live app state.
import {
  DEMO_MIN_TASK_MIN,
  activeDemoTaskId,
  createDemoState,
  formatDemoMin,
  isDemoModified,
  moveDemoTask,
  projectDemo,
  setTaskDuration,
  taskTotalMin,
  toggleTaskDone,
  type DemoState,
  type DemoTask,
} from '../../core/landingDemo'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { flipTo, type AnimEl } from '../../fx/text'
import { openOnboarding } from './onboarding'

/** The done/by slash as square pixels (the same mark as the tab icon). */
export const SLASH_SVG =
  '<svg class="slash" viewBox="0 0 8 8" aria-hidden="true" shape-rendering="crispEdges">' +
  [
    [5.25, 1],
    [4.5, 2],
    [3.75, 3],
    [3, 4],
    [2.25, 5],
    [1.5, 6],
  ]
    .map(([x, y]) => '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>')
    .join('') +
  '</svg>'

/** The wordmark with the pixel slash inside it (an accessible "done/by" for screen readers). */
const WORDMARK = (cls: string) =>
  '<span class="' +
  cls +
  '" aria-label="done/by"><span aria-hidden="true">done</span>' +
  SLASH_SVG +
  '<span aria-hidden="true">by</span></span>'

/** Leaf height in the example: proportional to its length, like the app's Day scale (min one line). */
const leafPx = (task: DemoTask) => Math.round(Math.max(38, Math.min(120, 30 + taskTotalMin(task) * 0.32)))
/** Minutes per pixel when stretching a leaf's bottom edge. */
const STRETCH_MIN_PER_PX = 1.25
const SWIPE_DONE = 0.38

function sparks(host: HTMLElement, x: number, y: number) {
  if (S.RM) return
  ;[
    [-20, -14],
    [20, -14],
    [-24, 4],
    [24, 4],
    [-12, 16],
    [12, 16],
  ].forEach(([dx, dy], i) => {
    const sp = document.createElement('i')
    sp.className = 'ld-spk' + (i % 2 ? ' alt' : '')
    sp.setAttribute('aria-hidden', 'true')
    sp.style.left = Math.round(x) + 'px'
    sp.style.top = Math.round(y) + 'px'
    sp.style.setProperty('--dx', dx + 'px')
    sp.style.setProperty('--dy', dy + 'px')
    host.appendChild(sp)
    setTimeout(() => sp.remove(), 420)
  })
}

export function openLanding(onStart: () => void, opts?: { revisit?: boolean }) {
  if (document.getElementById('landing')) return
  const revisit = !!opts?.revisit
  let demo: DemoState = createDemoState('focus')
  let lastFin = ''

  const el = document.createElement('section')
  el.id = 'landing'
  el.setAttribute('aria-label', 'Welcome to doneby')
  el.innerHTML =
    '<div class="ld-in">' +
    '<div class="ld-l">' +
    '<h1 class="ld-logo">' +
    WORDMARK('ld-word') +
    '</h1>' +
    '<p class="ld-q">Know <mark class="ld-hi">when you’ll be done</mark>, then <mark class="ld-hi">get it done</mark>.</p>' +
    '<p class="ld-b">Plan your day as a pixel tree. Every task, rep and break adds up to one live finish time.</p>' +
    '<ul class="ld-pillars" aria-label="How doneby works">' +
    '<li><b>01</b>map leaves</li>' +
    '<li><b>02</b>see done by</li>' +
    '<li><b>03</b>hit play</li>' +
    '</ul>' +
    '<div class="ld-acts">' +
    '<button type="button" class="ld-go" id="ldGo">' +
    (revisit ? 'Back to my day' : 'Get started') +
    ' <span aria-hidden="true">→</span></button>' +
    (revisit ? '<button type="button" class="ld-sec" id="ldReplay">Replay intro</button>' : '') +
    '</div>' +
    '<small class="ld-f">Free · works offline · your plans stay on this device</small>' +
    '</div>' +
    '<div class="ld-r" aria-label="Interactive example day">' +
    '<div class="ld-bar">' +
    WORDMARK('ld-brand') +
    '<b class="ld-t dot" id="ldFin" aria-live="polite"></b>' +
    '<span class="ld-chip" id="ldChip" hidden></span>' +
    '<button type="button" class="ld-reset" id="ldReset" aria-label="Reset the example" title="Reset">↺</button>' +
    '</div>' +
    '<div class="ld-stage">' +
    '<div class="ld-cap wake" aria-hidden="true"><i></i><span id="ldStart"></span></div>' +
    '<ol class="ld-tree" id="ldTree" aria-label="Example day: drag to reorder, swipe to tick, stretch to change length"></ol>' +
    '<div class="ld-cap fin" aria-hidden="true"><i></i><span>finish</span><b id="ldEnd"></b></div>' +
    '</div>' +
    '<p class="ld-hint" aria-hidden="true"><span>↕ drag</span><span>→ swipe done</span><span>⇣ stretch</span></p>' +
    '</div></div>'

  document.body.appendChild(el)
  document.body.classList.add('landing')

  const go = el.querySelector<HTMLButtonElement>('#ldGo')!
  const replay = el.querySelector<HTMLButtonElement>('#ldReplay')
  const finEl = el.querySelector<AnimEl>('#ldFin')!
  const chipEl = el.querySelector<HTMLElement>('#ldChip')!
  const startEl = el.querySelector<HTMLElement>('#ldStart')!
  const endEl = el.querySelector<HTMLElement>('#ldEnd')!
  const treeEl = el.querySelector<HTMLOListElement>('#ldTree')!
  const resetBtn = el.querySelector<HTMLButtonElement>('#ldReset')!
  const stage = el.querySelector<HTMLElement>('.ld-stage')!

  /** Remember where each leaf is, render, then glide every leaf from its old place (FLIP). */
  const renderFlip = (skipId?: string) => {
    const was = new Map<string, number>()
    for (const li of treeEl.children as HTMLCollectionOf<HTMLElement>)
      if (li.dataset.id) was.set(li.dataset.id, li.getBoundingClientRect().top)
    renderDemo()
    if (S.RM) return
    for (const li of treeEl.children as HTMLCollectionOf<HTMLElement>) {
      const id = li.dataset.id!
      if (id === skipId || !was.has(id)) continue
      const dy = was.get(id)! - li.getBoundingClientRect().top
      if (Math.abs(dy) > 1)
        li.animate([{ translate: '0 ' + Math.round(dy) + 'px' }, { translate: '0 0' }], {
          duration: 220,
          easing: 'cubic-bezier(.2,.8,.2,1)',
        })
    }
  }

  const renderDemo = () => {
    const proj = projectDemo(demo)
    const activeId = activeDemoTaskId(demo)

    if (!lastFin) {
      finEl.innerHTML = proj.doneBy
        .split('')
        .map((ch, i) => '<span style="--i:' + i + '">' + esc(ch) + '</span>')
        .join('')
      lastFin = proj.doneBy
    } else if (proj.doneBy !== lastFin) {
      flipTo(finEl, proj.doneBy)
      lastFin = proj.doneBy
    }
    if (proj.allDone) {
      chipEl.hidden = false
      chipEl.textContent = 'all done'
      chipEl.className = 'ld-chip ok'
    } else if (proj.deltaMin !== 0) {
      chipEl.hidden = false
      chipEl.textContent = (proj.deltaMin > 0 ? '+' : '−') + Math.abs(proj.deltaMin) + 'm'
      chipEl.className = 'ld-chip ' + (proj.deltaMin > 0 ? 'bad' : 'ok')
    } else {
      chipEl.hidden = true
    }
    startEl.textContent = 'wake · ' + formatDemoMin(demo.startMin)
    endEl.textContent = proj.doneBy
    resetBtn.disabled = !isDemoModified(demo)

    // keyed rows: reordering moves the same elements, so focus and pointer capture survive
    const existing = new Map<string, HTMLLIElement>()
    for (const li of [...treeEl.children] as HTMLLIElement[])
      if (li.dataset.id) existing.set(li.dataset.id, li)
    const wanted = new Set(demo.tasks.map(t => t.id))
    for (const [id, li] of existing) if (!wanted.has(id)) li.remove()
    demo.tasks.forEach((task, idx) => {
      const tp = proj.tasks[task.id]
      let li = existing.get(task.id)
      if (!li) {
        li = document.createElement('li')
        li.dataset.id = task.id
        li.innerHTML =
          '<span class="ld-node" aria-hidden="true"></span>' +
          '<div class="ld-leaf" tabindex="0" role="button">' +
          '<span class="ld-sweep" aria-hidden="true"></span>' +
          '<span class="ld-ic" aria-hidden="true"></span>' +
          '<span class="ld-nm"></span>' +
          '<span class="ld-tm"></span>' +
          '<i class="ld-dur"></i>' +
          '<span class="ld-ok" aria-hidden="true">' +
          PX_CHECK +
          '</span>' +
          '<span class="ld-grow" aria-hidden="true"></span>' +
          '</div>'
      }
      li.className = [
        'ld-row',
        task.side,
        task.size,
        task.done ? 'done' : '',
        task.id === activeId ? 'cur' : '',
      ]
        .filter(Boolean)
        .join(' ')
      const leaf = li.querySelector<HTMLElement>('.ld-leaf')!
      leaf.style.setProperty('--lh', leafPx(task) + 'px')
      leaf.setAttribute(
        'aria-label',
        task.title +
          ', ' +
          tp.durLabel +
          (task.done ? ', done' : ', starts ' + tp.startLabel) +
          '. Space ticks, Alt+arrows move, + and − change length.',
      )
      leaf.setAttribute('aria-pressed', String(task.done))
      li.querySelector<HTMLElement>('.ld-ic')!.textContent = task.icon || '•'
      li.querySelector<HTMLElement>('.ld-nm')!.textContent = task.title
      li.querySelector<HTMLElement>('.ld-tm')!.textContent = task.done
        ? 'done'
        : tp.startLabel + '–' + tp.endLabel
      li.querySelector<HTMLElement>('.ld-dur')!.textContent = tp.durLabel
      if (treeEl.children[idx] !== li) treeEl.insertBefore(li, treeEl.children[idx] || null)
    })
  }

  const tick = (id: string, leaf: HTMLElement | null) => {
    const was = demo.tasks.find(t => t.id === id)
    demo = toggleTaskDone(demo, id)
    renderDemo()
    if (leaf && was && !was.done) {
      const sr = stage.getBoundingClientRect(),
        lr = leaf.getBoundingClientRect()
      sparks(stage, lr.left - sr.left + lr.width / 2, lr.top - sr.top + lr.height / 2)
    }
  }

  // ---- pointer gestures: vertical drag reorders, horizontal swipe ticks, the bottom edge stretches ----
  type Gest = {
    id: string
    li: HTMLElement
    leaf: HTMLElement
    x0: number
    y0: number
    mode: 'none' | 'drag' | 'swipe' | 'grow'
    min0: number
    top0: number
    /** the lifted leaf's current vertical offset (px) */
    ty: number
  }
  let g: Gest | null = null

  treeEl.addEventListener('pointerdown', e => {
    const leaf = (e.target as HTMLElement).closest<HTMLElement>('.ld-leaf')
    if (!leaf || e.button > 0) return
    const li = leaf.closest<HTMLElement>('.ld-row')!
    const task = demo.tasks.find(t => t.id === li.dataset.id)
    if (!task) return
    g = {
      id: task.id,
      li,
      leaf,
      x0: e.clientX,
      y0: e.clientY,
      mode: (e.target as HTMLElement).closest('.ld-grow') && !task.done ? 'grow' : 'none',
      min0: task.minutes,
      top0: li.getBoundingClientRect().top,
      ty: 0,
    }
    try {
      leaf.setPointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
    e.preventDefault()
  })

  treeEl.addEventListener('pointermove', e => {
    if (!g) return
    const dx = e.clientX - g.x0,
      dy = e.clientY - g.y0
    if (g.mode === 'none') {
      if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return
      g.mode = Math.abs(dx) > Math.abs(dy) ? 'swipe' : 'drag'
      g.li.classList.add(g.mode === 'drag' ? 'lifting' : 'swiping')
    }
    if (g.mode === 'grow') {
      const task = demo.tasks.find(t => t.id === g!.id)!
      const per = Math.max(1, task.reps && task.reps > 1 ? task.reps : 1)
      const next = setTaskDuration(demo, g.id, g.min0 + (dy * STRETCH_MIN_PER_PX) / per)
      if (next !== demo) {
        demo = next
        renderDemo()
      }
      return
    }
    if (g.mode === 'swipe') {
      const w = g.leaf.offsetWidth || 1
      const p = Math.max(-1, Math.min(1, dx / w))
      g.leaf.style.translate = Math.round(dx * 0.6) + 'px 0'
      g.leaf.style.setProperty('--sw', Math.abs(p).toFixed(3))
      g.leaf.classList.toggle('ready', Math.abs(p) >= SWIPE_DONE)
      return
    }
    // drag: find the slot under the pointer from the other leaves' middles
    const rows = [...treeEl.children] as HTMLElement[]
    let to = 0
    rows.forEach(r => {
      if (r === g!.li) return
      const rr = r.getBoundingClientRect()
      if (e.clientY > rr.top + rr.height / 2) to++
    })
    const from = rows.indexOf(g.li)
    if (to !== from) {
      demo = moveDemoTask(demo, g.id, to)
      renderFlip(g.id)
    }
    // keep the lifted leaf under the pointer wherever its row now sits
    const layoutTop = g.li.getBoundingClientRect().top - g.ty
    g.ty = Math.round(g.top0 + dy - layoutTop)
    g.li.style.translate = '0 ' + g.ty + 'px'
  })

  const endGesture = () => {
    if (!g) return
    const { li, leaf, mode, id } = g
    g = null
    li.classList.remove('lifting', 'swiping')
    if (mode === 'swipe') {
      const ready = leaf.classList.contains('ready')
      leaf.classList.remove('ready')
      leaf.style.translate = ''
      leaf.style.removeProperty('--sw')
      if (ready) tick(id, leaf)
    } else if (mode === 'drag' && li.style.translate) {
      const from = li.style.translate
      li.style.translate = ''
      if (!S.RM)
        li.animate([{ translate: from }, { translate: '0 0' }], { duration: 160, easing: 'ease-out' })
    } else if (mode === 'none') {
      leaf.focus()
    }
  }
  treeEl.addEventListener('pointerup', endGesture)
  treeEl.addEventListener('pointercancel', endGesture)

  // keyboard: Space/Enter ticks, Alt+↑/↓ moves, + / − change length
  treeEl.addEventListener('keydown', e => {
    const leaf = (e.target as HTMLElement).closest<HTMLElement>('.ld-leaf')
    if (!leaf) return
    const id = leaf.closest<HTMLElement>('.ld-row')!.dataset.id!
    const idx = demo.tasks.findIndex(t => t.id === id)
    const task = demo.tasks[idx]
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      tick(id, leaf)
    } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      demo = moveDemoTask(demo, id, idx + (e.key === 'ArrowUp' ? -1 : 1))
      renderFlip()
      leaf.focus()
    } else if ((e.key === '+' || e.key === '=' || e.key === '-' || e.key === '−') && !task.done) {
      e.preventDefault()
      demo = setTaskDuration(
        demo,
        id,
        task.minutes + (e.key === '-' || e.key === '−' ? -1 : 1) * DEMO_MIN_TASK_MIN * 3,
      )
      renderDemo()
    }
  })

  resetBtn.onclick = () => {
    if (!isDemoModified(demo)) return
    demo = createDemoState(demo.presetId)
    renderFlip()
  }

  renderDemo()

  const dismiss = (after: () => void) => {
    document.removeEventListener('keydown', onKey, true)
    document.body.classList.remove('landing')
    el.classList.add('out')
    setTimeout(() => el.remove(), S.RM ? 0 : 380)
    after()
  }
  const onKey = (e: KeyboardEvent) => {
    if (!revisit || e.key !== 'Escape') return
    e.preventDefault()
    e.stopImmediatePropagation()
    dismiss(onStart)
  }
  if (revisit) document.addEventListener('keydown', onKey, true)
  go.focus()
  go.onclick = () => {
    if (!revisit) {
      S.set.landed = true
      saveSet()
    }
    dismiss(onStart)
  }
  if (replay) replay.onclick = () => dismiss(() => openOnboarding({ replay: true }))
}
