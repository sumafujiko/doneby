// Spine progress bar, curved/piped SVG trunk alignment, live NOW root marker, pre-wake bar, and rep timer tick.
import type { Item } from '../../core/types'
import {
  D,
  LIVE_DATE,
  cur,
  dur,
  elapsed,
  inRep,
  isPlay,
  isRep,
  isViewingToday,
  project,
  tid,
  viewDate,
} from '../../core/plan'
import { S } from '../../core/state'
import { hm } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { repsDoneOf } from '../../core/reps'
import { ADD_EARLIER, openAdd } from '../sheets/add'
import { t, tx } from '../settings/lang'
import { spineSVG } from '../../core/branch'
import { computeSpineSpan } from '../../core/fitTree'
import { nowDividerIndex } from '../../core/timeline'
import { shouldShowNowMarker } from './dayNav'

let listRO: ResizeObserver | null = null
let observedList: HTMLElement | null = null
let lastListW = -1
let lastListH = -1
let roRaf = 0

/** Observe `#list` width/height changes (e.g. `// list` drawer open/close) so `#spineTrack` stays aligned. */
function ensureListObserver() {
  if (typeof ResizeObserver === 'undefined') return
  const list = document.getElementById('list')
  if (!list || list === observedList) return
  listRO?.disconnect()
  observedList = list
  lastListW = -1
  lastListH = -1
  listRO = new ResizeObserver(entries => {
    const e = entries[0]
    if (!e || S.dragging) return
    const w = Math.round(e.contentRect.width)
    const h = Math.round(e.contentRect.height)
    if (w === lastListW && h === lastListH) return
    lastListW = w
    lastListH = h
    cancelAnimationFrame(roRaf)
    roRaf = requestAnimationFrame(() => progBar())
  })
  listRO.observe(list)
}

/** Only update a DOM property/attribute/text when its value actually changed (zero idle redraws). */
const setTxt = (el: Element | null, v: string) => {
  if (el && el.textContent !== v) el.textContent = v
}
const setVar = (el: HTMLElement, name: string, v: string) => {
  if (el.style.getPropertyValue(name) !== v) el.style.setProperty(name, v)
}

/**
 * Viewport X of the spine centre, computed from the tree itself (a visible diamond or `#list`),
 * never from a hidden cap marker like `.capE > i`.
 */
export function spineCenterX(list: HTMLElement): number {
  const node = list.querySelector<HTMLElement>(':scope > .row:not(.pastFold) > .node')
  if (node) {
    const nr = node.getBoundingClientRect()
    if (nr.width > 0 && nr.height > 0) return nr.left + nr.width / 2
  }
  const lr = list.getBoundingClientRect()
  if (document.documentElement.classList.contains('solo')) return lr.left + 15
  return lr.left + lr.width / 2
}

/** True when an element has a real on-screen box (not display:none or hidden). */
const isVisibleBox = (r: DOMRect) => r.width > 0 || r.height > 0

