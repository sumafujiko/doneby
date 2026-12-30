// The landing page: a short pitch on the left and, on the right, a live PLAY MODE miniature of doneby using
// production timeline markup (.row, .it, .node, .crn, .tm, .nm, .nowRoot, .capS/.capE, PX_CHECK) and theme tokens.
// Shown on a first visit until Get started is pressed (Settings.landed), or when revisited from the done/by menu.
// Interacting with the demo never touches localStorage or live app state.
import { syncSides } from '../spine/dom'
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
import { completedFlipSide } from '../../core/timeline'
import { esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { flipTo, type AnimEl } from '../../fx/text'
import { bindSwipe } from '../now/swipeDone'
import { openOnboarding } from './onboarding'
import { pastePlan, readClip } from '../io/io'
import { t, tx } from '../settings/lang'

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
  el.setAttribute('aria-label', tx('Welcome to doneby'))
  el.innerHTML =
    '<div class="ld-in">' +
    '<div class="ld-l">' +
    '<h1 class="ld-logo">' +
    WORDMARK('ld-word') +
    '</h1>' +
    '<p class="ld-q">' +
    tx('Know {when}, then {done}.', {
      when: '<mark class="ld-hi">' + tx('when you’ll be done') + '</mark>',
      done: '<mark class="ld-hi">' + tx('get it done') + '</mark>',
    }) +
    '</p>' +
    '<p class="ld-b">' +
    tx('Plan your day as a pixel tree. Every task, set and break adds up to one live finish time.') +
    '</p>' +
    '<ul class="ld-pillars" aria-label="' +
    tx('How doneby works') +
    '">' +
    '<li><b>01</b>' +
    tx('add tasks') +
    '</li>' +
    '<li><b>02</b>' +
    tx('see when you’re done') +
    '</li>' +
    '<li><b>03</b>' +
    tx('press play') +
    '</li>' +
    '</ul>' +
    '<div class="ld-acts">' +
    '<button type="button" class="ld-go" id="ldGo">' +
    tx(revisit ? 'Back to my day' : 'Get started') +
    ' <span aria-hidden="true">→</span></button>' +
    '<button type="button" class="ld-sec" id="ldImp">' +
    tx('Paste an AI plan') +
    '</button>' +
    (revisit
      ? '<button type="button" class="ld-sec" id="ldReplay">' + tx('Replay the first setup') + '</button>'
      : '') +
    '</div>' +
    '<small class="ld-f">' +
    tx('Free · works offline · no account needed') +
    '</small>' +
    '</div>' +
    '<div class="ld-r" aria-label="' +
    tx('Example day') +
    '">' +
    '<div class="ld-bar">' +
    WORDMARK('ld-brand') +
    '<b class="ld-t dot" id="ldFin" aria-live="polite"></b>' +
    '<span class="ld-chip" id="ldChip" hidden></span>' +
    '<span class="ld-mode" aria-hidden="true">' +
    PX_PLAY +
    tx('play') +
    '</span>' +
    '<button type="button" class="ld-reset" id="ldReset" aria-label="' +
    tx('Reset the example') +
    '" title="' +
    tx('Reset the example') +
    '">↺</button>' +
    '</div>' +
    '<div class="ld-stage">' +
    '<div class="cap capS on" aria-hidden="true"><i></i><b>' +
    t('wakeUp') +
    '</b><small id="ldStart"></small></div>' +
    '<div class="ld-list" id="ldTree" role="list" aria-label="' +
    tx('Example day: swipe a task to finish it') +
    '"></div>' +
    '<div class="ld-allDone" id="ldAllDone" hidden role="status">' +
    '<span class="ld-adChk" aria-hidden="true">' +
    PX_CHECK +
    '</span>' +
    '<span class="ld-adTxt">' +
    tx('All tasks finished') +
    '</span>' +
    '<button type="button" class="ld-adBtn" id="ldDoneReset">' +
    tx('Again') +
    '</button>' +
    '</div>' +
    '<div class="cap capE" aria-hidden="true"><i></i><b>done/</b><small id="ldEnd"></small></div>' +
    '</div>' +
    '<p class="ld-hint" aria-hidden="true"><span>' +
    tx('swipe a task → it’s done') +
    '</span><span>↺ ' +
    tx('start again') +
    '</span></p>' +
    '</div></div>'

  document.body.appendChild(el)
  document.body.classList.add('landing')
  syncSides()

  const go = el.querySelector<HTMLButtonElement>('#ldGo')!
  const impBtn = el.querySelector<HTMLButtonElement>('#ldImp')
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
  nowRootEl.setAttribute('aria-label', tx('Current time'))
  nowRootEl.innerHTML =
    '<div class="nrBar"><span class="nrPill"><i class="gem" aria-hidden="true"><b></b></i><span>' +
    t('nowRoot') +
    '</span><b id="ldNowTime">' +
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
      chipEl.textContent = tx('all done')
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
          '<span class="ld-how" aria-hidden="true">' +
          t('swipeCue') +
          ' →</span>' +
          '</div>'
        const own = row,
          leafEl = row.querySelector<HTMLElement>('.it')!,
          find = () => demo.tasks.find(t => t.id === task.id)
        bindSwipe(leafEl, own, {
          list: () => treeEl,
          can: () => !find()?.done,
          completes: () => true,
          target: from => completedFlipSide(from),
          setSide: side => {
            demo = { ...demo, tasks: demo.tasks.map(t => (t.id === task.id ? { ...t, side } : t)) }
          },
          commit: () => {
            swipedAt = Date.now()
            return () => {
              swipedAt = Date.now()
              flipDone(task.id, leafEl)
            }
          },
        })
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
        tx(task.title) +
          ', ' +
          tp.durLabel +
          ', ' +
          (task.done ? tx('done') : isCur ? tx('now') : tx('starts {t}', { t: tp.startLabel })) +
          '. ' +
          tx(task.done ? 'Tap or press Space to take it back.' : 'Swipe or press Space to finish it.'),
      )
      card.setAttribute('aria-pressed', String(task.done))

      row.querySelector<HTMLElement>('.ic')!.textContent = task.icon || '•'
      row.querySelector<HTMLElement>('.tn')!.textContent = tx(task.title)
      row.querySelector<HTMLElement>('.tm b')!.textContent = task.done
        ? 'done'
        : isCur
          ? t('nowRoot')
          : tp.startLabel
      row.querySelector<HTMLElement>('.tm .ln')!.textContent = tp.durLabel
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

  // ---- soft highlight that follows the pointer ----
  treeEl.addEventListener('pointermove', e => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.it')
    if (!card) return
    const r = card.getBoundingClientRect()
    card.style.setProperty('--mx', Math.round(e.clientX - r.left) + 'px')
    card.style.setProperty('--my', Math.round(e.clientY - r.top) + 'px')
  })

  // A tap never finishes a leaf, as in the app: it shows how to swipe. A tap on a finished one takes it back.
  let swipedAt = 0
  treeEl.addEventListener('click', e => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.it'),
      row = card?.closest<HTMLElement>('.row')
    if (!card || !row || row.dataset.turning || Date.now() - swipedAt < 500) return
    if (row.classList.contains('done')) return flipDone(row.dataset.id!, card)
    card.classList.remove('ld-nudge')
    void card.offsetWidth
    card.classList.add('ld-nudge')
    setTimeout(() => card.classList.remove('ld-nudge'), 1300)
  })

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
    syncSides()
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
  if (impBtn) {
    impBtn.onclick = () => {
      if (!revisit) {
        S.set.landed = true
        S.set.onboarded = true
        S.set.quest = 'done'
        saveSet()
      }
      const clip = readClip()
      dismiss(() => pastePlan(clip))
    }
  }
  if (replay) replay.onclick = () => dismiss(() => openOnboarding({ replay: true }))
}
