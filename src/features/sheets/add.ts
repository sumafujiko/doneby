// The Add sheet: "What do you want to do?" and one box. Typing asks how long; below are things to pick instead. Size and
// the rest are details nobody has to touch.
import { bindStateTiles, stateTiles } from '../states/states'
import { bindTrackerTiles, trackerLabel, trackerTiles } from '../trackers/logIt'
import { addAtEnd } from '../../core/addPlace'
import { topLevel } from '../../core/inside'
import type { Module } from '../../core/format'
import type { CardTpl, Item, Size } from '../../core/types'
import { DEF, EXTRAS, GAPS, GENERAL, MINS, RESTS } from '../../core/content'
import {
  deriveRecent,
  filterActivities,
  groupActivities,
  recordRecent,
  templateId,
  toggleFavourite,
} from '../../core/library'
import { D, dayWord, dur, gap, isViewingToday, mkAll, restDef, title, viewDate } from '../../core/plan'
import { sizeAllowsReps } from '../../core/reps'
import { S } from '../../core/state'
import { isUsual, lengthOf, withUsual } from '../../core/usual'
import { mountUsual } from '../usual'
import { listDays, save, saveSet } from '../../core/store'
import { atDate, hm } from '../../core/time'
import { esc, q } from '../../core/util'
import { parseQuick, spokenLength, stemOf } from '../../core/quick'
import { moduleIdOf, moduleTemplate, userModule, userModules } from '../../core/modules'
import { CORE_ID_SET, TYPE_META, coreModules } from '../taskMeta'
import { pastePlan, readClip } from '../io/io'
import { openModule, openModules } from '../modules/modules'
import { openPlans } from '../plans/plans'
import { expandGroupTemplates } from '../../core/plans'
import { insideText, saidTpl, splitTyped } from '../details/details'
import { closePopover, openPopover, visibleAnchor } from './popover'
import { bindPressGroup, chipRow, closeSheet, sheet, stepper } from './sheet'
import { pickTiles, sizeArt, tile } from './tile'
import { t as label, tx } from '../settings/lang'

const SIZE_LAB: Record<Size, string> = { minor: 'small', mid: 'medium', major: 'big', xl: 'extra big' }
const SIZE_HINT: Record<Size, string> = {
  minor: 'small · a quick thing, no sets',
  mid: 'medium · the usual',
  major: 'big · one of the main things today, can have sets',
  xl: 'anchor · the one thing the day is about',
}
/** A pixel chevron: open the details. */
const CHEV =
  '<svg viewBox="0 0 7 4" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="0" width="2" height="1"/><rect x="5" y="0" width="2" height="1"/><rect x="1" y="1" width="2" height="1"/><rect x="4" y="1" width="2" height="1"/><rect x="2" y="2" width="3" height="1"/><rect x="3" y="3" width="1" height="1"/></svg>'

/** Turn a module id, a built-in key or a template into a template (null if it is gone). */
const asTpl = (x: string | CardTpl): CardTpl | null =>
  typeof x === 'string'
    ? userModule(x)
      ? moduleTemplate(userModule(x)!)
      : DEF[x]
        ? { k: x, t: DEF[x].t, m: DEF[x].m, w: DEF[x].w, ic: DEF[x].ic, reps: DEF[x].reps, d: DEF[x].d }
        : null
    : x
const keyOf = (t: CardTpl) => (t.k && DEF[t.k] ? t.k : t.id || t.k || 't:' + t.t)

const modToTpl = (m: Module): CardTpl => moduleTemplate(m)

/**
 * What can be added: Core activities first, then other built-ins, then your own modules and quick tasks.
 * Activities already on today's plan stay available (marked in `onDay`) so you can add an activity twice.
 */
