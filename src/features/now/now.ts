// The NOW card: current activity, timer ring, Done / Skip.
import type { Item } from '../../core/types'
import { KIT } from '../../core/content'
import { D, cur, elapsed, inRep, info, isPlay, isRep, tid, todo } from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { pad } from '../../core/time'
import { $, esc } from '../../core/util'
import { ding } from '../../fx/sound'
import { markDone, repDone, toggleTimer } from '../spine/actions'
import { repsDoneOf } from '../../core/reps'
import { render } from '../render'
import { openSkip } from '../sheets/sheet'
import { repSegs, start } from '../spine/tree'
import { moduleIdOf, sizeName, userModule, valueText } from '../../core/modules'
import { pips } from '../modules/modules'

export const C = 2 * Math.PI * 96
/**
 * The scan band moves in whole 4px steps: its travel (the card's height rounded up to 4px, plus the band) and the
 * number of steps follow the card's size. Set on #now, so every NOW card drawn into it inherits them.
 */
let scanRO: ResizeObserver | null = null
function fitScan(el: HTMLElement) {
  if (scanRO || typeof ResizeObserver === 'undefined') return
  scanRO = new ResizeObserver(() => {
    const c = el.querySelector<HTMLElement>('.nowc')
    if (!c) return
    const b = parseFloat(getComputedStyle(c).getPropertyValue('--scan-b')) || 104,
      d = Math.ceil(c.offsetHeight / 4) * 4 + b
    el.style.setProperty('--scan-d', d + 'px')
    el.style.setProperty('--scan-n', String(d / 4))
  })
  scanRO.observe(el)
}
const i0 = (c: Item) => info(c).t + '|' + valueText(c)
export function renderNow() {
  const d = D(),
    el = $('now'),
    c = cur(),
    key = d.startedAt
      ? c
        ? c.id +
          '|' +
          (c.repsDone || 0) +
          '|' +
          c.m +
          '|' +
          (c.shrunk ? 1 : 0) +
          '|' +
          i0(c) +
          '|' +
          (S.timer && S.timer.id === tid(c) ? (S.timer.run ? 'r' : 'p') : '-') +
          (full() ? '|open' : '|mini')
        : 'end'
      : 'pre' + todo().length
  if (el.dataset.key === key && key !== 'pre0') return
  el.dataset.key = key
  fitScan(el)
  if (!d.startedAt) {
    el.innerHTML = todo().length
      ? '<p class="hint pre">tap <b>wake up</b> in your plan to start the day</p>'
      : ''
    if ($('go')) $('go').onclick = start
    return
  }
  if (!c) {
    el.innerHTML = '<div class="card end"><h2>Done for today</h2></div>'
    return
  }
  const i = info(c),
    own = S.timer && S.timer.id === tid(c),
    running = own && S.timer!.run,
    isR = isRep(c)
  const rem = c.m * 60000 - (own ? elapsed() : 0)
  const doneLbl = isR && repsDoneOf(c) + 1 < (c.reps || 0) ? 'Rep done' : 'Done'
  // while planning the NOW card is one compact line; the full card (dial, details, skip) opens on request.
  // Play mode will show the full card by default.
  if (!full()) {
    el.innerHTML =
      '<div class="card nowc mini' +
      (running ? ' running' : '') +
      '"><span class="crn"></span><span class="kind">&gt; NOW' +
      (isR ? ' · ' + ((c.repsDone || 0) + 1) + '/' + c.reps : '') +
      '</span><b class="mt">' +
      (c.ic ? '<span class="ic">' + esc(c.ic) + '</span> ' : '') +
      esc(i.t) +
      '</b><span class="clock" id="clock">' +
      fmt(rem) +
      '</span><button class="w" id="tbtn" aria-label="' +
      (running ? 'Pause the timer' : own ? 'Resume the timer' : 'Start the timer') +
      '">' +
      (running ? '❚❚' : '▶') +
      '</button><button class="p" id="done">' +
      doneLbl +
      '</button><button class="nowT" id="nowT" aria-expanded="false" aria-label="Show the full NOW card">▾</button></div>'
    $('done').onclick = () => (isR ? repDone(c) : markDone(c))
    $('tbtn').onclick = toggleTimer
    $('nowT').onclick = toggleNow
    return
  }
  // reps as one bar, a segment per rep with a thin line between; hover a segment to see that rep and how far
  const rn = c.reps || 0,
    rd = repsDoneOf(c)
  const repBar = isR
    ? '<div class="rprog" role="progressbar" aria-label="Reps done" aria-valuemin="0" aria-valuemax="' +
      rn +
      '" aria-valuenow="' +
      rd +
      '" aria-valuetext="' +
      rd +
      ' of ' +
      rn +
      ' reps done">' +
      repSegs(rn, rd, rd, inRep(c) ? Math.min(100, (elapsed() / (c.m * 60000 || 1)) * 100) : 0) +
      '</div><div class="rprogl"><span>rep ' +
      Math.min(rd + 1, rn) +
      ' of ' +
      rn +
      '</span><span>' +
      rd +
      '/' +
      rn +
      ' done</span></div>'
    : ''
  el.innerHTML =
    '<div class="card nowc' +
    (running ? ' running' : '') +
    '"><span class="crn"></span>' +
    (isPlay()
      ? ''
      : '<button class="nowT" id="nowT" aria-expanded="true" aria-label="Fold the NOW card to one line">▴</button>') +
    '<div class="nl"><div class="kind">&gt; NOW' +
    (isR ? ' · ' + ((c.repsDone || 0) + 1) + '/' + c.reps : '') +
    ' ' +
    pips(sizeName(c.w)) +
    (c.extra ? ' <span class="pill">bonus</span>' : '') +
    (c.shrunk ? ' <span class="pill">small</span>' : '') +
    '</div>' +
    '<h2>' +
    (c.ic ? '<span class="ic">' + esc(c.ic) + '</span> ' : '') +
    esc(i.t) +
    '</h2>' +
    (valueText(c) ? '<p class="tv">' + esc(valueText(c)) + '</p>' : '') +
    '<p class="det">' +
    esc(i.d) +
    '</p>' +
    repBar +
    kit(c) +
    '</div><div class="nr">' +
    '<div class="ringbox" id="rb"><svg viewBox="0 0 220 220" id="ticks">' +
    TICKS +
    '<path class="hv" id="hv" d="M104 -2 L116 -2 L110 9 Z"/></svg><div class="tip" id="tip"></div>' +
    '<div class="c"><div><div class="clock" id="clock">' +
    fmt(rem) +
    '</div><div class="adj"><button id="minus" aria-label="5 minutes less">−5</button>' +
    c.m +
    ' min<button id="plus" aria-label="5 minutes more">+5</button></div></div></div></div>' +
    '</div><div class="acts"><button class="w" id="tbtn">' +
    (running ? '❚❚ Pause' : own ? '▶ Resume' : '▶ Start timer') +
    '</button><button class="p" id="done">' +
    doneLbl +
    '</button><button id="skip">' +
    (isR && c.repsDone ? 'Stop here' : 'Skip') +
    '</button></div></div>'
  $('done').onclick = () => (isR ? repDone(c) : markDone(c))
  if ($('nowT')) $('nowT').onclick = toggleNow
  bindRing(c)
  setTicks(rem)
  $('skip').onclick = openSkip
  $('tbtn').onclick = toggleTimer
  $('minus').onclick = () => {
    c.m = Math.max(5, c.m - 5)
    save()
    render()
  }
  $('plus').onclick = () => {
    c.m += 5
    save()
    render()
  }
}
/** Play mode shows the full NOW card; edit mode one line, unless it was opened there. */
const full = () => isPlay() || !!S.set.nowOpen
/** Open the full NOW card, or fold it back to one line (edit mode; remembered in settings). */
function toggleNow() {
  S.set.nowOpen = !full()
  saveSet()
  renderNow()
  $('nowT')?.focus()
}
export function bindRing(c: Item) {
  const rb = $('rb'),
    hv = $('hv'),
    tip = $('tip'),
    sv = $('ticks')
  if (!rb) return
  const at = (e: PointerEvent) => {
    const r = rb.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2
    let a = Math.atan2(x, -y)
    if (a < 0) a += 2 * Math.PI
    return { r, min: Math.max(1, Math.round((a / (2 * Math.PI)) * 60)) || 60 }
  }
  const mv = (e: PointerEvent) => {
    const { r, min } = at(e),
      aa = (min / 60) * 2 * Math.PI
    hv.setAttribute('transform', 'rotate(' + min * 6 + ' 110 110)')
    sv.querySelectorAll<HTMLElement>('.tk').forEach((t, i) => t.classList.toggle('pv', i < min))
    tip.innerHTML = '<b>' + min + ' min</b>set length'
    tip.style.left = r.width / 2 + Math.sin(aa) * r.width * 0.66 + 'px'
    tip.style.top = r.height / 2 - Math.cos(aa) * r.height * 0.66 + 'px'
    rb.classList.add('scrub')
  }
  rb.onpointermove = mv
  rb.onpointerleave = () => {
    rb.classList.remove('scrub')
    sv.querySelectorAll<HTMLElement>('.tk.pv').forEach(t => t.classList.remove('pv'))
  }
  rb.onclick = e => {
    if ((e.target as HTMLElement).closest('button')) return
    const { min } = at(e)
    c.m = min
    if (S.timer && S.timer.id === tid(c)) S.timer.rang = false
    rb.classList.remove('scrub')
    ding(true)
    save()
    render()
  }
}
/** Quick links on the card: from the user's module if they changed it, else the built-in ones. */
const linksOf = (c: Item): { links?: [string, string][]; custom: boolean } => {
  const um = userModule(moduleIdOf(c))
  if (um)
    return {
      links: um.links?.filter(l => /^https?:\/\//i.test(l.url)).map(l => [l.name, l.url]),
      custom: true,
    }
  return { links: KIT[c.k], custom: false }
}
export const kit = (c: Item) => {
  const { links: L, custom } = linksOf(c)
  return L && L.length && !c.shrunk && (custom || (S.set.widgets || {}).links !== false)
    ? '<div class="kit">' +
        L.map(
          ([n, u]) => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(n) + ' ↗</a>',
        ).join('') +
        '</div>'
    : ''
}
export const TICKS =
  '<circle class="o1" cx="110" cy="110" r="106"/><circle class="o2" cx="110" cy="110" r="84"/>' +
  Array.from(
    { length: 60 },
    (_, i) =>
      '<rect class="tk' +
      (i % 5 ? '' : ' q') +
      '" x="' +
      (i % 5 ? 108.5 : 108) +
      '" y="' +
      (i % 5 ? 13 : 11) +
      '" width="' +
      (i % 5 ? 3 : 4) +
      '" height="' +
      (i % 5 ? 3 : 7) +
      '" transform="rotate(' +
      (i * 6 + 3) +
      ' 110 110)"/>',
  ).join('') +
  [0, 90, 180, 270]
    .map(a => '<line class="cx" x1="110" y1="0" x2="110" y2="8" transform="rotate(' + a + ' 110 110)"/>')
    .join('') +
  [45, 135, 225, 315]
    .map(a => '<path class="br" d="M102 3 L110 0 L118 3" transform="rotate(' + a + ' 110 110)"/>')
    .join('') +
  [
    ['00', 110, 30],
    ['15', 190, 113],
    ['30', 110, 196],
    ['45', 30, 113],
  ]
    .map(([t, x, y]) => '<text class="ql" x="' + x + '" y="' + y + '">' + t + '</text>')
    .join('') +
  '<circle class="arc" id="arc" cx="110" cy="110" r="98" pathLength="60" stroke-dasharray="0 60" transform="rotate(-90 110 110)"/>'
export function setTicks(rem: number) {
  const sv = $('ticks')
  if (!sv) return
  const lit = Math.max(0, Math.min(60, Math.ceil(rem / 60000)))
  const a = $('arc')
  if (a) a.setAttribute('stroke-dasharray', Math.max(0, Math.min(60, rem / 60000)) + ' 60')
  sv.querySelectorAll<HTMLElement>('.tk').forEach((t, i) => {
    t.classList.toggle('on', i < lit)
    t.classList.toggle('edge', i === lit - 1)
  })
}
export const ringOff = (rem: number, m?: number) => C * (1 - Math.min(1, Math.max(0, rem / 3600000)))
export const fmt = (ms: number) => {
  const neg = ms < 0,
    s = Math.ceil(Math.abs(ms) / 1000)
  return (neg ? '+' : '') + pad(Math.floor(s / 60)) + ':' + pad(s % 60)
}
