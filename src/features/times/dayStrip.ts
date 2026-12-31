// The day drawn from night to night, with a sun and a moon to drag: wake-up and bedtime at a glance. Each also has its
// time to type, 5 minutes less or more, and the usual time to take with one tap.
import { COLS, ROWS, awakeMin, dayArc, dragTo, placeOn, stripFrom, timeAt } from '../../core/dayStrip'
import { ENOUGH, type UsualTime } from '../../core/usual'
import { hmin, parseClock } from '../../core/time'
import { esc } from '../../core/util'
import { clockAttrs } from '../clock'
import { tx } from '../settings/lang'
import { showNote } from '../spine/rowfx'

export type Which = 'wake' | 'bed'
export interface StripTime {
  /** minutes of the day; what is drawn until something is chosen when `known` is false */
  min: number
  known: boolean
  label: string
  usual: UsualTime | null
}
export interface StripOptions {
  wake: StripTime
  bed: StripTime
  /** what is on the day, minutes from its midnight */
  tasks?: { from: number; to: number; color: string }[]
  /** now, minutes of the day */
  now?: number
  /** a time was chosen; also while dragging, `live` */
  onChange?: (which: Which, hhmm: string, live: boolean) => void
}
export interface Strip {
  /** the times somebody chose or that were there before, "HH:MM" */
  get(): { wake?: string; bed?: string }
  focus(which: Which): void
}
const hhmm = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
const mins = (v: string) => +v.slice(0, 2) * 60 + +v.slice(3)
const pct = (place: number) => ((place / 1440) * 100).toFixed(3) + '%'

