// The plan tree: rows on the spine (keyed reconciliation, never rebuild with innerHTML), drag to reorder, the day progress bar.
import { joinOn, snapOff } from './snap'
import type { Item } from '../../core/types'
import {
  D,
  cur,
  isPlay,
  dur,
  elapsed,
  gap,
  hasPlan,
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
  fromTpl,
} from '../../core/plan'
import { timeAt } from './scale'
import { openStarter } from '../sheets/starter'
import { S } from '../../core/state'
import { cityById, isNight } from '../../core/sun'
import { questSignal } from '../onboarding/quest'
import { GRID_H, GRID_W, gridForSize, leafGrid } from '../../core/size'
import { save } from '../../core/store'
import { hm } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { breakChipLabel, breakDef, isBreakSnipped, snipBreak } from '../../core/breaks'
import { PX_CHECK } from '../../fx/icons'
import { snip as snipSound } from '../../fx/sound'
import { flipTo } from '../../fx/text'
import { applyRep, finishRead, markDone, nope, refuse, repDone, setRep, stopTimer, undo } from './actions'
import { bindPlaySwipe } from '../now/swipeDone'
import {
  MAX_REPS,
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
import { openAdd, ADD_EARLIER } from '../sheets/add'
import { openPlans } from '../plans/plans'
import { t } from '../settings/lang'
import { spineOffsetAt, spineSVG } from '../../core/branch'
import { findModule, moduleIdOf, valueText } from '../../core/modules'
import { rarityDef, rarityOf, treeStyleId } from '../../core/themes'
import { autoSideId, isPastInEdit, nowDividerIndex, sideForItem } from '../../core/timeline'
import { morph } from './morph'
import { SIZE_NAME, sizeKey, startResize } from './resize'
import { startSwipe, turnTo } from './swipe'
import { branchHTML } from './branch'
import { closeShell, keepShell, openShell, shellAfter } from './create'

/** Is this time after dark in the user's city? (Off without a city, or with day and night turned off.) */
function atNight(t?: number | null) {
  const c = S.set.sky === false ? undefined : cityById(S.set.city)
  return !!(c && t && isNight(t, c))
}

/** Inline shape for a leaf whose saved grid shape differs from its size's own. */
function gridStyle(it: Item) {
  const [c, r] = leafGrid(it.w || 'mid', it.grid),
    [c0, r0] = gridForSize(it.w || 'mid')
  return c === c0 && r === r0 ? '' : ' style="--cw:' + GRID_W[c - 1] + ';--ch:' + GRID_H[r - 1] + 'px"'
}

export const TICK = PX_CHECK
export const GRIP =
  '<svg viewBox="0 0 14 14" fill="currentColor" shape-rendering="crispEdges"><rect x="3" y="2" width="2" height="2"/><rect x="9" y="2" width="2" height="2"/><rect x="3" y="6" width="2" height="2"/><rect x="9" y="6" width="2" height="2"/><rect x="3" y="10" width="2" height="2"/><rect x="9" y="10" width="2" height="2"/></svg>'
/** A pixel hourglass: the rest between two reps. */
export const HG =
  '<svg class="hg" viewBox="0 0 7 9" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  '<rect x="0" y="0" width="7" height="1"/><rect x="1" y="1" width="5" height="1"/><rect x="2" y="2" width="3" height="1"/>' +
  '<rect x="3" y="3" width="1" height="4"/><rect x="2" y="5" width="1" height="1"/><rect x="4" y="5" width="1" height="1"/>' +
  '<rect x="1" y="6" width="1" height="2"/><rect x="5" y="6" width="1" height="2"/><rect x="2" y="7" width="3" height="1"/>' +
  '<rect x="0" y="8" width="7" height="1"/></svg>'
/** The hint near the spine: two pixel chevrons pointing across it (mirrored by CSS on left leaves). */
const SWZ =
  '<svg viewBox="0 0 9 7" shape-rendering="crispEdges" fill="currentColor"><rect x="2" y="0" width="1" height="1"/><rect x="1" y="1" width="1" height="1"/><rect x="0" y="2" width="1" height="3"/><rect x="1" y="5" width="1" height="1"/><rect x="2" y="6" width="1" height="1"/><rect x="6" y="0" width="1" height="1"/><rect x="5" y="1" width="1" height="1"/><rect x="4" y="2" width="1" height="3"/><rect x="5" y="5" width="1" height="1"/><rect x="6" y="6" width="1" height="1"/></svg>'
/** The hint at the outer edge: a pixel chevron up and one down, with a stream of pixels between (CSS). */
const VWZ =
  '<svg viewBox="0 0 7 4" shape-rendering="crispEdges" fill="currentColor"><rect x="3" y="0" width="1" height="1"/><rect x="2" y="1" width="3" height="1"/><rect x="1" y="2" width="2" height="1"/><rect x="4" y="2" width="2" height="1"/><rect x="0" y="3" width="2" height="1"/><rect x="5" y="3" width="2" height="1"/></svg>'
/** A rest between two reps: a tiny chain link joining them. */
const CHN =
  '<svg class="hg" viewBox="0 0 9 5" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="1" width="1" height="3"/><rect x="1" y="0" width="3" height="1"/><rect x="1" y="4" width="3" height="1"/><rect x="3" y="2" width="3" height="1"/><rect x="5" y="0" width="3" height="1"/><rect x="5" y="4" width="3" height="1"/><rect x="8" y="1" width="1" height="3"/></svg>'
/** Pixel scissors (9 × 7): interactively snips a break off the spine. */
const SCISSORS =
  '<svg viewBox="0 0 9 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  '<rect x="0" y="0" width="3" height="1"/><rect x="0" y="1" width="1" height="1"/><rect x="2" y="1" width="1" height="1"/><rect x="0" y="2" width="3" height="1"/>' +
  '<rect x="0" y="4" width="3" height="1"/><rect x="0" y="5" width="1" height="1"/><rect x="2" y="5" width="1" height="1"/><rect x="0" y="6" width="3" height="1"/>' +
  '<rect x="3" y="3" width="1" height="1"/>' +
  '<g class="sb-top"><rect x="4" y="2" width="2" height="1"/><rect x="6" y="1" width="2" height="1"/><rect x="8" y="0" width="1" height="1"/></g>' +
  '<g class="sb-bot"><rect x="4" y="4" width="2" height="1"/><rect x="6" y="5" width="2" height="1"/><rect x="8" y="6" width="1" height="1"/></g></svg>'
/** Pixel-art tree root (24 × 9 on a 2px grid): marks the live current-time root in Play mode. */
const ROOT_SVG =
  '<svg viewBox="0 0 24 9" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  '<rect x="10" y="0" width="4" height="3"/>' +
  '<rect x="8" y="2" width="8" height="2"/>' +
  '<rect x="5" y="4" width="14" height="2"/>' +
  '<rect x="2" y="6" width="5" height="2"/><rect x="10" y="6" width="4" height="3"/><rect x="17" y="6" width="5" height="2"/>' +
  '<rect x="0" y="7" width="2" height="2"/><rect x="22" y="7" width="2" height="2"/></svg>'
/** A small pixel cog: the leaf's settings, shown by its icon in edit mode. */
const COG =
  '<svg class="cog" viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="0" width="1" height="1"/><rect x="3" y="6" width="1" height="1"/><rect x="0" y="3" width="1" height="1"/><rect x="6" y="3" width="1" height="1"/><rect x="1" y="1" width="5" height="1"/><rect x="1" y="5" width="5" height="1"/><rect x="1" y="2" width="1" height="3"/><rect x="5" y="2" width="1" height="3"/></svg>'
/** A rest's hover text: the rest after rep k (1-based), before rep k + 1. */
const restTip = (rs: number, k: number) => rs + ' min rest between rep ' + k + ' and rep ' + (k + 1)
/** A bar split into one segment per rep (10+ reps, and the NOW card): each says which rep it is and how far. */
export function repSegs(n: number, rd: number, now: number, pNow = 0) {
  let h = ''
  for (let k = 0; k < n; k++) {
    const p = k < rd ? 100 : k === now ? pNow : 0
    h +=
      '<i class="' +
      (k < rd ? 'ok' : k === now ? 'now' : '') +
      '" style="--p:' +
      p +
      '%" data-tip="rep ' +
      (k + 1) +
      ' of ' +
      n +
      ' · ' +
      Math.round(p) +
      '%"></i>'
  }
  return h
}
export function rowHTML(it: Item, p: ReturnType<typeof project>, c: Item | null | undefined, ix: number) {
  const done = it.status === 'done',
    isC = c && c.id === it.id,
    isR = isRep(it),
    minor = it.w === 'minor',
    side = sideForItem(it, ix, autoSideId(S.set.autoSide)),
    ld = lastDone(),
    locked = done && ld && ld.id !== it.id,
    dev = !!S.set.dev,
    play = isPlay(),
    past = isPastInEdit(it, p.map, Date.now(), play),
    ed = !done && !play // the plan can be changed here (edit mode, not finished)
  const time = done ? (it.early ? 'earlier' : hm(it.doneAt)) : isC ? 'now' : hm(p.map[it.id])
  const nR = it.reps || 0,
    rsAll = isR ? rest(it) : 0
  // with reps: the rests between them as a quiet summary, e.g. 3×25m (+ rests · 10m); none after the last rep
  const len = isR
    ? nR +
      '×' +
      it.m +
      'm' +
      (nR > 1 && rsAll ? ' <i class="rsum">(+ rests · ' + (nR - 1) * rsAll + 'm)</i>' : '')
    : it.m + 'm'
  let subs = ''
  if (isR) {
    const rd = repsDoneOf(it),
      t0 = p.map[it.id],
      n = it.reps || 0,
      rs = rest(it),
      run = inRep(it)
    const tag = dev ? 'button' : 'span'
    // 10+ reps: just a progress bar (no cube split); with developer ticks on, tapping it ticks the next rep
    if (n > 9) {
      subs =
        '<div class="subs sets sq"><div class="sqw"><' +
        tag +
        ' class="set rbar' +
        (isC ? ' now' : '') +
        '" data-k="' +
        rd +
        '"' +
        (dev
          ? ' aria-label="' +
            (done ? 'All ' + n + ' reps done' : 'Tick rep ' + (rd + 1) + ' of ' + n) +
            '"' +
            (done ? ' disabled' : '')
          : ' role="img" aria-label="' + rd + ' of ' + n + ' reps done"') +
        '><span class="sgs">' +
        repSegs(n, rd, isC ? rd : -1) +
        '</span><b>' +
        rd +
        '/' +
        n +
        '</b><span>reps</span></' +
        tag +
        '></div></div>'
    } else {
      // up to three a row; the last row's blocks share the full width (a 6-column grid: span 6, 3 or 2).
      // Each gap between reps is a rest: a dotted join with a small hourglass on it (inside a row), a dotted
      // strip with the hourglass (between rows). Hover says what it is; the minutes sit in the summary.
      const rows = repRows(n)
      let k = 0,
        cells = ''
      rows.forEach((cnt, ri) => {
        if (ri)
          cells +=
            '<i class="rgap">' +
            (rs ? '<span data-tip="' + restTip(rs, k) + '">' + CHN + '</span>' : '') +
            '</i>'
        for (let j = 0; j < cnt; j++, k++) {
          const st = k < rd ? 'ok' : isC && k === rd ? 'now' : ''
          const tt =
            k < rd
              ? PX_CHECK
              : isC && k === rd
                ? 'now'
                : t0
                  ? hm(t0 + repStartOffset(it, k, rs, run) * 60000)
                  : ''
          // the rest after this rep (none after the last): a small hourglass on the join
          const rc =
            k < n - 1 && j < cnt - 1 && rs
              ? '<i class="rc" data-tip="' + restTip(rs, k + 1) + '">' + CHN + '</i>'
              : ''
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
            '</span>' +
            rc +
            '</' +
            tag +
            '>'
        }
      })
      subs =
        '<div class="subs sets"><div class="sgrid' +
        (rows.length > 1 ? ' multi' : '') +
        (rs ? '' : ' r0') +
        (play ? ' noctl' : '') +
        '" aria-label="' +
        n +
        ' × ' +
        it.m +
        ' min' +
        (n > 1 ? (rs ? ', ' + rs + ' min rest between' : ', no rest between') : '') +
        ' · ' +
        totalMinutes(it, rs) +
        ' min">' +
        cells +
        '</div></div>'
    }
  }
  const ic = it.ic ? '<span class="ic" aria-hidden="true">' + esc(it.ic) + '</span>' : ''
  // the time's hover note: its length, and its reps and the rest between them
  const tmTip = isR
    ? nR +
      ' × ' +
      it.m +
      ' min' +
      (nR > 1 ? (rsAll ? ', ' + rsAll + ' min rest between reps' : ', no rest between reps') : '') +
      ' · ' +
      totalMinutes(it, rsAll) +
      ' min in all'
    : it.m + ' min'
  const tier = rarityOf(it.w, findModule(moduleIdOf(it))?.rarity)
  const brkSnipped = isBreakSnipped(it, gap()),
    brkDef = breakDef(it.gbt),
    brkText = breakChipLabel(it, gap())
  const brkHTML = done
    ? '<div class="brk sp"></div>'
    : play
      ? '<div class="brk' +
        (brkSnipped ? ' snipped' : '') +
        (it.gbt && it.gbt !== 'break' ? ' kind' : '') +
        '"><span class="bchip">' +
        (brkSnipped ? '' : '<span class="bic">' + brkDef.icon + '</span><b>' + esc(brkText) + '</b>') +
        '</span></div>'
      : '<div class="brk' +
        (brkSnipped ? ' snipped' : '') +
        (it.gb != null && !brkSnipped ? ' ed' : '') +
        (it.gbt && it.gbt !== 'break' ? ' kind' : '') +
        '"><button class="bchip" aria-label="' +
        (brkSnipped ? 'Add a break before ' : 'Change break before ') +
        esc(title(it)) +
        '">' +
        (brkSnipped
          ? '<b>+ break</b>'
          : '<span class="bic">' + brkDef.icon + '</span><b>' + esc(brkText) + '</b>') +
        '</button>' +
        (brkSnipped
          ? ''
          : '<button class="bsnip" aria-label="Snip break before ' +
            esc(title(it)) +
            '" title="Snip break">' +
            SCISSORS +
            '</button>') +
        '</div>'
  return (
    '<div class="row ' +
    side +
    (it.w === 'xl' ? ' xl' : it.w === 'major' ? ' big' : '') +
    (done ? ' done' : '') +
    (isC ? ' cur' : '') +
    (past ? ' past' : '') +
    (typeof it.at === 'number' && !done ? ' pinned' : '') +
    (it.k === 'qx' && !done ? ' quake' : '') +
    (atNight(done ? it.doneAt : p.map[it.id]) ? ' night' : '') +
    (minor ? ' minor' : '') +
    (locked ? ' locked' : '') +
    (it.skin === 'rarity' ? ' rar' : '') +
    '" data-id="' +
    esc(it.id) +
    '" data-tier="' +
    tier +
    '"' +
    gridStyle(it) +
    '>' +
    brkHTML +
    '<span class="node"></span><div class="it"><span class="lnk">' +
    branchHTML(it.w, it.id, treeStyleId(S.set.treeStyle)) +
    '</span>' +
    (ed
      ? '<button class="lsnip" aria-label="Snip ' +
        esc(title(it)) +
        ' from plan" title="Snip leaf">' +
        SCISSORS +
        '</button>'
      : '') +
    (ed && (it.w === 'major' || it.w === 'xl' || (isR && !minor))
      ? '<span class="rctl">' +
        (it.w === 'major' || it.w === 'xl' || isR
          ? '<button class="radd" aria-label="' +
            (isR ? 'Add a rep to ' : 'Add reps to ') +
            esc(title(it)) +
            '"' +
            (nR >= MAX_REPS ? ' aria-disabled="true"' : '') +
            '>+</button>'
          : '') +
        '<button class="rrem" aria-label="' +
        (isR
          ? 'Remove a rep from ' + esc(title(it)) + (nR === 1 ? ' (back to one task)' : '')
          : esc(title(it)) + ' has no reps to remove') +
        '"' +
        (isR && canRemoveRep(it) ? '' : ' aria-disabled="true"') +
        '>−</button>' +
        '</span><i class="rglow" aria-hidden="true"></i>'
      : '') +
    '<span class="crn"></span><span class="fade"></span><span class="rail"></span>' +
    (ed ? '<span class="swz" aria-hidden="true">' + SWZ + '</span>' : '') +
    (ed
      ? // size: drag either outer corner, top or bottom (or arrow keys on it); snaps to small, medium or big
        ['rt', 'rb']
          .map(
            k =>
              '<button class="rsz ' +
              k +
              '" aria-label="Size of ' +
              esc(title(it)) +
              ': ' +
              SIZE_NAME[it.w || 'mid'] +
              ' (drag the ' +
              (k === 'rt' ? 'top' : 'bottom') +
              ' corner, or use the arrow keys)"><i></i><i></i><i></i></button>',
          )
          .join('')
      : '') +
    (play
      ? '<span class="h" aria-hidden="true"></span>'
      : '<button class="h" aria-label="Reorder ' +
        esc(title(it)) +
        (done ? ' (drag down to untick)' : ' (drag, or use arrow keys)') +
        '">' +
        GRIP +
        (ed ? '<span class="vwz" aria-hidden="true">' + VWZ + '<i></i>' + VWZ + '</span>' : '') +
        '</button>') +
    '<div class="nm">' +
    (ed
      ? '<button class="tt hd" aria-label="Edit ' +
        esc(title(it)) +
        ' (' +
        esc(tmTip) +
        ')"><span class="icw">' +
        (ic || '<span class="ic"></span>') +
        COG +
        '</span><span class="tn">' +
        esc(info(it).t) +
        '</span></button>'
      : '<span class="tt">' +
        (ic ? '<span class="icw">' + ic + '</span>' : '') +
        '<span class="tn">' +
        esc(info(it).t) +
        '</span></span>') +
    '<span class="rtag">' +
    esc(rarityDef(tier).name) +
    '</span>' +
    (it.group ? '<span class="gtag">' + esc(it.group) + '</span>' : '') +
    (valueText(it) ? '<small class="tv">' + esc(valueText(it)) + '</small>' : '') +
    (done || minor
      ? ''
      : '<i class="dd" style="width:' +
        Math.min(36, Math.round(totalMinutes(it, rest(it)) / 5)) * 7 +
        'px"></i>') +
    '' +
    '</div>' +
    (done || play
      ? '<div class="tm"><b>' + time + '</b><span class="ln">' + len + '</span></div>'
      : '<div class="tm" data-tip="' +
        esc(tmTip) +
        '"><b>' +
        time +
        '</b><span class="ln">' +
        len +
        '</span></div>') +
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
    // underneath the leaf (edit mode): + to add the next activity, centred.
    // The last leaf always has the +, even when it is finished.
    (!play && (ed || it.id === lastVisId())
      ? '<div class="lfoot"><button class="ins" aria-label="Add the next activity, after ' +
        esc(title(it)) +
        '"><i>+</i></button></div>'
      : '') +
    '</div>'
  )
}
/** The last activity on the plan (it always gets a + underneath). */
const lastVisId = () => {
  const v = D().items.filter(i => i.status !== 'dropped')
  return v.length ? v[v.length - 1].id : ''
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
    b = q('.capE i', sec).getBoundingClientRect()
  // the spine starts at the wake-up node; when that is hidden (no wake-up tracking, or past the morning), at the
  // top of the day's earlier hours or of the plan, straight above the finish node
  let a = q('.capS i', sec).getBoundingClientRect()
  if (!a.width) {
    const t = (
      document.querySelector<HTMLElement>('#dayBefore:not([hidden])') || $('list')
    ).getBoundingClientRect().top
    a = new DOMRect(b.left, t, b.width, 0)
  }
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
  } else {
    // Edit mode: flow energy down to the live now root (when past hours exist) or the latest done leaf
    const nr = document.getElementById('nowRoot')
    const hasPast = !!document.querySelector('#list .row.past, #list .row.done')
    if (hasPast && nr) {
      const nb = nr.getBoundingClientRect()
      y = Math.max(0, Math.min(h, nb.top + nb.height / 2 - sr.top - top))
    }
  }
  const st = pg.style
  const style = treeStyleId(S.set.treeStyle)
  const wide = matchMedia('(min-width:720px)').matches
  const amp = wide ? 6 : 2
  const trunkW = wide ? 8 : 6
  const cx = a.left + a.width / 2 - sr.left
  const tipOx = spineOffsetAt(y, h, style, amp)
  st.setProperty('--pt', top + 'px')
  st.setProperty('--ph', h + 'px')
  st.setProperty('--px', cx + 'px')
  st.setProperty('--pf', y + 'px')
  st.setProperty('--tip-ox', tipOx + 'px')
  pg.classList.toggle('on', y > 2)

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
  sp.classList.toggle('on', y > 2)
  const spKey = style + ':' + Math.round(h / 4) + ':' + amp + ':' + trunkW
  if (sp.dataset.key !== spKey) {
    sp.dataset.key = spKey
    sp.innerHTML = spineSVG(h, style, amp, trunkW)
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

  const nt = document.getElementById('nrTime')
  if (nt) nt.textContent = hm(Date.now())
  const nl = document.getElementById('nrLbl')
  if (nl) nl.textContent = t('nowRoot')
  syncPreWake()
}

/** Pre-wake "earlier today" bar above Wake Up in Edit mode, synced to real time. */
function syncPreWake() {
  const pw = document.getElementById('preWake')
  if (!pw) return
  const d = D(),
    play = isPlay()
  pw.hidden = play
  const infoEl = document.getElementById('preWakeInfo')
  const addBtn = document.getElementById('preWakeAdd') as HTMLButtonElement | null
  if (addBtn) {
    addBtn.textContent = t('addEarlier')
    if (!addBtn.onclick) addBtn.onclick = () => openAdd(ADD_EARLIER)
  }
  if (infoEl) {
    const pastCount = document.querySelectorAll('#list > .row.past').length
    const base = d.planStart ? hm(d.planStart) : hm(Date.now())
    infoEl.innerHTML = pastCount
      ? 'earlier today · <b>' + pastCount + '</b> before ' + hm(Date.now()) + ' (from ' + base + ')'
      : (S.set.wake === false ? 'earlier today' : 'before wake up') + ' · live <b>' + hm(Date.now()) + '</b>'
  }
}

let snipToastTimer = 0
/** Safe 5-second Undo toast after snipping a leaf off a branch so nothing is ever lost accidentally. */
function showSnipUndo(it: Item) {
  document.getElementById('snipToast')?.remove()
  clearTimeout(snipToastTimer)
  const toast = document.createElement('div')
  toast.id = 'snipToast'
  toast.className = 'snipToast'
  toast.setAttribute('role', 'status')
  toast.innerHTML =
    '<span>Snipped ' + esc(title(it)) + '</span><button type="button" id="snipUndo">Undo</button>'
  document.body.appendChild(toast)
  const undoBtn = toast.querySelector<HTMLButtonElement>('#snipUndo')
  if (undoBtn)
    undoBtn.onclick = () => {
      clearTimeout(snipToastTimer)
      toast.remove()
      it.status = 'todo'
      save()
      render()
    }
  snipToastTimer = window.setTimeout(() => toast.remove(), 5000)
}
export function renderList() {
  if (S.dragging) return
  const list = $('list'),
    d = D(),
    p = project(),
    c = cur(),
    vis = d.items.filter(i => i.status !== 'dropped')
  if (!vis.length) {
    // empty: stay in edit mode, with the way to start a plan right here
    list.innerHTML =
      '<div class="empty"><button class="first scanBtn" id="emptyAdd"><span class="dot">' +
      esc(t('firstTaskQ')) +
      '</span><i aria-hidden="true">+</i></button>' +
      (Array.isArray(S.set.day) && S.set.day.length
        ? '<button class="fromDay" id="emptyDay">or start from your saved day</button>'
        : '') +
      '<button class="loadP" id="emptyPlans">&#9707; ' +
      esc(t('loadPlanOrGroup')) +
      '</button>' +
      '</div>'
    // the first task is made in the tree too: a provisional leaf right under the wake-up node
    // the first gist of the day: how many tasks, what they are and when (sheets/starter.ts)
    $('emptyAdd').onclick = () => openStarter()
    $('emptyPlans').onclick = () => openPlans(S.set.plans?.length ? 'plans' : 'groups')
    const ed0 = document.getElementById('emptyDay')
    if (ed0)
      ed0.onclick = () => {
        d.items = fromTpl(S.set.day!)
        save()
        render()
      }
    S.rowCache.clear()
    keepShell()
    return
  }
  const em = q('.empty', list)
  if (em) em.remove()
  const existing = new Map(
      [...list.querySelectorAll<HTMLElement>(':scope>.row')].map(r => [r.dataset.id, r]),
    ),
    hadRows = existing.size > 0 || !!em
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
  let curEl = list.firstElementChild
  nodes.forEach(n => {
    while (curEl && !curEl.classList.contains('row')) curEl = curEl.nextElementSibling
    if (curEl !== n) list.insertBefore(n, curEl || null)
    else curEl = curEl.nextElementSibling
  })
  keepNowRoot(list, vis, p, nodes, c)
  keepShell()
  if (!S.RM) {
    nodes.forEach(n => {
      const b = tops.get(n.dataset.id)
      if (b === undefined) {
        if (hadRows) boop(n)
        else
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
/**
 * One square of pixel dust in the list at (x, y): it drifts away (dir 1 = down, -1 = up) and fades. With dir 0 it
 * is one of eight in a burst (k = 0..7) flying out from a point.
 */
function dust(list: HTMLElement, x: number, y: number, dir: number, k = 0) {
  const d = document.createElement('i')
  d.className = 'pxd'
  d.style.left = Math.round(x) + 'px'
  d.style.top = Math.round(y) + 'px'
  list.appendChild(d)
  const a = (k / 8) * Math.PI * 2,
    dx = dir ? (Math.random() - 0.5) * 8 : Math.cos(a) * 18,
    dy = dir ? dir * (10 + Math.random() * 16) : Math.sin(a) * 18
  d.animate(
    [
      { translate: '0 0', opacity: 1 },
      { translate: Math.round(dx) + 'px ' + Math.round(dy) + 'px', opacity: 0 },
    ],
    { duration: dir ? 380 : 460, easing: 'steps(5, end)' },
  ).onfinish = () => d.remove()
}
/**
 * A new leaf grows out of the tree: a seed pops on the spine (the node), then the leaf branches out from the
 * spine towards its side, overshoots a little and settles: a small "boop".
 */
function boop(n: HTMLElement) {
  const L = n.classList.contains('L') && matchMedia('(min-width:720px)').matches,
    card = q(':scope > .it', n),
    node = q(':scope > .node', n),
    subs = q(':scope > .subs', n)
  node?.animate([{ scale: '0' }, { scale: '1.8' }, { scale: '0.85' }, { scale: '1' }], {
    duration: 420,
    easing: 'steps(6, end)',
  })
  if (card) {
    card.style.transformOrigin = (L ? '100%' : '0%') + ' 50%'
    card.animate(
      [
        { scale: '0.05 0.3', opacity: 0, offset: 0 },
        { scale: '0.05 0.3', opacity: 1, offset: 0.3 },
        { scale: '1.08 0.92', offset: 0.68 },
        { scale: '0.97 1.04', offset: 0.84 },
        { scale: '1 1', opacity: 1 },
      ],
      { duration: 620, easing: 'cubic-bezier(.3,.9,.4,1)' },
    ).onfinish = () => (card.style.transformOrigin = '')
  }
  subs?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: 700 })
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
      s.dataset.tip = 'rep ' + (k + 1) + ' of ' + (c.reps || 0) + ' · ' + Math.round(p) + '%'
    })
}
/** Keep a pixel-art current-time root centered cleanly on the spine in both Edit mode and Play mode. */
function keepNowRoot(
  list: HTMLElement,
  vis: Item[],
  p: ReturnType<typeof project>,
  nodes: HTMLElement[],
  c: Item | null | undefined,
) {
  let nr = document.getElementById('nowRoot')
  const play = isPlay()
  if (!vis.length || (play && (!D().startedAt || !c))) {
    nr?.remove()
    return
  }
  const idx = nowDividerIndex(vis, p.map, Date.now(), play, c?.id)
  if (!nr) {
    nr = document.createElement('div')
    nr.id = 'nowRoot'
    nr.className = 'nowRoot'
    nr.setAttribute('aria-label', 'Current time on the tree')
    nr.innerHTML =
      '<div class="nrBar"><span class="nrPill"><i aria-hidden="true"></i><span id="nrLbl">' +
      esc(t('nowRoot')) +
      '</span><b id="nrTime">' +
      hm(Date.now()) +
      '</b></span></div>' +
      ROOT_SVG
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
    // the icon and title: the leaf's settings
    const hd = q('button.hd', r)
    if (hd) hd.onclick = () => openDur(it)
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
    const edit = (res: RepResult) =>
      res === 'locked'
        ? refuse(
            r,
            it.status === 'done'
              ? 'finished: untick it to change its reps'
              : (it.reps || 0) >= MAX_REPS
                ? MAX_REPS + ' reps is the most for one card'
                : 'ticked reps stay',
          )
        : applyRep(it, res)
    // + under a big leaf: starts reps (2, the default rest), or adds one more
    const ra = q('.radd', r)
    if (ra) ra.onclick = () => (isRep(it) ? edit(addRep(it)) : applyRep(it, setReps(it, 2)))
    // − beside it: one rep fewer, down to none (back to one task); ticked reps stay
    const rr = q('.rrem', r)
    if (rr) rr.onclick = () => isRep(it) && edit(removeRep(it))
    // size: drag the leaf's outer bottom corner, or arrow keys on it (blocked, with the reason, while reps are in the way)
    r.querySelectorAll<HTMLElement>('.rsz').forEach(rz => {
      rz.onpointerdown = e => startResize(e, it, r, rz.classList.contains('rt'))
      rz.onkeydown = e => sizeKey(e, it, r)
    })
    // branch-snip scissors: snip a leaf cleanly off the tree (with 5-second Undo toast)
    const lsn = q('.lsnip', r)
    if (lsn)
      lsn.onclick = e => {
        e.stopPropagation()
        if (r.classList.contains('snipping')) return
        questSignal('snip')
        const commitLeafSnip = () => {
          it.status = 'dropped'
          if (tOf(it)) stopTimer()
          save()
          render()
          showSnipUndo(it)
        }
        if (S.RM) return commitLeafSnip()
        snipSound()
        r.classList.add('snipping')
        const host = q('.it', r) || r
        ;[
          [-18, -12],
          [18, -10],
          [-14, 12],
          [16, 10],
        ].forEach(([dx, dy]) => {
          const sp = document.createElement('i')
          sp.className = 'bspark'
          host.appendChild(sp)
          sp.animate(
            [
              { transform: 'translate(0, 0) scale(1)', opacity: 1 },
              { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(0.5)', opacity: 0 },
            ],
            { duration: 240, easing: 'steps(4, end)', fill: 'forwards' },
          ).onfinish = () => sp.remove()
        })
        setTimeout(commitLeafSnip, 240)
      }
    // + under the leaf: add the next activity, right after it (it boops out of the spine)
    const ins = q('.ins', r)
    if (ins) ins.onclick = () => (shellAfter() === it.id ? closeShell() : openShell(it.id))
    const gb = q('.brk button.bchip', r)
    if (gb) gb.onclick = () => openGap(it)
    const sn = q('.brk button.bsnip', r)
    if (sn)
      sn.onclick = e => {
        e.stopPropagation()
        const brkEl = q('.brk', r)
        if (!brkEl || brkEl.classList.contains('snipping')) return
        const commitSnip = () => {
          snipBreak(it)
          save()
          render()
        }
        if (S.RM) return commitSnip()
        snipSound()
        brkEl.classList.add('snipping')
        // tiny square pixel sparks flying out from the cut
        ;[
          [-26, -12],
          [26, -10],
          [-18, 12],
          [20, 10],
        ].forEach(([dx, dy]) => {
          const sp = document.createElement('i')
          sp.className = 'bspark'
          brkEl.appendChild(sp)
          sp.animate(
            [
              { transform: 'translate(0, 0) scale(1)', opacity: 1 },
              { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(0.5)', opacity: 0 },
            ],
            { duration: 260, easing: 'steps(4, end)', fill: 'forwards' },
          ).onfinish = () => sp.remove()
        })
        setTimeout(commitSnip, 260)
      }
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
    // play mode: no reordering; open tree leaves get the green 3D flip-to-complete gesture
    if (!h || h.tagName !== 'BUTTON') {
      const cardEl = q<HTMLElement>('.it', r)
      if (isPlay() && it.status !== 'done' && cardEl) {
        bindPlaySwipe(cardEl, r, it, () => (isRep(it) ? repDone(it) : markDone(it)))
      } else if (cardEl) {
        cardEl.onpointerdown = null
      }
      return
    }
    h.onkeydown = e => {
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && matchMedia('(min-width:720px)').matches) {
        e.preventDefault()
        const ns = e.key === 'ArrowLeft' ? 'L' : 'R'
        if ((r.classList.contains('L') ? 'L' : 'R') === ns) return
        turnTo(it, r, ns, () => q('.row[data-id="' + CSS.escape(it.id) + '"] .h')?.focus())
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
    card.onpointerdown = null
    card.oncontextmenu = e => {
      if (e.pointerType !== 'mouse') e.preventDefault()
    }
    // Two zones, normal cursor: the part of a leaf next to the spine (its inner 30%) is for a sideways flick,
    // which turns the leaf over the spine to the other side (spine/swipe.ts); the rest, out to the grip on the
    // outer edge, drags it up or down. Hovering a zone lights its hint (zin: the arrows, zout: the grip).
    const inner = (x: number) => {
      if (
        !matchMedia('(min-width:720px)').matches ||
        r.classList.contains('done') ||
        autoSideId(S.set.autoSide) !== 'alt'
      )
        return false
      const b = card.getBoundingClientRect(),
        f = r.classList.contains('R') ? (x - b.left) / b.width : (b.right - x) / b.width
      return f <= 0.3
    }
    card.onpointermove = e => {
      if (S.dragging || e.buttons) return
      const onBtn = !!(e.target as HTMLElement).closest('button:not(.hd)'),
        z = inner(e.clientX)
      r.classList.toggle('zin', z && !onBtn)
      r.classList.toggle('zout', !z && !onBtn)
    }
    card.onpointerleave = () => r.classList.remove('zin', 'zout')
    card.onpointerdown = e => {
      const bt = (e.target as HTMLElement).closest('button')
      // buttons keep their click; the header (icon and title) may also start a drag (a click still opens it)
      if ((bt && !bt.classList.contains('hd')) || (e.pointerType === 'mouse' && e.button !== 0)) return
      if (inner(e.clientX)) return startSwipe(e, it, r)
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
/**
 * Drag a leaf up or down the plan (its time order). Changing sides is a separate gesture near the spine
 * (spine/swipe.ts), so a vertical drag never moves a leaf across.
 */
export function startDrag(e: Pick<PointerEvent, 'clientX' | 'clientY' | 'preventDefault'>, r: HTMLElement) {
  e.preventDefault()
  r.classList.remove('zin', 'zout')
  const list = $('list'),
    rb = r.getBoundingClientRect(),
    grab = e.clientY - rb.top,
    wasDone = r.classList.contains('done'),
    wideScr = matchMedia('(min-width:720px)').matches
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
  const side0: 'L' | 'R' = r.classList.contains('L') ? 'L' : 'R'
  // the open root where the leaf would land: a branch stub grows out of the spine toward the leaf's side, and
  // grows again each time the slot moves (moving it restarts the animation)
  ghost.classList.add(side0)
  ghost.innerHTML = '<i class="stub" aria-hidden="true"></i>'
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
    // to scale, the earlier hours above the plan are a place to drop too: scroll on up into them
    if (
      cy < 90 &&
      (document.body.classList.contains('scaled') ? scrollY > 0 : capS.getBoundingClientRect().top < head + 8)
    )
      scrollBy(0, -10)
    else if (cy > innerHeight - 130 && capB.getBoundingClientRect().bottom > innerHeight - 70) scrollBy(0, 10)
  }
  const home = r.nextElementSibling
  list.insertBefore(ghost, r)
  const cz = document.createElement('div')
  cz.className = 'cancelz'
  cz.innerHTML = '<span>✕ drop here to cancel · esc</span>'
  document.body.appendChild(cz)
  let cancelled = false
  // Highlight the closest neighboring leaves around the open drop socket so valid re-graft spots glow clearly
  const markNearest = () => {
    list.querySelectorAll<HTMLElement>(':scope > .row.near').forEach(el => el.classList.remove('near'))
    let prev: Element | null = ghost.previousElementSibling
    while (prev && (!prev.classList.contains('row') || prev === r)) prev = prev.previousElementSibling
    let next: Element | null = ghost.nextElementSibling
    while (next && (!next.classList.contains('row') || next === r)) next = next.nextElementSibling
    if (prev) prev.classList.add('near')
    if (next) next.classList.add('near')
  }
  markNearest()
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
      kids.style.transformOrigin = '50% 0'
      // like closing a book before moving it: the reps fold up into the leaf
      kids.animate(
        [
          { height: h + 'px', opacity: 1, transform: 'perspective(500px) rotateX(0deg)' },
          { height: '0px', opacity: 0, marginTop: '0px', transform: 'perspective(500px) rotateX(-85deg)' },
        ],
        { duration: 220, easing: 'cubic-bezier(.4,0,.2,1)' },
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
      kids.style.transformOrigin = '50% 0'
      kids.animate(
        [
          { height: '0px', opacity: 0, overflow: 'hidden', transform: 'perspective(500px) rotateX(-85deg)' },
          { height: h + 'px', opacity: 1, overflow: 'hidden', transform: 'perspective(500px) rotateX(0deg)' },
        ],
        { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' },
      ).onfinish = () => (kids.style.transformOrigin = '')
    }
  }
  // the slot now sits where the row was (the row itself is pushed below it until it is lifted out)
  const top0 = ghost.offsetTop
  snapOff(r)
  r.classList.add('drag', 'detached')
  const lifted = q('.it', r)
  // uproot/detach pop: pixel sparks at the vacated node socket + quick elastic lift
  if (!S.RM) {
    const nd = q<HTMLElement>(':scope > .node', r)
    if (nd) {
      const lr = list.getBoundingClientRect(),
        nb = nd.getBoundingClientRect()
      for (let k = 0; k < 6; k++)
        dust(list, nb.left + nb.width / 2 - lr.left, nb.top + nb.height / 2 - lr.top, 0, k)
    }
    lifted.animate([{ scale: '1 1' }, { scale: '0.95 1.1' }, { scale: '1.02 0.98' }, { scale: '1 1' }], {
      duration: 320,
      easing: 'cubic-bezier(.34,1.56,.64,1)',
    })
  }
  let dustAt = 0
  Object.assign(r.style, { position: 'absolute', left: 0, right: 0, top: top0 + 'px' })
  let lastY = e.clientY,
    moved = false
  const mv = (ev: PointerEvent) => {
    cz.classList.toggle('hot', ev.clientY > innerHeight - 70)
    const vel = ev.clientY - lastY
    lastY = ev.clientY
    r.style.transform = 'rotate(' + Math.max(-0.8, Math.min(0.8, vel * 0.12)) + 'deg)'
    if (!S.RM) {
      const sideSign = r.classList.contains('L') ? -1 : 1
      const skew = Math.max(-18, Math.min(18, vel * 0.85)) * sideSign
      const stretch = 1 + Math.min(0.28, Math.abs(vel) * 0.014)
      r.style.setProperty('--bskew', skew.toFixed(1) + 'deg')
      r.style.setProperty('--bstretch', stretch.toFixed(3))
    }
    // which way it moves: the stream and chevron follow; it stretches a little with speed; dust trails behind
    if (Math.abs(vel) > 1) {
      r.classList.toggle('gu', vel < 0)
      r.classList.toggle('gd', vel > 0)
    }
    lifted.style.scale = '1 ' + (1 + Math.min(Math.abs(vel), 30) * 0.002).toFixed(3)
    if (!S.RM && Math.abs(vel) > 3 && performance.now() - dustAt > 35) {
      dustAt = performance.now()
      const lr = list.getBoundingClientRect(),
        cr = lifted.getBoundingClientRect()
      dust(
        list,
        cr.left - lr.left + 8 + Math.random() * (cr.width - 16),
        (vel < 0 ? cr.bottom : cr.top) - lr.top,
        vel < 0 ? 1 : -1,
      )
    }
    const top = clampTop(ev.clientY - list.getBoundingClientRect().top - grab),
      y = top + grab
    r.style.top = top + 'px'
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
      markNearest()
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
    // the release must not also count as a click on what is under the pointer (the time button opens the editor)
    const eat = (c: Event) => {
      c.stopPropagation()
      c.preventDefault()
    }
    document.addEventListener('click', eat, true)
    setTimeout(() => document.removeEventListener('click', eat, true), 0)
    document.removeEventListener('pointermove', mv)
    document.removeEventListener('pointerup', up)
    document.removeEventListener('pointercancel', up)
    document.removeEventListener('touchmove', block)
    document.removeEventListener('keydown', escK, true)
    list.querySelectorAll<HTMLElement>(':scope > .row.near').forEach(el => el.classList.remove('near'))
    r.classList.remove('detached')
    {
      const fd = q('.it>.fade', r)
      if (fd) fd.removeAttribute('style')
    }
    cz.classList.add('out')
    setTimeout(() => cz.remove(), 250)
    if (cancelled) {
      unkid()
      list.classList.remove('dragging')
      document.body.classList.remove('dragging-now')
      ghost.remove()
      r.removeAttribute('style')
      lifted.style.scale = ''
      r.classList.remove('drag', 'L', 'R', 'gu', 'gd')
      r.classList.add(side0)
      list.insertBefore(r, home && home.parentNode === list ? home : null)
      S.dragging = false
      S.rowCache.clear()
      render()
      return
    }
    lifted.style.scale = ''
    r.classList.remove('gu', 'gd')
    const it = D().items.find(i => i.id === r.dataset.id),
      card = q('.it', r),
      from = card.getBoundingClientRect()
    document.body.classList.remove('dragging-now')
    list.insertBefore(r, ghost)
    ghost.remove()
    if (moved) questSignal('move')
    // to scale, a leaf sits on clock time: dropped into the earlier hours above the plan, or already pinned, it is
    // pinned to the time where it was let go (to the quarter hour), so it can be moved into the past too
    if (moved && it && ev && document.body.classList.contains('scaled')) {
      const above = ev.clientY < list.getBoundingClientRect().top,
        t = timeAt(ev.clientY + scrollY)
      if (t !== null && (above || typeof it.at === 'number')) it.at = Math.round(t / 9e5) * 9e5
    }
    r.removeAttribute('style')
    unkid()
    r.classList.remove('drag')
    list.classList.remove('dragging')
    const changed = moved,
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
        { transform: 'translate(0,0) scale(1.03,.94)', offset: 0.72 },
        { transform: 'scale(.99,1.02)', offset: 0.88 },
        { transform: 'none' },
      ],
      { duration: 520, easing: 'cubic-bezier(.34,1.3,.64,1)' },
    )
    setTimeout(() => {
      joinOn(r)
      const nd = q(':scope > .node', r)
      if (!nd || !r.isConnected) return
      const lr = list.getBoundingClientRect(),
        nb = nd.getBoundingClientRect()
      for (let k = 0; k < 8; k++)
        dust(list, nb.left + nb.width / 2 - lr.left, nb.top + nb.height / 2 - lr.top, 0, k)
    }, 330)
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
  if (!hasPlan()) return openAdd() // nothing to play yet
  const d = D(),
    now = Date.now()
  d.startedAt = now
  d.mode = 'play'
  d.plannedEnd = project().end
  const c = cur()
  if (c) c.startAt = now
  save()
  render()
  scrollTo({ top: 0, behavior: 'smooth' })
}
