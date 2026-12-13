// The spine to scale (edit mode, and play mode when switched on): each leaf's row is as tall as the time from its
// start to the next one's, at a fixed scale, with an hour ruler along the spine. Above the first task and below
// the finish, the rest of the day (from midnight to midnight) is drawn smaller; tap an empty spot there to add a
// task at that time. Play mode keeps the compact overview unless Settings.playScale is on.
// Leaves keep their grid size, so a short task's row can't be shorter than its leaf: there the scale stretches.
import { D, dur, isPlay, project } from '../../core/plan'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { atToday, hm } from '../../core/time'
import { $ } from '../../core/util'
import { ADD_EARLIER, openAdd, setAddAt } from '../sheets/add'

/** px per minute on the plan (96px an hour), and in the quieter hours before and after it */
export const PPM = 1.6,
  EDGE_PPM = 0.4

export const scaled = () => !isPlay() || !!S.set.playScale

interface Seg {
  t0: number
  t1: number
  y0: number
  y1: number
}

const HOUR = 36e5

function ticks(segs: Seg[], from: number, to: number) {
  let h = ''
  for (let t = Math.ceil(from / HOUR) * HOUR; t <= to; t += HOUR) {
    const s = segs.find(g => t >= g.t0 && t <= g.t1)
    if (!s) continue
    const y = s.y0 + ((t - s.t0) / Math.max(1, s.t1 - s.t0)) * (s.y1 - s.y0)
    h += '<i style="top:' + Math.round(y) + 'px"><b>' + hm(t) + '</b></i>'
  }
  return h
}

/** An empty stretch of the day (before the plan or after it), drawn smaller, that adds a task where tapped. */
function edge(id: string, t0: number, t1: number, before: boolean) {
  let el = document.getElementById(id)
  if (!el) {
    el = document.createElement('div')
    el.id = id
    el.className = 'dayEdge'
    el.setAttribute('role', 'button')
    el.tabIndex = 0
    const list = $('list')
    if (before) list.before(el)
    else list.after(el)
  }
  const h = Math.max(0, Math.round(((t1 - t0) / 6e4) * EDGE_PPM))
  el.style.height = h + 'px'
  el.hidden = h < 8
  el.setAttribute('aria-label', before ? 'Add a task earlier in the day' : 'Add a task later in the day')
  el.innerHTML =
    '<span class="hrs">' +
    ticks([{ t0, t1, y0: 0, y1: h }], t0, t1) +
    '</span><span class="tapAdd" aria-hidden="true">+ add</span>'
  const at = (y: number) => {
    // snap to the quarter hour
    const t = t0 + (y / Math.max(1, h)) * (t1 - t0)
    return Math.round(t / 9e5) * 9e5
  }
  el.onpointermove = e => {
    const r = el!.getBoundingClientRect(),
      y = e.clientY - r.top
    const tag = el!.querySelector<HTMLElement>('.tapAdd')!
    tag.style.top = Math.round(y) + 'px'
    tag.textContent = '+ add at ' + hm(at(y))
  }
  el.onclick = e => {
    const r = el!.getBoundingClientRect()
    if (before) {
      setAddAt(at(e.clientY - r.top))
      openAdd(ADD_EARLIER)
    } else openAdd()
  }
  el.onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (before) openAdd(ADD_EARLIER)
      else openAdd()
    }
  }
}

/** Lay the rows out to scale (or back to the overview), after every render. */
export function applyScale() {
  const list = document.getElementById('list')
  if (!list || S.dragging) return
  const on = scaled() && !S.preview
  document.body.classList.toggle('scaled', on)
  const rows = [...list.querySelectorAll<HTMLElement>(':scope > .row[data-id]')]
  let hrs = document.getElementById('hours')
  if (!on) {
    rows.forEach(r => (r.style.minHeight = ''))
    hrs?.remove()
    document.querySelectorAll('.dayEdge').forEach(e => e.remove())
    return
  }
  const d = D(),
    p = project(),
    byId = new Map(d.items.map(i => [i.id, i])),
    timed = rows.filter(r => p.map[r.dataset.id!] !== undefined)
  // each row runs from its task's start to the next task's start (the last one to the finish)
  timed.forEach((r, i) => {
    const it = byId.get(r.dataset.id!)!,
      t0 = p.map[it.id],
      t1 = i + 1 < timed.length ? p.map[timed[i + 1].dataset.id!] : t0 + dur(it) * 6e4
    r.style.minHeight = Math.round(((t1 - t0) / 6e4) * PPM) + 'px'
  })
  if (!hrs) {
    hrs = document.createElement('div')
    hrs.id = 'hours'
    hrs.setAttribute('aria-hidden', 'true')
  }
  if (hrs.parentElement !== list) list.appendChild(hrs)
  const segs: Seg[] = timed.map((r, i) => {
    const it = byId.get(r.dataset.id!)!,
      t0 = p.map[it.id]
    return {
      t0,
      t1: i + 1 < timed.length ? p.map[timed[i + 1].dataset.id!] : t0 + dur(it) * 6e4,
      y0: r.offsetTop,
      y1: r.offsetTop + r.offsetHeight,
    }
  })
  const first = segs[0]?.t0 ?? Date.now(),
    last = segs.length ? segs[segs.length - 1].t1 : first
  hrs.innerHTML = ticks(segs, first, last)
  const day0 = atToday('00:00')
  edge('dayBefore', Math.min(day0, first - HOUR), first, true)
  edge('dayAfter', last, Math.max(day0 + 24 * HOUR, last + HOUR), false)
  // where the spine is, so the ruler sits on it
  const node = document.querySelector<HTMLElement>('.capE i')
  if (node) {
    const lr = list.getBoundingClientRect(),
      nr = node.getBoundingClientRect()
    const x = Math.round(nr.left + nr.width / 2 - lr.left) + 'px'
    hrs.style.setProperty('--sx', x)
    document.querySelectorAll<HTMLElement>('.dayEdge').forEach(e => e.style.setProperty('--sx', x))
  }
  const pw = document.getElementById('preWake')
  if (pw) pw.hidden = true
}

/** Play mode: switch between the compact overview and the spine to scale. */
export function bindScaleBtn() {
  const b = document.getElementById('scaleBtn')
  if (!b) return
  const paint = () => {
    b.setAttribute('aria-pressed', String(!!S.set.playScale))
    b.textContent = S.set.playScale ? '≡ overview' : '▤ to scale'
  }
  paint()
  // the spine moves between phone and wide layouts: measure the ruler again
  let raf = 0
  addEventListener('resize', () => {
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(applyScale)
  })
  b.onclick = () => {
    S.set.playScale = !S.set.playScale
    saveSet()
    paint()
    applyScale()
  }
}
