// Row HTML rendering for leaves on the spine, pixel icon SVGs, and segmented rep progress bars.
import { insideHTML } from './insideRows'
import { addInButton } from '../details/details'
import { partName } from '../partOfDay'
import { topLevel } from '../../core/inside'
import type { Item } from '../../core/types'
import type { GroupPos } from '../../core/groups'
import { about } from '../../core/honest'
import { lenText } from '../timing'
import {
  D,
  editing,
  gap,
  inRep,
  info,
  isPlay,
  isLeisure,
  isRep,
  isViewingPast,
  lastDone,
  pinIssues,
  project,
  rest,
  title,
  dur,
} from '../../core/plan'
import { S } from '../../core/state'
import { tagOf } from '../../core/tags'
import { cityById, isNight } from '../../core/sun'
import { isFreeTime } from '../../core/freetime'
import { GRID_H, GRID_W, gridForSize, leafGrid } from '../../core/size'
import { hm } from '../../core/time'
import { esc } from '../../core/util'
import { breakDef, effectiveBreakMinutes, isBreakSnipped } from '../../core/breaks'
import { PX_CHECK } from '../../fx/icons'
import {
  MAX_REPS,
  canRemoveRep,
  repRows,
  repStartOffset,
  repsDoneOf,
  restMinutesLeft,
  totalMinutes,
} from '../../core/reps'
import { checksDone, hasChecks } from '../../core/checklist'
import { findModule, moduleIdOf, valueText } from '../../core/modules'
import { rarityDef, tierOf } from '../../core/themes'
import { autoSideId, isPastInEdit, sideForItem } from '../../core/timeline'
import { t, tx } from '../settings/lang'
import { sizeText } from './resize'
import { branchHTML } from './branch'
import { isRepEditing } from './bind'
import { typeOf } from '../../core/taskType'
import { TYPE_META, counterOf } from '../taskMeta'
import { pinWarningHTML } from './fromNow'
import { tookHTML } from '../details/howLong'

const TICK = PX_CHECK

/** Crisp 7 × 7 square-pixel plus icon for unfinished draft leaves. */
const PLUS =
  '<svg viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="0" width="1" height="7"/><rect x="0" y="3" width="7" height="1"/><rect x="2" y="1" width="3" height="1" opacity=".35"/><rect x="2" y="5" width="3" height="1" opacity=".35"/></svg>'

export const GRIP =
  '<svg viewBox="0 0 14 14" fill="currentColor" shape-rendering="crispEdges"><rect x="3" y="2" width="2" height="2"/><rect x="9" y="2" width="2" height="2"/><rect x="3" y="6" width="2" height="2"/><rect x="9" y="6" width="2" height="2"/><rect x="3" y="10" width="2" height="2"/><rect x="9" y="10" width="2" height="2"/></svg>'

/** The hint near the spine: two pixel chevrons pointing across it (mirrored by CSS on left leaves). */
const SWZ =
  '<svg viewBox="0 0 9 7" shape-rendering="crispEdges" fill="currentColor"><rect x="2" y="0" width="1" height="1"/><rect x="1" y="1" width="1" height="1"/><rect x="0" y="2" width="1" height="3"/><rect x="1" y="5" width="1" height="1"/><rect x="2" y="6" width="1" height="1"/><rect x="6" y="0" width="1" height="1"/><rect x="5" y="1" width="1" height="1"/><rect x="4" y="2" width="1" height="3"/><rect x="5" y="5" width="1" height="1"/><rect x="6" y="6" width="1" height="1"/></svg>'

/** The hint at the outer edge: a pixel chevron up and one down, with a stream of pixels between (CSS). */
const VWZ =
  '<svg viewBox="0 0 7 4" shape-rendering="crispEdges" fill="currentColor"><rect x="3" y="0" width="1" height="1"/><rect x="2" y="1" width="3" height="1"/><rect x="1" y="2" width="2" height="1"/><rect x="4" y="2" width="2" height="1"/><rect x="0" y="3" width="2" height="1"/><rect x="5" y="3" width="2" height="1"/></svg>'

