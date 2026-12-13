// Floaty 4×4 pixel-grid resize (edit mode): drag either outer corner to float smoothly under the pointer (±10%
// fine-tune) while a live 4×4 pixel grid lights up the highlighted squares:
//   1–4 sq = small (Routine) · 5–8 sq = medium (Steady) · 9–12 sq = big (Keystone) · 13–16 sq = anchor (Anchor).
// Crossing a grid tier pops the leaf and updates its rarity live; arrow keys step across all 4 sizes.
import type { Item, Size } from '../../core/types'
import { resize, resizeBlock } from '../../core/reps'
import { SIZES, SIZE_H, SIZE_W, dimToSave, gridForSize, gridFromPointer } from '../../core/size'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { defaultRarityForSize, rarityDef } from '../../core/themes'
import { q } from '../../core/util'
import { render } from '../render'
import { refuse } from './actions'

const ORDER = SIZES
export const SIZE_NAME: Record<Size, string> = { minor: 'small', mid: 'medium', major: 'big', xl: 'anchor' }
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
  r.dataset.tier = defaultRarityForSize(w)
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

/** Arrow keys on the corner: up or outward = bigger, down or inward = smaller across all 4 sizes. */
export function sizeKey(e: KeyboardEvent, it: Item, r: HTMLElement) {
  const L = r.classList.contains('L') && matchMedia('(min-width:720px)').matches
  const up = e.key === 'ArrowUp' || e.key === (L ? 'ArrowLeft' : 'ArrowRight'),
    down = e.key === 'ArrowDown' || e.key === (L ? 'ArrowRight' : 'ArrowLeft')
  if (!up && !down) return
  e.preventDefault()
  const i = ORDER.indexOf(it.w || 'mid') + (up ? 1 : -1)
  if (i < 0 || i >= ORDER.length) return
  setSize(it, r, ORDER[i])
  q('.row[data-id="' + CSS.escape(it.id) + '"] .rsz')?.focus()
}

/**
 * Drag a corner: the leaf stays anchored at the spine and floats smoothly under the pointer (±10% fine-tune),
 * showing a live 4×4 pixel grid HUD that maps total squares (1–4 small, 5–8 medium, 9–12 big, 13–16 anchor)
 * to the 4 leaf sizes and rarity tiers. On release, the size and fine-tuning are saved.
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
    colsPx = getComputedStyle(r).gridTemplateColumns.split(' ').map(parseFloat),
    col =
      (out < 0 || colsPx.length > 2 ? colsPx[0] : colsPx[colsPx.length - 1]) ||
      card.offsetWidth / (SIZE_W[w0] * fw0),
    W0 = card.offsetWidth,
    H0 = SIZE_H[w0] * fh0,
    hStart = card.offsetHeight,
    ok = ORDER.filter(w => !resizeBlock(it, w))

  r.classList.add('sizing')
  const hud = document.createElement('div')
  hud.className = 'szgrid'
  hud.setAttribute('aria-live', 'polite')
  const [c0, r0] = gridForSize(w0)
  const paintHud = (cols: number, rows: number, w: Size, fw: number, blocked: string) => {
    const tier = rarityDef(defaultRarityForSize(w))
    const pct = Math.round((fw - 1) * 100)
    const pctStr = pct === 0 ? '' : ' ' + (pct > 0 ? '+' : '') + pct + '%'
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
      (blocked ? '✕ ' + blocked : SIZE_NAME[w] + ' · ' + tier.name + pctStr) +
      '</em></span>'
  }
  paintHud(c0, r0, w0, fw0, '')
  card.appendChild(hud)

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
    const g = gridFromPointer(wr, h, ok)
    wanted = g.wanted
    const t = g.w
    fw = g.fw
    fh = g.fh
    r.style.setProperty('--fw', fw.toFixed(3))
    r.style.setProperty('--fh', fh.toFixed(3))
    if (t !== target) {
      target = t
      setCls(r, t)
      pop(card)
      try {
        navigator.vibrate && navigator.vibrate(6)
      } catch (_) {}
    }
    if (fromTop) card.style.translate = '0 ' + Math.round(hStart - card.offsetHeight) + 'px'
    const no = wanted !== target ? resizeBlock(it, wanted) : ''
    paintHud(g.cols, g.rows, target, fw, no ? SIZE_NAME[wanted] + ': remove reps' : '')
  }

  const up = () => {
    document.removeEventListener('pointermove', mv)
    document.removeEventListener('pointerup', up)
    document.removeEventListener('pointercancel', up)
    hud.remove()
    r.classList.remove('sizing')
    if (!moved) return
    const ty = parseFloat((card.style.translate || '0 0').split(' ')[1]) || 0
    card.style.translate = ''
    S.rowCache.delete(it.id)
    if (ty && !S.RM)
      card.animate([{ translate: '0 ' + ty + 'px' }, { translate: '0 0' }], {
        duration: 420,
        easing: 'cubic-bezier(.34,1.45,.64,1)',
      })
    const why = wanted !== target ? resizeBlock(it, wanted) : ''
    if (resize(it, target) !== 'locked') {
      const dim = dimToSave(fw, fh)
      if (dim) it.dim = dim
      else delete it.dim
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
