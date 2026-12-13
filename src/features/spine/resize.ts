// Resize a leaf by dragging either outer corner (edit mode), like resizing a picture. There are three sizes,
// each with its own width and height (big is the reference); within a size the leaf can be fine-tuned ±10% in
// width and height, saved as it.dim. Dragging past a size's range moves into the next size: the leaf pops and
// flashes the size's name. Sizes a card's reps don't allow resist (the leaf says why); reps are never dropped.
// Arrow keys on a corner step the size.
import type { Item, Size } from '../../core/types'
import { resize, resizeBlock } from '../../core/reps'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { q } from '../../core/util'
import { render } from '../render'
import { refuse } from './actions'

const ORDER: Size[] = ['minor', 'mid', 'major']
// each size's width (share of its side of the tree) and height: keep in step with spine.css (--cw, --ch)
const CW: Record<Size, number> = { minor: 0.6, mid: 0.78, major: 0.92 }
const CH: Record<Size, number> = { minor: 46, mid: 70, major: 90 }
const FMIN = 0.9,
  FMAX = 1.1
const clamp = (x: number) => Math.max(FMIN, Math.min(FMAX, x))
const r2 = (x: number) => Math.round(x * 100) / 100
export const SIZE_NAME: Record<Size, string> = { minor: 'small', mid: 'medium', major: 'big' }
// a tiny square-pixel mark per size: one, two, three steps
const ICON = (w: Size) =>
  '<svg viewBox="0 0 11 7" aria-hidden="true" shape-rendering="crispEdges">' +
  [0, 1, 2]
    .map(
      i =>
        '<rect x="' +
        i * 4 +
        '" y="' +
        (4 - i * 2) +
        '" width="3" height="' +
        (3 + i * 2) +
        '"' +
        (i > ORDER.indexOf(w) ? ' opacity=".25"' : '') +
        '/>',
    )
    .join('') +
  '</svg>'

const setCls = (r: HTMLElement, w: Size) => {
  r.classList.toggle('big', w === 'major')
  r.classList.toggle('minor', w === 'minor')
}

/** The new size, highlighted for a moment at the leaf's bottom right (only when the size changes). */
function flash(it: HTMLElement, w: Size) {
  it.querySelector('.szok')?.remove()
  const t = document.createElement('span')
  t.className = 'szok'
  t.setAttribute('role', 'status')
  t.innerHTML = ICON(w) + SIZE_NAME[w]
  it.appendChild(t)
  setTimeout(() => t.remove(), 1300)
}
function confirm(id: string, w: Size) {
  const it = q('.row[data-id="' + CSS.escape(id) + '"] > .it')
  if (it) flash(it, w)
}
/** Crossing into a new size: the leaf pops (a quick swell and settle). */
function pop(el: HTMLElement) {
  if (!S.RM)
    el.animate([{ scale: '1' }, { scale: '1.045' }, { scale: '0.985' }, { scale: '1' }], {
      duration: 340,
      easing: 'cubic-bezier(.34,1.56,.64,1)',
    })
}

/** Give a card size w, or refuse with the reason (its reps are in the way). */
export function setSize(it: Item, r: HTMLElement, w: Size) {
  const why = resizeBlock(it, w)
  if (why) return refuse(r, why)
  if (resize(it, w) !== 'changed') return
  save()
  render()
  confirm(it.id, w)
}

/** Arrow keys on the corner: up or outward = bigger, down or inward = smaller. */
export function sizeKey(e: KeyboardEvent, it: Item, r: HTMLElement) {
  const L = r.classList.contains('L') && matchMedia('(min-width:720px)').matches
  const up = e.key === 'ArrowUp' || e.key === (L ? 'ArrowLeft' : 'ArrowRight'),
    down = e.key === 'ArrowDown' || e.key === (L ? 'ArrowRight' : 'ArrowLeft')
  if (!up && !down) return
  e.preventDefault()
  const i = ORDER.indexOf(it.w || 'mid') + (up ? 1 : -1)
  if (i < 0 || i > 2) return
  setSize(it, r, ORDER[i])
  q('.row[data-id="' + CSS.escape(it.id) + '"] .rsz')?.focus()
}