export function addChoices() {
  const onDay = new Set(
    D()
      .items.filter(i => i.status !== 'dropped' && !i.draft)
      .map(i => (i.k && i.k !== 'c' ? i.k : 't:' + title(i))),
  )
  const core = coreModules().map(modToTpl)
  const seen = new Set(core.map(keyOf))
  const once = (t: CardTpl | null): t is CardTpl => !!t && !seen.has(keyOf(t)) && !!seen.add(keyOf(t))
  const moreBuiltins = GENERAL.map(asTpl)
    .concat(EXTRAS.map(x => (userModule(x.id!) ? modToTpl(userModule(x.id!)!) : x)))
    .filter(once)
  const gen = core.concat(moreBuiltins)
  const mods = userModules()
    .filter(m => !CORE_ID_SET.has(m.id))
    .map(modToTpl)
    .filter(once)
  const lib = (S.set.lib || []).map(asTpl).filter(once)
  return { core, moreBuiltins, gen, mods, lib, onDay }
}

/** Special sentinel for adding an earlier (before-now) activity at the top of the 24h Edit timeline. */
export const ADD_EARLIER = '__earlier__'

/** A start time picked on the day's empty hours (spine/edges.ts), for the picker opened right after: the task starts there. */
let addAt: number | undefined, pickedAt: number | undefined
export const setAddAt = (t?: number) => (pickedAt = t)

/** Remember an activity as recently added (persisted & synced in Settings.recent). */
export function rememberRecentActivity(t: CardTpl) {
  const id = templateId(t)
  if (!id) return
  S.set.recent = recordRecent(S.set.recent, id)
  saveSet()
}

/** Add a leaf from a template, right after afterId (or at the end; ADD_EARLIER prepends and shifts planStart back). */
export function addTemplate(t: CardTpl, afterId?: string) {
  const d = D(),
    [it, ...kids] = mkAll(withUsual(t), new Set(d.items.map(i => i.id)))
  // alternating sides come from each leaf's place in the list: pin them first, so adding one doesn't swap the
  // leaves below it over to the other side
  if (!S.set.autoSide || S.set.autoSide === 'alt')
    topLevel(d.items)
      .filter(i => i.status !== 'dropped')
      .forEach((i, ix) => {
        if (!i.side) i.side = ix % 2 ? 'R' : 'L'
      })
  if (afterId === ADD_EARLIER) {
    const firstTodo = d.items.findIndex(i => i.status === 'todo')
    d.items.splice(firstTodo >= 0 ? firstTodo : 0, 0, it)
    const spanMin = dur(it) + (it.gb ?? gap())
    const vd = viewDate()
    const base =
      typeof d.planStart === 'number' && isFinite(d.planStart)
        ? d.planStart
        : isViewingToday()
          ? Date.now()
          : atDate('09:00', vd)
    const midnight = atDate('00:00', vd)
    d.planStart = addAt ?? Math.max(midnight, base - spanMin * 60000)
    addAt = undefined
  } else {
    const at = afterId ? d.items.findIndex(i => i.id === afterId) : -1
    if (at >= 0) d.items.splice(at + 1, 0, it)
    // a time that was picked says where it belongs; else before what is optional
    else if (addAt) d.items.push(it)
    else addAtEnd(d, [it], S.timer?.id.split('#')[0])
    if (addAt && !afterId) it.at = addAt
    addAt = undefined
  }
  if (kids.length) d.items.splice(d.items.indexOf(it) + 1, 0, ...kids)
  S.justDone.add('')
  rememberRecentActivity(t)
  save()
  return it
}

const needsReps = (t: CardTpl) => t.k === 'read' // Reading is reps by nature
const lenAtSize = (t: CardTpl, w: Size) => {
  const v = withUsual(t)
  if (v.type === 'counter' && v.goal) return v.goal + (v.unit ? ' ' + tx(v.unit) : '') + ' · ' + t.m + 'm'
  const r = sizeAllowsReps(w) ? t.reps : undefined
  return (r ? r + '×' : '') + tx(isUsual(v) ? 'usually {n} min' : '{n} min', { n: v.m })
}

/** A template at the chosen size: small drops the reps (it is one task). */
function sizedTemplate(t: CardTpl, w: Size): CardTpl {
  const o: CardTpl = Object.assign({}, t, { w })
  if (!sizeAllowsReps(w) || !o.reps) {
    delete o.reps
    delete o.rest
    if (o.type === 'sets') o.type = 'timer'
  }
  return o
}

const ownW = (t: CardTpl): Size => t.w || 'mid'

