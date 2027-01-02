// Deep focus: a while after a timed task was started the rest goes dark, its name stands there large for a second, and
// then its time fills the screen, in a field of dots that breathes and fills up as the time passes. It lies over the page.
// When to come and go is in core/deepFocus.ts.
import { deepInput, deepStart, deepTick } from '../../core/deepFocus'
import { countsUp } from '../../core/kind'
import { cur, isPlay, isRep, isViewingToday, LIVE_DATE, tid, title } from '../../core/plan'
import { repsDoneOf } from '../../core/reps'
import { S } from '../../core/state'
import { asLive } from '../../core/store'
import { typeOf } from '../../core/taskType'
import { hm } from '../../core/time'
import type { Item } from '../../core/types'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'
import { isPopoverOpen } from '../sheets/popover'
import { sheet } from '../sheets/sheet'
import { toggleTimer } from '../spine/actions'
import { momentNow } from './ending'
import { finishWithUndo } from './undoDone'

const CALM = 'cubic-bezier(0.45, 0, 0.2, 1)'
/** The way in: it goes dark, the name stands there, then the time grows into its place (ms). */
const IN = { dark: 700, name: 1900, time: 900 }
let d = deepStart()
let el: HTMLElement | null = null
/** what was put to sleep behind it, and where the keyboard was */
let asleep: HTMLElement[] = []
let back: HTMLElement | null = null
let going = 0
let mouse = { x: -1, y: -1 }

export const deepOn = () => S.set.deep !== false
const timed = (c: Item) => typeOf(c) !== 'counter' && !(typeOf(c) === 'tick' && !countsUp(c))
const inPage = (sel: string) => document.querySelector<HTMLElement>('#now ' + sel)
const timeEl = () => inPage('#clock')

function runningNow(): string | null {
  const c = cur()
  if (!deepOn() || !c || !timed(c) || !S.timer?.run || S.timer.date !== LIVE_DATE) return null
  return S.timer.id === tid(c) ? S.timer.id : null
}
/** Focus is what is looked at, and nothing asks for anything. */
function free(): boolean {
  if (!isPlay() || S.preview || S.dragging || S.onboardingReplay || !isViewingToday() || document.hidden)
    return false
  if (document.body.dataset.sub === 'list' || !sheet.hidden || isPopoverOpen() || momentNow() !== 'run')
    return false
  // a tip or a message is there to be read, and to be answered: the dark waits until it is gone
  if (document.querySelector('#landing, .bub, #quest, #snipToast, .suOffer')) return false
  if (document.activeElement?.closest('input, textarea, select, [contenteditable]')) return false
  if (document.getElementById('endBar')?.offsetHeight) return false
  if (el) return true
  const r = timeEl()?.getBoundingClientRect()
  return !!r && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight
}

const reps = (c: Item) => (isRep(c) && (c.reps || 0) > 1 ? repsDoneOf(c) + 1 + ' / ' + c.reps : '')
/** When this round ends, or nothing while it stands still. */
function endsAt(): string {
  const m = /^(\d+):(\d\d)$/.exec(timeEl()?.textContent ?? ''),
    c = cur()
  return m && c && !countsUp(c) && S.timer?.run
    ? tx('until {t}', { t: hm(Date.now() + (+m[1] * 60 + +m[2]) * 1000) })
    : ''
}
function paint() {
  const c = cur()
  if (!el || !c) return
  const words: Record<string, string> = {
    '.dpTime': timeEl()?.textContent ?? '',
    '.dpWhat': title(c),
    '.dpRound': reps(c),
    '.dpEnds': endsAt(),
  }
  for (const [sel, text] of Object.entries(words)) {
    const e = el.querySelector<HTMLElement>(sel)!
    if (!text && sel === '.dpTime') continue
    if (e.textContent !== text) e.textContent = text
  }
  el.style.setProperty('--n', String(Math.max(5, words['.dpTime'].length)))
}