/** A rest between two reps: a tiny chain link joining them. */
const CHN =
  '<svg class="hg" viewBox="0 0 9 5" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="1" width="1" height="3"/><rect x="1" y="0" width="3" height="1"/><rect x="1" y="4" width="3" height="1"/><rect x="3" y="2" width="3" height="1"/><rect x="5" y="0" width="3" height="1"/><rect x="5" y="4" width="3" height="1"/><rect x="8" y="1" width="1" height="3"/></svg>'

/** Pixel scissors (9 × 7): interactively snips a break or leaf off the spine. */
export const SCISSORS =
  '<svg viewBox="0 0 9 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  '<rect x="0" y="0" width="3" height="1"/><rect x="0" y="1" width="1" height="1"/><rect x="2" y="1" width="1" height="1"/><rect x="0" y="2" width="3" height="1"/>' +
  '<rect x="0" y="4" width="3" height="1"/><rect x="0" y="5" width="1" height="1"/><rect x="2" y="5" width="1" height="1"/><rect x="0" y="6" width="3" height="1"/>' +
  '<rect x="3" y="3" width="1" height="1"/>' +
  '<g class="sb-top"><rect x="4" y="2" width="2" height="1"/><rect x="6" y="1" width="2" height="1"/><rect x="8" y="0" width="1" height="1"/></g>' +
  '<g class="sb-bot"><rect x="4" y="4" width="2" height="1"/><rect x="6" y="5" width="2" height="1"/><rect x="8" y="6" width="1" height="1"/></g></svg>'

/** A small pixel cog: the leaf's settings, shown by its icon in edit mode. */
const COG =
  '<svg class="cog" viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="0" width="1" height="1"/><rect x="3" y="6" width="1" height="1"/><rect x="0" y="3" width="1" height="1"/><rect x="6" y="3" width="1" height="1"/><rect x="1" y="1" width="5" height="1"/><rect x="1" y="5" width="5" height="1"/><rect x="1" y="2" width="1" height="3"/><rect x="5" y="2" width="1" height="3"/></svg>'

/** Crisp 9 × 7 square-pixel broken link icon: separates one leaf from its group. */
const UNLINK =
  '<svg class="gunl" viewBox="0 0 9 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  '<rect x="0" y="2" width="1" height="3"/><rect x="1" y="1" width="2" height="1"/><rect x="1" y="5" width="2" height="1"/>' +
  '<rect x="4" y="0" width="1" height="2"/><rect x="4" y="5" width="1" height="2"/>' +
  '<rect x="6" y="1" width="2" height="1"/><rect x="6" y="5" width="2" height="1"/><rect x="8" y="2" width="1" height="3"/></svg>'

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

/** A rest's hover text: the rest after rep k (1-based), before rep k + 1. */
const restTip = (rs: number, k: number) =>
  tx('{n} min rest between set {a} and {b}', { n: rs, a: k, b: k + 1 })

/** The last real activity on the plan (it always gets a + underneath). */
const lastVisId = () => {
  const v = topLevel(D().items).filter(i => i.status !== 'dropped' && !i.draft)
  return v.length ? v[v.length - 1].id : ''
}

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
      '%" data-tip="' +
      tx('set {n} of {m}', { n: k + 1, m: n }) +
      ' · ' +
      Math.round(p) +
      '%"></i>'
  }
  return h
}

