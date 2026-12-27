// The landing page: a short pitch on the left and, on the right, a live PLAY MODE miniature of doneby using
// production timeline markup (.row, .it, .node, .crn, .tm, .nm, .nowRoot, .capS/.capE, PX_CHECK) and theme tokens.
// Shown on a first visit until Get started is pressed (Settings.landed), or when revisited from the done/by menu.
// Interacting with the demo never touches localStorage or live app state.
import {
  DEMO_STEP_MIN,
  activeDemoTaskId,
  adjustTaskDuration,
  createDemoState,
  demoNowIndex,
  demoSizeClass,
  formatDemoMin,
  isDemoModified,
  projectDemo,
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

/** The done/by wordmark using the Doto dot-matrix font and accented `/` (matching the app header's .brand). */
const WORDMARK = (cls: string) =>
  '<span class="' +
  cls +
  '" aria-label="done/by"><span aria-hidden="true">done</span>' +
  '<span class="sl" aria-hidden="true">/</span>' +
  '<span aria-hidden="true">by</span></span>'

/** Square-pixel play arrow for the live demo's Play mode badge (avoids a stop-like solid square). */
const PX_PLAY =
  '<svg class="ld-playIco" viewBox="0 0 4 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  '<rect x="0" y="0" width="1" height="7"/>' +
  '<rect x="1" y="1" width="1" height="5"/>' +
  '<rect x="2" y="2" width="1" height="3"/>' +
  '<rect x="3" y="3" width="1" height="1"/>' +
  '</svg>'

/** Leaf height in the live demo: proportional to its duration, keeping all 4 tasks crisp above the fold. */
const leafPx = (task: DemoTask) => Math.round(Math.max(46, Math.min(82, 40 + taskTotalMin(task) * 0.18)))
const SWIPE_DONE_RATIO = 0.32
const SWIPE_DONE_PX = 52
const SWIPE_MOVE_PX = 7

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
    '<div class="ld-r" aria-label="Interactive live Play mode example">' +
    '<div class="ld-bar">' +
    WORDMARK('ld-brand') +
    '<b class="ld-t dot" id="ldFin" aria-live="polite"></b>' +
    '<span class="ld-chip" id="ldChip" hidden></span>' +
    '<span class="ld-mode" aria-hidden="true">' +
    PX_PLAY +
    'play</span>' +
    '<button type="button" class="ld-reset" id="ldReset" aria-label="Reset the example" title="Reset">↺</button>' +
    '</div>' +
    '<div class="ld-stage">' +
    '<div class="cap capS on" aria-hidden="true"><i></i><b>wake up</b><small id="ldStart"></small></div>' +
    '<div class="ld-list" id="ldTree" role="list" aria-label="Live Play mode example: click or swipe any leaf to complete"></div>' +
    '<div class="ld-allDone" id="ldAllDone" hidden role="status">' +
    '<span class="ld-adChk" aria-hidden="true">' +
    PX_CHECK +
    '</span>' +
    '<span class="ld-adTxt">All tasks finished</span>' +
    '<button type="button" class="ld-adBtn" id="ldDoneReset">Replay</button>' +
    '</div>' +
    '<div class="cap capE" aria-hidden="true"><i></i><b>finish</b><small id="ldEnd"></small></div>' +
    '</div>' +
    '<p class="ld-hint" aria-hidden="true"><span>■ click or swipe leaf</span><span>✓ live done by</span><span>↺ reset anytime</span></p>' +
    '</div></div>'

  document.body.appendChild(el)
  document.body.classList.add('landing')

  const go = el.querySelector<HTMLButtonElement>('#ldGo')!
  const replay = el.querySelector<HTMLButtonElement>('#ldReplay')
  const finEl = el.querySelector<AnimEl>('#ldFin')!
  const chipEl = el.querySelector<HTMLElement>('#ldChip')!
  const startEl = el.querySelector<HTMLElement>('#ldStart')!
  const endEl = el.querySelector<HTMLElement>('#ldEnd')!
  const treeEl = el.querySelector<HTMLElement>('#ldTree')!
  const allDoneEl = el.querySelector<HTMLElement>('#ldAllDone')!
  const doneResetBtn = el.querySelector<HTMLButtonElement>('#ldDoneReset')!
  const resetBtn = el.querySelector<HTMLButtonElement>('#ldReset')!
  const stage = el.querySelector<HTMLElement>('.ld-stage')!

  const nowRootEl = document.createElement('div')
  nowRootEl.id = 'ldNowRoot'
  nowRootEl.className = 'nowRoot'
  nowRootEl.setAttribute('aria-label', 'Current time on the example tree')
  nowRootEl.innerHTML =
    '<div class="nrBar"><span class="nrPill"><i class="gem" aria-hidden="true"><b></b></i><span>now</span><b id="ldNowTime">' +
    formatDemoMin(demo.startMin) +
    '</b></span></div>'
  const nowTimeEl = nowRootEl.querySelector<HTMLElement>('#ldNowTime')!

  const renderDemo = () => {
    const proj = projectDemo(demo)
    const activeId = activeDemoTaskId(demo)
    const nowIdx = demoNowIndex(demo)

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

    const startStr = formatDemoMin(demo.startMin)
    startEl.textContent = startStr
    nowTimeEl.textContent = startStr
    endEl.textContent = proj.doneBy
    allDoneEl.hidden = !proj.allDone
    stage.classList.toggle('allDone', proj.allDone)
    resetBtn.disabled = !isDemoModified(demo)

    // Keyed production .row reconciliation: preserves focus and element identity across state flips
    const existing = new Map<string, HTMLElement>()
    for (const row of [...treeEl.querySelectorAll<HTMLElement>(':scope > .row')]) {
      if (row.dataset.id) existing.set(row.dataset.id, row)
    }
    const wanted = new Set(demo.tasks.map(t => t.id))
    for (const [id, row] of existing) if (!wanted.has(id)) row.remove()

    const orderedRows: HTMLElement[] = []
    demo.tasks.forEach(task => {
      const tp = proj.tasks[task.id]
      const isCur = task.id === activeId
      let row = existing.get(task.id)
      if (!row) {
        row = document.createElement('div')
        row.dataset.id = task.id
        row.setAttribute('role', 'listitem')
        row.innerHTML =
          '<span class="node" aria-hidden="true"></span>' +
          '<div class="it" tabindex="0" role="button">' +
          '<span class="crn" aria-hidden="true"></span>' +
          '<span class="fade" aria-hidden="true"></span>' +
          '<span class="rail" aria-hidden="true"></span>' +
          '<div class="nm"><span class="tt">' +
          '<span class="icw"><span class="ic" aria-hidden="true"></span></span>' +
          '<span class="tn"></span>' +
          '</span></div>' +
          '<div class="tm"><b></b><span class="ln"></span></div>' +
          '<span class="tick" aria-hidden="true">' +
          PX_CHECK +
          '</span>' +
          '<span class="swpCue" aria-hidden="true">DONE</span>' +
          '</div>'
      }
      row.className = [
        'row',
        task.side,
        demoSizeClass(task.size),
        task.done ? 'done' : '',
        isCur ? 'cur' : '',
      ]
        .filter(Boolean)
        .join(' ')

      const card = row.querySelector<HTMLElement>('.it')!
      card.style.setProperty('--lh', leafPx(task) + 'px')
      card.setAttribute(
        'aria-label',
        task.title +
          ', ' +
          tp.durLabel +
          (task.done ? ', done' : isCur ? ', active now' : ', starts ' + tp.startLabel) +
          '. Click, swipe, or press Space to toggle done.',
      )
      card.setAttribute('aria-pressed', String(task.done))

      row.querySelector<HTMLElement>('.ic')!.textContent = task.icon || '•'
      row.querySelector<HTMLElement>('.tn')!.textContent = task.title
      row.querySelector<HTMLElement>('.tm b')!.textContent = task.done
        ? 'done'
        : isCur
          ? 'now'
          : tp.startLabel
      row.querySelector<HTMLElement>('.tm .ln')!.textContent = tp.durLabel
      row.querySelector<HTMLElement>('.swpCue')!.textContent = task.done ? 'UNDO' : 'DONE'
      orderedRows.push(row)
    })

    // Sync row order in DOM
    let cursor = treeEl.firstElementChild
    orderedRows.forEach(r => {
      while (cursor && !cursor.classList.contains('row')) cursor = cursor.nextElementSibling
      if (cursor !== r) treeEl.insertBefore(r, cursor || null)
      else cursor = cursor.nextElementSibling
    })

    // Position the live .nowRoot marker right above the active task (or after the last task when all done)
    if (!orderedRows.length) {
      nowRootEl.remove()
    } else if (nowIdx < orderedRows.length) {
      const anchor = orderedRows[nowIdx]
      if (nowRootEl.nextElementSibling !== anchor) treeEl.insertBefore(nowRootEl, anchor)
    } else {
      const last = orderedRows[orderedRows.length - 1]
      if (last.nextElementSibling !== nowRootEl) last.after(nowRootEl)
    }
  }

  const flipDone = (id: string, card: HTMLElement | null) => {
    const prev = demo.tasks.find(t => t.id === id)
    if (!prev) return
    demo = toggleTaskDone(demo, id)
    renderDemo()
    if (card && !prev.done) {
      const sr = stage.getBoundingClientRect(),
        cr = card.getBoundingClientRect()
      sparks(stage, cr.left - sr.left + cr.width / 2, cr.top - sr.top + cr.height / 2)
    }
  }

  // ---- pointer tracking for subtle border highlight + Play-mode click or swipe-to-complete ----
  type SwipeGest = {
    id: string
    card: HTMLElement
    x0: number
    y0: number
    swiping: boolean
    ready: boolean
    pointerId: number
  }
  let g: SwipeGest | null = null

  treeEl.addEventListener('pointermove', e => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.it')
    if (card && !g) {
      const r = card.getBoundingClientRect()
      card.style.setProperty('--mx', Math.round(e.clientX - r.left) + 'px')
      card.style.setProperty('--my', Math.round(e.clientY - r.top) + 'px')
    }
    if (!g) return
    const dx = e.clientX - g.x0
    const dy = e.clientY - g.y0
    if (!g.swiping) {
      if (Math.abs(dx) < SWIPE_MOVE_PX && Math.abs(dy) < SWIPE_MOVE_PX) return
      if (Math.abs(dy) > Math.abs(dx)) {
        g = null
        return
      }
      g.swiping = true
      g.card.classList.add('swpDone')
      try {
        g.card.setPointerCapture(g.pointerId)
      } catch {
        /* ignore */
      }
    }
    const w = Math.max(120, g.card.offsetWidth || 160)
    const dist = Math.abs(dx)
    const pct = Math.min(100, (dist / Math.max(SWIPE_DONE_PX, w * SWIPE_DONE_RATIO)) * 100)
    const clampedX = Math.max(-72, Math.min(72, Math.round(dx * 0.55)))
    g.ready = dist >= SWIPE_DONE_PX || dist / w >= SWIPE_DONE_RATIO
    g.card.classList.toggle('swpLeft', dx < 0)
    g.card.classList.toggle('swpReady', g.ready)
    g.card.style.setProperty('--swx', clampedX + 'px')
    g.card.style.setProperty('--swp', pct.toFixed(1) + '%')
  })

  treeEl.addEventListener('pointerdown', e => {
    if (e.button > 0) return
    const card = (e.target as HTMLElement).closest<HTMLElement>('.it')
    if (!card) return
    const row = card.closest<HTMLElement>('.row')
    if (!row?.dataset.id) return
    g = {
      id: row.dataset.id,
      card,
      x0: e.clientX,
      y0: e.clientY,
      swiping: false,
      ready: false,
      pointerId: e.pointerId,
    }
  })

  const clearSwipeVisuals = (card: HTMLElement) => {
    card.classList.remove('swpDone', 'swpLeft', 'swpReady', 'swpConfirm')
    card.style.removeProperty('--swx')
    card.style.removeProperty('--swp')
  }

  const endPointer = (cancelled: boolean) => {
    if (!g) return
    const { id, card, swiping, ready } = g
    g = null
    if (cancelled) {
      clearSwipeVisuals(card)
      return
    }
    if (swiping) {
      if (ready) {
        if (!S.RM) {
          card.classList.add('swpConfirm')
          setTimeout(() => clearSwipeVisuals(card), 260)
        } else {
          clearSwipeVisuals(card)
        }
        flipDone(id, card)
      } else {
        clearSwipeVisuals(card)
      }
      return
    }
    // Clean click / tap toggles done directly in Play mode
    flipDone(id, card)
  }

  treeEl.addEventListener('pointerup', () => endPointer(false))
  treeEl.addEventListener('pointercancel', () => endPointer(true))

  // Keyboard support: Space/Enter toggles done, ↑/↓ navigates leaves, +/− adjusts unticked length
  treeEl.addEventListener('keydown', e => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.it')
    if (!card) return
    const row = card.closest<HTMLElement>('.row')
    const id = row?.dataset.id
    if (!id) return
    const task = demo.tasks.find(t => t.id === id)
    if (!task) return

    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      flipDone(id, card)
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const cards = [...treeEl.querySelectorAll<HTMLElement>('.row > .it')]
      const idx = cards.indexOf(card)
      const next = cards[idx + (e.key === 'ArrowUp' ? -1 : 1)]
      next?.focus()
    } else if ((e.key === '+' || e.key === '=' || e.key === '-' || e.key === '−') && !task.done) {
      e.preventDefault()
      demo = adjustTaskDuration(demo, id, (e.key === '-' || e.key === '−' ? -1 : 1) * DEMO_STEP_MIN)
      renderDemo()
    }
  })

  const resetDemo = () => {
    if (!isDemoModified(demo)) return
    demo = createDemoState(demo.presetId)
    renderDemo()
  }
  resetBtn.onclick = resetDemo
  doneResetBtn.onclick = resetDemo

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
