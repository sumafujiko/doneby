// A new leaf, made in the tree (edit mode). Pressing + under a leaf creates and saves a real unfinished
// draft leaf (Item with draft: true) right in the day's items and opens a speech bubble of activity choices
// anchored to it. Closing the bubble without a choice (outside, Esc, ✕) takes the leaf away again, so no nameless leaf
// is left taking up time. A leaf that was resized, or is being dragged, stays until it is filled in or removed.
import { syncMarks } from '../../fx/marks'
import { topLevel } from '../../core/inside'
import type { CardTpl, Item, Side } from '../../core/types'
import { deriveRecent, filterActivities, groupActivities, templateId } from '../../core/library'
import { D, isPlay, mkAll, viewDate } from '../../core/plan'
import { sizeAllowsReps } from '../../core/reps'
import { S, noTree } from '../../core/state'
import { isUsual, withUsual } from '../../core/usual'
import { listDays, save } from '../../core/store'
import { atDate } from '../../core/time'
import { autoSideId, sideForItem } from '../../core/timeline'
import { $, esc, q, uid } from '../../core/util'
import { pop } from '../../fx/sound'
import { render } from '../render'
import { addChoices, openAdd, rememberRecentActivity, typedTask } from '../sheets/add'
import { asElement, isPhone, isWide, rowEl } from './dom'
import { tx } from '../settings/lang'

let openBub: { draftId: string; el: HTMLElement } | null = null

/** Create and save a real unfinished draft leaf after `afterId` (or at the top of an empty day). */
export function openShell(afterId = '') {
  const left = openBub?.draftId
  closeBubble(false, false)
  if (isPlay()) return
  // phones, and where there is no tree: pick what it is in the sheet first, instead of shaping an empty leaf
  if (isPhone() || noTree()) return openAdd(afterId || undefined)
  // an empty leaf still waiting for a choice gives way to the new one, so asking twice never leaves two
  if (left && left !== afterId) {
    const all = D().items,
      ix = all.findIndex(i => i.id === left && untouched(i))
    if (ix >= 0) {
      all.splice(ix, 1)
      S.rowCache.delete(left)
    }
  }
  const d = D(),
    mode = autoSideId(S.set.autoSide),
    vis = topLevel(d.items).filter(i => i.status !== 'dropped')
  // Pin alternating sides before inserting so leaves below don't jump sides.
  if (mode === 'alt') {
    vis.forEach((i, ix) => {
      if (!i.side) i.side = ix % 2 ? 'R' : 'L'
    })
  }
  const anchorEl = afterId ? rowEl(afterId) : null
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

  const row = rowEl(draft.id)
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
  const row = rowEl(draftId)
  if (!row || S.RM) return commitRemove()
  if (row.dataset.removing) return
  row.dataset.removing = '1'
  const card = q(':scope > .it', row) || row
  const L = row.classList.contains('L') && isWide()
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
  const row = rowEl(openBub.draftId)
  if (!row || !row.classList.contains('draft')) return closeBubble(false, false)
  if (openBub.el.parentElement !== row) row.appendChild(openBub.el)
  row.classList.add('bubOpen')
  const plus = q<HTMLElement>('.pplus', row)
  if (plus) plus.setAttribute('aria-expanded', 'true')
  place(row, openBub.el)
}

/** A new leaf that was neither filled in nor shaped by hand. */
const untouched = (i: Item) =>
  !!i.draft && i.w === 'minor' && !i.grid && typeof i.at !== 'number' && i.gb == null

/** Close the bubble without a choice: the unfinished leaf goes too, unless it was shaped by hand. */
function dismissBubble() {
  if (!openBub) return
  const id = openBub.draftId,
    it = D().items.find(i => i.id === id)
  closeBubble(true, false)
  if (it && untouched(it)) removeDraft(id)
}

/** Toggle the activity-picker bubble for a draft leaf. */
export function toggleBubble(draftId: string) {
  if (openBub?.draftId === draftId) dismissBubble()
  else openBubble(draftId)
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !openBub) return
  e.preventDefault()
  e.stopImmediatePropagation()
  dismissBubble()
}

function onOutside(e: PointerEvent) {
  if (!openBub) return
  const target = asElement(e.target)
  if (target && openBub.el.contains(target)) return
  // Let the same draft leaf's own + button toggle the bubble without double-firing.
  const same = target?.closest('.row')?.getAttribute('data-id') === openBub.draftId
  if (same && target?.closest('.pplus')) return
  // its own grip, corners and ✕ are ways to use the leaf, not to leave it
  if (same) return closeBubble(true, false)
  // after this press has done its own work (the tree moves up when the leaf goes)
  const id = openBub.draftId
  addEventListener(
    'pointerup',
    () =>
      setTimeout(() => {
        if (openBub?.draftId === id) dismissBubble()
      }, 30),
    { once: true },
  )
}

// ---- the bubble ----

/** A template at its own size: small has no reps. */
const ownSize = (t: CardTpl): CardTpl => {
  const o: CardTpl = Object.assign({}, t, { w: t.w || 'mid' })
  if (!sizeAllowsReps(o.w)) {
    delete o.reps
    delete o.rest
  }
  return o
}

const lenOf = (t: CardTpl) => {
  const v = withUsual(ownSize(t))
  return (v.reps ? v.reps + '×' : '') + (isUsual(v) ? '~' : '') + v.m + 'm'
}

