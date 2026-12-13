// The plan tree: rows on the spine (keyed reconciliation, never rebuild with innerHTML), drag to reorder, the day progress bar.
import type { Item } from '../../core/types'
import {
  D,
  cur,
  dur,
  elapsed,
  gap,
  inRep,
  info,
  isRep,
  lastDone,
  project,
  rest,
  tOf,
  tid,
  title,
  todo,
} from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { hm } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { flipTo } from '../../fx/text'
import { applyRep, finishRead, markDone, nope, setRep, stopTimer, undo } from './actions'
import {
  addRep,
  canRemoveRep,
  removeRep,
  repRows,
  repStartOffset,
  repsDoneOf,
  setReps,
  totalMinutes,
  type RepResult,
} from '../../core/reps'
import { render } from '../render'
import { box, closeSheet, openDur, openGap, openSheet } from '../sheets/sheet'
import { openAdd } from '../sheets/add'
import { valueText } from '../../core/modules'
import { morph } from './morph'

export const TICK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
export const GRIP =
  '<svg viewBox="0 0 14 14" fill="currentColor" shape-rendering="crispEdges"><rect x="3" y="2" width="2" height="2"/><rect x="9" y="2" width="2" height="2"/><rect x="3" y="6" width="2" height="2"/><rect x="9" y="6" width="2" height="2"/><rect x="3" y="10" width="2" height="2"/><rect x="9" y="10" width="2" height="2"/></svg>'