function addTileHTML(x: CardTpl, i: number, onDay?: Set<string>, favSet?: Set<string>) {
  const tp = x.type || (x.goal ? 'counter' : x.reps ? 'sets' : 'timer')
  const mark = TYPE_META[tp]?.mark || ''
  const id = templateId(x)
  const already = onDay?.has(keyOf(x)) || onDay?.has(id)
  const isFav = !!favSet?.has(id)
  return (
    '<div class="tile" data-i="' +
    i +
    '" data-aid="' +
    esc(id) +
    '" data-type="' +
    tp +
    '"><button type="button" class="ta" data-i="' +
    i +
    '"><b>' +
    (x.ic ? esc(x.ic) + ' ' : '') +
    esc(x.t) +
    (already ? ' <em class="ton">' + tx('on day') + '</em>' : '') +
    '</b><span class="tl">' +
    (mark ? mark + ' ' : '') +
    lenAtSize(x, ownW(x)) +
    '</span></button>' +
    '<button type="button" class="tfav' +
    (isFav ? ' on' : '') +
    '" data-aid="' +
    esc(id) +
    '" aria-pressed="' +
    isFav +
    '" aria-label="' +
    esc(tx(isFav ? 'Remove {name} from favourites' : 'Add {name} to favourites', { name: x.t })) +
    '">' +
    (isFav ? '★' : '☆') +
    '</button>' +
    '<button type="button" class="tx" data-i="' +
    i +
    '" aria-expanded="false" aria-label="' +
    tx('Details for {name}', { name: esc(x.t) }) +
    '">' +
    CHEV +
    '</button></div>'
  )
}

/** Things to pick: while typing what matches, else favourites, recent, yours, and the rest by kind. */
function buildLibraryListHTML(
  pool: CardTpl[],
  gen: CardTpl[],
  yours: CardTpl[],
  onDay: Set<string>,
  query: string,
): string {
  const indexById = new Map<string, number>()
  pool.forEach((t, idx) => indexById.set(templateId(t), idx))
  const favIds = S.set.favs || []
  const favSet = new Set(favIds)
  const tiles = (l: CardTpl[]) =>
    '<div class="tiles">' +
    l.map(t => addTileHTML(t, indexById.get(templateId(t))!, onDay, favSet)).join('') +
    '</div>'
  const byId = (ids: string[]) =>
    ids.map(id => pool.find(t => templateId(t) === id)).filter((x): x is CardTpl => !!x)
  const section = (name: string, l: CardTpl[]) =>
    l.length ? '<div class="lab libSec">' + name + '</div>' + tiles(l) : ''

  if (query) {
    const hits = matching(pool, query)
    return section(esc(tx('or one of these')), hits)
  }
  return (
    bundlesHTML() +
    (S.drafting
      ? ''
      : '<div class="lab libSec">' +
        esc(trackerLabel()) +
        '</div>' +
        trackerTiles() +
        '<div class="lab libSec">' +
        esc(tx('How the day is')) +
        '</div>' +
        stateTiles()) +
    section('★ ' + esc(tx('Favourites')), byId(favIds)) +
    section(esc(tx('Recent')), byId(deriveRecent(S.set.recent, listDays(), 6))) +
    section(esc(tx('your activities')), yours) +
    groupActivities(gen, templateId)
      .map(g => section(esc(tx(g.group)), g.items))
      .join('')
  )
}

/** What was kept with everything inside it: one tap puts it all on the day. */
const bundles = () => (S.set.groups || []).filter(g => g.bundle && g.items[0])
const bundlesHTML = () =>
  bundles().length
    ? '<div class="lab libSec">' +
      esc(tx('Bundles')) +
      '</div><div class="tiles bunTiles">' +
      bundles()
        .map(g => {
          const t = g.items[0]
          return (
            '<button type="button" class="ta bun" data-bun="' +
            esc(g.id) +
            '"><b>' +
            (g.icon ? esc(g.icon) + ' ' : '') +
            esc(g.name) +
            '</b><span class="tl">' +
            esc(insideText(t)) +
            '</span></button>'
          )
        })
        .join('') +
      '</div>'
    : ''
const matching = (pool: CardTpl[], query: string) =>
  filterActivities(
    pool,
    templateId,
    t => t.t,
    query,
    undefined,
    t => t.d,
  )

