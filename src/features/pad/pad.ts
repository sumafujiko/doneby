// A game controller (Gamepad API, "standard" layout: Xbox, PlayStation, Steam Deck). L1/R1 change the screen, the
// D-pad or left stick moves a clearly visible focus, A selects, B goes back, Y gives the task 10 more minutes, Start
// opens Settings, the right stick scrolls. Hints show only while the controller is the thing being used.
import { cur, D } from '../../core/plan'
import { S, isListTab } from '../../core/state'
import { $, esc } from '../../core/util'
import { goUp } from '../levels'
import { moreTime } from '../now/adjust'
import { syncBack } from '../backGesture'
import { setScreen, stepScreen } from '../screens/screens'
import { openSettings } from '../settings/settings'
import { tx } from '../settings/lang'
import { popoverBox } from '../sheets/popover'
import { isOverlayOpen } from '../spine/dayNav'
import { showNote } from '../spine/rowfx'

const A = 0,
  B = 1,
  Y = 3,
  L1 = 4,
  R1 = 5,
  START = 9,
  UP = 12
type Dir = 'up' | 'down' | 'left' | 'right'
const DIRS: Dir[] = ['up', 'down', 'left', 'right']
const STICK = 0.5,
  DEAD = 0.18,
  /** a held direction repeats */
  FIRST_MS = 380,
  NEXT_MS = 110

interface Spot {
  x: number
  y: number
  key: string
  now: boolean
}

let on = false,
  raf = 0,
  held: boolean[] = [],
  dir: Dir | null = null,
  dirAt = 0,
  scope: HTMLElement | null = null,
  /** where the focus last was, for when a redraw takes the button away */
  last: Spot | null = null,
  /** the same for the page, while something is open over it */
  page: Spot | null = null,
  /** the screen is sliding: the focus comes after it */
  waitTill = 0

const PICK =
  'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="button"], #list .row .it'

/** What is open on top, or the page. */
function where(): HTMLElement {
  return (
    popoverBox()?.closest<HTMLElement>('.tpop') ??
    ($('sheet').hidden ? null : $('box')) ??
    [...document.querySelectorAll<HTMLElement>('[role="dialog"], #landing')].find(
      e => e.checkVisibility() && e.getBoundingClientRect().height > 0,
    ) ??
    document.body
  )
}
const inBar = (e: Element) => !!e.closest('.top')
function places(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>(PICK)].filter(e => {
    if ((e as HTMLButtonElement).disabled) return false
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false
    const r = e.getBoundingClientRect()
    if (r.width < 4 || r.height < 4 || r.right <= 0 || r.left >= innerWidth) return false
    // a leaf on the tree is one stop: what is on it is in its sheet. The screens have L1 and R1.
    const leaf = e.closest('#list .row .it')
    return (!leaf || leaf === e) && !e.closest('#scrTabs, [aria-hidden="true"]')
  })
}
/** Something to find a button again by after a redraw. */
const keyOf = (e: HTMLElement) =>
  e.id ||
  (e.closest<HTMLElement>('[data-id]')?.dataset.id ?? '') +
    '.' +
    (e.dataset.a ?? e.dataset.v ?? e.classList[0] ?? e.tagName)

const mid = (e: HTMLElement) => {
  const r = e.getBoundingClientRect()
  return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 + scrollY }
}
const remember = (e: HTMLElement) => (last = { ...mid(e), key: keyOf(e), now: !!e.closest('#now') })

function focus(e: HTMLElement | undefined) {
  if (!e) return
  if (!e.matches('button, a, input, select, textarea, summary, [tabindex]')) e.tabIndex = -1
  e.focus({ preventScroll: true, focusVisible: true } as FocusOptions)
  if (!inBar(e)) e.scrollIntoView({ block: 'center', behavior: S.RM ? 'auto' : 'smooth' })
  remember(e)
}
/** Where to begin: the main button of what is shown. */
function first(root: HTMLElement) {
  const l = places(root)
  if (root !== document.body)
    return l.find(e => e.classList.contains('p')) ?? l.find(e => !e.closest('.tpop-head')) ?? l[0]
  const main =
    S.screen === 'play' && !isListTab()
      ? '#done, #rGo, #now button'
      : isListTab()
        ? '#plo li:not(.dn) button'
        : ''
  // it may still be fading in, which `places` leaves out
  const m = main
    .split(', ')
    .map(x => (x ? document.querySelector<HTMLElement>(x) : null))
    .find(e => e?.checkVisibility())
  return m || l.find(e => !inBar(e)) || l[0]
}
const active = () => {
  const e = document.activeElement as HTMLElement | null
  return e && e !== document.body && e.isConnected && e.checkVisibility() ? e : null
}