/** Fill the spine progress bar to the current card, creeping through it as its minutes pass. */
export function progBar() {
  ensureListObserver()
  const pg = $('prog')
  if (!pg || S.dragging) return
  const onToday = isViewingToday()
  if (!onToday) document.getElementById('nowRoot')?.remove()
  const sec = pg.parentElement!,
    list = $('list')
  if (!list) return
  const sr = sec.getBoundingClientRect()
  if (sr.width <= 0) return

  const scaled = document.body.classList.contains('scaled')
  const cxAbs = spineCenterX(list)
  const visRows = [...list.querySelectorAll<HTMLElement>(':scope > .row:not(.pastFold)')].filter(r =>
    isVisibleBox(r.getBoundingClientRect()),
  )
  const nrEl = document.getElementById('nowRoot')
  const nrRect = nrEl ? nrEl.getBoundingClientRect() : null
  const nrVis = !!(nrRect && nrRect.height > 0)

  // Start Y: wake diamond when visible, else earlier-hours edge, else first visible leaf/now marker, else #list top.
  const capS = document.getElementById('capS')
  const capSI =
    capS && !capS.classList.contains('gone') ? capS.querySelector<HTMLElement>(':scope > i') : null
  const capSIRect = capSI ? capSI.getBoundingClientRect() : null
  let startY: number | null = null
  if (capSIRect && capSIRect.width > 0 && capSIRect.height > 0) {
    startY = capSIRect.top + capSIRect.height / 2 - sr.top
  } else {
    const dayBefore = document.querySelector<HTMLElement>('#dayBefore:not([hidden])')
    const dbRect = dayBefore ? dayBefore.getBoundingClientRect() : null
    if (dbRect && dbRect.height > 0) {
      startY = dbRect.top - sr.top
    } else if (visRows.length) {
      const firstNode = visRows[0].querySelector<HTMLElement>(':scope > .node')
      const fnRect = firstNode ? firstNode.getBoundingClientRect() : null
      const firstY =
        fnRect && fnRect.height > 0
          ? fnRect.top + fnRect.height / 2 - sr.top
          : visRows[0].getBoundingClientRect().top - sr.top
      startY = nrVis ? Math.min(firstY, nrRect!.top + nrRect!.height / 2 - sr.top) : firstY
    } else {
      startY = list.getBoundingClientRect().top - sr.top
    }
  }

  // End anchors: collect every visible bottom anchor (bedtime, done/ sign, last leaf diamond, now marker).
  const endAnchors: Array<number | null> = []
  const capB = document.getElementById('capB')
  let bedAnchorY: number | null = null
  if (capB && !capB.classList.contains('gone')) {
    const br = capB.getBoundingClientRect()
    const bi = capB.querySelector<HTMLElement>(':scope > i')
    const bir = bi ? bi.getBoundingClientRect() : null
    if (scaled && bir && bir.height > 0) {
      bedAnchorY = bir.top + bir.height / 2 - sr.top
    } else if (br.height > 0 || (bir && bir.height > 0)) {
      bedAnchorY = (br.height > 0 ? br.top + 4 : bir!.top + bir!.height / 2) - sr.top
    }
    if (bedAnchorY !== null) endAnchors.push(bedAnchorY)
  }

  const capE = document.getElementById('capE')
  let doneAnchorY: number | null = null
  if (capE && !capE.classList.contains('merged') && !capE.classList.contains('emptyEnd')) {
    const er = capE.getBoundingClientRect()
    const ei = capE.querySelector<HTMLElement>(':scope > i')
    const eir = ei ? ei.getBoundingClientRect() : null
    if (scaled && eir && eir.height > 0) {
      doneAnchorY = eir.top + eir.height / 2 - sr.top
    } else if (er.height > 0) {
      doneAnchorY = er.top + er.height / 2 - sr.top
    }
    if (doneAnchorY !== null) endAnchors.push(doneAnchorY)
  }

  if (visRows.length) {
    const lastRow = visRows[visRows.length - 1]
    const lastNode = lastRow.querySelector<HTMLElement>(':scope > .node')
    const lnr = lastNode ? lastNode.getBoundingClientRect() : null
    endAnchors.push(
      lnr && lnr.height > 0
        ? lnr.top + lnr.height / 2 - sr.top
        : lastRow.getBoundingClientRect().bottom - sr.top,
    )
  }
  if (nrVis) endAnchors.push(nrRect!.top + nrRect!.height / 2 - sr.top)

  const span = computeSpineSpan({
    centerX: cxAbs - sr.left,
    startY,
    endAnchors,
  })
  const top = span.top,
    h = span.height,
    d = D(),
    c = cur()

  let y = 0
  if (onToday && h > 0) {
    if (d.startedAt) {
      if (!c) {
        if (nrVis) {
          y = Math.max(0, Math.min(h, nrRect!.top + nrRect!.height / 2 - sr.top - top))
        } else if (doneAnchorY !== null && !capE?.classList.contains('planEnd')) {
          y = Math.max(0, Math.min(h, doneAnchorY - top))
        } else {
          const doneRows = visRows.filter(r => r.classList.contains('done'))
          const lastDone = doneRows[doneRows.length - 1]
          const ldn = lastDone?.querySelector<HTMLElement>(':scope > .node')?.getBoundingClientRect()
          y = ldn && ldn.height > 0 ? Math.max(0, Math.min(h, ldn.top + ldn.height / 2 - sr.top - top)) : h
        }
      } else {
        const r = q('.row[data-id="' + c.id + '"]')
        const run = S.timer && S.timer.id === tid(c) ? elapsed() : c.startAt ? Date.now() - c.startAt : 0
        if (run === 0 && nrVis) {
          y = Math.max(0, Math.min(h, nrRect!.top + nrRect!.height / 2 - sr.top - top))
        } else if (r) {
          const rr = r.getBoundingClientRect()
          const f = isRep(c)
            ? Math.min(1, ((c.repsDone || 0) + Math.min(1, run / (c.m * 60000 || 1))) / (c.reps || 1))
            : Math.min(1, run / ((dur(c) || 1) * 60000))
          y = Math.max(0, Math.min(h, rr.top - sr.top - top + f * rr.height))
        }
      }
    } else if (nrVis) {
      const hasPast = !!document.querySelector('#list .row.past, #list .row.done')
      const nowY = nrRect!.top + nrRect!.height / 2 - sr.top - top
      if (hasPast || nowY > 2) y = Math.max(0, Math.min(h, nowY))
    }
  }

  const ptStr = top + 'px',
    phStr = h + 'px',
    pxStr = span.cx + 'px',
    pfStr = Math.round(y) + 'px',
    isOn = onToday && y > 2
  setVar(pg, '--pt', ptStr)
  setVar(pg, '--ph', phStr)
  setVar(pg, '--px', pxStr)
  setVar(pg, '--pf', pfStr)
  if (pg.classList.contains('on') !== isOn) pg.classList.toggle('on', isOn)

  // One continuous spine from start to bedtime, with energy filling up to now.
  let sp = document.getElementById('spineTrack')
  if (!sp) {
    sp = document.createElement('div')
    sp.id = 'spineTrack'
    sp.className = 'spineTrack'
    sp.setAttribute('aria-hidden', 'true')
    sec.insertBefore(sp, pg)
  }
  if (!sec.classList.contains('hasSpine')) sec.classList.add('hasSpine')
  setVar(sp, '--pt', ptStr)
  setVar(sp, '--ph', phStr)
  setVar(sp, '--px', pxStr)
  setVar(sp, '--pf', pfStr)
  if (sp.classList.contains('on') !== isOn) sp.classList.toggle('on', isOn)
  const spKey = String(Math.round(h / 4))
  if (sp.dataset.key !== spKey) {
    sp.dataset.key = spKey
    sp.innerHTML = spineSVG(h)
  }
  // No separate dim tail needed now that #spineTrack runs continuously to bedtime.
  document.getElementById('spineTail')?.remove()

  // Finishing right before (or after) bedtime in scaled views: push bedtime text under done/ so they never collide.
  const gapToBed = bedAnchorY !== null && doneAnchorY !== null ? bedAnchorY - doneAnchorY : null
  const under = scaled && gapToBed !== null && Math.abs(gapToBed) < 30 ? Math.round(30 - gapToBed) + 'px' : ''
  if (capB && capB.style.getPropertyValue('--under') !== under) capB.style.setProperty('--under', under)

  if (onToday) {
    setTxt(document.getElementById('nrTime'), hm(Date.now()))
    setTxt(document.getElementById('nrLbl'), t('nowRoot'))
  }
  syncPreWake()
}

