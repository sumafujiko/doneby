// The plan tree: keyed reconciliation on the spine (renderList + rowCache + morph), empty day view, and starting play.
// Row markup lives in row.ts, visual effects in rowfx.ts, spine progress in prog.ts, drag in drag.ts, events in bind.ts.
import { topLevel } from '../../core/inside'
import type { Item } from '../../core/types'
import { detachItemFromGroup, groupPositions, reconcileGroups, ungroupRun } from '../../core/groups'
import {
  finish,
  D,
  cur,
  dur,
  endOf,
  fromTpl,
  hasTasks,
  isOpenTask,
  isPlay,
  isViewingPast,
  pinIssues,
  project,
  doneByAt,
} from '../../core/plan'
import { computeSections } from '../../core/sections'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { hm } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { openPlans } from '../plans/plans'
import { waitsForPlan } from '../io/talk'
import { bindWays, pasteLink, waysHtml } from '../io/ways'
import { firstEmpty, planMyself } from '../now/beginDay'
import { setMode } from './mode'
import { render } from '../render'
import { t, tx } from '../settings/lang'
import { openAdd } from '../sheets/add'
import { bindRows } from './bind'
import { keepShell, openShell } from './create'
import { isPhone, rowEl } from './dom'
import { morph } from './morph'
import { keepNowRoot, progBar, repTick } from './prog'
import { quick } from './motion'
import { byClock, clockScale, placesOf } from './places'
import { GRIP, repSegs, rowHTML } from './row'
import { isStill } from './still'
import { animateFlipTimes, animateRowSwaps, snipSparks, type SwappedRow } from './rowfx'
import { commit, startDrag } from './drag'
import { emptyHTML } from '../../fx/empty'
import { shelfHere } from '../shelf/shelf'
import { keepStateMarks } from '../states/states'

export { GRIP, repSegs, rowHTML, progBar, repTick, bindRows, commit, startDrag }

/** Empty day state inside #list: stay in edit mode with quick paths to start a plan. */
function renderEmpty(list: HTMLElement) {
  fillEmpty(list)
  S.rowCache.clear()
  keepShell()
}
/** Where it stands in the timeline and the list: drawn anew when what it says changes. */
export const emptySlot = () =>
  '<li class="lsNone" data-empty="' + [waitsForPlan(), firstEmpty(), shelfHere()].join() + '"></li>'
/** An empty day in Edit, the same in every view. */
export function fillEmpty(list: HTMLElement) {
  const d = D()
  // a day that is over with nothing on it: a quiet note, nothing to add (past days are view-only)
  if (isViewingPast()) {
    list.innerHTML = '<div class="empty pastEmpty">' + emptyHTML('day', tx('Nothing recorded')) + '</div>'
    return
  }
  // nothing planned yet: the two ways to make a plan, and what is already there to use
  const first = firstEmpty()
  list.innerHTML =
    '<div class="empty emptyDay">' +
    (first ? '<h2 class="emptyQ">' + esc(tx('What is on today?')) + '</h2>' : '') +
    waysHtml() +
    pasteLink() +
    // the shelf below has these too
    (!shelfHere() && Array.isArray(S.set.day) && S.set.day.length
      ? '<button class="fromDay" id="emptyDay">' + tx('or start from your saved day') + '</button>'
      : '') +
    (shelfHere() || first
      ? ''
      : '<button class="loadP" id="emptyPlans">&#9707; ' + esc(t('loadPlanOrGroup')) + '</button>') +
    '</div>'
  // the first time, on a phone: in Play, where there is nothing to save afterwards
  bindWays(list, () => {
    if (!first || !isPhone()) return openShell()
    setMode('play')
    planMyself()
  })
  const load = document.getElementById('emptyPlans')
  if (load) load.onclick = () => openPlans(S.set.plans?.length ? 'plans' : 'groups')
  const ed0 = document.getElementById('emptyDay')
  if (ed0)
    ed0.onclick = () => {
      d.items = fromTpl(S.set.day!, d.date)
      save()
      render()
    }
}

const UNBIND_SPARKS = [
  [-16, -10],
  [16, -10],
  [-14, 10],
  [14, 10],
] as const

let rowFx: (() => void) | null = null
/** Play the rows' small movements, once the tree is laid out to its scale (their places are final then). */
export function playRowFx() {
  const fx = rowFx
  rowFx = null
  fx?.()
}

