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
import { spineOffsetAt, spineSVG } from '../../core/branch'
import { treeStyleId } from '../../core/themes'
import { nowDividerIndex } from '../../core/timeline'
import { shouldShowNowMarker } from './dayNav'
import { isWide } from './dom'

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

/** Fill the spine progress bar to the current card, creeping through it as its minutes pass. */
export function progBar() {
  ensureListObserver()
  const pg = $('prog')
  if (!pg || S.dragging) return
  const onToday = isViewingToday()
  if (!onToday) document.getElementById('nowRoot')?.remove()
  const sec = pg.parentElement!,
    sr = sec.getBoundingClientRect(),
    bNode = q('.capE i', sec)
  if (!bNode) return
  const b = bNode.getBoundingClientRect()
  // the spine starts at the wake-up node; when that is hidden (no wake-up tracking, or past the morning), at the
  // top of the day's earlier hours or of the plan, straight above the finish node
  let a = q('.capS i', sec).getBoundingClientRect()
  if (!a.width) {
    const tTop = (
      document.querySelector<HTMLElement>('#dayBefore:not([hidden])') || $('list')
    ).getBoundingClientRect().top
    a = new DOMRect(b.left, tTop, b.width, 0)
  }
  const top = a.top + a.height / 2 - sr.top,
    h = Math.max(0, b.top + b.height / 2 - sr.top - top),
    d = D(),
    c = cur()
  let y = 0
  if (onToday) {
    if (d.startedAt) {
      if (!c) y = h
      else {
        const r = q('.row[data-id="' + c.id + '"]')
        if (r) {
          const rr = r.getBoundingClientRect(),
            run = S.timer && S.timer.id === tid(c) ? elapsed() : c.startAt ? Date.now() - c.startAt : 0
          const f = isRep(c)
            ? Math.min(1, ((c.repsDone || 0) + Math.min(1, run / (c.m * 60000 || 1))) / (c.reps || 1))
            : Math.min(1, run / ((dur(c) || 1) * 60000))
          y = Math.max(0, Math.min(h, rr.top - sr.top - top + f * rr.height))
        }
      }
    } else {
      // Edit mode on Today: flow energy down to the live now root (when past hours exist) or the latest done leaf
      const nr = document.getElementById('nowRoot')
      const hasPast = !!document.querySelector('#list .row.past, #list .row.done')
      if (hasPast && nr) {
        const nb = nr.getBoundingClientRect()
        y = Math.max(0, Math.min(h, nb.top + nb.height / 2 - sr.top - top))
      }
    }
  }
  const st = pg.style
  const style = treeStyleId(S.set.treeStyle)
  const wide = isWide()
  const amp = wide ? 6 : 2
  const trunkW = wide ? 8 : 6
  const cx = a.left + a.width / 2 - sr.left
  const tipOx = spineOffsetAt(y, h, style, amp)
  st.setProperty('--pt', top + 'px')
  st.setProperty('--ph', h + 'px')
  st.setProperty('--px', cx + 'px')
  st.setProperty('--pf', y + 'px')
  st.setProperty('--tip-ox', tipOx + 'px')
  pg.classList.toggle('on', onToday && y > 2)

  // Curved organic trunk / jogged mechanical pipe SVG spine + embedded curved energy fill
  let sp = document.getElementById('spineTrack')
  if (!sp) {
    sp = document.createElement('div')
    sp.id = 'spineTrack'
    sp.className = 'spineTrack'
    sp.setAttribute('aria-hidden', 'true')
    sec.insertBefore(sp, pg)
  }
  sec.classList.add('hasSpine')
  sp.style.setProperty('--pt', top + 'px')
  sp.style.setProperty('--ph', h + 'px')
  sp.style.setProperty('--px', cx + 'px')
  sp.style.setProperty('--pf', y + 'px')
  sp.classList.toggle('on', onToday && y > 2)
  const spKey = style + ':' + Math.round(h / 4) + ':' + amp + ':' + trunkW
  if (sp.dataset.key !== spKey) {
    sp.dataset.key = spKey
    sp.innerHTML = spineSVG(h, style, amp, trunkW)
  }
  // the same trunk goes on, dimmer, from the finish through the free hours down to the roots at bedtime
  const bed = q<HTMLElement>('.capB > i', sec)?.getBoundingClientRect(),
    tailH = bed?.width ? bed.top + bed.height / 2 - (b.top + b.height / 2) : 0
  // finishing right before (or after) bedtime: the bedtime words go under "done/" instead of over it
  const capB = document.getElementById('capB'),
    under = bed?.width && tailH < 30 ? Math.round(30 - Math.max(0, tailH)) + 'px' : ''
  if (capB && capB.style.getPropertyValue('--under') !== under) capB.style.setProperty('--under', under)
  let tail = document.getElementById('spineTail')
  if (tailH < 24) tail?.remove()
  else {
    if (!tail) {
      tail = document.createElement('div')
      tail.id = 'spineTail'
      tail.className = 'spineTrack tail'
      tail.setAttribute('aria-hidden', 'true')
      sec.insertBefore(tail, pg)
    }
    tail.style.setProperty('--pt', top + h + 'px')
    tail.style.setProperty('--ph', tailH + 'px')
    tail.style.setProperty('--px', b.left + b.width / 2 - sr.left + 'px')
    const tailKey = style + ':' + Math.round(tailH / 4) + ':' + amp + ':' + trunkW
    if (tail.dataset.key !== tailKey) {
      tail.dataset.key = tailKey
      tail.innerHTML = spineSVG(tailH, style, amp, trunkW)
    }
  }
  // Align each row's node and branch cleanly onto the curved/piped spine centerline
  const spineTop = sr.top + top
  sec.querySelectorAll<HTMLElement>('#list > .row').forEach(r => {
    const nd = q<HTMLElement>(':scope > .node', r)
    if (!nd) return
    const nr = nd.getBoundingClientRect()
    const ny = nr.top + nr.height / 2 - spineTop
    r.style.setProperty('--sox', spineOffsetAt(ny, h, style, amp) + 'px')
  })

  if (onToday) {
    const nt = document.getElementById('nrTime')
    if (nt) nt.textContent = hm(Date.now())
    const nl = document.getElementById('nrLbl')
    if (nl) nl.textContent = t('nowRoot')
  }
  syncPreWake()
}

