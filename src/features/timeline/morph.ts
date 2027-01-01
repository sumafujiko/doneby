// Timeline and List show nearly the same rows, so one turns into the other: every row goes to its counterpart, its box
// grows or shrinks and its parts move, the gaps close or open, and what is done folds into "Done" or comes out of it.
// Only transform and opacity move. Another switch on the way starts from where everything is just then.
import { S } from '../../core/state'
import { $ } from '../../core/util'
import { SETTLE, SPEED } from '../../fx/move'
import { planSeen, planY, scrollPlan } from '../spine/pane'

/** The same thing in both: its box to tick, its name, its time, how long it is. */
const PARTS = ['.tlTick, .lsK', '.tlTop > .tlName, .lsN b', '.tlTime b, .lsB > time', '.tlDur, .lsL']
const NAME = 1
/** The rest of a row goes with its box and comes in on the way. */
const REST = '.lsNextTag, .lsX, .lsN em, .tlTime small, .tlTime em, .tlTag, .kids, .tlKids, .tlWarn'
const MS = SPEED.long
interface Spot {
  x: number
  y: number
  w: number
  h: number
  /** the size of its letters */
  f: number
}
interface Row {
  box: Spot
  parts: (Spot | null)[]
  /** its icon, where that stands by itself (in the timeline it is part of the name) */
  icon: Spot | null
  done: boolean
}
const spot = (e: Element): Spot => {
  const r = e.getBoundingClientRect()
  return { x: r.left, y: r.top, w: r.width, h: r.height, f: 0 }
}
const lettered = (e: Element | null) => e && { ...spot(e), f: parseFloat(getComputedStyle(e).fontSize) }
const shownList = () => [$('tline'), $('plo')].find(e => e.offsetHeight) ?? null
const near = (s: Spot) => s.y + s.h > -200 && s.y < innerHeight + 200

function look(ol: HTMLElement): Map<string, Row> {
  const out = new Map<string, Row>()
  for (const li of ol.querySelectorAll<HTMLElement>('li[data-id]')) {
    const box = spot(li.querySelector(':scope > .mBox') ?? li)
    out.set(li.dataset.id!, {
      box,
      done: li.classList.contains('dn'),
      parts: near(box) ? PARTS.map(p => lettered(li.querySelector(p))) : [],
      icon: near(box) ? lettered(li.querySelector('.lsI')) : null,
    })
  }
  return out
}
const foldOf = (ol: HTMLElement) => ol.querySelector('.lsDoneFold')

/** A picture of what is only in the old one, which goes: the gaps and, into the fold, what is done. */
function leaving(ol: HTMLElement): { el: HTMLElement; id: string; at: Spot }[] {
  return [...ol.children]
    .filter((li): li is HTMLElement => li instanceof HTMLElement && !li.classList.contains('tlHour'))
    .map(li => ({ li, at: spot(li.querySelector(':scope > .mBox') ?? li) }))
    .filter(x => near(x.at) && x.at.h)
    .map(({ li, at }) => {
      const el = li.cloneNode(true) as HTMLElement
      el.querySelector('.mBox')?.remove()
      el.classList.remove('morph')
      el.removeAttribute('data-id')
      el.style.cssText = `position:absolute;box-sizing:border-box;margin:0;min-height:0;left:0;right:auto;width:${at.w}px;height:${at.h}px;top:0`
      return { el, id: li.dataset.id ?? '', at }
    })
}

