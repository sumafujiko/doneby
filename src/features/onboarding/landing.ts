// The landing page: product showcase + interactive zero-backend finish-time demo.
// Shown on a first visit until Get started is pressed (Settings.landed), or when revisited from the done/by menu.
// Interacting with the demo never touches localStorage or live app state.
import {
  DEMO_MAX_TASK_MIN,
  DEMO_MIN_TASK_MIN,
  DEMO_PRESETS,
  DEMO_STEP_MIN,
  activeDemoTaskId,
  adjustTaskDuration,
  createDemoState,
  formatDemoMin,
  formatSpanMin,
  getDemoPreset,
  isDemoModified,
  pickAdjustableTaskId,
  projectDemo,
  switchDemoPreset,
  tickFirstTodo,
  toggleBonusTask,
  toggleTaskDone,
  type DemoPresetId,
  type DemoState,
} from '../../core/landingDemo'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { mountSprite, playSprite, type Frame, type Layer, type Sprite } from '../../fx/sprite'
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

// Original 20x16 pixel-art companion sprite (square pixels, theme palette slots: k ink, m muted, a accent, y gold, e sf, s confirm).
const M_GROUND: Layer = { art: ['m.m.m.m.m.m.m.m.m.m.'], x: 0, y: 15 }
const mBody = (y: number, eyes: 'open' | 'wink' | 'happy', armsUp: boolean): Layer[] => {
  const antenna: Layer = {
    art: ['...a', '..a.', '.a..', 'a...'],
    x: 8,
    y: y - 4,
  }
  const face: string[] =
    eyes === 'happy'
      ? ['keekeeeekeek', 'kekekeekekek']
      : eyes === 'wink'
        ? ['keekkeeeeeek', 'keekkeekkeek']
        : ['keekkeekkeek', 'keekkeekkeek']
  const box: Layer = {
    art: [
      '.kkkkkkkkkk.',
      'keeeeeeeeeek',
      face[0],
      face[1],
      'keeeeeeeeeek',
      'keeeaaaaeeek',
      'keeeeeeeeeek',
      '.kkkkkkkkkk.',
      '...kk..kk...',
      '..kkk..kkk..',
    ],
    x: 4,
    y,
  }
  const arms: Layer[] = armsUp
    ? [
        { art: ['k.', 'kk'], x: 2, y: y + 2 },
        { art: ['.k', 'kk'], x: 16, y: y + 2 },
      ]
    : [
        { art: ['kk', 'k.'], x: 2, y: y + 4 },
        { art: ['kk', '.k'], x: 16, y: y + 4 },
      ]
  return [M_GROUND, antenna, box, ...arms]
}
const M_SPARK_SM: Layer = { art: ['.y.', 'y.y', '.y.'], x: 14, y: 1 }
const M_SPARK_LG: Layer = { art: ['.s.', 'sys', '.s.'], x: 15, y: 0 }
const M_SPARK_L: Layer = { art: ['a.', '.a'], x: 1, y: 2 }

const LANDING_SPRITE: Sprite = {
  w: 20,
  h: 16,
  ms: 120,
  frames: [
    mBody(4, 'open', false),
    [...mBody(4, 'wink', false), M_SPARK_SM],
    [...mBody(3, 'happy', true), M_SPARK_SM, M_SPARK_L],
    [...mBody(3, 'happy', true), M_SPARK_LG, M_SPARK_L],
    [...mBody(4, 'wink', false), M_SPARK_SM],
    mBody(4, 'open', false),
  ] as Frame[],
}

const POKE_LINES = [
  'try ticking a leaf →',
  'one clock, zero guesswork',
  'tweak +15m, watch it flip',
  'works offline on your device',
]

function burstSparks(anchor: HTMLElement | null) {
  if (S.RM || !anchor) return
  const host = anchor.closest<HTMLElement>('.ld-r')
  if (!host) return
  const ar = anchor.getBoundingClientRect()
  const hr = host.getBoundingClientRect()
  const cx = ar.left - hr.left + ar.width / 2
  const cy = ar.top - hr.top + ar.height / 2
  const vecs = [
    [-22, -16],
    [22, -16],
    [-26, 2],
    [26, 2],
    [-14, 18],
    [14, 18],
  ]
  vecs.forEach(([dx, dy], idx) => {
    const sp = document.createElement('i')
    sp.className = 'ld-spk' + (idx % 2 ? ' alt' : '')
    sp.setAttribute('aria-hidden', 'true')
    sp.style.left = Math.round(cx) + 'px'
    sp.style.top = Math.round(cy) + 'px'
    sp.style.setProperty('--dx', dx + 'px')
    sp.style.setProperty('--dy', dy + 'px')
    host.appendChild(sp)
    setTimeout(() => sp.remove(), 380)
  })
}