/** The "+ add earlier" bar under Wake up, in Edit mode on today. */
function syncPreWake() {
  const pw = document.getElementById('preWake')
  if (!pw) return
  const hide = isPlay() || !isViewingToday()
  if (pw.hidden !== hide) pw.hidden = hide
  const infoEl = document.getElementById('preWakeInfo')
  const addBtn = document.getElementById('preWakeAdd') as HTMLButtonElement | null
  if (addBtn) {
    setTxt(addBtn, t('addEarlier'))
    if (!addBtn.onclick) addBtn.onclick = () => openAdd(ADD_EARLIER)
  }
  // no explanation here any more: scrolling above NOW simply shows the earlier hours, then the night before
  setTxt(infoEl, '')
}

/** The current rep's own progress line fills as its timer runs (each rep block has one). */
export function repTick() {
  const c = cur()
  if (!c || !isRep(c)) return
  const p = inRep(c) ? Math.min(100, (elapsed() / (c.m * 60000 || 1)) * 100) : 0,
    pStr = p.toFixed(1) + '%',
    k = repsDoneOf(c),
    tip = tx('round {n} of {m}', { n: k + 1, m: c.reps || 0 }) + ' · ' + Math.round(p) + '%'
  const b = q('.row[data-id="' + CSS.escape(c.id) + '"] .sgrid > .set.now')
  if (b) setVar(b, '--p', pStr)
  // segmented bars (10+ reps on the leaf, and the NOW card): the current segment fills, and its hover says how far
  document
    .querySelectorAll<HTMLElement>(
      '.row[data-id="' + CSS.escape(c.id) + '"] .sgs > i.now, #now .rprog > i.now',
    )
    .forEach(s => {
      setVar(s, '--p', pStr)
      if (s.dataset.tip !== tip) s.dataset.tip = tip
    })
}