/** Replace a saved draft item in-place with the chosen template, keeping its position, side, and resized shape. */
export function replaceDraftWithTemplate(draftId: string, tpl: CardTpl, at?: string) {
  const d = D(),
    idx = d.items.findIndex(i => i.id === draftId)
  if (idx < 0) return
  const draft = d.items[idx]
  const resized = draft.w !== 'minor' || !!draft.grid
  const sized = ownSize(resized ? Object.assign({}, tpl, { w: draft.w }) : tpl)
  const used = new Set(d.items.filter(i => i.id !== draftId).map(i => i.id))
  const [next, ...kids] = mkAll(withUsual(sized), used)
  next.id = draft.id
  if (draft.side) next.side = draft.side
  if (resized && draft.grid) next.grid = draft.grid
  if (draft.gb != null) next.gb = draft.gb
  if (draft.gbt) next.gbt = draft.gbt
  if (at) next.at = atDate(at, viewDate())
  else if (typeof draft.at === 'number') next.at = draft.at
  delete next.draft
  for (const k of kids) k.parent = next.id
  d.items.splice(idx, 1, next, ...kids)
  closeBubble(false, false)
  rememberRecentActivity(tpl)
  save()
  render()
  if (!S.RM) {
    const r = rowEl(next.id)
    const card = r ? q<HTMLElement>(':scope > .it', r) : null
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

/** What there is to pick: your own words first while typing, then what matches; else favourites, recent, yours, the rest. */
function bubbleTiles(pool: CardTpl[], query: string): string {
  const { gen, mods, lib } = addChoices(),
    yours = mods.concat(lib),
    all = gen.concat(yours)
  const tile = (t: CardTpl) => {
    pool.push(t)
    return (
      '<button type="button" class="bt" data-i="' +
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
  const group = (name: string, ts: CardTpl[], prefix = '') =>
    ts.length
      ? '<div class="bcat"><h5>' +
        prefix +
        esc(tx(name)) +
        '</h5><div class="btl">' +
        ts.map(tile).join('') +
        '</div></div>'
      : ''
  if (query) {
    const hits = filterActivities(
      all,
      templateId,
      t => t.t,
      query,
      undefined,
      t => t.d,
    )
    return (
      '<button type="submit" class="p bown">' +
      esc(tx('Add “{name}”', { name: query })) +
      '</button>' +
      group('or one of these', hits)
    )
  }
  const byId = (ids: string[]) =>
    ids.map(id => all.find(t => templateId(t) === id)).filter((x): x is CardTpl => !!x)
  return (
    group('Favourites', byId(S.set.favs || []), '★ ') +
    group('Recent', byId(deriveRecent(S.set.recent, listDays(), 4))) +
    group('your activities', yours) +
    groupActivities(gen, templateId)
      .map(g => group(g.group, g.items))
      .join('')
  )
}

const bubbleHTML = (pool: CardTpl[]) =>
  '<form id="bubF"><div class="bubt"><label for="bubQ">' +
  esc(tx('What do you want to do?')) +
  '</label><button type="button" class="bx" aria-label="' +
  tx('Close the choices') +
  '">✕</button></div><div class="bubSearch"><input type="text" id="bubQ" placeholder="' +
  esc(tx('e.g. Water the plants')) +
  '" autocomplete="off"></div><div class="bubp" id="bubGList">' +
  bubbleTiles(pool, '') +
  '</div></form><button type="button" class="bmore">' +
  tx('more…') +
  '<small>' +
  tx('length, size, saved plans') +
  '</small></button>'

export function openBubble(draftId: string) {
  if (isPlay()) return
  if (openBub?.draftId === draftId) return
  if (openBub) closeBubble(false, false)
  const row = rowEl(draftId)
  if (!row) return
  const pool: CardTpl[] = []
  const bub = document.createElement('div')
  bub.className = 'bub'
  bub.setAttribute('role', 'dialog')
  bub.setAttribute('aria-label', tx('Choose the new task'))
  bub.innerHTML = bubbleHTML(pool)

  row.appendChild(bub)
  syncMarks()
  row.classList.add('bubOpen')
  openBub = { draftId, el: bub }
  const plus = q<HTMLElement>('.pplus', row)
  if (plus) plus.setAttribute('aria-expanded', 'true')
  const up = place(row, bub)

  document.addEventListener('keydown', onKey, true)
  document.addEventListener('pointerdown', onOutside, true)

  const bindPick = (scope: HTMLElement) => {
    scope
      .querySelectorAll<HTMLElement>('.bt')
      .forEach(b => (b.onclick = () => replaceDraftWithTemplate(draftId, pool[+b.dataset.i!])))
  }
  const inp = q<HTMLInputElement>('#bubQ', bub)
  inp.oninput = () => {
    const list = q('#bubGList', bub)
    list.innerHTML = bubbleTiles(pool, inp.value.trim())
    bindPick(list)
  }
  q<HTMLFormElement>('#bubF', bub).onsubmit = e => {
    e.preventDefault()
    const r = typedTask(inp.value)
    if (r) replaceDraftWithTemplate(draftId, r.tpl, r.at)
  }

  q('.bx', bub).onclick = dismissBubble
  bindPick(bub)
  // the full picker adds its own leaf: this one makes room for it, in the same place
  q('.bmore', bub).onclick = () => {
    closeBubble(false, false)
    const d = D(),
      ix = d.items.findIndex(i => i.id === draftId),
      before = d.items
        .slice(0, Math.max(0, ix))
        .reverse()
        .find(i => i.status !== 'dropped')
    if (ix >= 0) d.items.splice(ix, 1)
    S.rowCache.delete(draftId)
    save()
    render()
    openAdd(before?.id)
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
  inp.focus({ preventScroll: true })
}

/** Smooth fast cascade for tiles inside the bubble. */
function popTiles(bub: HTMLElement) {
  if (S.RM) return
  bub.querySelectorAll<HTMLElement>('.bt').forEach((b, i) =>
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
    L = row.classList.contains('L') && isWide(),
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
  const row = rowEl(draftId)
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