export function renderList() {
  rowFx = null
  if (S.dragging) return
  const list = $('list'),
    d = D()
  const rec = reconcileGroups(topLevel(d.items))
  if (rec.changed) save(true)
  const p = project(),
    c = cur(),
    play = isPlay(),
    vis = topLevel(d.items).filter(i => i.status !== 'dropped' && (!play || !i.draft)),
    gPos = groupPositions(topLevel(d.items)),
    warn = pinIssues(p)
  // the side of a leaf comes from its place in the plan, whatever order it is drawn in
  const place = new Map(vis.map((it, i) => [it.id, i]))
  if (clockScale()) vis.splice(0, vis.length, ...byClock(vis, placesOf(vis, p)))
  if (!vis.length) return renderEmpty(list)
  const em = q('.empty', list)
  if (em) em.remove()
  const existing = new Map(
      [...list.querySelectorAll<HTMLElement>(':scope>.row')].map(r => [r.dataset.id, r]),
    ),
    hadRows = existing.size > 0 || !!em
  const tops = new Map([...existing].map(([id, r]) => [id, r.getBoundingClientRect().top]))
  const nodes: HTMLElement[] = [],
    swapped: SwappedRow[] = [],
    joinedRows: HTMLElement[] = [],
    unboundRows: HTMLElement[] = []
  vis.forEach(it => {
    const pos = gPos.get(it.id),
      h = rowHTML(it, p, c, place.get(it.id)!, pos, warn[it.id]),
      old = existing.get(it.id)
    existing.delete(it.id)
    if (old && S.rowCache.get(it.id) === h && !S.justDone.has(it.id)) {
      nodes.push(old)
      return
    }
    const oldGpos = old?.dataset.gpos || ''
    const oldGid = old?.dataset.gid || ''
    const tmp = document.createElement('div')
    tmp.innerHTML = h
    const fresh = tmp.firstElementChild as HTMLElement
    const newGpos = fresh.dataset.gpos || ''
    const newGid = fresh.dataset.gid || ''
    S.rowCache.set(it.id, h)
    const was = {
      txt: old
        ? [q('.tm b', old)?.textContent, q('.tm .ln', old)?.textContent, q('.brk b', old)?.textContent]
        : null,
      sets: old ? [...old.querySelectorAll<HTMLElement>('.set')].map(b => b.getBoundingClientRect()) : [],
      card: old && q('.it', old) ? { h: q('.it', old).offsetHeight } : null,
    }
    // an existing row is updated in place (same element), so moving one card never rebuilds the others
    if (old) morph(old, fresh)
    const nr = old || fresh
    if (!S.RM) {
      if ((!old && hadRows && newGpos) || (old && !oldGpos && newGpos)) joinedRows.push(nr)
      else if (old && oldGpos && (!newGpos || (oldGid && newGid && oldGid !== newGid))) unboundRows.push(nr)
    }
    nodes.push(nr)
    swapped.push({ id: it.id, nr, old, ...was })
  })
  existing.forEach((r, id) => {
    r.remove()
    S.rowCache.delete(id!)
  })
  let curEl = list.firstElementChild
  nodes.forEach(n => {
    while (curEl && !curEl.classList.contains('row')) curEl = curEl.nextElementSibling
    if (curEl !== n) list.insertBefore(n, curEl || null)
    else curEl = curEl.nextElementSibling
  })
  keepNowRoot(list, vis, p, nodes, c)
  keepSectionEnds(list, d.items, p, nodes)
  keepDoneMark(list, p, nodes)
  keepStateMarks(list, p, nodes)
  keepShell()
  if (!isStill())
    rowFx = () => {
      animateRowSwaps(nodes, tops, hadRows, swapped)
      joinedRows.forEach(r => {
        r.classList.add('g-join')
        setTimeout(() => r.classList.remove('g-join'), quick(520))
      })
      unboundRows.forEach(r => {
        r.classList.add('g-unbind')
        snipSparks(q('.it', r) || r, UNBIND_SPARKS, 280)
        setTimeout(() => r.classList.remove('g-unbind'), quick(440))
      })
    }
  S.justDone.forEach(id => {
    const r = rowEl(id)
    if (r && !isStill()) {
      r.classList.add('just')
      setTimeout(() => r.classList.remove('just'), 900)
    }
  })
  S.justDone.clear()
  bindRows()
  bindGroupActions(list)
  repTick()
  if (S.scanNext && !isStill()) animateFlipTimes(swapped)
}

/** Wire manual separate (single leaf) and ungroup (whole run) buttons on the spine. */
function bindGroupActions(list: HTMLElement) {
  list.querySelectorAll<HTMLButtonElement>(':scope > .row .gsep').forEach(btn => {
    btn.onclick = e => {
      e.stopPropagation()
      const row = btn.closest<HTMLElement>('.row')
      const id = row?.dataset.id
      if (!id) return
      const res = detachItemFromGroup(D().items, id)
      if (!res.changed) return
      save()
      render()
    }
  })
  list.querySelectorAll<HTMLButtonElement>(':scope > .secEnd .seUngrp').forEach(btn => {
    btn.onclick = e => {
      e.stopPropagation()
      const key = btn.dataset.ungrp
      if (!key) return
      const res = ungroupRun(D().items, key)
      if (!res.changed) return
      save()
      render()
    }
  })
}

