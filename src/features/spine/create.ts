// A new leaf, made in the tree (edit mode). Pressing + under a leaf creates and saves a real unfinished
// draft leaf (Item with draft: true) right in the day's items and opens a speech bubble of activity choices
// anchored to it. Clicking outside or pressing Esc closes ONLY the bubble — the draft leaf stays saved on
// the tree (with drag, resize, and 3D spine swipe) until an activity is chosen or it is explicitly removed
// via ✕ or scissors snip.
import type { CardTpl, Item, Side } from '../../core/types'
import { CATS, EXTRAS } from '../../core/content'
import { SETUP_MINUTES, SETUP_TITLE } from '../../core/onboarding'
import { D, isPlay, mkFrom } from '../../core/plan'
import { sizeAllowsReps } from '../../core/reps'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { autoSideId, sideForItem } from '../../core/timeline'
import { $, esc, q, uid } from '../../core/util'
import { pop } from '../../fx/sound'
import { createSetupActivityFromUI, isCreatingSetupStep, questSignal } from '../onboarding/quest'
import { render } from '../render'
import { addChoices, openAdd } from '../sheets/add'
import { advance } from './actions'

let openBub: { draftId: string; el: HTMLElement } | null = null
const wide = () => matchMedia('(min-width:720px)').matches

/** Draft id whose activity-picker bubble is currently open, or null. */
export const shellAfter = () => (openBub ? openBub.draftId : null)

/** Create and save a real unfinished draft leaf after `afterId` (or at the top of an empty day). */
export function openShell(afterId = '') {
  closeBubble(false, false)
  if (isPlay()) return
  const d = D(),
    mode = autoSideId(S.set.autoSide),
    vis = d.items.filter(i => i.status !== 'dropped')
  // Pin alternating sides before inserting so leaves below don't jump sides.
  if (mode === 'alt') {
    vis.forEach((i, ix) => {
      if (!i.side) i.side = ix % 2 ? 'R' : 'L'
    })
  }
  const anchorEl = afterId ? q('#list > .row[data-id="' + CSS.escape(afterId) + '"]') : null
  const anchorIx = afterId ? vis.findIndex(i => i.id === afterId) : -1
  const side: Side = anchorEl
    ? anchorEl.classList.contains('L')
      ? 'L'
      : 'R'
    : anchorIx >= 0
      ? sideForItem(vis[anchorIx], anchorIx, mode)
      : vis.length % 2
        ? 'R'
        : 'L'

  const draft: Item = {
    id: uid(),
    k: 'draft',
    t: '',
    m: 15,
    w: 'minor',
    ic: '+',
    side,
    status: 'todo',
    draft: true,
  }

  const at = afterId ? d.items.findIndex(i => i.id === afterId) : -1
  if (at >= 0) d.items.splice(at + 1, 0, draft)
  else if (!afterId && !vis.length) d.items.unshift(draft)
  else d.items.push(draft)

  save()
  render()

  const row = q<HTMLElement>('#list > .row[data-id="' + CSS.escape(draft.id) + '"]')
  if (!row) return
  row.scrollIntoView({ block: 'nearest', behavior: S.RM ? 'auto' : 'smooth' })
  openBubble(draft.id)
}

/** Close only the open picker bubble (never deletes the saved draft leaf). */
export function closeShell(anim = true) {
  closeBubble(anim, false)
}

/** Explicitly delete a saved draft leaf (✕ button), with a fast smooth shrink. */
export function removeDraft(draftId: string) {
  if (openBub?.draftId === draftId) closeBubble(false, false)
  const commitRemove = () => {
    const d = D(),
      idx = d.items.findIndex(i => i.id === draftId)
    if (idx < 0) return
    d.items.splice(idx, 1)
    S.rowCache.delete(draftId)
    save()
    render()
  }
  const row = q<HTMLElement>('#list > .row[data-id="' + CSS.escape(draftId) + '"]')
  if (!row || S.RM) return commitRemove()
  if (row.dataset.removing) return
  row.dataset.removing = '1'
  const card = q(':scope > .it', row) || row
  const L = row.classList.contains('L') && wide()
  card.style.transformOrigin = (L ? '100%' : '0%') + ' 50%'
  card.animate(
    [
      { transform: 'scale(1)', opacity: 1 },
      { transform: 'scale(0.82, 0.72)', opacity: 0 },
    ],
    { duration: 150, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' },
  ).onfinish = commitRemove
}

/** After a render, keep any open picker bubble attached and positioned on its draft row. */
export function keepShell() {
  if (!openBub) return
  if (isPlay()) return closeBubble(false, false)
  const row = q<HTMLElement>('#list > .row[data-id="' + CSS.escape(openBub.draftId) + '"]')
  if (!row || !row.classList.contains('draft')) return closeBubble(false, false)
  if (openBub.el.parentElement !== row) row.appendChild(openBub.el)
  row.classList.add('bubOpen')
  const plus = q<HTMLElement>('.pplus', row)
  if (plus) plus.setAttribute('aria-expanded', 'true')
  place(row, openBub.el)
}

/** Toggle the activity-picker bubble for a draft leaf. */
export function toggleBubble(draftId: string) {
  if (openBub?.draftId === draftId) closeBubble(true, true)
  else openBubble(draftId)
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !openBub) return
  e.preventDefault()
  e.stopImmediatePropagation()
  closeBubble(true, true)
}