/**
 * Drag a corner: the leaf stays fixed at the spine and follows the pointer, its outer edge across and its
 * bottom (or, from the top corner, its top) up and down, within its size's ±10%. Past that it moves into the
 * nearest size it may take. On release the size and the fine-tuning are saved.
 */
export function startResize(e: PointerEvent, it: Item, r: HTMLElement, fromTop = false) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  e.preventDefault()
  e.stopPropagation()
  const card = q('.it', r),
    w0: Size = it.w || 'mid',
    out = r.classList.contains('L') && matchMedia('(min-width:720px)').matches ? -1 : 1,
    ys = fromTop ? -1 : 1,
    x0 = e.clientX,
    y0 = e.clientY,
    fw0 = it.dim?.w ?? 1,
    fh0 = it.dim?.h ?? 1,
    // the width of this side of the tree (a leaf's width is a share of it)
    cols = getComputedStyle(r).gridTemplateColumns.split(' ').map(parseFloat),
    col = (out < 0 || cols.length > 2 ? cols[0] : cols[cols.length - 1]) || card.offsetWidth / (CW[w0] * fw0),
    W0 = card.offsetWidth,
    H0 = CH[w0] * fh0,
    hStart = card.offsetHeight,
    ok = ORDER.filter(w => !resizeBlock(it, w))
  // how far a width and height are from a size's own (relative), to pick the nearest size
  const dist = (c: Size, wr: number, h: number) => ((wr - CW[c]) / CW[c]) ** 2 + ((h - CH[c]) / CH[c]) ** 2
  const near = (wr: number, h: number, from: Size[]) =>
    from.reduce((a, b) => (dist(b, wr, h) < dist(a, wr, h) ? b : a))
  r.classList.add('sizing')
  const tag = document.createElement('span')
  tag.className = 'sztag'
  card.appendChild(tag)
  let target = w0,
    wanted = w0,
    fw = fw0,
    fh = fh0,
    moved = false
  const mv = (ev: PointerEvent) => {
    const dx = out * (ev.clientX - x0),
      dy = ys * (ev.clientY - y0)
    if (!moved && Math.hypot(dx, dy) < 3) return
    moved = true
    const wr = (W0 + dx) / col,
      h = H0 + dy
    wanted = near(wr, h, ORDER)
    const t = near(wr, h, ok)
    fw = clamp(wr / CW[t])
    fh = clamp(h / CH[t])
    r.style.setProperty('--fw', fw.toFixed(3))
    r.style.setProperty('--fh', fh.toFixed(3))
    if (t !== target) {
      target = t
      setCls(r, t)
      pop(card)
      flash(card, t)
      try {
        navigator.vibrate && navigator.vibrate(6)
      } catch (_) {}
    }
    if (fromTop) card.style.translate = '0 ' + Math.round(hStart - card.offsetHeight) + 'px'
    const no = wanted !== target && !!resizeBlock(it, wanted)
    tag.classList.toggle('no', no)
    tag.textContent = no ? '✕ ' + SIZE_NAME[wanted] + ': remove its reps first' : ''
  }
  const up = () => {
    document.removeEventListener('pointermove', mv)
    document.removeEventListener('pointerup', up)
    document.removeEventListener('pointercancel', up)
    tag.remove()
    r.classList.remove('sizing')
    if (!moved) return
    const ty = parseFloat((card.style.translate || '0 0').split(' ')[1]) || 0
    card.style.translate = ''
    S.rowCache.delete(it.id) // the row is rebuilt from the saved size, even when nothing changed
    // a leaf dragged from its top corner settles back down onto its place
    if (ty && !S.RM)
      card.animate([{ translate: '0 ' + ty + 'px' }, { translate: '0 0' }], {
        duration: 420,
        easing: 'cubic-bezier(.34,1.45,.64,1)',
      })
    const why = wanted !== target ? resizeBlock(it, wanted) : ''
    if (resize(it, target) !== 'locked') {
      if (Math.abs(fw - 1) < 0.015 && Math.abs(fh - 1) < 0.015) delete it.dim
      else it.dim = { w: r2(fw), h: r2(fh) }
      save()
    }
    render()
    if (why) refuse(r, why)
    else if (target !== w0) confirm(it.id, target)
  }
  document.addEventListener('pointermove', mv)
  document.addEventListener('pointerup', up)
  document.addEventListener('pointercancel', up)
}