/* ----- the field: square dots that breathe, filled from the ground up as the time passes ----- */
const STEP = 18
let breathing = 0
function field() {
  const cv = el?.querySelector('canvas'),
    time = el?.querySelector<HTMLElement>('.dpTime')
  if (!cv || !time || !el) return
  const W = innerWidth,
    H = innerHeight,
    x = cv.getContext('2d')!
  if (cv.width !== W || cv.height !== H) {
    cv.width = W
    cv.height = H
  }
  const acc = getComputedStyle(el.querySelector('#dpPause')!).backgroundColor,
    ink = getComputedStyle(time).color,
    full = Math.max(0, Math.min(1, parseFloat(document.getElementById('fbar')?.style.scale || '0') || 0)),
    t = S.RM ? 0 : performance.now() / 1000,
    rx = time.offsetWidth / 2 + 30,
    ry = time.offsetHeight / 2 + 20,
    breath = 0.5 + 0.5 * Math.sin((t * 2 * Math.PI) / 9)
  x.clearRect(0, 0, W, H)
  for (let j = 0, y = (H % STEP) / 2; y < H; y += STEP, j++)
    for (let i = 0, px = (W % STEP) / 2; px < W; px += STEP, i++) {
      const dx = (px - W / 2) / rx,
        dy = (y - H / 2) / ry,
        // quiet behind the time, strongest right around it, gone at the edge
        out = Math.hypot(dx, dy)
      if (out < 0.95) continue
      const h = Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1,
        on = 1 - y / H < full + (h - 0.5) * 0.1,
        wave = 0.5 + 0.5 * Math.sin(t * 0.7 - out * 3 + h * 1.5),
        // it breathes out to the edge of the screen and back
        fade = Math.max(0, 1.1 - Math.hypot(px / W - 0.5, y / H - 0.5) * (1.5 - 0.4 * breath)),
        a = fade * (on ? 0.45 + 0.55 * wave : 0.08 + 0.2 * wave)
      if (a < 0.02) continue
      const s = on ? 3 + 3 * wave * (0.5 + breath / 2) : 2 + 1.5 * wave
      x.globalAlpha = a
      x.fillStyle = on ? acc : ink
      x.fillRect(px - s / 2, y - s / 2, s, s)
    }
}
function breathe() {
  clearTimeout(breathing)
  if (!el) return
  field()
  breathing = window.setTimeout(breathe, S.RM ? 1000 : 110)
}

/** The way in is over at once when somebody touches something. */
const hurry = () =>
  el
    ?.querySelectorAll('.dpBig, .dpTime, .dpDark, canvas')
    .forEach(e => e.getAnimations().forEach(a => a.finish()))

function open() {
  const c = cur()
  if (!c || !timeEl()) return
  drop()
  el = document.createElement('div')
  el.id = 'deep'
  el.setAttribute('role', 'dialog')
  el.setAttribute('aria-modal', 'true')
  el.setAttribute('aria-label', tx('Deep focus') + ': ' + title(c))
  el.tabIndex = -1
  el.innerHTML =
    '<div class="dpDark"></div><canvas aria-hidden="true"></canvas><b class="dpBig" aria-hidden="true">' +
    esc(title(c)) +
    '</b><div class="dpBox"><div class="dpTime" role="timer"></div>' +
    '<div class="dpInfo"><b class="dpWhat"></b><span class="dpRound"></span><span class="dpEnds"></span></div>' +
    '<div class="dpActs"><button type="button" class="p" id="dpPause">' +
    esc(tx('Pause')) +
    '</button><button type="button" id="dpDone">' +
    esc(isRep(c) && repsDoneOf(c) + 1 < (c.reps || 0) ? tx('Round done') : tx('Done')) +
    '</button><button type="button" id="dpLeave">' +
    esc(tx('Leave')) +
    '</button></div></div>'
  paint()
  document.body.appendChild(el)
  document.body.classList.add('deepOn')
  back = document.activeElement instanceof HTMLElement ? document.activeElement : null
  asleep = [...document.body.children].filter(
    (x): x is HTMLElement => x instanceof HTMLElement && x !== el && !x.inert && x.tagName !== 'SCRIPT',
  )
  for (const x of asleep) x.inert = true
  el.focus({ preventScroll: true })

  el.querySelector<HTMLElement>('#dpPause')!.onclick = () => {
    toggleTimer()
    tickDeep()
  }
  el.querySelector<HTMLElement>('#dpDone')!.onclick = () => {
    const now = cur()
    input(true)
    if (now) finishWithUndo(now)
  }
  el.querySelector<HTMLElement>('#dpLeave')!.onclick = () => input(true)
  el.onclick = e => {
    if ((e.target as HTMLElement).closest('button')) return
    // the first tap only brings the buttons back, wherever it lands
    input(d.on === 'awake' && !(e.target as HTMLElement).closest('.dpBox'))
    el?.classList.add('tell')
  }
  // the page behind stays where it is
  el.addEventListener('wheel', e => e.preventDefault(), { passive: false })

  const part = (sel: string) => el!.querySelector<HTMLElement>(sel)!,
    how = { easing: CALM, fill: 'backwards' } as const
  breathe()
  if (S.RM) {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 })
    return
  }
  part('.dpDark').animate([{ opacity: 0 }, { opacity: 1 }], { ...how, duration: IN.dark })
  part('.dpBig').animate(
    [
      { opacity: 0, transform: 'scale(0.94)' },
      { opacity: 1, transform: 'none', offset: 0.25 },
      { opacity: 1, transform: 'scale(1.01)', offset: 0.78 },
      { opacity: 0, transform: 'scale(1.12)' },
    ],
    { duration: IN.name, delay: 250, easing: 'linear' },
  )
  part('.dpTime').animate(
    [
      { opacity: 0, transform: 'scale(0.35)' },
      { opacity: 1, transform: 'none' },
    ],
    { ...how, duration: IN.time, delay: IN.name + 50 },
  )
  part('canvas').animate([{ opacity: 0 }, { opacity: 1 }], { ...how, duration: 1400, delay: IN.name + 200 })
}