/** Optional tasks after the done-by: the day's "done/" stands after the last task that counts, not at the very end. */
function keepDoneMark(list: HTMLElement, p: ReturnType<typeof project>, nodes: HTMLElement[]) {
  const old = q('.doneAt', list),
    f = finish(p),
    // nothing after it: the end of the tree says it itself
    ends = isViewingPast() || p.end - f.tasks < 60_000 || !D().items.some(isOpenTask),
    last = ends
      ? undefined
      : f.over
        ? D()
            .items.filter(i => i.status === 'done' && i.doneAt === f.tasks)
            .at(-1)
        : D()
            .items.filter(isOpenTask)
            .filter(i => p.map[i.id] !== undefined && Math.abs(endOf(i, p) - f.tasks) < 1000)
            .at(-1),
    row = last && nodes.find(n => n.dataset.id === last.id)
  if (!row) return old?.remove()
  const el = old ?? document.createElement('div')
  el.className = 'secEnd doneAt' + (f.over ? ' done' : '')
  const html =
    '<div class="sePill"><b class="doneMk">done<span class="sl">/</span></b><span class="seTm"><b>' +
    doneByAt(p) +
    '</b></span></div>'
  if (el.dataset.html !== html) {
    el.dataset.html = html
    el.innerHTML = html
  }
  const after = row.nextElementSibling?.matches('.secEnd[data-sec-end]') ? row.nextElementSibling : row
  if (after.nextElementSibling !== el) after.after(el)
}

/** Insert/update compact square-pixel section finish milestones directly after each section's lastId row. */
function keepSectionEnds(
  list: HTMLElement,
  items: Item[],
  p: ReturnType<typeof project>,
  nodes: HTMLElement[],
) {
  const secs = computeSections(items, p.map, dur)
  const existing = new Map(
    [...list.querySelectorAll<HTMLElement>(':scope > .secEnd[data-sec-end]')].map(el => [
      el.dataset.secEnd || '',
      el,
    ]),
  )
  if (!secs.length) {
    existing.forEach(el => el.remove())
    return
  }
  const rowById = new Map(nodes.map(r => [r.dataset.id || '', r]))
  for (const sec of secs) {
    const lastRow = rowById.get(sec.lastId)
    if (!lastRow) continue
    let el = existing.get(sec.lastId)
    if (el) existing.delete(sec.lastId)
    else {
      el = document.createElement('div')
      el.className = 'secEnd'
      el.dataset.secEnd = sec.lastId
    }
    const play = isPlay()
    const ungrpKey = sec.groupId || sec.firstId
    el.classList.toggle('done', sec.allDone)
    const time = sec.doneByMs != null ? hm(sec.doneByMs) : ''
    const key = `${sec.name}:${sec.doneCount}/${sec.count}:${sec.allDone ? 1 : 0}:${time}:${play ? 1 : 0}:${ungrpKey}`
    if (el.dataset.key !== key) {
      el.dataset.key = key
      el.setAttribute(
        'aria-label',
        time
          ? sec.name +
              ', ' +
              t('finish') +
              ' ' +
              time +
              ', ' +
              t('doneCount', { n: sec.doneCount, m: sec.count })
          : sec.name + ', ' + t('doneCount', { n: sec.doneCount, m: sec.count }),
      )
      const timeHtml =
        sec.doneByMs != null
          ? '<span class="seSep" aria-hidden="true">&#183;</span><span class="seTm">' +
            esc(t('doneBy')) +
            ' <b>' +
            esc(time) +
            '</b></span>'
          : ''
      const ungrpHtml = !play
        ? '<button type="button" class="seUngrp" data-ungrp="' +
          esc(ungrpKey) +
          '" aria-label="' +
          tx('Ungroup {name}', { name: esc(sec.name) }) +
          '" title="' +
          tx('Ungroup all') +
          '">' +
          tx('ungroup') +
          '</button>'
        : ''
      el.innerHTML =
        '<div class="sePill">' +
        '<span class="seMk" aria-hidden="true">&#9670;</span>' +
        '<span class="seNm">' +
        esc(sec.name) +
        '</span>' +
        timeHtml +
        '<span class="seSep" aria-hidden="true">&#183;</span>' +
        '<span class="seCnt">' +
        sec.doneCount +
        '/' +
        sec.count +
        '</span>' +
        ungrpHtml +
        '</div>'
    }
    if (lastRow.nextElementSibling !== el) lastRow.after(el)
  }
  existing.forEach(el => el.remove())
}

export function start() {
  if (!hasTasks()) return openAdd() // nothing to play yet
  S.screen = 'play'
  const d = D(),
    now = Date.now()
  d.startedAt = now
  d.plannedEnd = finish().end
  save()
  render()
  scrollTo({ top: 0, behavior: 'smooth' })
}
