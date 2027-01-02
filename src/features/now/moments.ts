// The moments of a day, like starting a game: the day begins, and a task begins. What they do to the day is done at once;
// these are only movements over it, so a tap during them works, and with little movement there are none.
import { cur } from '../../core/plan'
import { S } from '../../core/state'
import { feel } from '../../fx/feel'
import { SETTLE, SPEED } from '../../fx/move'

const box = (e: Element) => e.getBoundingClientRect()
const seen = (r: DOMRect) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight
const ease = (x: number) => 1 - (1 - x) ** 3
/** Something drawn over the page for a moment, which nobody can touch. */
function over(cls: string, r: DOMRect) {
  const e = document.createElement('div')
  e.className = cls
  e.setAttribute('aria-hidden', 'true')
  Object.assign(e.style, {
    left: r.left + 'px',
    top: r.top + 'px',
    width: r.width + 'px',
    height: r.height + 'px',
  })
  document.body.append(e)
  return e
}
/** Runs up to what it says. It lets go as soon as somebody else writes there. */
function runUp(el: HTMLElement | null, at: (x: number) => string, ms: number) {
  const to = el?.textContent ?? ''
  if (!el || !/\d/.test(to)) return
  const from = performance.now()
  let wrote = to
  const step = () => {
    if (!el.isConnected || el.textContent !== wrote) return
    const x = Math.min(1, (performance.now() - from) / ms)
    el.textContent = wrote = x < 1 ? at(ease(x)) : to
    if (x < 1) requestAnimationFrame(step)
  }
  step()
}
const two = (n: number) => String(n).padStart(2, '0')
/** "14:23" or "25:00" as a number of its small units. */
const read = (s: string) => {
  const m = /^(\d+):(\d\d)$/.exec(s)
  return m ? +m[1] * 60 + +m[2] : null
}
const between = (a: number, b: number) => (x: number) => {
  const n = Math.round(a + (b - a) * x)
  return two(Math.floor(n / 60)) + ':' + two(n % 60)
}
/** Its frame lights up and goes out again. */
function light(el: Element | null, delay = 0) {
  const r = el && box(el)
  if (!r || !seen(r)) return
  const lit = over('litUp', r)
  lit
    .animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], {
      duration: 700,
      delay,
      fill: 'both',
      easing: 'ease-out',
    })
    .finished.finally(() => lit.remove())
}

/** Start my day: the button goes down, the list goes to its place in Play, done by runs up, the card comes in. */
export function dayBegins(begin: () => void) {
  feel('big')
  if (S.RM) return begin()
  const ROWS = '#tline > li[data-id], #tline > .tlCap.done',
    key = (e: HTMLElement) => e.dataset.id ?? 'by',
    was = new Map([...document.querySelectorAll<HTMLElement>(ROWS)].map(e => [key(e), box(e)])),
    go = document.getElementById('myGo'),
    r = go && box(go)
  if (go && r) {
    const ghost = over('goGhost', r)
    ghost.innerHTML = go.innerHTML
    ghost
      .animate(
        [
          { transform: 'translateY(6px)', opacity: 1 },
          { transform: 'translateY(6px) scale(0.97)', opacity: 1, offset: 0.3 },
          { transform: 'scale(1.5, 1.25)', opacity: 0 },
        ],
        { duration: 420, easing: 'ease-out' },
      )
      .finished.finally(() => ghost.remove())
  }
  begin()
  let n = 0
  for (const e of document.querySelectorAll<HTMLElement>(ROWS)) {
    const a = was.get(key(e)),
      b = box(e)
    if (!seen(b)) continue
    e.animate(
      a && seen(a)
        ? [
            {
              transformOrigin: '0 0',
              transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scaleX(${a.width / b.width})`,
            },
            { transformOrigin: '0 0', transform: 'none' },
          ]
        : [
            { opacity: 0, transform: 'translateY(20px)' },
            { opacity: 1, transform: 'none' },
          ],
      { duration: 520, delay: n++ * 25, easing: SETTLE, fill: 'backwards' },
    )
  }
  const fin = document.getElementById('fin'),
    to = read(fin?.textContent ?? ''),
    d = new Date(),
    now = d.getHours() * 60 + d.getMinutes()
  if (to !== null) runUp(fin, between(now <= to ? now : 0, to), 950)
  document.getElementById('now')?.animate(
    [
      { opacity: 0, transform: 'translateX(-60px) scale(0.94)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 480, delay: 260, easing: SETTLE, fill: 'backwards' },
  )
  for (const id of ['trackStrip', 'plusNow', 'focusMoreBox'])
    document
      .getElementById(id)
      ?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 600, fill: 'backwards' })
}

/** Start on a task: the clock charges up, the frame of the card lights up, and so does its row. */
export function taskBegins() {
  if (S.screen !== 'play' || S.myDay) return
  feel('saved')
  const c = cur()
  if (S.RM || !c) return
  const clock = document.getElementById('clock'),
    full = read(clock?.textContent ?? ''),
    id = CSS.escape(c.id)
  if (full) runUp(clock, between(0, full), 620)
  const panel = document.querySelector('.playDeskTree #now') ?? document.querySelector('#now .nowc')
  light(panel)
  document
    .querySelector('#now .focusPlayBtn')
    ?.animate([{ transform: 'scale(0.93)' }, { transform: 'scale(1.03)' }, { transform: 'none' }], {
      duration: SPEED.long,
      easing: SETTLE,
    })
  for (const sel of [
    '#tline li[data-id="' + id + '"]',
    '#plo li[data-id="' + id + '"]',
    '#list .row[data-id="' + id + '"] > .it',
  ])
    light(document.querySelector(sel), 160)
}