/** A picture from rows of # on an 11 × 11 grid. */
const art = (rows: string[]) =>
  '<svg viewBox="0 0 11 11" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">' +
  rows
    .flatMap((r, y) =>
      [...r.matchAll(/#+/g)].map(m => `<rect x="${m.index}" y="${y}" width="${m[0].length}" height="1"/>`),
    )
    .join('') +
  '</svg>'
const ICON: Record<Which, string> = {
  wake: art([
    '     #     ',
    ' #       # ',
    '    ###    ',
    '   #####   ',
    '  #######  ',
    '# ####### #',
    '  #######  ',
    '   #####   ',
    '    ###    ',
    ' #       # ',
    '     #     ',
  ]),
  bed: art([
    '    ###    ',
    '  ####     ',
    '  ###      ',
    ' ####      ',
    ' ####      ',
    ' #####     ',
    ' ######   #',
    '  ######## ',
    '  #######  ',
    '    ###    ',
    '           ',
  ]),
}
const BOTH: Which[] = ['wake', 'bed']

function usualBit(which: Which, u: UsualTime | null): string {
  if (!u?.enough)
    return (
      '<p class="dsU">' +
      esc(tx('usual: not enough yet, {n} of {of} days', { n: u?.n ?? 0, of: ENOUGH })) +
      '</p>'
    )
  return (
    '<button type="button" class="dsU" data-u="' +
    which +
    '"><b>' +
    esc(tx('usually {t}', { t: hhmm(u.min) })) +
    '</b><small>' +
    esc(
      tx(
        u.kind === 'weekend'
          ? 'from {n} weekend days'
          : u.kind === 'week'
            ? 'from {n} weekdays'
            : 'from {n} days',
        { n: u.n },
      ),
    ) +
    '</small></button>'
  )
}

export function mountDayStrip(host: HTMLElement, o: StripOptions): Strip {
  const time = { wake: o.wake.min, bed: o.bed.min },
    known = { wake: o.wake.known, bed: o.bed.known }
  let from = stripFrom(time.wake, time.bed)
  host.innerHTML =
    '<div class="dStrip"><div class="dsT">' +
    BOTH.map(
      w =>
        '<label class="' +
        w +
        '"><span>' +
        esc(o[w].label) +
        '</span><input data-w="' +
        w +
        '" ' +
        clockAttrs() +
        ' aria-label="' +
        esc(o[w].label) +
        '"><b aria-hidden="true"></b><small></small></label>',
    ).join('') +
    '</div><div class="dsDay"><svg viewBox="0 0 ' +
    COLS +
    ' ' +
    ROWS +
    '" shape-rendering="crispEdges" aria-hidden="true">' +
    Array.from({ length: COLS * ROWS }, (_, i) => {
      const c = i % COLS,
        r = Math.floor(i / COLS)
      return `<rect x="${c + 0.08}" y="${ROWS - 1 - r + 0.08}" width=".84" height=".84"/>`
    }).join('') +
    '</svg><div class="dsTasks"></div><div class="dsH" aria-hidden="true"></div>' +
    BOTH.map(w => '<i class="dsUs ' + w + '" hidden></i>').join('') +
    '<i class="dsNow" hidden></i>' +
    BOTH.map(
      w =>
        '<div class="dsG ' +
        w +
        '" data-w="' +
        w +
        '" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="1435" aria-label="' +
        esc(o[w].label) +
        '"><span>' +
        ICON[w] +
        '</span></div>',
    ).join('') +
    '</div><p class="dsSum" aria-live="polite"></p><div class="dsB">' +
    BOTH.map(
      w =>
        '<div class="' +
        w +
        '"><div class="dsPm">' +
        [-5, 5]
          .map(
            d =>
              '<button type="button" data-w="' +
              w +
              '" data-d="' +
              d +
              '" aria-label="' +
              esc(o[w].label + ', ' + tx(d < 0 ? '5 less' : '5 more')) +
              '">' +
              (d < 0 ? '−5' : '+5') +
              '</button>',
          )
          .join('') +
        '</div>' +
        usualBit(w, o[w].usual) +
        '</div>',
    ).join('') +
    '</div></div>'
  const $$ = <T extends Element = HTMLElement>(s: string) => [...host.querySelectorAll<T>(s)],
    one = <T extends Element = HTMLElement>(s: string) => host.querySelector<T>(s)!
  const day = one('.dsDay'),
    svg = one<SVGSVGElement>('.dsDay > svg'),
    cells = $$<SVGRectElement>('.dsDay > svg rect'),
    was: string[] = []

  /** What stays where it is until the strip itself moves: hours, tasks, now, the usual times. */
  const ground = () => {
    one('.dsH').innerHTML = Array.from({ length: 24 }, (_, h) => h)
      .filter(h => timeAt(h * 60, from) % 180 === 0)
      .map(h => '<span style="left:' + pct(h * 60) + '">' + timeAt(h * 60, from) / 60 + '</span>')
      .join('')
    one('.dsTasks').innerHTML = (o.tasks || [])
      .map(t => {
        const a = placeOn(t.from, from),
          len = Math.min(t.to - t.from, 1440 - a)
        return '<i style="left:' + pct(a) + ';width:' + pct(len) + ';background:' + esc(t.color) + '"></i>'
      })
      .join('')
    const now = one('.dsNow')
    now.hidden = o.now === undefined
    if (o.now !== undefined) now.style.left = pct(placeOn(o.now, from))
    for (const w of BOTH) {
      const u = o[w].usual,
        el = one('.dsUs.' + w)
      el.hidden = !u?.enough
      if (u?.enough) el.style.left = pct(placeOn(u.min, from))
    }
  }
  const paint = () => {
    const arc = dayArc(time.wake, time.bed, from)
    cells.forEach((el, i) => {
      const c = i % COLS,
        r = Math.floor(i / COLS),
        h = arc[c],
        cls = h ? (r < h - 1 ? 'in' : r === h - 1 ? 'top' : '') : r < 3 && (c + r) % 2 === 0 ? 'zz' : ''
      if (was[i] !== cls) el.setAttribute('class', (was[i] = cls))
    })
    for (const w of BOTH) {
      const v = hhmm(time[w]),
        inp = one<HTMLInputElement>('input[data-w="' + w + '"]'),
        g = one('.dsG.' + w),
        lab = one('.dsT .' + w),
        u = o[w].usual
      // what a typed text that is no time goes back to (clock.ts)
      inp.defaultValue = v
      if (document.activeElement !== inp || inp.value === '') inp.value = v
      lab.querySelector('b')!.textContent = v
      g.style.left = pct(placeOn(time[w], from))
      g.setAttribute('aria-valuenow', String(time[w]))
      g.setAttribute('aria-valuetext', v)
      g.classList.toggle('guess', !known[w])
      lab.classList.toggle('guess', !known[w])
      lab.querySelector('small')!.textContent = known[w]
        ? ''
        : tx(u?.enough && u.min === time[w] ? 'your usual, not set' : 'not set yet')
      host
        .querySelector('[data-u="' + w + '"]')
        ?.setAttribute('aria-pressed', String(known[w] && u?.min === time[w]))
    }
    const up = awakeMin(time.wake, time.bed)
    one('.dsSum').textContent = tx('{t} awake · {s} asleep', { t: hmin(up), s: hmin(1440 - up) })
  }
  const set = (w: Which, min: number, live = false) => {
    if (time[w] === min && known[w] && live) return
    time[w] = min
    known[w] = true
    // a typed or tapped time may lie past the edge of the strip: then the strip moves, never under a finger
    if (!live && placeOn(time.wake, from) >= placeOn(time.bed, from)) {
      from = stripFrom(time.wake, time.bed)
      ground()
    }
    paint()
    o.onChange?.(w, hhmm(min), live)
  }

  // ---- dragging: anywhere on the strip takes the nearer one, and it follows the finger from where it was ----
  let held: { w: Which; x: number; place: number; id: number } | null = null
  const px = () => svg.getBoundingClientRect()
  day.onpointerdown = e => {
    if (e.button) return
    const r = px(),
      at = ((e.clientX - r.left) / r.width) * 1440,
      grip = (e.target as Element).closest<HTMLElement>('.dsG'),
      near = (w: Which) => Math.abs(placeOn(time[w], from) - at),
      w = (grip?.dataset.w as Which) || (near('wake') <= near('bed') ? 'wake' : 'bed')
    held = { w, x: e.clientX, place: grip ? placeOn(time[w], from) : at, id: e.pointerId }
    day.setPointerCapture(e.pointerId)
    one('.dsG.' + w).classList.add('held')
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
    if (!grip) set(w, dragTo(w, at, { ...time, from }), true)
  }
  day.onpointermove = e => {
    if (!held || e.pointerId !== held.id) return
    const to = held.place + ((e.clientX - held.x) / px().width) * 1440
    set(held.w, dragTo(held.w, to, { ...time, from }), true)
  }
  const drop = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.id) return
    const { w } = held
    held = null
    one('.dsG.' + w).classList.remove('held')
    if (known[w]) o.onChange?.(w, hhmm(time[w]), false)
  }
  day.onpointerup = day.onpointercancel = drop
  for (const g of $$('.dsG'))
    g.onkeydown = e => {
      const d = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -60, PageUp: 60 }[e.key]
      if (!d) return
      e.preventDefault()
      const w = g.dataset.w as Which
      set(w, timeAt(time[w] + d, 0))
    }
  for (const b of $$('.dsPm button'))
    b.onclick = () => set(b.dataset.w as Which, timeAt(time[b.dataset.w as Which] + +b.dataset.d!, 0))
  for (const b of $$('button.dsU'))
    b.onclick = () => set(b.dataset.u as Which, o[b.dataset.u as Which].usual!.min)
  for (const inp of $$<HTMLInputElement>('input')) {
    const w = inp.dataset.w as Which,
      take = () => {
        const v = parseClock(inp.value)
        if (v) set(w, mins(v))
        else {
          if (inp.value.trim()) showNote(tx('Use a 24h time like 07:30'))
          inp.value = hhmm(time[w])
        }
      }
    inp.onchange = take
  }
  ground()
  paint()
  return {
    get: () => ({
      ...(known.wake ? { wake: hhmm(time.wake) } : {}),
      ...(known.bed ? { bed: hhmm(time.bed) } : {}),
    }),
    focus(w) {
      const inp = one<HTMLInputElement>('input[data-w="' + w + '"]')
      inp.focus({ preventScroll: true })
      inp.select()
    },
  }
}
