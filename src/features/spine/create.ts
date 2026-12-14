// A new leaf, made in the tree (edit mode). The + under a leaf (or the empty day's first-task button) grows a small
// provisional leaf on the spine with one pixel + in its middle. Pressing it pops a speech bubble anchored to the
// leaf: General (built-ins by category) and Personal (your modules, your cards). Choosing one turns the provisional
// leaf into a real leaf at that module's own size; nothing is saved before that. Esc or a click outside closes the
// bubble first, then the provisional leaf; ✕ on the leaf takes it away. "more…" opens the full Add sheet (custom
// name, details, paste a plan).
import type { CardTpl, Side, Size } from '../../core/types'
import { GRID_H, GRID_W, SIZES, gridForSize } from '../../core/size'
import { CATS, EXTRAS } from '../../core/content'
import { D, isPlay, title } from '../../core/plan'
import { sizeAllowsReps } from '../../core/reps'
import { S } from '../../core/state'
import { $, esc, q } from '../../core/util'
import { pop } from '../../fx/sound'
import { render } from '../render'
import { addChoices, addTemplate, openAdd } from '../sheets/add'
import { branchHTML } from './branch'

/** a pixel plus, 7 × 7 */
const PLUS =
  '<svg viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="0" width="1" height="7"/><rect x="0" y="3" width="7" height="1"/><rect x="2" y="1" width="3" height="1" opacity=".35"/><rect x="2" y="5" width="3" height="1" opacity=".35"/></svg>'

let shell: { el: HTMLElement; after: string; side: Side; bub: HTMLElement | null; w?: Size } | null = null
const SZ_NAME: Record<Size, string> = { minor: 'small', mid: 'medium', major: 'big', xl: 'anchor' }
const wide = () => matchMedia('(min-width:720px)').matches

/** Where the provisional leaf is: after this leaf's id, '' at the top of an empty day, null when there is none. */
export const shellAfter = () => (shell ? shell.after : null)

export function openShell(afterId = '') {
  closeShell(false)
  if (isPlay()) return
  const list = $('list')
  const anchor = afterId ? q('#list > .row[data-id="' + CSS.escape(afterId) + '"]') : null
  if (afterId && !anchor) return
  // the new leaf grows underneath the leaf whose + made it, on the same side (the first one goes left)
  const vis = D().items.filter(i => i.status !== 'dropped'),
    ix = afterId ? vis.findIndex(i => i.id === afterId) + 1 : 0,
    side: Side = anchor ? (anchor.classList.contains('L') ? 'L' : 'R') : 'L'
  const el = document.createElement('div')
  el.className = 'shell ' + side
  el.innerHTML =
    '<span class="node"></span><div class="pleaf"><span class="lnk">' +
    branchHTML('minor') +
    '</span><button class="pplus" aria-haspopup="dialog" aria-expanded="false" aria-label="Choose what the new leaf is' +
    (afterId ? ' (after ' + esc(title(vis[ix - 1])) + ')' : '') +
    '">' +
    PLUS +
    '</button><button class="px" aria-label="Cancel the new leaf">✕</button>' +
    '<span class="pnew" aria-hidden="true"><b>--:--</b></span>' +
    '<button class="psz" aria-label="Size: the activity’s own. Click or use arrow keys to change"></button></div>'
  if (anchor) anchor.after(el)
  else list.prepend(el)
  shell = { el, after: afterId, side, bub: null }
  const pleaf = q(':scope > .pleaf', el)
  q('.pplus', pleaf).onclick = () => (shell?.bub ? closeBubble() : openBubble())
  q('.px', pleaf).onclick = () => closeShell()
  bindShellControls(el, pleaf)
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('pointerdown', onOutside, true)
  // to scale the new leaf can land below a tall row: grow it in once it is on screen, not while scrolling to it
  const grow = () => {
    if (S.RM || !el.isConnected) return
    pleaf.style.opacity = ''
    const L = side === 'L' && wide()
    pleaf.style.transformOrigin = (L ? '100%' : '0%') + ' 50%'
    q(':scope > .node', el).animate([{ scale: '0' }, { scale: '1.8' }, { scale: '1' }], {
      duration: 380,
      easing: 'steps(5, end)',
    })
    pleaf.animate(
      [
        { scale: '0.05 0.3', opacity: 0, offset: 0 },
        { scale: '0.05 0.3', opacity: 1, offset: 0.25 },
        { scale: '1.1 0.9', offset: 0.7 },
        { scale: '1 1', opacity: 1 },
      ],
      { duration: 460, easing: 'steps(8, end)' },
    ).onfinish = () => (pleaf.style.transformOrigin = '')
  }
  if (!S.RM) {
    const r = el.getBoundingClientRect()
    if (r.top >= 0 && r.bottom <= innerHeight) grow()
    else {
      pleaf.style.opacity = '0'
      const io = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return
          io.disconnect()
          grow()
        },
        { threshold: 0.9 },
      )
      io.observe(pleaf)
    }
  }
  q<HTMLElement>('.pplus', pleaf).focus({ preventScroll: true })
  el.scrollIntoView({ block: 'nearest', behavior: S.RM ? 'auto' : 'smooth' })
}