/** How long: the usual lengths, or as long as it takes (0). */
const LENGTHS = [10, 15, 30, 45, 60, 90, 0]
const SIZES: Size[] = ['minor', 'mid', 'major', 'xl']

/**
 * What was typed as a template: "Dentist 15:00" and "Call the bank 10 min" work too. The name of something you already
 * have is that activity, with its own length unless one was picked (`m`, 0 = as long as it takes).
 */
export function typedTask(
  text: string,
  /** `loose`: "+ Now", where "read for an hour" is said as one says it and nothing is kept to pick again. `look` only
   *  looks: names in it are not remembered yet. */
  o: { m?: number; w?: Size; loose?: boolean; look?: boolean } = {},
): { tpl: CardTpl; at?: string; known: boolean; saidLength: boolean } | null {
  const p = parseQuick(o.loose ? spokenLength(text) : text, false)
  if (!p) return null
  // "Walk with Sam, coffee" is Walk
  const { name, ...said } = splitTyped(p.t)
  p.t = name
  const { gen, mods, lib } = addChoices(),
    all = gen.concat(mods, lib),
    known =
      all.find(t => t.t.trim().toLowerCase() === p.t.toLowerCase()) ||
      (o.loose ? all.find(t => t.k === p.t.toLowerCase() || stemOf(t.t) === stemOf(p.t)) : undefined),
    m = o.m ?? p.m,
    tpl: CardTpl = known
      ? sizedTemplate(known, o.w || ownW(known))
      : { t: p.t, m: 30, w: o.w || 'mid', ic: '' }
  if (m === 0) tpl.kind = 'open'
  else if (m) {
    tpl.m = m
    tpl.kind = 'clock'
    tpl.typed = true
  }
  if (p.reps && sizeAllowsReps(tpl.w!)) tpl.reps = p.reps
  if (!known) tpl.extra = true
  if (!known && !o.loose) {
    // next time it is there to pick
    S.set.lib = (S.set.lib || [])
      .filter(x => typeof x === 'string' || x.t.toLowerCase() !== tpl.t.toLowerCase())
      .concat([{ ...tpl }])
    saveSet()
  }
  return {
    tpl: o.look ? tpl : saidTpl(tpl, said),
    at: p.at,
    known: !!known,
    saidLength: m !== undefined && !p.reps,
  }
}

/** How long what is being typed would get when nobody says: as `typedTask`, without adding or keeping anything. */
function typedLength(text: string): CardTpl {
  const p = parseQuick(text, false)
  if (p) p.t = splitTyped(p.t).name
  const { gen, mods, lib } = addChoices(),
    known = p && gen.concat(mods, lib).find(t => t.t.trim().toLowerCase() === p.t.toLowerCase())
  if (p?.m) return { t: p.t, m: p.m, typed: true }
  return withUsual(known ? sizedTemplate(known, ownW(known)) : { t: p?.t || '', m: 30 })
}

function addSheetHTML(pool: CardTpl[], gen: CardTpl[], yours: CardTpl[], onDay: Set<string>) {
  return (
    '<form class="adQ" id="adQ" novalidate><label for="cT">' +
    esc(tx('What do you want to do?')) +
    '</label><input id="cT" type="text" autocomplete="off" enterkeyhint="done" placeholder="' +
    esc(tx('e.g. Water the plants')) +
    '"><div id="adHow" hidden><div class="lab">' +
    esc(tx('How long?')) +
    '</div>' +
    chipRow('cLen', LENGTHS, 30, v => (v ? tx('{n} min', { n: v }) : tx('as long as it takes'))) +
    '<div id="cUs"></div>' +
    '<details class="addMore"><summary>' +
    esc(tx('More details')) +
    '</summary><div class="adDet"><label class="fld">' +
    esc(tx('Minutes')) +
    ' <input id="cM" type="number" inputmode="numeric" min="1" step="5" value="30"></label><div class="lab">' +
    esc(tx('size')) +
    '</div>' +
    pickTiles(
      'aW',
      SIZES.map(v => [v, tx(SIZE_LAB[v]), sizeArt(v)]),
      'mid',
    ) +
    '<p class="hint" id="aWh">' +
    esc(tx(SIZE_HINT.mid)) +
    '</p></div></details><button type="submit" class="p" id="cA">' +
    esc(tx('Add to {day}', { day: tx(dayWord()) })) +
    '</button></div></form><div id="aLibList">' +
    buildLibraryListHTML(pool, gen, yours, onDay, '') +
    '</div><div class="opts">' +
    tile(
      'cGrp',
      'saved',
      tx('Drop a group or saved plan'),
      tx('e.g. Morning routine, Focus block, or your saved plans'),
    ) +
    tile(
      'cNewMod',
      'pencil',
      tx('+ New activity'),
      tx('set icon, length, sets, details to track & quick links'),
    ) +
    tile('cAllMods', 'acts', tx('Edit all activities'), tx('built-in and yours, export or import')) +
    tile('cImp', 'robot', tx('Paste my plan'), tx('when your AI has given you one')) +
    '<button type="button" id="cx">' +
    tx('Cancel') +
    '</button></div>'
  )
}

