// The "Add something" sheet.
import type { Module } from '../../core/format'
import type { CardTpl, Size } from '../../core/types'
import { DEF, EXTRAS, GAPS, GENERAL, MINS, RESTS } from '../../core/content'
import { D, dayWord, dur, gap, isViewingToday, mkFrom, restDef, title, viewDate } from '../../core/plan'
import { sizeAllowsReps } from '../../core/reps'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { atDate, hm } from '../../core/time'
import { esc, q } from '../../core/util'
import { moduleTemplate, userModule, userModules } from '../../core/modules'
import {
  CORE_ID_SET,
  TYPE_META,
  applyTemplateExtras,
  coreModules,
  moduleType,
  type CardTplV2,
  type ModuleV2,
} from '../taskMeta'
import { advance } from '../spine/actions'
import { openImport } from '../io/io'
import { openModule, openModules } from '../modules/modules'
import { openPlans } from '../plans/plans'
import { closePopover, openPopover, visibleAnchor } from './popover'
import { bindPressGroup, bindSheetTabs, chipRow, closeSheet, sheet, stepper } from './sheet'
import { t as label, tx } from '../settings/lang'

const SIZE_LAB: Record<Size, string> = { minor: 'small', mid: 'medium', major: 'big', xl: 'anchor' }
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
const keyOf = (t: CardTpl) => (t.k && DEF[t.k] ? t.k : 't:' + t.t)

const modToTpl = (m: ModuleV2): CardTplV2 => ({
  ...moduleTemplate(m),
  type: moduleType(m),
  goal: m.goal,
  unit: m.unit,
})

/**
 * What can be added: Core activities first, then other built-ins, then your own modules and quick tasks.
 * Activities already on today's plan stay available (marked in `onDay`) so you can add an activity twice.
 */
export function addChoices() {
  const onDay = new Set(
    D()
      .items.filter(i => i.status !== 'dropped' && !i.draft)
      .map(i => (i.k !== 'c' && DEF[i.k] ? i.k : 't:' + title(i))),
  )
  const core = coreModules().map(modToTpl)
  const seen = new Set(core.map(keyOf))
  const once = (t: CardTpl | null): t is CardTpl => !!t && !seen.has(keyOf(t)) && !!seen.add(keyOf(t))
  const moreBuiltins = GENERAL.map(asTpl)
    .concat(EXTRAS.map(x => (userModule(x.id!) ? modToTpl(userModule(x.id!) as ModuleV2) : x)))
    .filter(once)
  const gen = core.concat(moreBuiltins)
  const mods = (userModules() as ModuleV2[])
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

/** Add a leaf from a template, right after afterId (or at the end; ADD_EARLIER prepends and shifts planStart back). */
export function addTemplate(t: CardTpl, afterId?: string) {
  const d = D(),
    it = applyTemplateExtras(mkFrom(t, new Set(d.items.map(i => i.id))), t as CardTplV2)
  // alternating sides come from each leaf's place in the list: pin them first, so adding one doesn't swap the
  // leaves below it over to the other side
  if (!S.set.autoSide || S.set.autoSide === 'alt')
    d.items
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
    else d.items.push(it)
    if (addAt && !afterId) it.at = addAt
    addAt = undefined
  }
  S.justDone.add('')
  advance()
  save()
  return it
}

const needsReps = (t: CardTpl) => t.k === 'read' // Reading is reps by nature
const lenAtSize = (t: CardTpl, w: Size) => {
  const v = t as CardTplV2
  if (v.type === 'counter' && v.goal) return v.goal + (v.unit ? ' ' + v.unit : '') + ' · ' + t.m + 'm'
  const r = sizeAllowsReps(w) ? t.reps : undefined
  return (r ? r + '×' : '') + tx('{n} min', { n: t.m })
}

/** A template at the chosen size: small drops the reps (it is one task). */
function sizedTemplate(t: CardTpl, w: Size): CardTpl {
  const o: CardTplV2 = Object.assign({}, t, { w })
  if (!sizeAllowsReps(w) || !o.reps) {
    delete o.reps
    delete o.rest
    if (o.type === 'sets') o.type = 'timer'
  }
  return o
}

function addTileHTML(x: CardTpl, i: number, w: Size, onDay?: Set<string>) {
  const v = x as CardTplV2
  const tp = v.type || (v.goal ? 'counter' : v.reps ? 'sets' : 'timer')
  const mark = TYPE_META[tp]?.mark || ''
  const already = onDay?.has(keyOf(x))
  return (
    '<div class="tile" data-i="' +
    i +
    '" data-type="' +
    tp +
    '"><button class="ta" data-i="' +
    i +
    '"><b>' +
    (x.ic ? esc(x.ic) + ' ' : '') +
    esc(x.t) +
    (already ? ' <em class="ton">' + tx('on day') + '</em>' : '') +
    '</b><span class="tl">' +
    (mark ? mark + ' ' : '') +
    lenAtSize(x, w) +
    '</span></button><button class="tx" data-i="' +
    i +
    '" aria-expanded="false" aria-label="' +
    tx('Details for {name}', { name: esc(x.t) }) +
    '">' +
    CHEV +
    '</button></div>'
  )
}