/** Take the provisional leaf away (nothing was saved), with a small shrink into its node. */
export function closeShell(anim = true) {
  if (!shell) return
  const { el, after } = shell
  closeBubble(false)
  shell = null
  document.removeEventListener('keydown', onKey, true)
  document.removeEventListener('pointerdown', onOutside, true)
  // focus goes back to the + that made it
  const back = after
    ? q<HTMLElement>('#list > .row[data-id="' + CSS.escape(after) + '"] .ins')
    : document.getElementById('emptyAdd')
  if (!anim || S.RM) {
    el.remove()
    if (anim) back?.focus({ preventScroll: true })
    return
  }
  const pleaf = q(':scope > .pleaf', el)
  pleaf.animate(
    [
      { scale: '1 1', opacity: 1 },
      { scale: '0.05 0.3', opacity: 0 },
    ],
    { duration: 200, easing: 'steps(4, end)', fill: 'forwards' },
  )
  el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 220 }).onfinish =
    () => el.remove()
  back?.focus({ preventScroll: true })
}

/** After a render the provisional leaf stays right after its leaf (or at the top of an empty day), or goes. */
export function keepShell() {
  if (!shell) return
  if (isPlay()) return closeShell(false)
  const list = $('list')
  if (!shell.after) {
    if (list.firstElementChild !== shell.el) list.prepend(shell.el)
    return
  }
  const a = q('#list > .row[data-id="' + CSS.escape(shell.after) + '"]')
  if (!a) return closeShell(false)
  if (a.nextElementSibling !== shell.el) a.after(shell.el)
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !shell) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (shell.bub) closeBubble()
  else closeShell()
}
function onOutside(e: PointerEvent) {
  if (!shell || shell.el.contains(e.target as Node)) return
  // the + that made it toggles it itself (its click handler)
  if ((e.target as HTMLElement).closest?.('.ins, #emptyAdd')) return
  if (shell.bub) closeBubble(true, false)
  else closeShell(true)
}

// ---- the bubble ----

/** The built-in's group in the General tab. */
const catOf = (t: CardTpl) => {
  const key = t.k || t.id || EXTRAS.find(x => x.t === t.t)?.id || ''
  return CATS.find(c => c[1].includes(key))?.[0] || 'Other'
}
/** A template at its own size: small has no reps. */
const ownSize = (t: CardTpl): CardTpl => {
  const o: CardTpl = Object.assign({}, t, { w: t.w || 'mid' })
  if (!sizeAllowsReps(o.w)) {
    delete o.reps
    delete o.rest
  }
  return o
}
const lenOf = (t: CardTpl) => (t.reps && sizeAllowsReps(t.w || 'mid') ? t.reps + '×' : '') + t.m + 'm'