/** Gone at once, without a trace. */
function drop() {
  clearTimeout(going)
  document.getElementById('deep')?.remove()
  document.body.classList.remove('deepOn')
}

/** The same way back, quicker: the time goes, the name stands there once more, the page is there again. */
function close() {
  const e = el
  if (!e) return
  hurry()
  el = null
  clearTimeout(breathing)
  for (const x of asleep) x.inert = false
  asleep = []
  if (back?.isConnected && back !== document.body) back.focus({ preventScroll: true })
  back = null
  e.classList.remove('awake', 'tell')
  e.classList.add('going')
  const ms = S.RM ? 200 : 900,
    out = (sel: string, k: Keyframe[], duration: number, delay = 0) =>
      e.querySelector(sel)!.animate(k, { duration, delay, easing: CALM, fill: 'both' })
  if (S.RM) e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' })
  else {
    out('canvas', [{ opacity: 1 }, { opacity: 0 }], 350)
    out(
      '.dpTime',
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: 'scale(0.35)' },
      ],
      350,
    )
    out(
      '.dpBig',
      [
        { opacity: 0, transform: 'scale(1.12)' },
        { opacity: 1, transform: 'none', offset: 0.45 },
        { opacity: 0, transform: 'scale(0.94)' },
      ],
      650,
      200,
    )
    out('.dpDark', [{ opacity: 1 }, { opacity: 0 }], 450, 420)
  }
  going = window.setTimeout(drop, ms)
}

function draw(was: string) {
  if (d.on === 'off') {
    if (was !== 'off') close()
    return
  }
  if (!el) open()
  // Focus had nothing to take over
  if (!el) {
    d = { ...d, on: 'off' }
    return
  }
  if (d.on === 'awake') hurry()
  el.classList.toggle('awake', d.on === 'awake')
  if (d.on !== 'awake') el.classList.remove('tell')
}

function input(leave = false) {
  const was = d.on
  d = deepInput(d, Date.now(), leave)
  if (d.on !== was) draw(was)
}

/** Once a second, and right after anything that may have paused or finished the task. */
export function tickDeep() {
  asLive(() => {
    const was = d.on
    d = deepTick(d, Date.now(), runningNow(), free())
    if (d.on !== was) draw(was)
  })
  paint()
}

export function bindDeep() {
  addEventListener(
    'keydown',
    e => {
      if (!el) return input()
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        return input(true)
      }
      const quiet = d.on === 'quiet'
      input()
      // the first key only brings the buttons back, it presses nothing
      el.classList.add('tell')
      if (!quiet) return
      e.preventDefault()
      e.stopImmediatePropagation()
      el.querySelector<HTMLElement>('#dpPause')?.focus({ preventScroll: true })
    },
    true,
  )
  // a finger is heard by the click it makes; a mouse as soon as it really moves
  addEventListener(
    'pointermove',
    e => {
      if (e.pointerType !== 'mouse' && el) return
      const far = Math.abs(e.clientX - mouse.x) + Math.abs(e.clientY - mouse.y)
      if (far < 4) return
      mouse = { x: e.clientX, y: e.clientY }
      input()
    },
    { capture: true, passive: true },
  )
  for (const t of ['pointerdown', 'wheel', 'touchmove'])
    addEventListener(t, () => el || input(), { capture: true, passive: true })
}