/** After a redraw: the same button if it is still there, else the one nearest to where it was. */
function again(root: HTMLElement) {
  if (!last) return
  const l = places(root),
    same = l.find(e => keyOf(e) === last!.key)
  if (same) return same
  // the NOW card shows something new: its main button
  if (last.now && root === document.body) return first(root)
  let best: HTMLElement | undefined,
    score = 400
  for (const e of l) {
    const m = mid(e),
      s = Math.hypot(m.x - last.x, m.y - last.y)
    if (s < score && !inBar(e)) {
      score = s
      best = e
    }
  }
  return best
}

/** The nearest one that way: straight ahead counts more than off to the side. */
function move(d: Dir) {
  const root = where(),
    at = active(),
    from = at && at !== root && root.contains(at) ? at : null
  if (!from) return focus(again(root) ?? first(root))
  if ((d === 'left' || d === 'right') && nudge(from, d === 'right' ? 1 : -1)) return
  const a = from.getBoundingClientRect(),
    down = d === 'up' || d === 'down',
    sign = d === 'down' || d === 'right' ? 1 : -1
  let best: HTMLElement | undefined,
    score = Infinity
  for (const e of places(root)) {
    if (e === from || e.contains(from) || from.contains(e)) continue
    // the bar stays on top while the page scrolls under it: it is only reached by going up from the top
    if (root === document.body && inBar(e) !== inBar(from)) {
      if (inBar(from) ? d !== 'down' : d !== 'up' || scrollY > 40) continue
    }
    const b = e.getBoundingClientRect(),
      ahead = down
        ? sign * ((b.top + b.bottom) / 2 - (a.top + a.bottom) / 2)
        : sign * ((b.left + b.right) / 2 - (a.left + a.right) / 2)
    if (ahead < 4) continue
    const gap = down
        ? Math.max(0, sign > 0 ? b.top - a.bottom : a.top - b.bottom)
        : Math.max(0, sign > 0 ? b.left - a.right : a.left - b.right),
      side = down
        ? Math.max(0, b.left - a.right, a.left - b.right)
        : Math.max(0, b.top - a.bottom, a.top - b.bottom),
      off = down
        ? Math.abs(b.left + b.right - a.left - a.right) / 2
        : Math.abs(b.top + b.bottom - a.top - a.bottom) / 2
    // up and down leave the row; left and right stay in it
    if (down ? Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > a.height / 2 : side > 0) continue
    const s = gap + ahead * 0.3 + side * 1.5 + off * 0.25
    if (s < score) {
      score = s
      best = e
    }
  }
  if (best) return focus(best)
  if (down && root === document.body) scrollBy({ top: sign * 160, behavior: S.RM ? 'auto' : 'smooth' })
}

/** Left and right change a number, a time or a choice in the field that has the focus. */
function nudge(e: HTMLElement, by: 1 | -1): boolean {
  if (e instanceof HTMLSelectElement) {
    e.selectedIndex = Math.max(0, Math.min(e.options.length - 1, e.selectedIndex + by))
    e.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  }
  if (!(e instanceof HTMLInputElement)) return false
  const t = /^(\d\d?):(\d\d)$/.exec(e.value)
  if (t) {
    const m = (Math.round((+t[1] * 60 + +t[2]) / 5 + by) * 5 + 1440) % 1440
    e.value = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
  } else if (e.type === 'number' || e.type === 'range') {
    const step = e.type === 'range' ? +e.step || 1 : 5,
      v = (Math.round((+e.value || 0) / step) + by) * step
    e.value = String(Math.max(+e.min || (e.type === 'range' ? 0 : 1), e.max ? Math.min(+e.max, v) : v))
  } else return false
  e.dispatchEvent(new Event('input', { bubbles: true }))
  e.dispatchEvent(new Event('change', { bubbles: true }))
  return true
}