/** Rep grid (1-9 reps) or segmented progress bar (10+ reps) rendered beneath a rep leaf. */
function repSubsHTML(
  it: Item,
  t0: number | undefined,
  isC: boolean,
  done: boolean,
  dev: boolean,
  play: boolean,
) {
  const rd = repsDoneOf(it),
    n = it.reps || 0,
    rs = rest(it),
    run = inRep(it),
    tag = dev ? 'button' : 'span'
  // 10+ reps: just a progress bar (no cube split); with developer ticks on, tapping it ticks the next rep
  if (n > 9) {
    return (
      '<div class="subs sets sq"><div class="sqw"><' +
      tag +
      ' class="set rbar' +
      (isC ? ' now' : '') +
      '" data-k="' +
      rd +
      '"' +
      (dev
        ? ' aria-label="' +
          (done ? tx('{n} of {m} sets done', { n, m: n }) : tx('Tick set {n}', { n: rd + 1 })) +
          '"' +
          (done ? ' disabled' : '')
        : ' role="img" aria-label="' + tx('{n} of {m} sets done', { n: rd, m: n }) + '"') +
      '><i class="scrn" aria-hidden="true"></i><span class="sgs">' +
      repSegs(n, rd, isC ? rd : -1) +
      '</span><b>' +
      rd +
      '/' +
      n +
      '</b><span>' +
      tx('sets') +
      '</span></' +
      tag +
      '></div></div>'
    )
  }
  // up to three a row; the last row's blocks share the full width (a 6-column grid: span 6, 3 or 2).
  // Each gap between reps is a rest: a dotted join with a small chain on it (inside a row), a dotted
  // strip with the chain (between rows). Hover says what it is; the minutes sit in the summary.
  const rows = repRows(n)
  let k = 0,
    cells = ''
  rows.forEach((cnt, ri) => {
    if (ri)
      cells +=
        '<i class="rgap">' + (rs ? '<span data-tip="' + restTip(rs, k) + '">' + CHN + '</span>' : '') + '</i>'
    for (let j = 0; j < cnt; j++, k++) {
      const st = k < rd ? 'ok' : isC && k === rd ? 'now' : ''
      const tt =
        k < rd
          ? PX_CHECK
          : isC && k === rd
            ? t('nowRoot')
            : t0
              ? hm(t0 + repStartOffset(it, k, rs, run) * 60000)
              : ''
      // the rest after this rep (none after the last): a small chain on the join
      const rc =
        k < n - 1 && j < cnt - 1 && rs
          ? '<i class="rc" data-tip="' + restTip(rs, k + 1) + '">' + CHN + '</i>'
          : ''
      cells +=
        '<' +
        tag +
        ' class="set' +
        (st ? ' ' + st : '') +
        (j === 0 ? ' rs' : '') +
        (j === cnt - 1 ? ' re' : '') +
        '" style="grid-column:span ' +
        6 / cnt +
        '" data-k="' +
        k +
        '"' +
        (dev
          ? ' aria-label="' +
            tx(k < rd ? 'Undo set {n}' : 'Tick set {n}', { n: k + 1 }) +
            '"' +
            (done || k < rd - 1 ? ' disabled' : '')
          : '') +
        '><i class="scrn" aria-hidden="true"></i><b>' +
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
  return (
    '<div class="subs sets"><div class="sgrid' +
    (rows.length > 1 ? ' multi' : '') +
    (rs ? '' : ' r0') +
    (play ? ' noctl' : '') +
    '" aria-label="' +
    n +
    ' × ' +
    tx('{n} min', { n: it.m }) +
    ' · ' +
    tx('{n} min in all', { n: totalMinutes(it, rs) }) +
    '">' +
    cells +
    '</div></div>'
  )
}

/** Compact square-pixel counter progress bar + step controls tucked under a counter leaf. */
function counterSubsHTML(it: Item, done: boolean, pastDay: boolean) {
  const { count, goal, unit, pct } = counterOf(it)
  const label = count + '/' + goal + (unit ? ' ' + unit : '')
  const controls =
    pastDay || done
      ? ''
      : '<span class="cntActs">' +
        '<button type="button" class="cntBtn" data-cd="-1" aria-label="' +
        esc(tx('Minus 1')) +
        '"' +
        (count <= 0 ? ' disabled' : '') +
        '>−1</button>' +
        '<button type="button" class="cntBtn p" data-cd="1" aria-label="' +
        esc(tx('Plus 1')) +
        '">+1</button>' +
        '<button type="button" class="cntBtn" data-cd="5" aria-label="' +
        esc(tx('Plus 5')) +
        '">+5</button>' +
        '</span>'
  return (
    '<div class="subs cnt" role="group" aria-label="' +
    esc(tx('Counter progress') + ': ' + label) +
    '">' +
    '<div class="cntHead"><span class="cntVal">' +
    esc(label) +
    '</span>' +
    controls +
    '</div>' +
    '<div class="cntTrack" role="progressbar" aria-valuenow="' +
    count +
    '" aria-valuemin="0" aria-valuemax="' +
    goal +
    '"><i style="width:' +
    (done ? 100 : pct) +
    '%"></i></div>' +
    '</div>'
  )
}

/** Compact square-pixel checklist tucked under a leaf (alternative to reps). */
function checkSubsHTML(it: Item, done: boolean) {
  const list = it.checks || []
  const items = list
    .map((ch, idx) => {
      const ok = done || !!ch.ok
      return (
        '<button type="button" class="chk' +
        (ok ? ' ok' : '') +
        '" data-ci="' +
        idx +
        '" aria-pressed="' +
        ok +
        '" aria-label="' +
        tx(ok ? 'Undo {name}' : 'Tick {name}', { name: esc(ch.t) }) +
        '"><span class="cbox">' +
        (ok ? PX_CHECK : '') +
        '</span><span class="ctxt">' +
        esc(ch.t) +
        '</span></button>'
      )
    })
    .join('')
  return '<div class="subs chks" role="group" aria-label="' + tx('Checklist') + '">' + items + '</div>'
}

/** What a break's chip says: its minutes, and its kind when it is a special one. */
export const breakText = (it: Item, dayGap: number) => {
  const m = effectiveBreakMinutes(it, dayGap)
  if (m <= 0) return tx('no break')
  return it.gbt && it.gbt !== 'break' ? m + 'm · ' + tx(breakDef(it.gbt).name) : tx('{n} min', { n: m })
}

/** Break chip (and snip scissors in edit mode) sitting above a leaf. */
function breakHTML(it: Item, done: boolean, play: boolean) {
  if (done) return '<div class="brk sp"></div>'
  const brkSnipped = isBreakSnipped(it, gap()),
    brkDef = breakDef(it.gbt),
    brkText = breakText(it, gap())
  if (play) {
    return (
      '<div class="brk' +
      (brkSnipped ? ' snipped' : '') +
      (it.gbt && it.gbt !== 'break' ? ' kind' : '') +
      '"><span class="bchip">' +
      (brkSnipped ? '' : '<span class="bic">' + brkDef.icon + '</span><b>' + esc(brkText) + '</b>') +
      '</span></div>'
    )
  }
  return (
    '<div class="brk' +
    (brkSnipped ? ' snipped' : '') +
    (it.gb != null && !brkSnipped ? ' ed' : '') +
    (it.gbt && it.gbt !== 'break' ? ' kind' : '') +
    '"><button class="bchip" aria-label="' +
    tx(brkSnipped ? 'Add a break before {name}' : 'Change the break before {name}', {
      name: esc(title(it)),
    }) +
    '">' +
    (brkSnipped
      ? '<b>' + tx('+ break') + '</b>'
      : '<span class="bic">' + brkDef.icon + '</span><b>' + esc(brkText) + '</b>') +
    '</button>' +
    (brkSnipped
      ? ''
      : '<button class="bsnip" aria-label="' +
        tx('Remove the break before {name}', { name: esc(title(it)) }) +
        '" title="' +
        tx('Snip break') +
        '">' +
        SCISSORS +
        '</button>') +
    '</div>'
  )
}

/** The set controls under a leaf (edit mode): "+ sets" on a big task without any, else "− set" and "+ set". */
function repControlsHTML(it: Item, isR: boolean, nR: number, active: boolean) {
  const name = title(it),
    btn = (cls: string, text: string, label: string, off: boolean) =>
      '<button type="button" class="' +
      cls +
      '" aria-label="' +
      esc(label) +
      '"' +
      (off ? ' aria-disabled="true"' : '') +
      '>' +
      esc(text) +
      '</button>'
  return (
    '<span class="rctl' +
    (active ? ' active' : '') +
    '">' +
    (isR
      ? btn(
          'rrem',
          tx('− set'),
          nR === 1
            ? tx('Take the set off {name}: back to one task', { name })
            : tx('Take a set off {name}', { name }),
          !canRemoveRep(it),
        ) + btn('radd', tx('+ set'), tx('Add a set to {name}', { name }), nR >= MAX_REPS)
      : btn('radd', tx('+ sets'), tx('Split {name} into sets', { name }), false)) +
    '</span>'
  )
}

/** Resize corner handles (top and bottom outer corners) in edit mode. */
function resizeHandlesHTML(it: Item) {
  return ['rt', 'rb']
    .map(
      k =>
        '<button class="rsz ' +
        k +
        '" aria-label="' +
        tx('Size of {name}: {size} (drag, or use the arrow keys)', {
          name: esc(title(it)),
          size: sizeText(it.w),
        }) +
        '"><i></i><i></i><i></i></button>',
    )
    .join('')
}

/** Unfinished saved draft leaf: renders as a real keyed .row so drag, resize, snip, and 3D swipe all work. */
function draftRowHTML(
  it: Item,
  side: string,
  tier: string,
  past: boolean,
  play: boolean,
  time: string,
  startMs: number | undefined,
) {
  const minor = it.w === 'minor'
  return (
    '<div class="row ' +
    side +
    (it.w === 'xl' ? ' xl' : it.w === 'major' ? ' big' : '') +
    (minor ? ' minor' : '') +
    ' draft' +
    (past ? ' past' : '') +
    (atNight(startMs) ? ' night' : '') +
    '" data-id="' +
    esc(it.id) +
    '" data-tier="' +
    tier +
    '"' +
    gridStyle(it) +
    '>' +
    breakHTML(it, false, play) +
    '<span class="node"></span><div class="it"><span class="lnk">' +
    branchHTML(it.w) +
    '</span>' +
    '<button class="lsnip" aria-label="' +
    tx('Snip unfinished task from plan') +
    '" title="' +
    tx('Snip task') +
    '">' +
    SCISSORS +
    '</button>' +
    '<span class="crn"></span><span class="fade"></span><span class="rail"></span>' +
    '<span class="swz" aria-hidden="true">' +
    SWZ +
    '</span>' +
    resizeHandlesHTML(it) +
    '<button class="h" aria-label="' +
    tx('Reorder unfinished task (drag, or use arrow keys)') +
    '">' +
    GRIP +
    '<span class="vwz" aria-hidden="true">' +
    VWZ +
    '<i></i>' +
    VWZ +
    '</span></button>' +
    '<div class="nm">' +
    '<button class="pplus" aria-haspopup="dialog" aria-expanded="false" aria-label="' +
    tx('Choose what the new task is') +
    '">' +
    '<span class="pplusIc">' +
    PLUS +
    '</span><span class="pplusLbl">' +
    tx('new task') +
    '</span></button>' +
    '<button class="px" aria-label="' +
    tx('Remove unfinished task') +
    '" title="' +
    tx('Remove') +
    '">✕</button>' +
    '</div>' +
    '<div class="tm" data-tip="' +
    tx('{n} min', { n: it.m }) +
    '">' +
    (time ? '<b>' + time + '</b>' : '') +
    '<span class="ln">' +
    it.m +
    'm</span></div>' +
    '</div></div>'
  )
}

/** Free time: no leaf, just a faint band over its hours (spine/free.css). A tap says what it was. */
function freeRowHTML(it: Item, start: number | undefined) {
  const when = start === undefined ? '' : hm(start) + '–' + hm(start + dur(it) * 60_000)
  return (
    '<div class="row freeRow" data-id="' +
    esc(it.id) +
    '"><button type="button" class="freeW" aria-label="' +
    esc(title(it) + ' ' + when + ': ' + tx('say what you did')) +
    '"><span>' +
    (it.ic ? '<i class="ic" aria-hidden="true">' + esc(it.ic) + '</i> ' : '') +
    esc(title(it)) +
    '</span><b>' +
    when +
    '</b></button></div>'
  )
}

export function rowHTML(
  it: Item,
  p: ReturnType<typeof project>,
  c: Item | null | undefined,
  ix: number,
  gpos?: GroupPos,
  warn?: ReturnType<typeof pinIssues>[string],
) {
  const draft = !!it.draft,
    done = !draft && it.status === 'done',
    isC = !draft && !!(c && c.id === it.id),
    isR = !draft && isRep(it),
    minor = it.w === 'minor',
    side = sideForItem(it, ix, autoSideId(S.set.autoSide)),
    ld = lastDone(),
    // in Edit any finished one can be opened again
    locked = done && ld && ld.id !== it.id && !editing(),
    dev = !!S.set.dev,
    play = isPlay(),
    past = isPastInEdit(it, p.map, Date.now(), play),
    pastDay = isViewingPast(),
    // the plan can be changed here (edit mode, not finished, not a day that is over: past days are view-only)
    ed = !done && !play && !pastDay
  const time = done
    ? it.doneAbout
      ? partName(it.doneAbout)
      : it.early && !pastDay
        ? tx('earlier')
        : it.doneAt
          ? about(it, 'e') + hm(it.doneAt)
          : tx('done')
    : pastDay
      ? tx('not done')
      : isC
        ? t('nowRoot')
        : (it.around && !it.at ? '~' : '') + hm(it.at ?? p.map[it.id]) // a fixed time shows as it is; `warn` says when it can't be kept
  const tier = tierOf(it, findModule(moduleIdOf(it))?.rarity)

  if (!done && isFreeTime(it)) return freeRowHTML(it, p.map[it.id])
  if (draft) return draftRowHTML(it, side, tier, past, play, time, p.map[it.id])

  const nR = it.reps || 0,
    rsAll = isR ? rest(it) : 0
  // with reps: remaining rests between undone reps, e.g. 3×25m (+ rests · 10m); none after the last rep
  const remRest = isR ? restMinutesLeft(it, rsAll, inRep(it)) : 0
  const len = isR
    ? nR +
      '×' +
      it.m +
      'm' +
      (remRest > 0 ? ' <i class="rsum">(' + tx('+ rests · {n}m', { n: remRest }) + ')</i>' : '')
    : esc(lenText(it))
  const guess = !!it.prioGuess && !done && !pastDay
  const hasC = hasChecks(it)
  const taskTp = typeOf(it)
  const isCnt = !draft && taskTp === 'counter'
  const showRepCtl = ed && !hasC && !isCnt && (it.w === 'major' || it.w === 'xl' || (isR && !minor))
  const repEd = showRepCtl && isRepEditing(it.id)
  const own = isR
    ? repSubsHTML(it, p.map[it.id], isC, done, dev, play)
    : isCnt
      ? counterSubsHTML(it, done, pastDay)
      : hasC
        ? checkSubsHTML(it, done)
        : ''
  // what is done during it is tucked under it too, after its own sets or steps
  const kids = insideHTML(it),
    subs = !kids
      ? own
      : own
        ? own.replace(/<\/div>$/, kids + '</div>')
        : '<div class="subs">' + kids + '</div>'
  const vals = valueText(it)
  const tag = tagOf(S.set.tags, it)
  const typeMeta = TYPE_META[taskTp]
  const typeTag =
    taskTp === 'counter'
      ? '<span class="tbadge tb-counter">' +
        typeMeta.mark +
        ' ' +
        counterOf(it).count +
        '/' +
        counterOf(it).goal +
        (counterOf(it).unit ? ' ' + esc(counterOf(it).unit) : '') +
        '</span>'
      : taskTp === 'sets'
        ? '<span class="tbadge tb-sets">' +
          typeMeta.mark +
          ' ' +
          repsDoneOf(it) +
          '/' +
          (it.reps || 0) +
          '</span>'
        : taskTp === 'tick'
          ? '<span class="tbadge tb-tick">' + typeMeta.mark + ' ' + esc(tx('tick')) + '</span>'
          : ''
  const ic = it.ic ? '<span class="ic" aria-hidden="true">' + esc(it.ic) + '</span>' : ''
  // the time's hover note: its length, and its reps and the rest between them
  const tmTip = isR
    ? nR +
      ' × ' +
      tx('{n} min', { n: it.m }) +
      (nR > 1 && rsAll ? ' · ' + tx('{n} min rest between sets', { n: rsAll }) : '') +
      ' · ' +
      tx('{n} min in all', { n: totalMinutes(it, rsAll) })
    : tx('{n} min', { n: it.m })
  return (
    '<div class="row ' +
    side +
    (it.w === 'xl' ? ' xl' : it.w === 'major' ? ' big' : '') +
    (done ? ' done' : pastDay ? ' missed' : '') +
    (isC ? ' cur' : '') +
    (past ? ' past' : '') +
    (typeof it.at === 'number' && !done ? ' pinned' : '') +
    (warn && !done ? ' pinBad' : '') +
    (it.k === 'qx' && !done ? ' quake' : '') +
    (atNight(done ? it.doneAt : p.map[it.id]) ? ' night' : '') +
    (minor ? ' minor' : '') +
    (isLeisure(it) ? ' leis' : '') +
    (locked ? ' locked' : '') +
    (repEd ? ' repEdit' : '') +
    '" data-id="' +
    esc(it.id) +
    '" data-type="' +
    taskTp +
    '" data-tier="' +
    tier +
    '"' +
    (gpos ? ' data-gpos="' + gpos + '"' : '') +
    (gpos && it.groupId ? ' data-gid="' + esc(it.groupId) + '"' : '') +
    gridStyle(it) +
    '>' +
    breakHTML(it, done, play) +
    (gpos ? '<span class="grail" aria-hidden="true"></span>' : '') +
    '<span class="node"></span><div class="it"><span class="lnk">' +
    branchHTML(it.w) +
    '</span>' +
    (ed || (done && !play && !pastDay)
      ? '<button class="lsnip" aria-label="' +
        tx('Remove {name}', { name: esc(title(it)) }) +
        '" title="' +
        tx('Snip task') +
        '">' +
        SCISSORS +
        '</button>'
      : '') +
    '<span class="crn"></span><span class="fade"></span><span class="rail"></span>' +
    (ed ? '<span class="swz" aria-hidden="true">' + SWZ + '</span>' : '') +
    (ed ? resizeHandlesHTML(it) : '') +
    (play || pastDay
      ? '<span class="h" aria-hidden="true"></span>'
      : '<button class="h" aria-label="' +
        tx(done ? '{name} (drag down to untick)' : 'Reorder {name} (drag, or use the arrow keys)', {
          name: esc(title(it)),
        }) +
        '">' +
        GRIP +
        (ed ? '<span class="vwz" aria-hidden="true">' + VWZ + '<i></i>' + VWZ + '</span>' : '') +
        '</button>') +
    '<div class="nm">' +
    (ed
      ? '<button class="tt hd" aria-label="' +
        tx('Edit {name}', { name: esc(title(it)) }) +
        ' (' +
        esc(tmTip) +
        ')">' +
        // only with an icon: an empty frame looks like a box to tick
        (ic ? '<span class="icw">' + ic + COG + '</span>' : '') +
        '<span class="tn">' +
        esc(info(it).t) +
        '</span></button>' +
        // the tag under the icon: hide empty "+ tag" when AI detail values are already shown
        (it.tag || !vals
          ? '<button type="button" class="ttag' +
            (it.tag ? ' on' : '') +
            '" aria-label="' +
            (it.tag
              ? tx('Tag: {tag} (change)', { tag: esc(tag!.t) })
              : tx('Add a tag to {name}', { name: esc(title(it)) })) +
            '">' +
            (tag ? esc(tag.t) + (tag.u ? ' ↗' : '') : tx('+ tag')) +
            '</button>'
          : '')
      : '<button class="tt hd" aria-label="' +
        tx('Open {name}', { name: esc(title(it)) }) +
        '">' +
        (ic ? '<span class="icw">' + ic + '</span>' : '') +
        '<span class="tn">' +
        esc(info(it).t) +
        '</span></button>' +
        (tag
          ? tag.u
            ? '<a class="ttag on" href="' +
              esc(tag.u) +
              '" target="_blank" rel="noopener">' +
              esc(tag.t) +
              ' ↗</a>'
            : '<span class="ttag on">' + esc(tag.t) + '</span>'
          : '')) +
    '<button type="button" class="rtag' +
    (guess ? ' guess' : '') +
    '" aria-label="' +
    esc(
      guess
        ? tx('{name}, guessed by the AI: tap if that is right', { name: tx(rarityDef(tier).hint) })
        : tx('{name}: change the colour', { name: tx(rarityDef(tier).hint) }),
    ) +
    '" title="' +
    esc(tx(rarityDef(tier).hint)) +
    '">' +
    esc(guess ? tx(rarityDef(tier).hint) + '?' : tx(rarityDef(tier).name)) +
    '</button>' +
    typeTag +
    (firstOfBlock(it) ? '<span class="gtag btag">' + esc(it.block!) + '</span>' : '') +
    (it.group
      ? !play && gpos
        ? '<span class="gtagw"><span class="gtag">' +
          esc(it.group) +
          '</span><button type="button" class="gsep" aria-label="' +
          tx('Take {name} out of {group}', { name: esc(title(it)), group: esc(it.group) }) +
          '" title="' +
          tx('Separate from group') +
          '">' +
          UNLINK +
          '</button></span>'
        : '<span class="gtag">' + esc(it.group) + '</span>'
      : '') +
    (hasC
      ? '<span class="ctag' +
        (done || checksDone(it) === it.checks!.length ? ' ok' : '') +
        '">' +
        checksDone(it) +
        '/' +
        it.checks!.length +
        '</span>'
      : '') +
    (vals ? '<small class="tv">' + esc(vals) + '</small>' : '') +
    pinWarningHTML(done ? undefined : warn, ed) +
    (done || minor
      ? ''
      : '<i class="dd" style="width:' +
        Math.min(36, Math.round(totalMinutes(it, rest(it)) / 5)) * 7 +
        'px"></i>') +
    '</div>' +
    (done || play
      ? '<div class="tm"><b>' +
        time +
        '</b><span class="ln">' +
        (done && !isCnt ? (isR ? len + ' ' : '') + tookHTML(it) : len) +
        '</span></div>'
      : '<div class="tm" data-tip="' +
        esc(tmTip) +
        '"><b class="tmT" tabindex="0" role="button" aria-label="' +
        tx('Start time {t}: type a new one', { t: time }) +
        '">' +
        time +
        '</b><span class="ln lnD" tabindex="0" role="button" aria-label="' +
        tx('Length: type a new one') +
        '">' +
        len +
        '</span></div>') +
    // ticking is a play action: an open leaf has an empty box there. The plan only shows a tick to take back, unless
    // developer ticks are on
    ((done || dev || (play && it.status === 'todo' && !it.draft && !isFreeTime(it))) && !pastDay
      ? '<button class="tick" aria-label="' +
        tx(
          done
            ? locked
              ? '{name}: finished (only the latest can be undone)'
              : 'Undo {name}'
            : 'Mark {name} done',
          { name: esc(title(it)) },
        ) +
        '"' +
        (locked ? ' aria-disabled="true"' : '') +
        '>' +
        TICK +
        '</button>'
      : '') +
    '</div>' +
    subs +
    // underneath the leaf (edit mode): + to add the next activity (centred) and rep + − at the outer bottom edge.
    // The last real leaf always has the +, even when it is finished.
    (!play && !pastDay && (ed || it.id === lastVisId())
      ? '<div class="lfoot"><button class="ins" aria-label="' +
        tx('Add after {name}', { name: esc(title(it)) }) +
        '"><i>+</i> ' +
        esc(tx('next task')) +
        '</button>' +
        (ed && !kids ? addInButton(it, 'leafIn') : '') +
        (showRepCtl ? repControlsHTML(it, isR, nR, repEd) : '') +
        '</div>'
      : '') +
    '</div>'
  )
}

/** The first task of a part of the day carries its name. */
function firstOfBlock(it: Item) {
  if (!it.block) return false
  const vis = topLevel(D().items).filter(i => i.status !== 'dropped')
  return vis[vis.indexOf(it) - 1]?.block !== it.block
}