export function rowHTML(it: Item, p: ReturnType<typeof project>, c: Item | null | undefined, ix: number) {
  const done = it.status === 'done',
    isC = c && c.id === it.id,
    isR = isRep(it),
    minor = it.w === 'minor',
    side = it.side || (ix % 2 ? 'R' : 'L'),
    ld = lastDone(),
    locked = done && ld && ld.id !== it.id,
    dev = !!S.set.dev
  const time = done ? (it.early ? 'earlier' : hm(it.doneAt)) : isC ? 'now' : hm(p.map[it.id])
  const len = isR ? (it.reps || 0) + '×' + it.m + 'm' : it.m + 'm'
  let subs = ''
  if (isR) {
    const rd = repsDoneOf(it),
      t0 = p.map[it.id],
      n = it.reps || 0,
      rs = rest(it),
      run = inRep(it)
    // + and −: a done card is locked (they shake it: untick first); − never takes the last rep still to do
    const remState =
      done || (!canRemoveRep(it) && rd > 0) ? ' aria-disabled="true"' : canRemoveRep(it) ? '' : ' disabled'
    const ctl = (rows: number) =>
      '<span class="setc"' +
      (rows ? ' style="grid-row:1 / span ' + rows + '"' : '') +
      '><button class="sadd" aria-label="' +
      (done ? 'Add a rep (untick the card first)' : 'Add a rep') +
      '"' +
      (done ? ' aria-disabled="true"' : '') +
      '>+</button><button class="srem" aria-label="' +
      (done
        ? 'Remove a rep (untick the card first)'
        : rd > 0
          ? 'Remove a rep (ticked reps stay)'
          : 'Remove a rep') +
      '"' +
      remState +
      '>−</button></span>'
    const tag = dev ? 'button' : 'span'
    // 10+ reps: just a progress bar (no cube split); with developer ticks on, tapping it ticks the next rep
    if (n > 9) {
      subs =
        '<div class="subs sets sq"><div class="sqw"><' +
        tag +
        ' class="set rbar' +
        (isC ? ' now' : '') +
        '" style="--f:' +
        (n ? (rd / n) * 100 : 0) +
        '%" data-k="' +
        rd +
        '"' +
        (dev
          ? ' aria-label="' +
            (done ? 'All ' + n + ' reps done' : 'Tick rep ' + (rd + 1) + ' of ' + n) +
            '"' +
            (done ? ' disabled' : '')
          : ' role="img" aria-label="' + rd + ' of ' + n + ' reps done"') +
        '><b>' +
        rd +
        '/' +
        n +
        '</b><span>reps</span></' +
        tag +
        '></div>' +
        ctl(0) +
        '</div>'
    } else {
      // up to three a row; the last row's blocks share the full width (a 6-column grid: span 6, 3 or 2).
      // Each gap between reps is a rest: a dotted join inside a row, a dotted strip between rows.
      const rows = repRows(n)
      let k = 0,
        cells = ''
      rows.forEach((cnt, ri) => {
        if (ri) cells += '<i class="rgap" aria-hidden="true"></i>'
        for (let j = 0; j < cnt; j++, k++) {
          const st = k < rd ? 'ok' : isC && k === rd ? 'now' : ''
          const tt =
            k < rd ? '✓' : isC && k === rd ? 'now' : t0 ? hm(t0 + repStartOffset(it, k, rs, run) * 60000) : ''
          cells +=
            '<' +
            tag +
            ' class="set ' +
            st +
            (j === cnt - 1 ? ' re' : '') +
            '" style="grid-column:span ' +
            6 / cnt +
            '" data-k="' +
            k +
            '"' +
            (dev
              ? ' aria-label="' +
                (k < rd ? 'Undo' : 'Tick') +
                ' rep ' +
                (k + 1) +
                '"' +
                (done || k < rd - 1 ? ' disabled' : '')
              : '') +
            '><b>' +
            (k + 1) +
            '</b><span>' +
            tt +
            '</span></' +
            tag +
            '>'
        }
      })
      subs =
        '<div class="subs sets"><div class="sgrid' +
        (rows.length > 1 ? ' multi' : '') +
        (rs ? '' : ' r0') +
        '" title="' +
        n +
        ' × ' +
        it.m +
        ' min' +
        (n > 1 ? (rs ? ', ' + rs + ' min rest between' : ', no rest between') : '') +
        ' · ' +
        totalMinutes(it, rs) +
        ' min">' +
        cells +
        // + and − join the end of the rep block, spanning all its rows (and the rest strips between them)
        ctl(rows.length * 2 - 1) +
        '</div></div>'
    }
  }
  const ic = it.ic ? '<span class="ic" aria-hidden="true">' + esc(it.ic) + '</span>' : ''
  return (
    '<div class="row ' +
    side +
    (it.w === 'major' ? ' big' : '') +
    (done ? ' done' : '') +
    (isC ? ' cur' : '') +
    (minor ? ' minor' : '') +
    (locked ? ' locked' : '') +
    '" data-id="' +
    esc(it.id) +
    '">' +
    (done
      ? '<div class="brk sp"></div>'
      : '<button class="brk' +
        (it.gb != null ? ' ed' : '') +
        '" aria-label="Change the break before this"><b>' +
        (it.gb ?? gap()) +
        ' min</b></button>') +
    '<span class="node"></span><div class="it"><span class="lnk"></span><span class="crn"></span><span class="fade"></span><span class="rail"></span>' +
    (done
      ? ''
      : '<button class="lplus" aria-label="More for ' +
        esc(title(it)) +
        '" aria-haspopup="menu">+</button>') +
    '<button class="h" aria-label="Reorder ' +
    esc(title(it)) +
    (done ? ' (drag down to untick)' : ' (drag, or use arrow keys)') +
    '">' +
    GRIP +
    '</button>' +
    '<div class="nm"><span class="tt">' +
    ic +
    esc(info(it).t) +
    '</span>' +
    (valueText(it) ? '<small class="tv">' + esc(valueText(it)) + '</small>' : '') +
    (done || minor
      ? ''
      : '<i class="dd" style="width:' +
        Math.min(36, Math.round(totalMinutes(it, rest(it)) / 5)) * 7 +
        'px"></i>') +
    '' +
    '</div>' +
    (done
      ? '<div class="tm"><b>' + time + '</b>' + len + '</div>'
      : '<button class="tm" aria-label="Edit ' +
        esc(title(it)) +
        '"><b>' +
        time +
        '</b><span class="ln">' +
        len +
        '</span></button>') +
    // ticking is a play action (the NOW card); the plan only shows a tick to undo, unless developer ticks are on
    (done || dev
      ? '<button class="tick" aria-label="' +
        (done ? (locked ? 'Finished (only the latest can be undone)' : 'Undo ') : 'Mark done (developer): ') +
        esc(title(it)) +
        '"' +
        (locked ? ' aria-disabled="true"' : '') +
        '>' +
        TICK +
        '</button>'
      : '') +
    '</div>' +
    subs +
    '</div>'
  )
}
export function flip(fn: () => void) {
  const rows = [...document.querySelectorAll<HTMLElement>('.row')],
    before = new Map(rows.map(r => [r.dataset.id, r.getBoundingClientRect().top]))
  fn()
  if (S.RM) return
  document.querySelectorAll<HTMLElement>('.row').forEach(r => {
    const b = before.get(r.dataset.id),
      a = r.getBoundingClientRect().top
    if (b === undefined) {
      r.animate(
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 420, easing: 'cubic-bezier(.32,1.25,.6,1)' },
      )
      return
    }
    const dy = b - a
    if (Math.abs(dy) > 1)
      r.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], {
        duration: 520,
        easing: 'cubic-bezier(.32,1.25,.6,1)',
      })
  })
}
export let lastLH = ''
// fill to the current card, creeping through it as its minutes pass
export function progBar() {
  const pg = $('prog')
  if (!pg || S.dragging) return
  const sec = pg.parentElement!,
    sr = sec.getBoundingClientRect(),
    a = q('.capS i', sec).getBoundingClientRect(),
    b = q('.capE i', sec).getBoundingClientRect()
  const top = a.top + a.height / 2 - sr.top,
    h = Math.max(0, b.top + b.height / 2 - sr.top - top),
    d = D(),
    c = cur()
  let y = 0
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
  }
  const st = pg.style
  st.setProperty('--pt', top + 'px')
  st.setProperty('--ph', h + 'px')
  st.setProperty('--px', a.left + a.width / 2 - sr.left + 'px')
  st.setProperty('--pf', y + 'px')
  pg.classList.toggle('on', !!d.startedAt && !!c)
}
export function renderList() {
  if (S.dragging) return
  const list = $('list'),
    d = D(),
    p = project(),
    c = cur(),
    vis = d.items.filter(i => i.status !== 'dropped')
  if (!vis.length) {
    list.innerHTML = '<p class="empty">Nothing on the plan.</p>'
    S.rowCache.clear()
    return
  }
  const em = q('.empty', list)
  if (em) em.remove()
  const existing = new Map([...list.querySelectorAll<HTMLElement>(':scope>.row')].map(r => [r.dataset.id, r]))
  const tops = new Map([...existing].map(([id, r]) => [id, r.getBoundingClientRect().top]))
  const nodes: HTMLElement[] = [],
    swapped: {
      id: string
      nr: HTMLElement
      old: HTMLElement | undefined
      txt: (string | null | undefined)[] | null
      sets: DOMRect[]
      card: { h: number } | null
    }[] = []
  vis.forEach((it, i) => {
    const h = rowHTML(it, p, c, i),
      old = existing.get(it.id)
    existing.delete(it.id)
    if (old && S.rowCache.get(it.id) === h && !S.justDone.has(it.id)) {
      nodes.push(old)
      return
    }
    const t = document.createElement('div')
    t.innerHTML = h
    const fresh = t.firstElementChild as HTMLElement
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
    nodes.push(nr)
    swapped.push({ id: it.id, nr, old, ...was })
  })
  existing.forEach((r, id) => {
    r.remove()
    S.rowCache.delete(id!)
  })
  nodes.forEach((n, i) => {
    const at = list.children[i]
    if (at !== n) list.insertBefore(n, at || null)
  })
  if (!S.RM) {
    nodes.forEach(n => {
      const b = tops.get(n.dataset.id)
      if (b === undefined) {
        n.animate(
          [
            { opacity: 0, transform: 'translateX(' + (n.classList.contains('L') ? '-' : '') + '16px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' },
        )
        return
      }
      const dy = b - n.getBoundingClientRect().top
      if (Math.abs(dy) > 1)
        n.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], {
          duration: 480,
          easing: 'cubic-bezier(.32,1.2,.6,1)',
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
          { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' },
        )
      }
      const now = [...nr.querySelectorAll<HTMLElement>('.set')]
      now.forEach((b, k) => {
        const o = sets[k],
          q = b.getBoundingClientRect()
        if (o) {
          if (
            Math.abs(o.left - q.left) > 1 ||
            Math.abs(o.width - q.width) > 1 ||
            Math.abs(o.top - q.top) > 1
          ) {
            b.style.transformOrigin = '0 0'
            b.animate(
              [
                {
                  transform:
                    'translate(' +
                    (o.left - q.left) +
                    'px,' +
                    (o.top - q.top) +
                    'px) scaleX(' +
                    o.width / q.width +
                    ')',
                },
                { transform: 'none' },
              ],
              { duration: 420, easing: 'cubic-bezier(.32,1.2,.6,1)' },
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
                    (src.left + src.width - q.left) +
                    'px,' +
                    (src.top - q.top) +
                    'px) scaleX(0.02)'
                  : 'scaleX(0.02)',
                opacity: 0.3,
              },
              { transform: 'none', opacity: 1 },
            ],
            { duration: 460, easing: 'cubic-bezier(.32,1.2,.6,1)' },
          )
        }
      })
    })
  }
  S.justDone.forEach(id => {
    const r = list.querySelector<HTMLElement>('.row[data-id="' + CSS.escape(id) + '"]')
    if (r && !S.RM) {
      r.classList.add('just')
      setTimeout(() => r.classList.remove('just'), 900)
    }
  })
  S.justDone.clear()
  bindRows()
  repTick()
  if (S.scanNext && !S.RM)
    swapped.forEach(({ nr, txt }) => {
      if (!txt) return
      {
        const e = q('.tm b', nr)
        if (
          e &&
          txt[0] &&
          e.textContent !== txt[0] &&
          /^\d\d:\d\d$/.test(txt[0]) &&
          /^\d\d:\d\d$/.test(e.textContent)
        ) {
          const t = e.textContent
          e.textContent = txt[0]
          flipTo(e, t, true)
        }
      }
    })
}
/** The current rep's own progress line fills as its timer runs (each rep block has one). */
export function repTick() {
  const c = cur()
  if (!c || !isRep(c)) return
  const b = q('.row[data-id="' + CSS.escape(c.id) + '"] .sgrid > .set.now')
  if (b)
    b.style.setProperty(
      '--p',
      (inRep(c) ? Math.min(100, (elapsed() / (c.m * 60000 || 1)) * 100) : 0).toFixed(1) + '%',
    )
}
export function bindRows() {
  document.querySelectorAll<HTMLElement>('.row').forEach(r => {
    const it = D().items.find(i => i.id === r.dataset.id)
    if (!it) return
    const tk = q('.tick', r)
    if (tk)
      tk.onclick = () => {
        if (it.status !== 'done') return markDone(it)
        const ld = lastDone()
        if (ld && ld.id !== it.id) {
          nope(r)
          return
        }
        undo(it)
      }
    const tm = q('button.tm', r)
    if (tm) tm.onclick = () => openDur(it)
    const lp = q('button.lplus', r)
    if (lp) lp.onclick = () => leafPlus(it, lp)
    // rep blocks are buttons only with developer ticks on (ticking is a play action)
    r.querySelectorAll<HTMLElement>('button.set:not(.rbar)').forEach(
      b => (b.onclick = () => setRep(it, +b.dataset.k!)),
    )
    const bar = q('button.set.rbar', r)
    if (bar)
      bar.onclick = () => {
        if (it.status !== 'done') setRep(it, +bar.dataset.k!)
      }
    // + and −: ticked reps can't change; trying shakes the card (untick it first)
    const edit = (res: RepResult) => (res === 'locked' ? nope(r) : applyRep(it, res))
    const sa = q('.sadd', r)
    if (sa) sa.onclick = () => edit(addRep(it))
    const sr = q('.srem', r)
    if (sr) sr.onclick = () => edit(removeRep(it))
    const gb = q('button.brk', r)
    if (gb) gb.onclick = () => openGap(it)
    r.querySelectorAll<HTMLElement>('.rt').forEach(b => (b.onclick = () => setRep(it, +b.dataset.k!)))
    const tg = q('.rtog', r)
    if (tg)
      tg.onclick = () => {
        if (S.openReps.has(it.id)) S.openReps.delete(it.id)
        else S.openReps.add(it.id)
        renderList()
      }
    r.querySelectorAll<HTMLElement>('.rx').forEach(
      b =>
        (b.onclick = () => {
          const sub = b.closest<HTMLElement>('.rep')!
          const go = () => applyRep(it, removeRep(it))
          if (S.RM) go()
          else
            sub.animate(
              [
                { opacity: 1, transform: 'none' },
                { opacity: 0, transform: 'translateX(30px) scale(.95)' },
              ],
              { duration: 220, easing: 'ease-in' },
            ).onfinish = go
        }),
    )
    const h = q('.h', r)
    if (!h) return
    h.onkeydown = e => {
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && matchMedia('(min-width:720px)').matches) {
        e.preventDefault()
        const ns = e.key === 'ArrowLeft' ? 'L' : 'R'
        if ((it.side || (r.classList.contains('L') ? 'L' : 'R')) === ns) return
        it.side = ns
        save()
        render()
        q('.row[data-id="' + CSS.escape(it.id) + '"] .h')?.focus()
        return
      }
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
      e.preventDefault()
      const ids = todo().map(i => i.id),
        ix = ids.indexOf(it.id),
        j = ix + (e.key === 'ArrowUp' ? -1 : 1)
      if (j < 0 || j >= ids.length) return
      ;[ids[ix], ids[j]] = [ids[j], ids[ix]]
      commit(ids)
      const nh = q('.row[data-id="' + CSS.escape(it.id) + '"] .h')
      nh && nh.focus()
    }
    h.onpointerdown = e => startDrag(e, r)
    const card = q('.it', r)
    card.oncontextmenu = e => {
      if (e.pointerType !== 'mouse') e.preventDefault()
    }
    card.onpointerdown = e => {
      if ((e.target as HTMLElement).closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return
      const y0 = e.clientY,
        x0 = e.clientX
      let tmr = 0,
        last = e
      const off = () => {
        clearTimeout(tmr)
        document.removeEventListener('pointermove', mm)
        document.removeEventListener('pointerup', off)
        document.removeEventListener('pointercancel', off)
        card.classList.remove('press')
      }
      const mm = (ev: PointerEvent) => {
        last = ev
        const d = Math.hypot(ev.clientY - y0, ev.clientX - x0)
        if (e.pointerType === 'mouse') {
          if (d > 4) {
            off()
            startDrag(ev, r)
          }
        } else if (d > 8) off()
      }
      document.addEventListener('pointermove', mm)
      document.addEventListener('pointerup', off)
      document.addEventListener('pointercancel', off)
      if (e.pointerType !== 'mouse') {
        card.classList.add('press')
        tmr = setTimeout(() => {
          off()
          try {
            navigator.vibrate && navigator.vibrate(15)
          } catch (_) {}
          startDrag({ clientY: last.clientY, clientX: last.clientX, preventDefault() {} }, r)
        }, 320)
      }
    }
  })
}
export function startDrag(e: Pick<PointerEvent, 'clientX' | 'clientY' | 'preventDefault'>, r: HTMLElement) {
  e.preventDefault()
  const list = $('list'),
    rb = r.getBoundingClientRect(),
    grab = e.clientY - rb.top,
    wasDone = r.classList.contains('done'),
    wide = matchMedia('(min-width:720px)').matches
  S.dragging = true
  list.classList.add('dragging')
  document.body.classList.add('dragging-now')
  try {
    getSelection()?.removeAllRanges()
  } catch (_) {}
  const block = (ev: Event) => ev.preventDefault()
  document.addEventListener('touchmove', block, { passive: false })
  const ghost = document.createElement('div')
  ghost.className = 'slot'
  ghost.style.height = r.offsetHeight + 'px'
  const itH = q('.it', r).offsetHeight
  ghost.style.setProperty('--cy', r.offsetHeight - itH / 2 + 'px')
  ghost.style.setProperty('--ih', itH + 'px')
  // which side it will land on: the half of the area the pointer is in (a small dead zone at the spine keeps it steady)
  const side0: 'L' | 'R' = r.classList.contains('L') ? 'L' : 'R'
  let aim = side0,
    x0 = e.clientX
  if (wide) list.classList.add(aim === 'L' ? 'aimL' : 'aimR')
  // the card may only travel between the wake-up node and the awake/by node, and the page only scrolls that far
  const capS = $('capS'),
    capB = $('capB'),
    stick = q('.planSec > .sh'),
    cardOff = q('.it', r).offsetTop
  const clampTop = (top: number) => {
    const lt = list.getBoundingClientRect().top,
      lo = capS.getBoundingClientRect().bottom - lt - cardOff,
      hi = capB.getBoundingClientRect().bottom - lt - cardOff - itH
    return Math.max(lo, Math.min(hi, top))
  }
  const autoScroll = (cy: number) => {
    const head = stick ? stick.getBoundingClientRect().bottom : 0
    if (cy < 90 && capS.getBoundingClientRect().top < head + 8) scrollBy(0, -10)
    else if (cy > innerHeight - 130 && capB.getBoundingClientRect().bottom > innerHeight - 70) scrollBy(0, 10)
  }
  const home = r.nextElementSibling
  list.insertBefore(ghost, r)
  const teth = document.createElement('div')
  teth.className = 'tether'
  list.appendChild(teth)
  const cz = document.createElement('div')
  cz.className = 'cancelz'
  cz.innerHTML = '<span>✕ drop here to cancel · esc</span>'
  document.body.appendChild(cz)
  let cancelled = false
  const tether = () => {
    const lr = list.getBoundingClientRect(),
      cr = q('.it', r).getBoundingClientRect()
    const gx = wide ? lr.width / 2 : 15,
      gy = ghost.offsetTop + (ghost.offsetHeight - itH / 2)
    const cx = (cr.left + cr.width / 2 - lr.left < gx ? cr.right : cr.left) - lr.left,
      cy = cr.top + cr.height / 2 - lr.top
    const L = Math.hypot(cx - gx, cy - gy),
      a = Math.atan2(cy - gy, cx - gx)
    teth.style.cssText = 'left:' + gx + 'px;top:' + gy + 'px;width:' + L + 'px;transform:rotate(' + a + 'rad)'
  }
  const escK = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      // Esc only cancels the drag; it must not also close the list panel
      ev.preventDefault()
      ev.stopImmediatePropagation()
      cancelled = true
      up()
    }
  }
  document.addEventListener('keydown', escK, true)
  const kids = q(':scope>.subs', r)
  if (kids) {
    if (S.RM) kids.style.display = 'none'
    else {
      const h = kids.offsetHeight
      kids.style.overflow = 'hidden'
      kids.animate(
        [
          { height: h + 'px', opacity: 1 },
          { height: '0px', opacity: 0, marginTop: '0px' },
        ],
        { duration: 200, easing: 'cubic-bezier(.4,0,.2,1)' },
      ).onfinish = () => {
        kids.style.display = 'none'
      }
    }
  }
  const unkid = () => {
    if (!kids) return
    kids.getAnimations().forEach(a => a.cancel())
    kids.removeAttribute('style')
    if (!S.RM) {
      const h = kids.offsetHeight
      kids.animate(
        [
          { height: '0px', opacity: 0, overflow: 'hidden' },
          { height: h + 'px', opacity: 1, overflow: 'hidden' },
        ],
        { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' },
      )
    }
  }
  const top0 = r.offsetTop
  r.classList.add('drag')
  Object.assign(r.style, { position: 'absolute', left: 0, right: 0, top: top0 + 'px' })
  let lastY = e.clientY,
    moved = false,
    dx = 0
  let tl = requestAnimationFrame(function loop() {
    try {
      tether()
    } catch (_) {}
    tl = requestAnimationFrame(loop)
  })
  const mv = (ev: PointerEvent) => {
    cz.classList.toggle('hot', ev.clientY > innerHeight - 70)
    const vel = ev.clientY - lastY
    lastY = ev.clientY
    if (wide) {
      const lr = list.getBoundingClientRect(),
        mid = lr.left + lr.width / 2
      if (ev.clientX < mid - 24) aim = 'L'
      else if (ev.clientX > mid + 24) aim = 'R'
      list.classList.toggle('aimL', aim === 'L')
      list.classList.toggle('aimR', aim === 'R')
      // the card flips the moment it crosses the spine: it takes the new side's layout now, and the pointer
      // offset is corrected by how far its column moved, so it stays under the pointer
      if (!r.classList.contains(aim)) {
        const card = q('.it', r),
          o1 = card.offsetLeft
        r.classList.remove('L', 'R')
        r.classList.add(aim)
        x0 += card.offsetLeft - o1
      }
    }
    dx = wide ? ev.clientX - x0 : 0
    r.style.transform =
      'translateX(' + dx + 'px) rotate(' + Math.max(-0.8, Math.min(0.8, vel * 0.12)) + 'deg)'
    const top = clampTop(ev.clientY - list.getBoundingClientRect().top - grab),
      y = top + grab
    r.style.top = top + 'px'
    if (wide) {
      const cr = q('.it', r).getBoundingClientRect(),
        lr = list.getBoundingClientRect()
      // the spine gives off a field: the card's dots are densest where the spine is, relative to the card, and reach further the closer it is.
      // u = the spine's x inside the card (0 = left edge, 1 = right edge), so the dense spot slides across the card as it crosses: no flip.
      const sx = lr.left + lr.width / 2,
        dist = Math.max(0, sx - cr.right, cr.left - sx),
        k = Math.max(0, Math.min(1, 1 - dist / 320)),
        fd = q('.it>.fade', r)
      if (fd) {
        const u = Math.max(-0.1, Math.min(1.1, (sx - cr.left) / cr.width)),
          m =
            'radial-gradient(ellipse ' +
            Math.round(40 + 70 * k) +
            '% 160% at ' +
            (u * 100).toFixed(1) +
            '% 50%,#000 ' +
            Math.round(22 * k) +
            '%,transparent 100%)'
        fd.style.maskImage = fd.style.webkitMaskImage = m
        fd.style.opacity = (0.45 + 0.55 * k).toFixed(2)
      }
    }
    const rows = [...list.querySelectorAll<HTMLElement>('.row')].filter(x => x !== r),
      open = rows.filter(x => !x.classList.contains('done'))
    let before = null
    if (wasDone) {
      const dn = rows.filter(x => x.classList.contains('done'))
      const lastD = dn[dn.length - 1]
      if (lastD && y < lastD.offsetTop + lastD.offsetHeight + 10) {
        autoScroll(ev.clientY)
        return
      }
    }
    for (const x of open) {
      if (y < x.offsetTop + x.offsetHeight / 2) {
        before = x
        break
      }
    }
    if (wasDone && !before && !open.length) {
    } else if (before !== ghost.nextElementSibling && before !== ghost) {
      const pos = new Map(rows.map(x => [x, x.getBoundingClientRect().top]))
      if (before) list.insertBefore(ghost, before)
      else list.appendChild(ghost)
      moved = true
      try {
        navigator.vibrate && navigator.vibrate(8)
      } catch (_) {}
      if (!S.RM)
        rows.forEach(x => {
          const d = pos.get(x)! - x.getBoundingClientRect().top
          if (Math.abs(d) > 1)
            x.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'none' }], {
              duration: 420,
              easing: 'cubic-bezier(.34,1.4,.64,1)',
            })
        })
    }
    autoScroll(ev.clientY)
  }
  const up = (ev?: PointerEvent) => {
    if (ev && ev.clientY > innerHeight - 70) cancelled = true
    document.removeEventListener('pointermove', mv)
    document.removeEventListener('pointerup', up)
    document.removeEventListener('pointercancel', up)
    document.removeEventListener('touchmove', block)
    document.removeEventListener('keydown', escK, true)
    cancelAnimationFrame(tl)
    teth.remove()
    {
      const fd = q('.it>.fade', r)
      if (fd) fd.removeAttribute('style')
    }
    cz.classList.add('out')
    setTimeout(() => cz.remove(), 250)
    if (cancelled) {
      unkid()
      list.classList.remove('aimL', 'aimR', 'dragging')
      document.body.classList.remove('dragging-now')
      ghost.remove()
      r.removeAttribute('style')
      r.classList.remove('drag', 'L', 'R')
      r.classList.add(side0)
      list.insertBefore(r, home && home.parentNode === list ? home : null)
      S.dragging = false
      S.rowCache.clear()
      render()
      return
    }
    const it = D().items.find(i => i.id === r.dataset.id),
      card = q('.it', r),
      from = card.getBoundingClientRect()
    // the row already shows the new side (it flipped live); save it
    const sideChanged = wide && !!it && aim !== side0
    if (sideChanged) it!.side = aim
    list.classList.remove('aimL', 'aimR')
    document.body.classList.remove('dragging-now')
    list.insertBefore(r, ghost)
    ghost.remove()
    r.removeAttribute('style')
    unkid()
    r.classList.remove('drag')
    list.classList.remove('dragging')
    const changed = moved || sideChanged,
      ids = [...list.querySelectorAll<HTMLElement>('.row')].map(x => x.dataset.id!)
    const fin = () => {
      S.dragging = false
      if (!changed) return render()
      if (wasDone && moved && it) {
        box.innerHTML =
          '<h4>Untick ' +
          esc(title(it)) +
          '?</h4><p>it moves back into your plan</p><div class="opts"><button class="p" id="uY">Untick</button><button id="uN">Keep it done</button></div>'
        openSheet()
        $('uY').onclick = () => {
          it.status = 'todo'
          delete it.doneAt
          delete it.early
          it.startAt = null
          if (isRep(it)) {
            it.repsDone = 0
            it.repLog = []
          }
          if (tOf(it)) stopTimer()
          commit(ids)
          closeSheet()
        }
        $('uN').onclick = () => {
          S.rowCache.clear()
          S.pendingRender = true
          closeSheet()
        }
        return
      }
      commit(ids)
    }
    if (S.RM) return fin()
    const to = card.getBoundingClientRect()
    card.animate(
      [
        { transform: 'translate(' + (from.left - to.left) + 'px,' + (from.top - to.top) + 'px) scale(1.04)' },
        { transform: 'translate(0,0) scale(.985)', offset: 0.75 },
        { transform: 'none' },
      ],
      { duration: 520, easing: 'cubic-bezier(.34,1.3,.64,1)' },
    )
    r.classList.add('connect')
    setTimeout(() => r.classList.remove('connect'), 700)
    try {
      navigator.vibrate && navigator.vibrate([6, 40, 12])
    } catch (_) {}
    setTimeout(fin, 560)
  }
  document.addEventListener('pointermove', mv)
  document.addEventListener('pointerup', up)
  document.addEventListener('pointercancel', up)
}
export function commit(ids: string[]) {
  ids = [...new Set(ids)]
  const d = D(),
    inList = [...new Set(ids.map(id => d.items.find(i => i.id === id)).filter((i): i is Item => !!i))]
  d.items = inList.concat(d.items.filter(i => !inList.includes(i)))
  const c = cur()
  if (c && !c.startAt) c.startAt = Date.now()
  if (S.timer && c && S.timer.id !== tid(c)) stopTimer()
  save()
  render()
}
export function start() {
  const d = D(),
    now = Date.now()
  d.startedAt = now
  d.plannedEnd = project().end
  const c = cur()
  if (c) c.startAt = now
  save()
  render()
  scrollTo({ top: 0, behavior: 'smooth' })
}