let layer: HTMLElement | null = null
/** `change` draws the other one. */
export function morph(change: () => void) {
  const from = S.RM ? null : shownList()
  if (!from) return change()
  const was = look(from),
    gone = from.id === 'tline' ? leaving(from) : [],
    fold0 = foldOf(from),
    foldWas = fold0 && spot(fold0),
    look0 = from.className,
    seen = planSeen(),
    third = seen.top + (seen.bottom - seen.top) / 3
  layer?.remove()
  layer = null
  change()
  const to = shownList()
  if (!to || to === from) return
  // what was looked at stays where it is
  const first = look(to),
    still = [...was]
      .filter(([id]) => first.has(id))
      .sort((a, b) => Math.abs(a[1].box.y - third) - Math.abs(b[1].box.y - third))[0]
  if (still) scrollPlan(planY() + first.get(still[0])!.box.y - still[1].box.y)
  const is = look(to),
    fold = foldOf(to),
    foldIs = fold && spot(fold),
    how = { duration: MS, easing: SETTLE }

  for (const li of to.children as HTMLCollectionOf<HTMLElement>) {
    const id = li.dataset.id ?? '',
      a = was.get(id),
      b = is.get(id)
    if (!b || !a) {
      // comes out of the fold, or has no counterpart: there once the rows have made room
      const y = b?.done && foldWas ? foldWas.y - b.box.y : 0
      li.animate(
        y
          ? [
              { transform: `translateY(${y}px)`, opacity: 0 },
              { opacity: 1, offset: 0.6 },
              { transform: 'none', opacity: 1 },
            ]
          : [{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }],
        how,
      )
      continue
    }
    if (!near(a.box) && !near(b.box)) continue
    const cs = getComputedStyle(li),
      box = document.createElement('i')
    box.className = 'mBox'
    box.setAttribute('aria-hidden', 'true')
    Object.assign(box.style, {
      background: cs.background,
      borderTop: cs.borderTop,
      borderRight: cs.borderRight,
      borderBottom: cs.borderBottom,
      borderLeft: cs.borderLeft,
      // from the outer edge of the row
      inset: `-${cs.borderTopWidth} -${cs.borderRightWidth} -${cs.borderBottomWidth} -${cs.borderLeftWidth}`,
    })
    li.prepend(box)
    li.classList.add('morph')
    const grow = box.animate(
      [
        {
          transform: `translate(${a.box.x - b.box.x}px, ${a.box.y - b.box.y}px) scale(${a.box.w / b.box.w}, ${a.box.h / b.box.h})`,
        },
        { transform: 'none' },
      ],
      how,
    )
    grow.onfinish = () => {
      box.remove()
      li.classList.remove('morph')
    }
    const go = (e: Element | null, x: Spot | null, y: Spot | null, dx = 0) => {
      if (!e || !y) return
      if (!x) return void e.animate([{ opacity: 0 }, { opacity: 1 }], how)
      e.animate(
        [
          {
            transformOrigin: '0 50%',
            transform: `translate(${x.x + dx - y.x}px, ${x.y + x.h / 2 - y.y - y.h / 2}px) scale(${x.f / y.f})`,
          },
          { transformOrigin: '0 50%', transform: 'none' },
        ],
        how,
      )
    }
    const name = a.parts[NAME]
    PARTS.forEach((p, i) => {
      let x = a.parts[i]
      if (i === NAME && x && a.icon && !b.icon) x = { ...x, x: a.icon.x }
      go(li.querySelector(p), x, b.parts[i], i === NAME && b.icon && !a.icon ? (x?.f ?? 0) * 1.5 : 0)
    })
    go(li.querySelector('.lsI'), a.icon ?? name, b.icon)
    const dy = a.box.y + a.box.h / 2 - b.box.y - b.box.h / 2
    li.querySelectorAll(REST).forEach(e =>
      e.animate(
        [
          { transform: `translateY(${dy}px)`, opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        how,
      ),
    )
  }

  const left = gone.filter(g => !is.has(g.id))
  if (!left.length) return
  const over = document.createElement('ol'),
    { top, bottom } = planSeen()
  over.className = look0 + ' mOver'
  over.setAttribute('aria-hidden', 'true')
  over.inert = true
  over.style.cssText = `top:${top}px;height:${bottom - top}px`
  for (const g of left) {
    const y = was.get(g.id)?.done && foldIs ? foldIs.y : g.at.y,
      put = (v: number) => `translate(${g.at.x}px, ${v - top}px)`
    over.append(g.el)
    g.el.animate(
      [
        { transform: put(g.at.y), opacity: 1 },
        { opacity: 0, offset: 0.7 },
        { transform: put(y), opacity: 0 },
      ],
      {
        duration: y === g.at.y ? SPEED.quick : MS,
        easing: SETTLE,
        fill: 'both',
      },
    )
  }
  document.body.append(over)
  layer = over
  setTimeout(() => over.remove(), MS)
}
