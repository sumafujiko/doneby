// Floaty 4×4 pixel-grid resize (edit mode): drag either outer corner to float smoothly under the pointer (±10%
// fine-tune) while a live 4×4 pixel grid lights up the highlighted squares:
//   1–4 sq = small (Routine) · 5–8 sq = medium (Steady) · 9–12 sq = big (Keystone) · 13–16 sq = anchor (Anchor).
// Crossing a grid tier pops the leaf; arrow keys step across all 4 sizes.
import { feel } from '../../fx/feel'
import type { Item, Size } from '../../core/types'
import { resize, resizeBlock } from '../../core/reps'
import { GRID_H, GRID_W, SIZES, gridFromPointer, leafGrid } from '../../core/size'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { rarityDef } from '../../core/themes'
import { leafRarity } from '../themes/rarity'
import { q } from '../../core/util'
import { render } from '../render'
import { refuse } from './actions'
import { ease, quick } from './motion'
import { isWide, rowEl, suppressNextClick, trackPointerDrag, wasCancelled } from './dom'
import { tx } from '../settings/lang'

const ORDER = SIZES
export const SIZE_NAME: Record<Size, string> = {
  minor: 'small',
  mid: 'medium',
  major: 'big',
  xl: 'extra big',
}
/** The size's name in the app's language. */
export const sizeText = (w: Size = 'mid') => tx(SIZE_NAME[w])
// a tiny square-pixel mark per size: one, two, three, or four steps
const ICON = (w: Size) =>
  '<svg viewBox="0 0 15 9" aria-hidden="true" shape-rendering="crispEdges">' +
  [0, 1, 2, 3]
    .map(
      i =>
        '<rect x="' +
        i * 4 +
        '" y="' +
        (6 - i * 2) +
        '" width="3" height="' +
        (3 + i * 2) +
        '"' +
        (i > ORDER.indexOf(w) ? ' opacity=".25"' : '') +
        '/>',
    )
    .join('') +
  '</svg>'

const setCls = (r: HTMLElement, w: Size) => {
  r.classList.toggle('xl', w === 'xl')
  r.classList.toggle('big', w === 'major')
  r.classList.toggle('minor', w === 'minor')
}

/** Build the 16 square pixel cells of the live 4×4 resize grid overlay. */
function gridCellsHTML(cols: number, rows: number) {
  let h = ''
  for (let ry = 0; ry < 4; ry++) {
    for (let cx = 0; cx < 4; cx++) {
      h += '<i' + (cx < cols && ry < rows ? ' class="on"' : '') + '></i>'
    }
  }
  return h
}

/** The new size, highlighted for a moment at the leaf's bottom right (only when the size changes). */
function flash(it: HTMLElement, w: Size) {
  it.querySelector('.szok')?.remove()
  const t = document.createElement('span')
  t.className = 'szok'
  t.setAttribute('role', 'status')
  t.innerHTML = ICON(w) + tx(SIZE_NAME[w])
  it.appendChild(t)
  setTimeout(() => t.remove(), 1300)
}
function confirm(id: string, w: Size) {
  const r = rowEl(id)
  const it = r ? q(':scope > .it', r) : null
  if (it) flash(it, w)
}
/** Crossing into a new size: the leaf pops (a quick swell and settle). */
function pop(el: HTMLElement) {
  if (!S.RM)
    el.animate([{ scale: '1' }, { scale: '1.045' }, { scale: '0.985' }, { scale: '1' }], {
      duration: quick(340),
      easing: ease('cubic-bezier(.34,1.56,.64,1)'),
    })
}

/** Give a card size w, or refuse with the reason (its reps are in the way). */
export function setSize(it: Item, r: HTMLElement, w: Size) {
  const why = tx(resizeBlock(it, w))
  if (why) return refuse(r, why)
  if (resize(it, w) !== 'changed') return
  delete it.grid
  delete it.dim
  save()
  render()
  confirm(it.id, w)
}

/** Arrow keys on the corner: up or outward = bigger, down or inward = smaller across all 4 sizes. */
export function sizeKey(e: KeyboardEvent, it: Item, r: HTMLElement) {
  const L = r.classList.contains('L') && isWide()
  const up = e.key === 'ArrowUp' || e.key === (L ? 'ArrowLeft' : 'ArrowRight'),
    down = e.key === 'ArrowDown' || e.key === (L ? 'ArrowRight' : 'ArrowLeft')
  if (!up && !down) return
  e.preventDefault()
  const i = ORDER.indexOf(it.w || 'mid') + (up ? 1 : -1)
  if (i < 0 || i >= ORDER.length) return
  setSize(it, r, ORDER[i])
  q('.rsz', rowEl(it.id) || document)?.focus()
}

