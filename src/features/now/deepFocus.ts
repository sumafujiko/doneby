// Deep focus: a while after a timed task was started, its name and time glide to the middle and the rest goes dark.
// It lies over the page and takes over the name and the time where they stand, so nothing in the page itself moves.
// When to come and go is in core/deepFocus.ts.
import { deepInput, deepStart, deepTick } from '../../core/deepFocus'
import { countsUp } from '../../core/kind'
import { cur, isPlay, isRep, isViewingToday, LIVE_DATE, tid } from '../../core/plan'
import { repsDoneOf } from '../../core/reps'
import { S } from '../../core/state'
import { asLive } from '../../core/store'
import { typeOf } from '../../core/taskType'
import type { Item } from '../../core/types'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'
import { isPopoverOpen } from '../sheets/popover'
import { sheet } from '../sheets/sheet'
import { toggleTimer } from '../spine/actions'
import { momentNow } from './ending'
import { finishWithUndo } from './undoDone'

const GLIDE = 'cubic-bezier(0.45, 0, 0.2, 1)'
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
const nameEl = () => inPage(':is(.mt, h2)')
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
  if (document.querySelector('#landing, #guide, .bub, .ob-root, #quest, #snipToast, .suOffer')) return false
  if (document.activeElement?.closest('input, textarea, select, [contenteditable]')) return false
  if (document.getElementById('endBar')?.offsetHeight) return false
  if (el) return true
  const r = timeEl()?.getBoundingClientRect()
  return !!r && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight
}

/** The same words in the same letters, so taking over from the page can't be seen. */
function likeIn(to: HTMLElement, from: HTMLElement) {
  const c = getComputedStyle(from)
  for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'color'] as const)
    to.style[p] = c[p]
}
const middle = (e: Element) => {
  const r = e.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}
/** From where it stands in the page to where it stands here. */
function away(here: HTMLElement, page: HTMLElement | null): string {
  if (!page) return 'none'
  const a = middle(here),
    b = middle(page)
  return 'translate(' + (b.x - a.x).toFixed(1) + 'px,' + (b.y - a.y).toFixed(1) + 'px)'
}

function open() {
  const c = cur(),
    name = nameEl(),
    time = timeEl()
  if (!c || !name || !time) return
  drop()
  el = document.createElement('div')
  el.id = 'deep'
  el.setAttribute('role', 'dialog')
  el.setAttribute('aria-modal', 'true')
  el.setAttribute('aria-label', tx('Deep focus'))
  el.tabIndex = -1
  el.innerHTML =
    '<div class="dpDark"></div><div class="dpBox"><i class="dpBreath" aria-hidden="true"></i><b class="dpName"></b>' +
    '<div class="dpTime"></div><div class="dpActs"><button type="button" class="p" id="dpPause">' +
    esc(tx('Stop')) +
    '</button><button type="button" id="dpDone">' +
    esc(isRep(c) && repsDoneOf(c) + 1 < (c.reps || 0) ? tx('Set complete') : tx('Done')) +
    '</button><button type="button" id="dpLeave">' +
    esc(tx('Leave')) +
    '</button></div></div>'
  const nm = el.querySelector<HTMLElement>('.dpName')!,
    tm = el.querySelector<HTMLElement>('.dpTime')!
  nm.innerHTML = name.innerHTML
  tm.textContent = time.textContent
  likeIn(nm, name)
  likeIn(tm, time)
  nm.style.maxWidth = Math.ceil(name.getBoundingClientRect().width) + 2 + 'px'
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
  }
  // the page behind stays where it is
  el.addEventListener('wheel', e => e.preventDefault(), { passive: false })

  const dark = el.querySelector<HTMLElement>('.dpDark')!
  const ms = S.RM ? 400 : 1600
  dark.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease-in-out' })
  if (S.RM) for (const x of [nm, tm]) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms })
  else {
    nm.animate([{ transform: away(nm, name) }, { transform: 'none' }], { duration: ms, easing: GLIDE })
    tm.animate([{ transform: away(tm, time) }, { transform: 'none' }], { duration: ms, easing: GLIDE })
  }
}

/** Gone at once, without a trace. */
function drop() {
  clearTimeout(going)
  document.getElementById('deep')?.remove()
  document.body.classList.remove('deepOn')
}

function close() {
  const e = el
  if (!e) return
  el = null
  for (const x of asleep) x.inert = false
  asleep = []
  if (back?.isConnected && back !== document.body) back.focus({ preventScroll: true })
  back = null
  e.classList.remove('awake')
  e.classList.add('going')
  const ms = S.RM ? 200 : 500,
    nm = e.querySelector<HTMLElement>('.dpName')!,
    tm = e.querySelector<HTMLElement>('.dpTime')!,
    // Focus may show something else by now; then it only fades
    home = !S.RM && !!nameEl() && nameEl()!.textContent === nm.textContent && !!timeEl(),
    how = { duration: ms, easing: GLIDE, fill: 'forwards' } as const
  e.querySelector('.dpDark')!.animate([{ opacity: 1 }, { opacity: 0 }], how)
  for (const [x, page] of [
    [nm, nameEl()],
    [tm, timeEl()],
  ] as const)
    x.animate(
      home ? [{ transform: 'none' }, { transform: away(x, page) }] : [{ opacity: 1 }, { opacity: 0 }],
      how,
    )
  if (!home) document.body.classList.remove('deepOn')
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
  el.classList.toggle('awake', d.on === 'awake')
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
  const tm = el?.querySelector('.dpTime'),
    now = timeEl()?.textContent
  if (tm && now && tm.textContent !== now) tm.textContent = now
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