/** Pre-wake "earlier today" bar above Wake Up in Edit mode on Today, synced to real time. */
function syncPreWake() {
  const pw = document.getElementById('preWake')
  if (!pw) return
  const play = isPlay()
  pw.hidden = play || !isViewingToday()
  const infoEl = document.getElementById('preWakeInfo')
  const addBtn = document.getElementById('preWakeAdd') as HTMLButtonElement | null
  if (addBtn) {
    addBtn.textContent = t('addEarlier')
    if (!addBtn.onclick) addBtn.onclick = () => openAdd(ADD_EARLIER)
  }
  // no explanation here any more: scrolling above NOW simply shows the earlier hours, then the night before
  if (infoEl) infoEl.textContent = ''
}

/** The current rep's own progress line fills as its timer runs (each rep block has one). */
export function repTick() {
  const c = cur()
  if (!c || !isRep(c)) return
  const p = inRep(c) ? Math.min(100, (elapsed() / (c.m * 60000 || 1)) * 100) : 0,
    k = repsDoneOf(c)
  const b = q('.row[data-id="' + CSS.escape(c.id) + '"] .sgrid > .set.now')
  if (b) b.style.setProperty('--p', p.toFixed(1) + '%')
  // segmented bars (10+ reps on the leaf, and the NOW card): the current segment fills, and its hover says how far
  document
    .querySelectorAll<HTMLElement>(
      '.row[data-id="' + CSS.escape(c.id) + '"] .sgs > i.now, #now .rprog > i.now',
    )
    .forEach(s => {
      s.style.setProperty('--p', p.toFixed(1) + '%')
      s.dataset.tip = tx('set {n} of {m}', { n: k + 1, m: c.reps || 0 }) + ' · ' + Math.round(p) + '%'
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