/** Put `#nowRoot` at its true time among the rendered rows (the same rule keepNowRoot uses). */
export function placeNowRoot(list: HTMLElement, rows: HTMLElement[]) {
  const nr = document.getElementById('nowRoot')
  if (!nr) return
  const byId = new Map(D().items.map(i => [i.id, i]))
  const vis = rows.map(r => byId.get(r.dataset.id!)).filter((i): i is Item => !!i)
  const idx = nowDividerIndex(vis, project().map, Date.now(), false, cur()?.id)
  const before = idx < vis.length ? rows.find(r => r.dataset.id === vis[idx].id) || null : null
  if (before) {
    if (nr.nextElementSibling !== before) list.insertBefore(nr, before)
  } else if (rows.length) {
    const last = rows[rows.length - 1]
    if (last.nextElementSibling !== nr) last.after(nr)
  }
}

/** Keep a pixel-art current-time root centered cleanly on the spine in both Edit mode and Play mode. */
export function keepNowRoot(
  list: HTMLElement,
  vis: Item[],
  p: ReturnType<typeof project>,
  nodes: HTMLElement[],
  c: Item | null | undefined,
) {
  let nr = document.getElementById('nowRoot')
  const play = isPlay()
  // NOW is on today's spine from the first render, whatever the mode: never lazily added later
  const show = shouldShowNowMarker({
    viewDate: viewDate(),
    liveDate: LIVE_DATE,
    hasVisibleItems: vis.length > 0,
    isPlayMode: play,
    isStarted: !!D().startedAt,
    hasCurrentTask: !!c,
  })
  if (!show) {
    nr?.remove()
    return
  }
  // one rule for both modes: NOW sits at its real time among the leaves (before the first one still ahead)
  const idx = nowDividerIndex(vis, p.map, Date.now(), false, c?.id)
  if (!nr) {
    nr = document.createElement('div')
    nr.id = 'nowRoot'
    nr.className = 'nowRoot'
    nr.setAttribute('aria-label', tx('Current time'))
    nr.innerHTML =
      '<div class="nrBar"><span class="nrPill"><i class="gem" aria-hidden="true"><b></b></i><span id="nrLbl">' +
      esc(t('nowRoot')) +
      '</span><b id="nrTime">' +
      hm(Date.now()) +
      '</b></span></div>'
  }
  nr.classList.toggle('edit', !play)
  const beforeEl = idx < nodes.length ? nodes[idx] : null
  if (beforeEl) {
    if (nr.nextElementSibling !== beforeEl) list.insertBefore(nr, beforeEl)
  } else if (nodes.length) {
    const lastRow = nodes[nodes.length - 1]
    if (lastRow.nextElementSibling !== nr) lastRow.after(nr)
  }
}
