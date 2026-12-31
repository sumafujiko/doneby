// Visual effects and feedback for spine rows: pixel dust, sprout boop, FLIP transitions, snip sparks, and undo toast.
import { keepClear } from '../../fx/place'
import type { Item } from '../../core/types'
import { editing, title } from '../../core/plan'
import { asLive, save } from '../../core/store'
import { esc, q } from '../../core/util'
import { flipTo } from '../../fx/text'
import { render } from '../render'
import { isPhone, isWide } from './dom'
import { ease, quick } from './motion'
import { tx } from '../settings/lang'

export interface SwappedRow {
  id: string
  nr: HTMLElement
  old: HTMLElement | undefined
  txt: (string | null | undefined)[] | null
  sets: DOMRect[]
  card: { h: number } | null
}

/**
 * One square of pixel dust in the list at (x, y): it drifts away (dir 1 = down, -1 = up) and fades. With dir 0 it
 * is one of eight in a burst (k = 0..7) flying out from a point.
 */
export function dust(list: HTMLElement, x: number, y: number, dir: number, k = 0) {
  const d = document.createElement('i')
  d.className = 'pxd'
  d.style.left = Math.round(x) + 'px'
  d.style.top = Math.round(y) + 'px'
  list.appendChild(d)
  const a = (k / 8) * Math.PI * 2,
    dx = dir ? (Math.random() - 0.5) * 8 : Math.cos(a) * 18,
    dy = dir ? dir * (10 + Math.random() * 16) : Math.sin(a) * 18
  d.animate(
    [
      { translate: '0 0', opacity: 1 },
      { translate: Math.round(dx) + 'px ' + Math.round(dy) + 'px', opacity: 0 },
    ],
    { duration: quick(dir ? 380 : 460), easing: ease('steps(5, end)') },
  ).onfinish = () => d.remove()
}

/**
 * A new leaf grows out of the tree: a seed pops on the spine (the node), then the leaf branches out from the
 * spine towards its side, overshoots a little and settles: a small "boop".
 */
export function boop(n: HTMLElement) {
  const L = n.classList.contains('L') && isWide(),
    card = q(':scope > .it', n),
    node = q(':scope > .node', n),
    subs = q(':scope > .subs', n)
  node?.animate([{ scale: '0' }, { scale: '1.8' }, { scale: '0.85' }, { scale: '1' }], {
    duration: quick(420),
    easing: ease('steps(6, end)'),
  })
  if (card) {
    card.style.transformOrigin = (L ? '100%' : '0%') + ' 50%'
    card.animate(
      [
        { scale: '0.05 0.3', opacity: 0, offset: 0 },
        { scale: '0.05 0.3', opacity: 1, offset: 0.3 },
        { scale: '1.08 0.92', offset: 0.68 },
        { scale: '0.97 1.04', offset: 0.84 },
        { scale: '1 1', opacity: 1 },
      ],
      { duration: quick(620), easing: ease('cubic-bezier(.3,.9,.4,1)') },
    ).onfinish = () => (card.style.transformOrigin = '')
  }
  subs?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: quick(700) })
}

/** Tiny square pixel sparks flying out from a scissor snip (leaf or break). */
export function snipSparks(
  host: HTMLElement,
  offsets: readonly (readonly [number, number])[],
  duration: number,
) {
  offsets.forEach(([dx, dy]) => {
    const sp = document.createElement('i')
    sp.className = 'bspark'
    host.appendChild(sp)
    sp.animate(
      [
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(0.5)', opacity: 0 },
      ],
      { duration, easing: 'steps(4, end)', fill: 'forwards' },
    ).onfinish = () => sp.remove()
  })
}

let snipToastTimer = 0
/** Safe 5-second Undo toast after snipping a leaf off a branch so nothing is ever lost accidentally. */
export function showSnipUndo(it: Item) {
  showUndoToast(
    tx('Removed {name}', { name: title(it) }),
    () => {
      it.status = 'todo'
      save()
      render()
    },
    'snipUndo',
  )
}

/** Take the note at the bottom away again. */
export function hideNote() {
  document.getElementById('snipToast')?.remove()
  clearTimeout(snipToastTimer)
}

/** A short note at the bottom of the screen: why a tap or a swipe did nothing here. */
export function showNote(msg: string) {
  document.getElementById('snipToast')?.remove()
  clearTimeout(snipToastTimer)
  const toast = document.createElement('div')
  toast.id = 'snipToast'
  toast.className = 'snipToast'
  toast.setAttribute('role', 'status')
  toast.textContent = msg
  document.body.appendChild(toast)
  keepClear(toast)
  snipToastTimer = window.setTimeout(() => toast.remove(), 3500)
}