// ---- the + on a leaf's corner ----
// What it does is a setting (Settings → leaf +), because the right default isn't known yet:
// a small menu (default), or one of its actions straight away.
type PlusAct = 'minutes' | 'rep' | 'after'
const plusLabel = (it: Item, a: PlusAct) =>
  a === 'minutes'
    ? '+5 min'
    : a === 'rep'
      ? isRep(it)
        ? '+1 rep (' + ((it.reps || 0) + 1) + '×' + it.m + 'm)'
        : 'Do it twice (2×' + it.m + 'm)'
      : 'Add a leaf after this'
function plusDo(it: Item, a: PlusAct) {
  if (a === 'after') return openAdd(it.id)
  if (a === 'minutes') {
    it.m += 5
    save()
    render()
    return
  }
  applyRep(it, isRep(it) ? addRep(it) : setReps(it, 2))
}
let plusMenu: HTMLElement | null = null
function closePlus() {
  if (!plusMenu) return
  const id = plusMenu.dataset.for
  if (id) q('.row[data-id="' + CSS.escape(id) + '"] .lplus')?.setAttribute('aria-expanded', 'false')
  plusMenu.remove()
  plusMenu = null
  document.removeEventListener('pointerdown', outside, true)
  document.removeEventListener('keydown', plusKey, true)
}
const outside = (e: Event) => {
  const t = e.target as Element
  // a tap on a + is handled by its own click (it toggles), so don't close here
  if (plusMenu && !plusMenu.contains(t) && !t.closest?.('.lplus')) closePlus()
}
const plusKey = (e: KeyboardEvent) => {
  if (!plusMenu) return
  const items = [...plusMenu.querySelectorAll<HTMLElement>('button')],
    i = items.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopImmediatePropagation()
    const back = plusMenu.dataset.for
    closePlus()
    if (back) q('.row[data-id="' + CSS.escape(back) + '"] .lplus')?.focus()
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus()
  }
}
export function leafPlus(it: Item, btn: HTMLElement) {
  const mode = S.set.leafPlus || 'menu'
  if (mode !== 'menu') return plusDo(it, mode)
  if (plusMenu && plusMenu.dataset.for === it.id) return closePlus()
  closePlus()
  const m = document.createElement('div')
  m.className = 'plusm'
  m.setAttribute('role', 'menu')
  m.dataset.for = it.id
  m.innerHTML = (['minutes', 'rep', 'after'] as PlusAct[])
    .map(a => '<button role="menuitem" data-a="' + a + '">' + esc(plusLabel(it, a)) + '</button>')
    .join('')
  document.body.appendChild(m)
  const b = btn.getBoundingClientRect(),
    w = m.offsetWidth
  m.style.left = Math.max(8, Math.min(innerWidth - w - 8, b.right - w)) + 'px'
  m.style.top = b.bottom + 6 + scrollY + 'px'
  m.querySelectorAll<HTMLElement>('button').forEach(
    x =>
      (x.onclick = () => {
        closePlus()
        plusDo(it, x.dataset.a as PlusAct)
      }),
  )
  plusMenu = m
  btn.setAttribute('aria-expanded', 'true')
  document.addEventListener('pointerdown', outside, true)
  document.addEventListener('keydown', plusKey, true)
  q('button', m).focus()
}