function onOutside(e: PointerEvent) {
  if (!openBub) return
  const target = e.target as HTMLElement | null
  if (target && openBub.el.contains(target)) return
  // Let the same draft leaf's own + button toggle the bubble without double-firing.
  const samePlus = target?.closest?.('.pplus')
  if (samePlus && samePlus.closest('.row')?.getAttribute('data-id') === openBub.draftId) return
  closeBubble(true, false)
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

/** Replace a saved draft item in-place with the chosen template, keeping its position, side, and resized shape. */
export function replaceDraftWithTemplate(draftId: string, tpl: CardTpl) {
  const d = D(),
    idx = d.items.findIndex(i => i.id === draftId)
  if (idx < 0) return
  const draft = d.items[idx]
  const resized = draft.w !== 'minor' || !!draft.grid
  const sized = ownSize(resized ? Object.assign({}, tpl, { w: draft.w }) : tpl)
  const used = new Set(d.items.filter(i => i.id !== draftId).map(i => i.id))
  const next = mkFrom(sized, used)
  next.id = draft.id
  if (draft.side) next.side = draft.side
  if (resized && draft.grid) next.grid = draft.grid
  if (draft.gb != null) next.gb = draft.gb
  if (draft.gbt) next.gbt = draft.gbt
  if (typeof draft.at === 'number') next.at = draft.at
  delete next.draft
  d.items[idx] = next
  closeBubble(false, false)
  advance()
  save()
  render()
  questSignal('create')
  if (!S.RM) {
    const card = q<HTMLElement>('#list > .row[data-id="' + CSS.escape(next.id) + '"] > .it')
    card?.animate(
      [
        { transform: 'scale(0.95)', opacity: 0.85 },
        { transform: 'scale(1.02)', opacity: 1, offset: 0.65 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 240, easing: 'cubic-bezier(.22, 1, .36, 1)' },
    )
  }
}

export function openBubble(draftId: string) {
  if (isPlay()) return
  if (openBub?.draftId === draftId) return
  if (openBub) closeBubble(false, false)
  const row = q<HTMLElement>('#list > .row[data-id="' + CSS.escape(draftId) + '"]')
  if (!row) return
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
  const setupBlock = isCreatingSetupStep()
    ? '<div class="bcat"><h5>Onboarding · First activity</h5><div class="btl">' +
      '<button type="button" class="bt setupHint" data-setup="1">' +
      '<span class="bi" aria-hidden="true">✦</span>' +
      '<b>' +
      esc(SETUP_TITLE) +
      '</b><small>' +
      SETUP_MINUTES +
      'm · start here</small></button></div></div>'
    : ''
  const cats = CATS.map(c => c[0]).concat('Other')
  const general =
    setupBlock +
    cats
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

  row.appendChild(bub)
  row.classList.add('bubOpen')
  openBub = { draftId, el: bub }
  const plus = q<HTMLElement>('.pplus', row)
  if (plus) plus.setAttribute('aria-expanded', 'true')
  const up = place(row, bub)

  document.addEventListener('keydown', onKey, true)
  document.addEventListener('pointerdown', onOutside, true)

  const tabs = [...bub.querySelectorAll<HTMLElement>('[role="tab"]')]
  const pick = (t: HTMLElement) => {
    tabs.forEach(x => {
      const on = x === t
      x.setAttribute('aria-selected', String(on))
      x.tabIndex = on ? 0 : -1
      $(x.getAttribute('aria-controls')!).hidden = !on
    })
    t.focus()
    place(row, bub)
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
  q('.bx', bub).onclick = () => closeBubble(true, true)
  const setupBtn = bub.querySelector<HTMLButtonElement>('[data-setup="1"]')
  if (setupBtn) {
    setupBtn.onclick = () => {
      closeBubble(false, false)
      createSetupActivityFromUI(draftId)
    }
  }
  bub
    .querySelectorAll<HTMLElement>('.bt:not([data-setup="1"])')
    .forEach(b => (b.onclick = () => replaceDraftWithTemplate(draftId, pool[+b.dataset.i!])))
  q('.bmore', bub).onclick = () => {
    closeBubble(false, false)
    openAdd(draftId)
  }
  if (!S.RM) {
    pop()
    bub.animate(
      [
        { transform: 'scale(0.92) translateY(' + (up ? '6px' : '-6px') + ')', opacity: 0 },
        { transform: 'scale(1.015) translateY(0)', opacity: 1, offset: 0.7 },
        { transform: 'scale(1) translateY(0)', opacity: 1 },
      ],
      { duration: 180, easing: 'cubic-bezier(.22, 1, .36, 1)' },
    )
    popTiles(bub)
  }
  tabs[0].focus({ preventScroll: true })
}

/** Smooth fast cascade for tiles inside the bubble. */
function popTiles(bub: HTMLElement) {
  if (S.RM) return
  bub.querySelectorAll<HTMLElement>('.bubp:not([hidden]) .bt').forEach((b, i) =>
    b.animate(
      [
        { transform: 'translateY(-4px)', opacity: 0 },
        { transform: 'translateY(0)', opacity: 1 },
      ],
      {
        duration: 140,
        delay: Math.min(180, 24 + i * 12),
        easing: 'cubic-bezier(.22, 1, .36, 1)',
        fill: 'backwards',
      },
    ),
  )
}

/**
 * Position the bubble under the draft leaf (or above it if there is more room there), lined up with the leaf
 * and kept inside the viewport; uses untransformed layout offsets so opening during a sprout animation is exact.
 */
function place(row: HTMLElement, bub: HTMLElement): boolean {
  const card = q<HTMLElement>(':scope > .it', row)
  if (!card) return false
  const sr = row.getBoundingClientRect(),
    lr = $('list').getBoundingClientRect(),
    w = Math.min(340, innerWidth - 24),
    L = row.classList.contains('L') && wide(),
    cLeft = sr.left + card.offsetLeft,
    cTop = sr.top + card.offsetTop,
    cRight = cLeft + card.offsetWidth,
    cBottom = cTop + card.offsetHeight
  bub.style.width = w + 'px'
  const minX = Math.max(lr.left, 12) - sr.left,
    maxX = Math.min(lr.right, innerWidth - 12) - sr.left - w
  const x = Math.max(minX, Math.min(maxX, (L ? cRight - w : cLeft) - sr.left))
  const below = innerHeight - cBottom - 16,
    above = cTop - 16,
    up = below < 260 && above > below
  bub.classList.toggle('up', up)
  bub.style.left = Math.round(x) + 'px'
  bub.style.maxHeight = Math.round(Math.max(200, Math.min(440, up ? above : below) - 12)) + 'px'
  if (up) {
    bub.style.top = ''
    bub.style.bottom = Math.round(sr.height - card.offsetTop + 12) + 'px'
  } else {
    bub.style.bottom = ''
    bub.style.top = Math.round(card.offsetTop + card.offsetHeight + 12) + 'px'
  }
  const tx = Math.max(14, Math.min(w - 20, card.offsetLeft + card.offsetWidth / 2 - x))
  bub.style.setProperty('--tx', Math.round(tx) + 'px')
  bub.style.transformOrigin = Math.round(tx) + 'px ' + (up ? '100%' : '0')
  return up
}

export function closeBubble(anim = true, focusPlus = true) {
  if (!openBub) return
  const { draftId, el: bub } = openBub
  openBub = null
  document.removeEventListener('keydown', onKey, true)
  document.removeEventListener('pointerdown', onOutside, true)
  const row = q<HTMLElement>('#list > .row[data-id="' + CSS.escape(draftId) + '"]')
  if (row) {
    row.classList.remove('bubOpen')
    const plus = q<HTMLElement>('.pplus', row)
    if (plus) {
      plus.setAttribute('aria-expanded', 'false')
      if (focusPlus) plus.focus({ preventScroll: true })
    }
  }
  if (!anim || S.RM) return bub.remove()
  bub.animate(
    [
      { transform: 'scale(1)', opacity: 1 },
      { transform: 'scale(0.94)', opacity: 0 },
    ],
    { duration: 120, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' },
  ).onfinish = () => bub.remove()
}