/**
 * Drag a corner: the leaf stays anchored at the spine and floats smoothly under the pointer (±10% fine-tune),
 * showing a live 4×4 pixel grid HUD that maps total squares (1–4 small, 5–8 medium, 9–12 big, 13–16 anchor)
 * to the 4 leaf sizes. On release, the size and fine-tuning are saved.
 */
export function startResize(e: PointerEvent, it: Item, r: HTMLElement, fromTop = false) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  e.preventDefault()
  e.stopPropagation()
  const card = q('.it', r),
    w0: Size = it.w || 'mid',
    out = r.classList.contains('L') && isWide() ? -1 : 1,
    ys = fromTop ? -1 : 1,
    x0 = e.clientX,
    y0 = e.clientY,
    [c0, r0] = leafGrid(w0, it.grid),
    col = card.offsetWidth / GRID_W[c0 - 1],
    W0 = card.offsetWidth,
    H0 = GRID_H[r0 - 1],
    hStart = card.offsetHeight,
    ok = ORDER.filter(w => !resizeBlock(it, w))

  r.classList.add('sizing')
  const hud = document.createElement('div')
  hud.className = 'szgrid'
  hud.setAttribute('aria-live', 'polite')
  const paintHud = (cols: number, rows: number, w: Size, blocked: string) => {
    const tier = rarityDef(leafRarity(it))
    hud.style.setProperty('--gcol', tier.color)
    hud.classList.toggle('no', !!blocked)
    hud.innerHTML =
      '<span class="szm" aria-hidden="true">' +
      gridCellsHTML(cols, rows) +
      '</span><span class="szl"><b>' +
      cols +
      '×' +
      rows +
      ' · ' +
      cols * rows +
      'sq</b><em>' +
      (blocked ? '✕ ' + blocked : tx(SIZE_NAME[w])) +
      '</em></span>'
  }
  paintHud(c0, r0, w0, '')
  card.appendChild(hud)

  let target = w0,
    wanted = w0,
    cols = c0,
    rows = r0,
    moved = false

  const mv = (ev: PointerEvent) => {
    const dx = out * (ev.clientX - x0),
      dy = ys * (ev.clientY - y0)
    if (!moved && Math.hypot(dx, dy) < 3) return
    moved = true
    const wr = (W0 + dx) / col,
      h = H0 + dy
    const g = gridFromPointer(wr, h, ok)
    wanted = g.wanted
    // the leaf snaps to exactly the shape lit on the grid; a blocked shape (reps in the way) keeps the last good one
    if (g.w === g.wanted && (g.cols !== cols || g.rows !== rows)) {
      cols = g.cols
      rows = g.rows
      r.style.setProperty('--cw', String(GRID_W[cols - 1]))
      r.style.setProperty('--ch', GRID_H[rows - 1] + 'px')
      if (g.w !== target) {
        target = g.w
        setCls(r, target)
        pop(card)
        feel('step')
      }
    }
    if (fromTop) card.style.translate = '0 ' + Math.round(hStart - card.offsetHeight) + 'px'
    const no = wanted !== target ? resizeBlock(it, wanted) : ''
    paintHud(
      g.cols,
      g.rows,
      target,
      no ? tx('{size}: take the sets off first', { size: tx(SIZE_NAME[wanted]) }) : '',
    )
  }

  let detach = () => {}
  const up = (ev?: Event) => {
    detach()
    document.removeEventListener('keydown', escK, true)
    hud.remove()
    r.classList.remove('sizing')
    if (!moved) return
    if (!ev || wasCancelled(ev)) {
      // Esc, or the phone took the finger away: back to the size it had
      card.style.translate = ''
      S.rowCache.delete(it.id)
      return render()
    }
    const ty = parseFloat((card.style.translate || '0 0').split(' ')[1]) || 0
    card.style.translate = ''
    S.rowCache.delete(it.id)
    if (ty && !S.RM)
      card.animate([{ translate: '0 ' + ty + 'px' }, { translate: '0 0' }], {
        duration: quick(420),
        easing: ease('cubic-bezier(.34,1.45,.64,1)'),
      })
    const why = wanted !== target ? tx(resizeBlock(it, wanted)) : ''
    if (resize(it, target) !== 'locked') {
      it.grid = [cols, rows]
      delete it.dim
      save()
    }
    render()
    if (why) refuse(r, why)
    else if (target !== w0) confirm(it.id, target)
  }

  const escK = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape') return
    ev.preventDefault()
    ev.stopImmediatePropagation()
    suppressNextClick(true)
    up()
  }
  document.addEventListener('keydown', escK, true)
  detach = trackPointerDrag(mv, up)
}