export function openLanding(onStart: () => void, opts?: { revisit?: boolean }) {
  if (document.getElementById('landing')) return
  const revisit = !!opts?.revisit
  let demo: DemoState = createDemoState('focus')
  let selectedId: string | null = demo.tasks[0]?.id ?? null
  let lastFin = ''
  let pokeIdx = 0

  const el = document.createElement('section')
  el.id = 'landing'
  el.setAttribute('aria-label', 'Welcome to doneby')
  el.innerHTML =
    '<div class="ld-in">' +
    '<div class="ld-l">' +
    '<div class="ld-topMark">' +
    SLASH_SVG +
    '<button type="button" class="ld-mascot" id="ldMascot" aria-label="Poke doneby pixel companion">' +
    '<span class="ld-spr" id="ldSpr"></span>' +
    '<span class="ld-say" id="ldSay">try the live demo →</span>' +
    '</button>' +
    '</div>' +
    '<h1 class="ld-logo"><span>done</span><span class="sl">/</span><span>by</span></h1>' +
    '<p class="ld-q">Get your day done.</p>' +
    '<p class="ld-b">Map your day as a pixel tree of tasks. done/by adds up every task, rep and break into one live finish time — then guides you through it, one leaf at a time.</p>' +
    '<ul class="ld-pillars" aria-label="How doneby works">' +
    '<li><b>01</b> map leaves</li>' +
    '<li><b>02</b> see done by</li>' +
    '<li><b>03</b> hit play</li>' +
    '</ul>' +
    '<div class="ld-acts">' +
    '<button type="button" class="ld-go" id="ldGo">' +
    (revisit ? 'Back to my day' : 'Get started') +
    ' <span aria-hidden="true">→</span></button>' +
    (revisit ? '<button type="button" class="ld-sec" id="ldReplay">Replay intro</button>' : '') +
    '</div>' +
    '<small class="ld-f">Free · works offline · your plans stay on this device</small>' +
    '</div>' +
    '<div class="ld-r" aria-label="Interactive finish-time demo">' +
    '<span class="crn" aria-hidden="true"></span>' +
    '<div class="ld-tabs" role="tablist" aria-label="Example plans">' +
    DEMO_PRESETS.map(
      p =>
        '<button type="button" class="ld-tab" role="tab" data-preset="' +
        p.id +
        '" aria-selected="' +
        (p.id === demo.presetId ? 'true' : 'false') +
        '">' +
        esc(p.label) +
        '</button>',
    ).join('') +
    '</div>' +
    '<div class="ld-hero">' +
    '<div class="ld-krow">' +
    '<span class="ld-k">done by</span>' +
    '<span class="ld-chip" id="ldChip" hidden></span>' +
    '</div>' +
    '<b class="ld-t dot" id="ldFin" aria-live="polite"></b>' +
    '<div class="ld-sub" id="ldSub"></div>' +
    '<div class="ld-bar" aria-hidden="true"><i id="ldBarI"></i></div>' +
    '<div class="ld-barl"><span id="ldBarA"></span><span id="ldBarB"></span></div>' +
    '</div>' +
    '<ol class="ld-tree" id="ldTree"></ol>' +
    '<div class="ld-ctrl" aria-label="Demo controls">' +
    '<div class="ld-stepGrp">' +
    '<span class="ld-target" id="ldTarget"></span>' +
    '<button type="button" class="ld-btn" id="ldMinus" aria-label="Subtract 15 minutes">−15m</button>' +
    '<button type="button" class="ld-btn" id="ldPlus" aria-label="Add 15 minutes">+15m</button>' +
    '</div>' +
    '<div class="ld-actGrp">' +
    '<button type="button" class="ld-btn ld-bonus" id="ldBonus"></button>' +
    '<button type="button" class="ld-btn ld-tickBtn" id="ldTickFirst"></button>' +
    '<button type="button" class="ld-btn ld-reset" id="ldReset" aria-label="Reset demo" title="Reset demo">↺</button>' +
    '</div>' +
    '</div>' +
    '<small class="ld-note">live sandbox · nothing saved until you press get started</small>' +
    '</div></div>'

  document.body.appendChild(el)
  document.body.classList.add('landing')

  const go = el.querySelector<HTMLButtonElement>('#ldGo')!
  const replay = el.querySelector<HTMLButtonElement>('#ldReplay')
  const sprHost = el.querySelector<HTMLElement>('#ldSpr')!
  const sayEl = el.querySelector<HTMLElement>('#ldSay')!
  const mascotBtn = el.querySelector<HTMLButtonElement>('#ldMascot')!
  const finEl = el.querySelector<AnimEl>('#ldFin')!
  const chipEl = el.querySelector<HTMLElement>('#ldChip')!
  const subEl = el.querySelector<HTMLElement>('#ldSub')!
  const barI = el.querySelector<HTMLElement>('#ldBarI')!
  const barA = el.querySelector<HTMLElement>('#ldBarA')!
  const barB = el.querySelector<HTMLElement>('#ldBarB')!
  const treeEl = el.querySelector<HTMLOListElement>('#ldTree')!
  const targetEl = el.querySelector<HTMLElement>('#ldTarget')!
  const minusBtn = el.querySelector<HTMLButtonElement>('#ldMinus')!
  const plusBtn = el.querySelector<HTMLButtonElement>('#ldPlus')!
  const bonusBtn = el.querySelector<HTMLButtonElement>('#ldBonus')!
  const tickFirstBtn = el.querySelector<HTMLButtonElement>('#ldTickFirst')!
  const resetBtn = el.querySelector<HTMLButtonElement>('#ldReset')!
  const tabBtns = [...el.querySelectorAll<HTMLButtonElement>('.ld-tab')]

  mountSprite(sprHost, LANDING_SPRITE)

  const react = (line: string, animate = true) => {
    sayEl.textContent = line
    if (animate) playSprite(sprHost, LANDING_SPRITE)
  }

  const renderDemo = (opts?: { sparkEl?: HTMLElement | null }) => {
    const preset = getDemoPreset(demo.presetId)
    const proj = projectDemo(demo)
    const activeId = activeDemoTaskId(demo)
    selectedId = pickAdjustableTaskId(demo, selectedId)
    const selectedTask = selectedId ? demo.tasks.find(t => t.id === selectedId) : undefined

    // Preset tabs
    tabBtns.forEach(btn => {
      btn.setAttribute('aria-selected', btn.dataset.preset === demo.presetId ? 'true' : 'false')
    })

    // Live Doto done-by split-flap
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

    // Delta / completion chip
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
      chipEl.textContent = ''
    }

    // Sub-line & progress bar
    subEl.textContent = proj.allDone
      ? 'all ' + proj.totalCount + ' leaves done · finished at ' + formatDemoMin(demo.startMin)
      : 'starts ' + formatDemoMin(demo.startMin) + ' · ' + formatSpanMin(proj.remainingMin) + ' left'
    barI.style.width = proj.progressPct + '%'
    barI.classList.toggle('full', proj.allDone)
    barA.textContent = proj.doneCount + ' / ' + proj.totalCount + ' done'
    barB.textContent = preset.tagline

    // Square-pixel leaf spine (keyed updates so ticking/tweaking never flashes or drops button focus)
    const existing = new Map<string, HTMLLIElement>()
    for (const li of [...treeEl.children] as HTMLLIElement[]) {
      if (li.dataset.id) existing.set(li.dataset.id, li)
    }
    const wanted = new Set(demo.tasks.map(t => t.id))
    for (const [id, li] of existing) {
      if (!wanted.has(id)) {
        li.remove()
        existing.delete(id)
      }
    }
    demo.tasks.forEach((task, idx) => {
      const tp = proj.tasks[task.id]
      const isCur = task.id === activeId
      const isSel = task.id === selectedId && !task.done
      let li = existing.get(task.id)
      const isNew = !li
      if (!li) {
        li = document.createElement('li')
        li.dataset.id = task.id
        li.innerHTML =
          '<span class="ld-node" aria-hidden="true"></span>' +
          '<div class="ld-leaf">' +
          '<button type="button" class="ld-leafBody" data-sel="' +
          esc(task.id) +
          '">' +
          '<span class="ld-tm"></span>' +
          '<span class="ld-nm"></span>' +
          '<i class="ld-dur"></i>' +
          '</button>' +
          '<button type="button" class="ld-tick" data-tick="' +
          esc(task.id) +
          '">' +
          PX_CHECK +
          '</button>' +
          '</div>'
      }
      li.className = [
        'ld-row',
        task.side,
        task.size,
        task.done ? 'done' : '',
        isCur ? 'cur' : '',
        isSel ? 'sel' : '',
        isNew ? 'enter' : '',
      ]
        .filter(Boolean)
        .join(' ')
      const bodyBtn = li.querySelector<HTMLButtonElement>('.ld-leafBody')!
      bodyBtn.setAttribute('aria-pressed', isSel ? 'true' : 'false')
      li.querySelector<HTMLElement>('.ld-tm')!.textContent = tp.startLabel
      li.querySelector<HTMLElement>('.ld-nm')!.textContent = task.title
      li.querySelector<HTMLElement>('.ld-dur')!.textContent = tp.durLabel
      const tickBtn = li.querySelector<HTMLButtonElement>('.ld-tick')!
      tickBtn.setAttribute('aria-label', (task.done ? 'Mark undone: ' : 'Tick done: ') + task.title)
      tickBtn.setAttribute('aria-pressed', task.done ? 'true' : 'false')
      if (treeEl.children[idx] !== li) treeEl.insertBefore(li, treeEl.children[idx] || null)
    })

    // Interactive controls
    targetEl.textContent = selectedTask ? selectedTask.title : 'Day complete'
    minusBtn.disabled = !selectedTask || selectedTask.minutes <= DEMO_MIN_TASK_MIN
    plusBtn.disabled = !selectedTask || selectedTask.minutes >= DEMO_MAX_TASK_MIN

    bonusBtn.innerHTML = demo.bonusAdded
      ? '− ' + esc(preset.bonusTask.title)
      : '+ ' + esc(preset.bonusTask.title) + ' <i>' + preset.bonusTask.minutes + 'm</i>'
    bonusBtn.setAttribute('aria-pressed', demo.bonusAdded ? 'true' : 'false')
    bonusBtn.classList.toggle('on', demo.bonusAdded)

    if (proj.allDone) {
      tickFirstBtn.textContent = '↺ Replay plan'
      tickFirstBtn.classList.add('replay')
    } else {
      tickFirstBtn.innerHTML = PX_CHECK + ' Tick next'
      tickFirstBtn.classList.remove('replay')
    }

    resetBtn.disabled = !isDemoModified(demo)

    if (opts?.sparkEl) burstSparks(opts.sparkEl)
  }

  // Preset tab clicks
  tabBtns.forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.preset as DemoPresetId
      if (!id || id === demo.presetId) return
      demo = switchDemoPreset(id)
      selectedId = demo.tasks[0]?.id ?? null
      renderDemo()
      react(getDemoPreset(id).label.toLowerCase() + ' loaded')
    }
  })

  // Tree leaf interactions (select for duration tweak, or tick done)
  treeEl.onclick = e => {
    const target = e.target as HTMLElement
    const tickBtn = target.closest<HTMLButtonElement>('[data-tick]')
    if (tickBtn) {
      const id = tickBtn.dataset.tick!
      const prev = demo.tasks.find(t => t.id === id)
      demo = toggleTaskDone(demo, id)
      const proj = projectDemo(demo)
      renderDemo({ sparkEl: prev && !prev.done ? finEl : null })
      if (proj.allDone) react('all done! nice work.')
      else if (prev && !prev.done) react('done by → ' + proj.doneBy)
      else react('back on the tree')
      return
    }
    const selBtn = target.closest<HTMLButtonElement>('[data-sel]')
    if (selBtn) {
      const id = selBtn.dataset.sel!
      const task = demo.tasks.find(t => t.id === id)
      if (!task || task.done) return
      selectedId = id
      renderDemo()
      react('selected: ' + task.title.toLowerCase(), false)
    }
  }

  // Duration ±15m buttons
  const stepSelected = (delta: number, btn: HTMLButtonElement) => {
    const id = pickAdjustableTaskId(demo, selectedId)
    if (!id) return
    const next = adjustTaskDuration(demo, id, delta)
    if (next === demo) return
    demo = next
    const proj = projectDemo(demo)
    renderDemo({ sparkEl: btn })
    react((delta > 0 ? '+15m → ' : '−15m → ') + proj.doneBy)
  }
  minusBtn.onclick = () => stepSelected(-DEMO_STEP_MIN, minusBtn)
  plusBtn.onclick = () => stepSelected(DEMO_STEP_MIN, plusBtn)

  // Toggle sample bonus activity
  bonusBtn.onclick = () => {
    const adding = !demo.bonusAdded
    demo = toggleBonusTask(demo)
    const proj = projectDemo(demo)
    renderDemo({ sparkEl: adding ? bonusBtn : null })
    react(adding ? '+leaf → ' + proj.doneBy : 'snipped → ' + proj.doneBy)
  }

  // Tick first remaining item (or replay if all done)
  tickFirstBtn.onclick = () => {
    const projBefore = projectDemo(demo)
    if (projBefore.allDone) {
      demo = createDemoState(demo.presetId)
      selectedId = demo.tasks[0]?.id ?? null
      renderDemo()
      react('fresh day, ready!')
      return
    }
    demo = tickFirstTodo(demo)
    const proj = projectDemo(demo)
    renderDemo({ sparkEl: finEl })
    react(proj.allDone ? 'all done! nice work.' : 'ticked → ' + proj.doneBy)
  }

  // Reset demo
  resetBtn.onclick = () => {
    if (!isDemoModified(demo)) return
    demo = createDemoState(demo.presetId)
    selectedId = demo.tasks[0]?.id ?? null
    renderDemo()
    react('reset to baseline')
  }

  // Poke pixel companion
  mascotBtn.onclick = () => {
    react(POKE_LINES[pokeIdx++ % POKE_LINES.length])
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
  if (replay) {
    replay.onclick = () => {
      dismiss(() => openOnboarding({ replay: true }))
    }
  }
}