function openBubble() {
  if (!shell || shell.bub) return
  const { gen, mods, lib } = addChoices(),
    pool: CardTpl[] = []
  const tile = (t: CardTpl) => {
    pool.push(t)
    return (
      '<button class="bt" data-i="' +
      (pool.length - 1) +
      '"><span class="bi" aria-hidden="true">' +
      esc(t.ic || '•') +
      '</span><b>' +
      esc(t.t) +
      '</b><small>' +
      lenOf(t) +
      '</small></button>'
    )
  }
  const group = (name: string, ts: CardTpl[]) =>
    ts.length
      ? '<div class="bcat"><h5>' +
        esc(name) +
        '</h5><div class="btl">' +
        ts.map(tile).join('') +
        '</div></div>'
      : ''
  const cats = CATS.map(c => c[0]).concat('Other')
  const general = cats
    .map(c =>
      group(
        c,
        gen.filter(t => catOf(t) === c),
      ),
    )
    .join('')
  const personal =
    group('Your modules', mods) + group('Your cards', lib) ||
    '<p class="bnone">Nothing of your own yet. Make a module in Settings, or name your own under <b>more…</b></p>'
  const bub = document.createElement('div')
  bub.className = 'bub'
  bub.setAttribute('role', 'dialog')
  bub.setAttribute('aria-label', 'Choose an activity for the new leaf')
  bub.innerHTML =
    '<div class="bubt" role="tablist"><button role="tab" id="bubG" aria-selected="true" aria-controls="bubPG">General</button>' +
    '<button role="tab" id="bubP" aria-selected="false" aria-controls="bubPP" tabindex="-1">Personal</button>' +
    '<button class="bx" aria-label="Close the choices">✕</button></div>' +
    '<div class="bubp" role="tabpanel" id="bubPG" aria-labelledby="bubG">' +
    (general || '<p class="bnone">Everything general is on today’s plan already.</p>') +
    '</div><div class="bubp" role="tabpanel" id="bubPP" aria-labelledby="bubP" hidden>' +
    personal +
    '</div><button class="bmore">more…<small>your own name, details, paste a plan</small></button>'
  shell.el.appendChild(bub)
  shell.bub = bub
  const plus = q<HTMLElement>('.pplus', shell.el)
  plus.setAttribute('aria-expanded', 'true')
  place(bub)
  // tabs: click, or ← → between them
  const tabs = [...bub.querySelectorAll<HTMLElement>('[role="tab"]')]
  const pick = (t: HTMLElement) => {
    tabs.forEach(x => {
      const on = x === t
      x.setAttribute('aria-selected', String(on))
      x.tabIndex = on ? 0 : -1
      $(x.getAttribute('aria-controls')!).hidden = !on
    })
    t.focus()
    place(bub)
    popTiles(bub)
  }
  tabs.forEach(t => {
    t.onclick = () => pick(t)
    t.onkeydown = e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      pick(tabs[(tabs.indexOf(t) + 1) % tabs.length])
    }
  })
  q('.bx', bub).onclick = () => closeBubble()
  bub.querySelectorAll<HTMLElement>('.bt').forEach(
    b =>
      (b.onclick = () => {
        if (!shell) return
        const { after, side, w } = shell
        closeShell(false)
        // it lands where the provisional leaf was: same place, same side, and the size picked on it (if any)
        const t = Object.assign(ownSize(pool[+b.dataset.i!]), { side }, w ? { w } : {})
        addTemplate(ownSize(t), after || undefined)
        render() // the chosen leaf boops out of the spine where the provisional one was
      }),
  )
  q('.bmore', bub).onclick = () => {
    const after = shell?.after
    closeShell(false)
    openAdd(after || undefined)
  }
  if (!S.RM) {
    pop()
    bub.animate(
      [
        { scale: '0.1', opacity: 0 },
        { scale: '1.14', opacity: 1, offset: 0.45 },
        { scale: '0.94', offset: 0.7 },
        { scale: '1.03', offset: 0.86 },
        { scale: '1' },
      ],
      { duration: 380, easing: 'steps(10, end)' },
    )
    popTiles(bub)
  }
  tabs[0].focus({ preventScroll: true })
}

/** Tiles drop in one after another. */
function popTiles(bub: HTMLElement) {
  if (S.RM) return
  bub.querySelectorAll<HTMLElement>('.bubp:not([hidden]) .bt').forEach((b, i) =>
    b.animate(
      [
        { translate: '0 -6px', opacity: 0 },
        { translate: '0 0', opacity: 1 },
      ],
      { duration: 160, delay: 120 + i * 28, easing: 'steps(3, end)', fill: 'backwards' },
    ),
  )
}

/**
 * Put the bubble under the provisional leaf (above it if there is more room there), lined up with it and kept on
 * the screen; its tail points at the leaf's +.
 */