/** A toast with an Undo button for 5 seconds, or `ms` (the same look as the snip toast): `undo` puts things back. */
/** `more`: one other thing to do next, quieter than Undo. */
export function showUndoToast(
  msg: string,
  undo: () => void,
  btnId?: string,
  ms = 5000,
  more?: { id: string; label: string; go: () => void },
) {
  hideNote()
  // shown for the real today: undone there too, wherever the person is by then
  const real = !editing()
  const toast = document.createElement('div')
  toast.id = 'snipToast'
  toast.className = 'snipToast'
  toast.setAttribute('role', 'status')
  if (!real) toast.dataset.edit = '1'
  toast.innerHTML =
    '<span>' +
    esc(msg) +
    '</span>' +
    (more
      ? '<button type="button" class="more" id="' + esc(more.id) + '">' + esc(more.label) + '</button>'
      : '') +
    '<button type="button" class="undo"' +
    (btnId ? ' id="' + esc(btnId) + '"' : '') +
    '>' +
    tx('Undo') +
    '</button>'
  document.body.appendChild(toast)
  keepClear(toast)
  if (more)
    toast.querySelector<HTMLElement>('.more')!.onclick = () => {
      clearTimeout(snipToastTimer)
      toast.remove()
      more.go()
    }
  toast.querySelector<HTMLElement>('.undo')!.onclick = () => {
    clearTimeout(snipToastTimer)
    toast.remove()
    if (real) asLive(undo)
    else undo()
  }
  snipToastTimer = window.setTimeout(() => toast.remove(), ms)
}

/** Animate rows entering, sliding to new vertical positions, resizing, and morphing rep blocks after renderList. */
export function animateRowSwaps(
  nodes: HTMLElement[],
  tops: Map<string | undefined, number>,
  hadRows: boolean,
  swapped: SwappedRow[],
) {
  nodes.forEach(n => {
    const b = tops.get(n.dataset.id)
    if (b === undefined) {
      if (hadRows) boop(n)
      return
    }
    const dy = b - n.getBoundingClientRect().top
    if (Math.abs(dy) > 1)
      n.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], {
        duration: quick(480),
        easing: ease('cubic-bezier(.32,1.2,.6,1)'),
      })
  })
  swapped.forEach(({ nr, sets, card }) => {
    // a leaf that changed size grows or shrinks to its new size instead of jumping
    const it = q('.it', nr)
    if (card && it && Math.abs(it.offsetHeight - card.h) > 2) {
      const h = it.offsetHeight
      it.animate(
        [
          { height: card.h + 'px', minHeight: card.h + 'px', overflow: 'hidden' },
          { height: h + 'px', minHeight: h + 'px', overflow: 'hidden' },
        ],
        { duration: quick(300), easing: ease('cubic-bezier(.2,.8,.2,1)') },
      )
    }
    const now = [...nr.querySelectorAll<HTMLElement>('.set')]
    now.forEach((b, k) => {
      const o = sets[k],
        rect = b.getBoundingClientRect()
      if (o) {
        if (
          Math.abs(o.left - rect.left) > 1 ||
          Math.abs(o.width - rect.width) > 1 ||
          Math.abs(o.top - rect.top) > 1
        ) {
          b.style.transformOrigin = '0 0'
          b.animate(
            [
              {
                transform:
                  'translate(' +
                  (o.left - rect.left) +
                  'px,' +
                  (o.top - rect.top) +
                  'px) scaleX(' +
                  o.width / rect.width +
                  ')',
              },
              { transform: 'none' },
            ],
            { duration: quick(420), easing: ease('cubic-bezier(.32,1.2,.6,1)') },
          )
        }
      } else {
        const src = sets[sets.length - 1]
        b.style.transformOrigin = '0 50%'
        b.animate(
          [
            {
              transform: src
                ? 'translate(' +
                  (src.left + src.width - rect.left) +
                  'px,' +
                  (src.top - rect.top) +
                  'px) scaleX(0.02)'
                : 'scaleX(0.02)',
              opacity: 0.3,
            },
            { transform: 'none', opacity: 1 },
          ],
          { duration: quick(460), easing: ease('cubic-bezier(.32,1.2,.6,1)') },
        )
      }
    })
  })
}

/** Split-flap animation for changed start times (HH:MM) after a structural change. */
export function animateFlipTimes(swapped: SwappedRow[]) {
  // phones: the new times are simply there; digits turning one after another are longer than the move itself
  if (isPhone()) return
  swapped.forEach(({ nr, txt }) => {
    if (!txt) return
    const e = q('.tm b', nr)
    if (
      e &&
      txt[0] &&
      e.textContent !== txt[0] &&
      /^\d\d:\d\d$/.test(txt[0]) &&
      /^\d\d:\d\d$/.test(e.textContent)
    ) {
      const next = e.textContent
      e.textContent = txt[0]
      flipTo(e, next, true)
    }
  })
}