function press(b: number) {
  if (b === L1 || b === R1) {
    if (isOverlayOpen()) return
    last = null
    active()?.blur()
    waitTill = performance.now() + 340
    return stepScreen(b === L1 ? -1 : 1)
  }
  if (b === A) {
    const e = active()
    if (!e || !where().contains(e)) return focus(again(where()) ?? first(where()))
    remember(e)
    return e.click()
  }
  if (b === B) {
    if (where() !== document.body || isOverlayOpen())
      return void (active() ?? document.body).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      )
    if (goUp()) return syncBack()
    if (S.screen !== 'play') {
      last = null
      active()?.blur()
      waitTill = performance.now() + 340
      setScreen('play')
    }
    return
  }
  if (b === Y) {
    if (isOverlayOpen()) return
    // on the list or the tree, the task the focus is on; elsewhere the one going on
    const id = active()?.closest<HTMLElement>('#plo [data-id], #list [data-id]')?.dataset.id,
      it = D().items.find(i => i.id === id && i.status === 'todo') ?? cur()
    return it ? moreTime(it) : showNote(tx('Nothing is going on now.'))
  }
  if (b === START) openSettings($('menuBtn'))
}

function tick(t: number) {
  raf = requestAnimationFrame(tick)
  const p = navigator.getGamepads().find(g => g?.connected)
  if (!p || document.hidden) return
  const now = p.buttons.map(b => b.pressed),
    hit = now.map((v, i) => v && !held[i])
  held = now
  const [x = 0, y = 0, , ry = 0] = p.axes,
    far = Math.max(Math.abs(x), Math.abs(y)) >= STICK,
    stick: Dir = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up',
    d = DIRS.find((_, i) => now[UP + i]) ?? (far ? stick : null)
  const woke = !on && (d !== null || Math.abs(ry) > DEAD || hit.some(Boolean))
  if (woke) use(true)
  if (!on) return
  hit.forEach((h, i) => h && (i < UP || i > UP + 3) && press(i))
  if (d !== dir) {
    dir = d
    dirAt = t + FIRST_MS
    // the first push only shows where the focus is
    if (d && !woke) move(d)
  } else if (d && t >= dirAt) {
    dirAt = t + NEXT_MS
    move(d)
  }
  if (Math.abs(ry) > DEAD) scrollIn(where(), ry * 16)
  // something opened, closed or was drawn again: the focus follows
  if (t < waitTill) return
  const root = where(),
    a = active(),
    // a popover that has just opened holds the focus itself
    at = a === root ? null : a
  if (root !== scope) {
    // back on the page: where it was before the sheet or menu opened
    if (root === document.body) last = page
    else {
      if (scope === document.body) page = last
      last = null
    }
    scope = root
    if (!at || !root.contains(at)) focus(again(root) ?? first(root))
  } else if (!at && !S.dragging) focus(again(root) ?? first(root))
}
function scrollIn(root: HTMLElement, by: number) {
  if (root === document.body) return scrollBy(0, by)
  let e: HTMLElement | null = active()
  for (; e && e !== document.body; e = e.parentElement)
    if (e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) break
  ;(e && e !== document.body ? e : root).scrollBy(0, by)
}

/** The controller is (not) what is being used: hints and the big focus frame come and go with it. */
function use(v: boolean) {
  if (v === on) return
  on = v
  document.documentElement.classList.toggle('pad', v)
  $('scrL').textContent = v ? 'L1' : 'Q'
  $('scrR').textContent = v ? 'R1' : 'E'
  document.getElementById('padHints')?.remove()
  if (!v) return
  const el = document.createElement('div')
  el.id = 'padHints'
  el.setAttribute('aria-hidden', 'true')
  el.innerHTML = [
    ['A', tx('Select')],
    ['B', tx('Back')],
    ['Y', tx('+{n} min', { n: 10 })],
    ['☰', tx('Settings')],
  ]
    .map(([k, w]) => '<span><kbd>' + k + '</kbd>' + esc(w) + '</span>')
    .join('')
  document.body.append(el)
  scope = null
}

export function initPad() {
  if (!('getGamepads' in navigator)) return
  addEventListener('gamepadconnected', () => {
    if (!raf) raf = requestAnimationFrame(tick)
  })
  addEventListener('gamepaddisconnected', () => {
    if (navigator.getGamepads().some(g => g?.connected)) return
    cancelAnimationFrame(raf)
    raf = 0
    held = []
    use(false)
  })
  // mouse, touch or keyboard: no hints
  const other = (e: Event) => e.isTrusted && use(false)
  addEventListener('pointerdown', other, true)
  addEventListener('keydown', other, true)
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' && Math.hypot(e.movementX, e.movementY) > 6) other(e)
  })
}