function addSheetHTML(
  activeTab: 'general' | 'create',
  w: Size,
  core: CardTpl[],
  moreBuiltins: CardTpl[],
  yours: CardTpl[],
  onDay: Set<string>,
) {
  const genCount = core.length + moreBuiltins.length
  return (
    '<div class="addtabs" role="tablist" aria-label="' +
    tx('Add activity') +
    '">' +
    '<button role="tab" id="atGen" data-tab="general" aria-selected="' +
    (activeTab === 'general') +
    '" aria-controls="apGen" tabindex="' +
    (activeTab === 'general' ? 0 : -1) +
    '">' +
    tx('General') +
    '</button>' +
    '<button role="tab" id="atOwn" data-tab="create" aria-selected="' +
    (activeTab === 'create') +
    '" aria-controls="apOwn" tabindex="' +
    (activeTab === 'create' ? 0 : -1) +
    '">' +
    tx('Create your own') +
    '</button>' +
    '</div>' +
    '<div class="lab">' +
    tx('1 · size') +
    '</div>' +
    chipRow('aW', ['minor', 'mid', 'major', 'xl'], w, v => tx(SIZE_LAB[v as Size])) +
    '<p class="hint" id="aWh">' +
    tx(SIZE_HINT.mid) +
    '</p>' +
    '<div class="addpanel" role="tabpanel" id="apGen" aria-labelledby="atGen"' +
    (activeTab === 'general' ? '' : ' hidden') +
    '><div class="lab">' +
    tx('2 · core activities') +
    '</div>' +
    '<div class="tiles">' +
    core.map((x, i) => addTileHTML(x, i, w, onDay)).join('') +
    '</div>' +
    (moreBuiltins.length
      ? '<details class="addMore"><summary>' +
        tx('More built-in') +
        ' (' +
        moreBuiltins.length +
        ')</summary><div class="tiles">' +
        moreBuiltins.map((x, i) => addTileHTML(x, core.length + i, w, onDay)).join('') +
        '</div></details>'
      : '') +
    '<div class="opts"><button class="p" id="cCustom">' +
    tx('+ Create custom activity') +
    '<small>' +
    tx('name, icon, length and sets · saved to your activities') +
    '</small></button><button id="cGrp">' +
    '◫ ' +
    tx('Drop a group or saved plan') +
    '<small>' +
    tx('e.g. Morning routine, Focus block, or your saved plans') +
    '</small></button><button id="cImp">' +
    tx('Paste a plan from an AI') +
    '<small>' +
    tx('a .doneby.json file or its text') +
    '</small></button></div></div>' +
    '<div class="addpanel" role="tabpanel" id="apOwn" aria-labelledby="atOwn"' +
    (activeTab === 'create' ? '' : ' hidden') +
    '><div class="opts"><button class="p" id="cNewMod">' +
    tx('+ New activity') +
    '<small>' +
    tx('set icon, length, sets, details to track & quick links') +
    '</small></button></div>' +
    '<div class="lab">' +
    tx('your activities') +
    '</div>' +
    (yours.length
      ? '<div class="tiles">' +
        yours.map((x, i) => addTileHTML(x, genCount + i, w, onDay)).join('') +
        '</div>'
      : '<p class="hint">' + tx('Activities you create or tasks you add below appear here.') + '</p>') +
    '<div class="lab">' +
    tx('quick one-off activity') +
    '</div><div class="fld"><input id="cT" placeholder="' +
    tx('Name') +
    '" aria-label="' +
    tx('Activity name') +
    '"><input id="cM" type="number" inputmode="numeric" value="30" min="1" step="5" aria-label="' +
    tx('Minutes') +
    '"><span aria-hidden="true">' +
    tx('min') +
    '</span></div>' +
    '<div class="opts"><button class="p" id="cA">' +
    tx('Add to {day}', { day: tx(dayWord()) }) +
    '</button><button id="cAllMods">' +
    tx('Edit all activities') +
    '<small>' +
    tx('built-in and yours, export or import') +
    '</small></button></div></div>' +
    '<div class="opts"><button id="cx">' +
    tx('Cancel') +
    '</button></div>'
  )
}

/** Expand inline tile details (length, reps, rest, break before) under the chosen tile. */
function renderTileDetails(root: HTMLElement, t: CardTpl, i: number, w: Size, add: (tpl: CardTpl) => void) {
  root.querySelector('.tdet')?.remove()
  root.querySelectorAll('.tx').forEach(x => x.setAttribute('aria-expanded', 'false'))
  const el = q('.tile[data-i="' + i + '"]', root)
  if (!el || el.classList.contains('off')) return
  const cfg = sizedTemplate(t, w)
  const len = stepper(tx(cfg.reps ? 'each set' : 'length'), cfg.m, MINS, 1, tx('min'), v => (cfg.m = v))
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
    '</b><span>' +
    tx(SIZE_LAB[w]) +
    '</span></div>' +
    (t.d ? '<p class="hint">' + esc(t.d) + '</p>' : '') +
    '<div id="tdL">' +
    len.h +
    '</div>' +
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
    '</div><button class="p" id="tdA">' +
    tx('Add {name}', { name: esc(t.t) }) +
    '</button>'
  el.after(det)
  q('.tx', el).setAttribute('aria-expanded', 'true')
  len.bind(q('#tdL', det))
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
  q('#tdA', det).onclick = () => add(cfg)
  det.scrollIntoView({ block: 'nearest', behavior: S.RM ? 'auto' : 'smooth' })
}