function place(bub: HTMLElement) {
  if (!shell) return
  const el = shell.el,
    sr = el.getBoundingClientRect(),
    pr = q('.pleaf', el).getBoundingClientRect(),
    lr = $('list').getBoundingClientRect(),
    w = Math.min(340, innerWidth - 24),
    L = el.classList.contains('L') && wide()
  bub.style.width = w + 'px'
  const minX = Math.max(lr.left, 12) - sr.left,
    maxX = Math.min(lr.right, innerWidth - 12) - sr.left - w
  const x = Math.max(minX, Math.min(maxX, (L ? pr.right - w : pr.left) - sr.left))
  const below = innerHeight - pr.bottom - 16,
    above = pr.top - 16,
    up = below < 260 && above > below
  bub.classList.toggle('up', up)
  bub.style.left = Math.round(x) + 'px'
  bub.style.maxHeight = Math.round(Math.max(200, Math.min(440, up ? above : below) - 12)) + 'px'
  if (up) {
    bub.style.top = ''
    bub.style.bottom = Math.round(sr.bottom - pr.top + 12) + 'px'
  } else {
    bub.style.bottom = ''
    bub.style.top = Math.round(pr.bottom - sr.top + 12) + 'px'
  }
  const tx = Math.max(14, Math.min(w - 20, pr.left + pr.width / 2 - sr.left - x))
  bub.style.setProperty('--tx', Math.round(tx) + 'px')
  bub.style.transformOrigin = Math.round(tx) + 'px ' + (up ? '100%' : '0')
}

function closeBubble(anim = true, focusPlus = true) {
  if (!shell?.bub) return
  const bub = shell.bub
  shell.bub = null
  const plus = q<HTMLElement>('.pplus', shell.el)
  plus.setAttribute('aria-expanded', 'false')
  if (focusPlus) plus.focus({ preventScroll: true })
  if (!anim || S.RM) return bub.remove()
  bub.animate(
    [
      { scale: '1', opacity: 1 },
      { scale: '0.1', opacity: 0 },
    ],
    { duration: 160, easing: 'steps(4, end)', fill: 'forwards' },
  ).onfinish = () => bub.remove()
}

/**
 * Before choosing what it is, the provisional leaf can already be set up: flick it across the spine to change its
 * side (wide screens), and pick its size with the size button (click to step through, arrow keys up and down).
 */
function bindShellControls(el: HTMLElement, pleaf: HTMLElement) {
  const sz = q<HTMLButtonElement>('.psz', pleaf)
  const paint = () => {
    const w = shell?.w
    // pips like a leaf's size mark: one to four squares, none lit until a size is picked
    const k = w ? SIZES.indexOf(w) + 1 : 0
    sz.innerHTML = [1, 2, 3, 4].map(i => '<i class="' + (i <= k ? 'on' : '') + '"></i>').join('')
    if (!S.RM && shell)
      pleaf.animate([{ scale: '1.06 0.94' }, { scale: '1 1' }], { duration: 220, easing: 'steps(4, end)' })
    sz.setAttribute(
      'aria-label',
      'Size: ' + (w ? SZ_NAME[w] : 'the activity’s own') + '. Click or use arrow keys to change',
    )
    if (w) {
      const [c, r] = gridForSize(w)
      pleaf.style.width = 'calc(100% * ' + GRID_W[c - 1] + ')'
      pleaf.style.height = GRID_H[r - 1] + 'px'
    } else pleaf.style.width = pleaf.style.height = ''
  }
  const step = (by: number) => {
    if (!shell) return
    const i = shell.w ? SIZES.indexOf(shell.w) : -1,
      n = i + by
    shell.w = n < 0 ? undefined : SIZES[Math.min(SIZES.length - 1, n)]
    // click past anchor wraps round to auto
    if (by > 0 && i === SIZES.length - 1) shell.w = undefined
    paint()
  }
  sz.onclick = e => {
    e.stopPropagation()
    step(1)
  }
  sz.onkeydown = e => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') step(1)
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') step(-1)
    else return
    e.preventDefault()
  }
  // flick across the spine: press on the leaf (not its buttons) and move towards the other side
  pleaf.addEventListener('pointerdown', e => {
    if (!wide() || (e.target as HTMLElement).closest('button') || !shell) return
    const x0 = e.clientX
    const mv = (ev: PointerEvent) => {
      if (!shell) return stop()
      const dir = shell.side === 'R' ? -1 : 1
      if ((ev.clientX - x0) * dir < 40) return
      stop()
      const to: Side = shell.side === 'R' ? 'L' : 'R'
      shell.side = to
      el.classList.remove('L', 'R')
      el.classList.add(to)
      if (!S.RM)
        pleaf.animate(
          [
            { scale: '0.2 1', opacity: 0.4 },
            { scale: '1 1', opacity: 1 },
          ],
          {
            duration: 220,
            easing: 'steps(5, end)',
          },
        )
      if (shell.bub) place(shell.bub)
    }
    const stop = () => {
      document.removeEventListener('pointermove', mv)
      document.removeEventListener('pointerup', stop)
    }
    document.addEventListener('pointermove', mv)
    document.addEventListener('pointerup', stop)
  })
}