/** Expand inline tile details (length, reps, rest, break before, and edit activity) under the chosen tile. */
function renderTileDetails(
  root: HTMLElement,
  t: CardTpl,
  i: number,
  w: Size,
  add: (tpl: CardTpl) => void,
  onEdit: (id: string) => void,
  anchorTile?: HTMLElement | null,
) {
  root.querySelector('.tdet')?.remove()
  root.querySelectorAll('.tx').forEach(x => x.setAttribute('aria-expanded', 'false'))
  const el = anchorTile || q('.tile[data-i="' + i + '"]', root)
  if (!el) return
  const cfg = withUsual(sizedTemplate(t, w))
  const modId = templateId(t)
  const len = stepper(tx(cfg.reps ? 'each set' : 'length'), cfg.m, MINS, 1, tx('min'), v => {
    cfg.m = v
    cfg.typed = true
  })
  const rst = stepper(
    label('restBetweenLab'),
    cfg.rest ?? restDef(),
    RESTS,
    0,
    tx('min'),
    v => (cfg.rest = v),
  )
  const brk = stepper(tx('break before it'), cfg.gb ?? gap(), GAPS, 0, tx('min'), v => (cfg.gb = v))
  const det = document.createElement('div')
  det.className = 'tdet'
  det.innerHTML =
    '<div class="tdh"><b>' +
    esc(t.t) +
    '</b></div>' +
    (t.d ? '<p class="hint">' + esc(t.d) + '</p>' : '') +
    '<div id="tdL">' +
    len.h +
    '</div><div id="tdU"></div>' +
    (sizeAllowsReps(w)
      ? '<div class="lab">' +
        tx('sets · 0 = off') +
        '</div>' +
        chipRow('tdR', needsReps(t) ? [1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5, 6], cfg.reps || 0) +
        '<div id="tdS"' +
        (cfg.reps ? '' : ' hidden') +
        '>' +
        rst.h +
        '</div>'
      : '<p class="hint">' + tx('small: one task, no sets') + '</p>') +
    '<div id="tdB">' +
    brk.h +
    '</div><div class="lab">' +
    tx('size') +
    '</div>' +
    pickTiles(
      'tdW',
      (needsReps(t) ? SIZES.slice(1) : SIZES).map(v => [v, tx(SIZE_LAB[v]), sizeArt(v)]),
      w,
    ) +
    '<p class="hint">' +
    tx(SIZE_HINT[w]) +
    '</p><div class="tdBtns"><button type="button" class="p" id="tdA">' +
    tx('Add {name}', { name: esc(t.t) }) +
    '</button>' +
    (!modId.startsWith('t:')
      ? '<button type="button" id="tdEdit">' + tx('Edit activity') + '</button>'
      : '') +
    '</div>'
  el.after(det)
  q('.tx', el).setAttribute('aria-expanded', 'true')
  len.bind(q('#tdL', det))
  const paintUsual = mountUsual(
    q('#tdU', det),
    () => ({
      activity: moduleIdOf({ k: cfg.k || 'c', t: cfg.t } as Item),
      sets: !!cfg.reps,
      m: cfg.m,
      filled: !cfg.typed && isUsual(cfg),
    }),
    v => renderTileDetails(root, { ...t, m: v, typed: true }, i, w, add, onEdit, el),
  )
  det.addEventListener('input', paintUsual)
  det.addEventListener('click', paintUsual)
  brk.bind(q('#tdB', det))
  const sd = q('#tdS', det)
  if (sd) rst.bind(sd)
  bindPressGroup(
    '#tdR button',
    b => {
      cfg.reps = +b.dataset.v! || undefined
      q('#tdS', det).hidden = !cfg.reps
    },
    det,
  )
  bindPressGroup(
    '#tdW button',
    b => {
      renderTileDetails(
        root,
        cfg.typed ? { ...t, m: cfg.m, typed: true } : t,
        i,
        b.dataset.v as Size,
        add,
        onEdit,
        el,
      )
      root.querySelector<HTMLElement>('#tdW [aria-pressed="true"]')?.focus({ preventScroll: true })
    },
    det,
  )
  q('#tdA', det).onclick = () => add(cfg)
  const edBtn = det.querySelector<HTMLButtonElement>('#tdEdit')
  if (edBtn) edBtn.onclick = () => onEdit(modId)
  det.scrollIntoView({ block: 'nearest', behavior: S.RM ? 'auto' : 'smooth' })
}