function bindQuickOneOff(root: HTMLElement, getW: () => Size, add: (tpl: CardTpl) => void) {
  q('#cA', root).onclick = () => {
    const t = q<HTMLInputElement>('#cT', root).value.trim()
    if (!t) {
      q('#cT', root).focus()
      return
    }
    const o: CardTpl = {
      t,
      m: Math.max(1, parseInt(q<HTMLInputElement>('#cM', root).value) || 30),
      w: getW(),
      ic: '',
    }
    S.set.lib = (S.set.lib || [])
      .filter(x => typeof x === 'string' || x.t.toLowerCase() !== t.toLowerCase())
      .concat([o])
    saveSet()
    add(Object.assign({ extra: true }, o))
  }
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

/** The Add thinking-box: two tabs — General, and Create your own. With `afterId`, the new leaf goes right after that one. */
export function openAdd(
  afterId?: string,
  anchorOrTab?: HTMLElement | 'general' | 'create' | null,
  tabArg: 'general' | 'create' = 'general',
) {
  const initialTab: 'general' | 'create' =
    anchorOrTab === 'general' || anchorOrTab === 'create' ? anchorOrTab : tabArg
  const anchor =
    anchorOrTab === undefined || anchorOrTab === 'general' || anchorOrTab === 'create'
      ? defaultAddAnchor(afterId)
      : visibleAnchor(anchorOrTab)

  const earlier = afterId === ADD_EARLIER
  addAt = pickedAt
  pickedAt = undefined
  const afterIt = afterId && !earlier ? D().items.find(i => i.id === afterId) : undefined
  const { core, moreBuiltins, gen, mods, lib, onDay } = addChoices()
  const yours = mods.concat(lib)
  const pool = gen.concat(yours)
  // size comes first and applies to whatever is added: small = one task (no reps), medium, big (reps)
  let w: Size = 'mid'
  let open: number | null = null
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
    maxHeight: 560,
    className: 'addPop',
    html: addSheetHTML(initialTab, w, core, moreBuiltins, yours, onDay),
  })

  const add = (t: CardTpl) => {
    const it = addTemplate(t, afterId)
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
  const openDetails = (i: number) => {
    open = i
    renderTileDetails(root, pool[i], i, w, add)
  }

  bindSheetTabs<'general' | 'create'>(() => {
    root.querySelector('.tdet')?.remove()
    root.querySelectorAll('.tx').forEach(x => x.setAttribute('aria-expanded', 'false'))
    open = null
  }, root)

  /** Tiles follow the chosen size: reps only where the size has them; Reading needs medium or big. */
  const paint = () => {
    q('#aWh', root).textContent = tx(SIZE_HINT[w])
    root.querySelectorAll<HTMLElement>('.tile').forEach(el => {
      const t = pool[+el.dataset.i!],
        off = !sizeAllowsReps(w) && needsReps(t)
      el.classList.toggle('off', off)
      q<HTMLButtonElement>('.ta', el).disabled = off
      q('.tl', el).textContent = off ? tx('has sets: needs medium or big') : lenAtSize(t, w)
    })
    if (open != null) openDetails(open)
  }
  bindPressGroup(
    '#aW button',
    b => {
      w = b.dataset.v as Size
      paint()
    },
    root,
  )
  root
    .querySelectorAll<HTMLElement>('.tiles .ta')
    .forEach(b => (b.onclick = () => add(sizedTemplate(pool[+b.dataset.i!], w))))
  root.querySelectorAll<HTMLElement>('.tiles .tx').forEach(
    b =>
      (b.onclick = () => {
        const i = +b.dataset.i!
        if (open === i) {
          root.querySelector('.tdet')?.remove()
          b.setAttribute('aria-expanded', 'false')
          open = null
          return
        }
        openDetails(i)
      }),
  )
  bindQuickOneOff(root, () => w, add)
  q('#cNewMod', root).onclick = () => {
    closePopover(false)
    openModule(undefined, { afterId, onBack: () => openAdd(afterId, anchor, 'create') })
  }
  q('#cCustom', root).onclick = () => {
    closePopover(false)
    openModule(undefined, { afterId, onBack: () => openAdd(afterId, anchor, 'general') })
  }
  q('#cAllMods', root).onclick = () => {
    closePopover(false)
    openModules()
  }
  q('#cGrp', root).onclick = () => openPlans('groups', anchor, afterId)
  q('#cImp', root).onclick = () => {
    closePopover(false)
    openImport()
  }
  q('#cx', root).onclick = () => closePopover()
}