function defaultAddAnchor(afterId?: string): HTMLElement | null {
  if (afterId === ADD_EARLIER) {
    const pw = visibleAnchor(document.getElementById('preWakeAdd'))
    if (pw) return pw
  }
  if (document.body.classList.contains('play')) {
    const na =
      visibleAnchor(document.getElementById('nowAdd')) || visibleAnchor(document.getElementById('pAdd'))
    if (na) return na
  }
  const ea = visibleAnchor(document.getElementById('emptyAdd'))
  if (ea) return ea
  return visibleAnchor(document.getElementById('addBtn'))
}

/** The Add box. With `afterId`, the new leaf goes right after that one. */
export function openAdd(afterId?: string, at?: HTMLElement | null) {
  const anchor = at === undefined ? defaultAddAnchor(afterId) : visibleAnchor(at)
  const earlier = afterId === ADD_EARLIER
  addAt = pickedAt
  pickedAt = undefined
  const afterIt = afterId && !earlier ? D().items.find(i => i.id === afterId) : undefined
  const { gen, mods, lib, onDay } = addChoices()
  const yours = mods.concat(lib)
  const pool = gen.concat(yours)
  let open: number | null = null
  let openTileEl: HTMLElement | null = null
  const label = addAt
    ? tx('Add at {t}', { t: hm(addAt) })
    : earlier
      ? tx('Add earlier')
      : afterIt
        ? tx('Add after {name}', { name: title(afterIt) })
        : tx('Add to {day}', { day: tx(dayWord()) })

  if (!sheet.hidden) closeSheet()

  const root = openPopover(anchor, {
    id: 'add-popover',
    label,
    width: 420,
    maxHeight: 580,
    className: 'addPop',
    html: addSheetHTML(pool, gen, yours, onDay),
  })

  const add = (t: CardTpl, clock?: string) => {
    const it = addTemplate(t, afterId)
    if (clock) {
      it.at = atDate(clock, viewDate())
      save()
    }
    S.pendingRender = true
    closePopover()
    // show where it went: the end of the plan can be a long way down
    setTimeout(() => {
      const card = document.querySelector('#list > .row[data-id="' + CSS.escape(it.id) + '"] > .it')
      const r = card?.getBoundingClientRect()
      if (card && r && (r.top < 150 || r.bottom > innerHeight - 20))
        card.scrollIntoView({ block: 'center', behavior: S.RM ? 'auto' : 'smooth' })
    }, 280)
  }
  const back = () => openAdd(afterId, anchor)
  const editActivity = (modId: string) => {
    closePopover(false)
    openModule(modId, { afterId, onBack: back })
  }
  const closeDetails = () => {
    root.querySelector('.tdet')?.remove()
    root.querySelectorAll('.tx').forEach(x => x.setAttribute('aria-expanded', 'false'))
    open = null
    openTileEl = null
  }

  // ---- your own words ----
  const inp = q<HTMLInputElement>('#cT', root),
    how = q('#adHow', root),
    mins = q<HTMLInputElement>('#cM', root)
  let m: number | undefined, w: Size | undefined
  const typed = () => inp.value.trim()
  const list = q('#aLibList', root)
  const redraw = () => {
    closeDetails()
    how.hidden = !typed()
    paintLen()
    list.innerHTML = buildLibraryListHTML(pool, gen, yours, onDay, typed())
    bindTiles()
  }
  inp.oninput = redraw
  const paintLen = () => {
    const g = typedLength(typed()),
      now = m ?? (g.kind === 'open' ? 0 : g.m)
    root
      .querySelectorAll<HTMLElement>('#cLen button')
      .forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v! === now)))
    if (m === undefined) mins.value = String(g.m)
    // only when there is something to say: most of what is typed here is new
    const id = moduleIdOf({ k: g.k || 'c', t: g.t } as Item),
      host = q('#cUs', root)
    if (now && g.t && lengthOf(id, !!g.reps))
      mountUsual(
        host,
        () => ({ activity: id, sets: !!g.reps, m: m ?? g.m, filled: m === undefined && isUsual(g) }),
        v => {
          m = v
          paintLen()
        },
      )
    else host.innerHTML = ''
  }
  root.querySelectorAll<HTMLElement>('#cLen button').forEach(
    b =>
      (b.onclick = () => {
        m = +b.dataset.v!
        if (m) mins.value = String(m)
        paintLen()
      }),
  )
  mins.oninput = () => {
    m = Math.max(1, parseInt(mins.value) || 30)
    paintLen()
  }
  bindPressGroup(
    '#aW button',
    b => {
      w = b.dataset.v as Size
      q('#aWh', root).textContent = tx(SIZE_HINT[w])
    },
    root,
  )
  q<HTMLFormElement>('#adQ', root).onsubmit = e => {
    e.preventDefault()
    const r = typedTask(typed(), { m, w })
    if (r) add(r.tpl, r.at)
    else inp.focus()
  }

  // ---- or pick one ----
  const bindTiles = () => {
    bindStateTiles(list, () => closePopover(false))
    bindTrackerTiles(list, () => closePopover(false))
    list.querySelectorAll<HTMLElement>('[data-bun]').forEach(b => {
      b.onclick = () => {
        const g = bundles().find(x => x.id === b.dataset.bun)
        if (g) add(expandGroupTemplates(g)[0])
      }
    })
    list.querySelectorAll<HTMLElement>('.ta[data-i]').forEach(
      b =>
        (b.onclick = () => {
          const t = pool[+b.dataset.i!]
          add(sizedTemplate(t, ownW(t)))
        }),
    )
    list.querySelectorAll<HTMLElement>('.tile > .tx').forEach(
      b =>
        (b.onclick = () => {
          const i = +b.dataset.i!
          const tileEl = b.closest<HTMLElement>('.tile')
          const same = open === i && openTileEl === tileEl
          closeDetails()
          if (same) return
          open = i
          openTileEl = tileEl
          renderTileDetails(root, pool[i], i, ownW(pool[i]), add, editActivity, tileEl)
        }),
    )
    list.querySelectorAll<HTMLButtonElement>('.tfav').forEach(b => {
      b.onclick = e => {
        e.stopPropagation()
        S.set.favs = toggleFavourite(S.set.favs, b.dataset.aid!)
        saveSet()
        redraw()
      }
    })
  }
  bindTiles()
  q('#cNewMod', root).onclick = () => {
    closePopover(false)
    openModule(undefined, { afterId, onBack: back })
  }
  q('#cAllMods', root).onclick = () => {
    closePopover(false)
    openModules()
  }
  q('#cGrp', root).onclick = () => openPlans('groups', anchor, afterId)
  q('#cImp', root).onclick = () => {
    const clip = readClip()
    closePopover(false)
    pastePlan(clip)
  }
  q('#cx', root).onclick = () => closePopover()
  // on a phone the keyboard would cover the things to pick
  if (!matchMedia('(pointer: coarse)').matches) inp.focus({ preventScroll: true })
}
