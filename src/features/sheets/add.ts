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
import { advance } from '../spine/actions'
import { openImport } from '../io/io'
import { openModule, openModules } from '../modules/modules'
import { openPlans } from '../plans/plans'
import { closePopover, openPopover, visibleAnchor } from './popover'
import { bindPressGroup, bindSheetTabs, chipRow, closeSheet, sheet, stepper } from './sheet'

const SIZE_LAB: Record<Size, string> = { minor: 'small', mid: 'medium', major: 'big', xl: 'anchor' }
const SIZE_HINT: Record<Size, string> = {
  minor: 'small (routine) · 1–4 grid squares, one task, no reps',
  mid: 'medium (steady) · 5–8 grid squares, the usual',
  major: 'big (keystone) · 9–12 grid squares, supports reps',
  xl: 'anchor (xl) · 13–16 grid squares, defining pillar of the day',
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

/**
 * What can be added: the built-ins (general), your own modules, and the cards you typed in before (lib). Anything
 * already on today's plan is left out, and nothing appears twice.
 */
export function addChoices() {
  const have = new Set(
    D()
      .items.filter(i => i.status !== 'dropped' && !i.draft)
      .map(i => (i.k !== 'c' && DEF[i.k] ? i.k : 't:' + title(i))),
  )
  const fresh = (t: CardTpl | null): t is CardTpl => !!t && !have.has(keyOf(t))
  const gen = GENERAL.map(asTpl)
    .concat(EXTRAS.map(x => (userModule(x.id!) ? moduleTemplate(userModule(x.id!)!) : x)))
    .filter(fresh)
  const seen = new Set(gen.map(keyOf))
  const once = (t: CardTpl) => !seen.has(keyOf(t)) && !!seen.add(keyOf(t))
  const mods = userModules()
    .map(moduleTemplate as (m: Module) => CardTpl)
    .filter(fresh)
    .filter(once)
  const lib = (S.set.lib || []).map(asTpl).filter(fresh).filter(once)
  return { gen, mods, lib }
}

/** Special sentinel for adding an earlier (before-now) activity at the top of the 24h Edit timeline. */
export const ADD_EARLIER = '__earlier__'

/** A start time picked on the day's empty hours (spine/edges.ts), for the picker opened right after: the task starts there. */
let addAt: number | undefined, pickedAt: number | undefined
export const setAddAt = (t?: number) => (pickedAt = t)

/** Add a leaf from a template, right after afterId (or at the end; ADD_EARLIER prepends and shifts planStart back). */
export function addTemplate(t: CardTpl, afterId?: string) {
  const d = D(),
    it = mkFrom(t, new Set(d.items.map(i => i.id)))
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
  const r = sizeAllowsReps(w) ? t.reps : undefined
  return (r ? r + '×' : '') + t.m + ' min'
}

/** A template at the chosen size: small drops the reps (it is one task). */
function sizedTemplate(t: CardTpl, w: Size): CardTpl {
  const o: CardTpl = Object.assign({}, t, { w })
  if (!sizeAllowsReps(w) || !o.reps) {
    delete o.reps
    delete o.rest
  }
  return o
}

function addTileHTML(x: CardTpl, i: number, w: Size) {
  return (
    '<div class="tile" data-i="' +
    i +
    '"><button class="ta" data-i="' +
    i +
    '"><b>' +
    (x.ic ? esc(x.ic) + ' ' : '') +
    esc(x.t) +
    '</b><span class="tl">' +
    lenAtSize(x, w) +
    '</span></button><button class="tx" data-i="' +
    i +
    '" aria-expanded="false" aria-label="Details for ' +
    esc(x.t) +
    '">' +
    CHEV +
    '</button></div>'
  )
}

function addSheetHTML(activeTab: 'general' | 'create', w: Size, gen: CardTpl[], yours: CardTpl[]) {
  return (
    '<div class="addtabs" role="tablist" aria-label="Add activity">' +
    '<button role="tab" id="atGen" data-tab="general" aria-selected="' +
    (activeTab === 'general') +
    '" aria-controls="apGen" tabindex="' +
    (activeTab === 'general' ? 0 : -1) +
    '">General</button>' +
    '<button role="tab" id="atOwn" data-tab="create" aria-selected="' +
    (activeTab === 'create') +
    '" aria-controls="apOwn" tabindex="' +
    (activeTab === 'create' ? 0 : -1) +
    '">Create your own</button>' +
    '</div>' +
    '<div class="lab">1 · size</div>' +
    chipRow('aW', ['minor', 'mid', 'major', 'xl'], w, v => SIZE_LAB[v as Size]) +
    '<p class="hint" id="aWh">' +
    SIZE_HINT.mid +
    '</p>' +
    '<div class="addpanel" role="tabpanel" id="apGen" aria-labelledby="atGen"' +
    (activeTab === 'general' ? '' : ' hidden') +
    '><div class="lab">2 · general</div>' +
    (gen.length
      ? '<div class="tiles">' + gen.map((x, i) => addTileHTML(x, i, w)).join('') + '</div>'
      : '<p class="hint">Every built-in activity is already on today’s plan.</p>') +
    '<div class="opts"><button class="p" id="cCustom">+ Create custom activity<small>name, icon, length and reps · saved to your activities</small></button><button id="cGrp">&#9707; Drop a tree group or saved plan<small>e.g. Morning routine, Focus block, or your saved plans</small></button><button id="cImp">Paste a plan from an AI<small>a .doneby.json file or its text</small></button></div></div>' +
    '<div class="addpanel" role="tabpanel" id="apOwn" aria-labelledby="atOwn"' +
    (activeTab === 'create' ? '' : ' hidden') +
    '><div class="opts"><button class="p" id="cNewMod">+ New module<small>set icon, length, reps, details to track &amp; quick links</small></button></div>' +
    '<div class="lab">your modules &amp; cards</div>' +
    (yours.length
      ? '<div class="tiles">' + yours.map((x, i) => addTileHTML(x, gen.length + i, w)).join('') + '</div>'
      : '<p class="hint">Modules you create or cards you add below appear here.</p>') +
    '<div class="lab">quick one-off activity</div><div class="fld"><input id="cT" placeholder="Name" aria-label="Activity name"><input id="cM" type="number" inputmode="numeric" value="30" min="1" step="5" aria-label="Minutes"><span aria-hidden="true">min</span></div>' +
    '<div class="opts"><button class="p" id="cA">Add to ' +
    dayWord() +
    '</button><button id="cAllMods">Edit all modules<small>built-in and yours, export or import</small></button></div></div>' +
    '<div class="opts"><button id="cx">Cancel</button></div>'
  )
}

/** Expand inline tile details (length, reps, rest, break before) under the chosen tile. */
function renderTileDetails(root: HTMLElement, t: CardTpl, i: number, w: Size, add: (tpl: CardTpl) => void) {
  root.querySelector('.tdet')?.remove()
  root.querySelectorAll('.tx').forEach(x => x.setAttribute('aria-expanded', 'false'))
  const el = q('.tile[data-i="' + i + '"]', root)
  if (!el || el.classList.contains('off')) return
  const cfg = sizedTemplate(t, w)
  const len = stepper(cfg.reps ? 'each rep' : 'length', cfg.m, MINS, 1, 'min', v => (cfg.m = v))
  const rst = stepper('rest between reps', cfg.rest ?? restDef(), RESTS, 0, 'min', v => (cfg.rest = v))
  const brk = stepper('break before it', cfg.gb ?? gap(), GAPS, 0, 'min', v => (cfg.gb = v))
  const det = document.createElement('div')
  det.className = 'tdet'
  det.innerHTML =
    '<div class="tdh"><b>' +
    esc(t.t) +
    '</b><span>' +
    SIZE_LAB[w] +
    '</span></div>' +
    (t.d ? '<p class="hint">' + esc(t.d) + '</p>' : '') +
    '<div id="tdL">' +
    len.h +
    '</div>' +
    (sizeAllowsReps(w)
      ? '<div class="lab">sets / reps · 0 = off</div>' +
        chipRow('tdR', needsReps(t) ? [1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5, 6], cfg.reps || 0) +
        '<div id="tdS"' +
        (cfg.reps ? '' : ' hidden') +
        '>' +
        rst.h +
        '</div>'
      : '<p class="hint">small: one task, no reps</p>') +
    '<div id="tdB">' +
    brk.h +
    '</div><button class="p" id="tdA">Add ' +
    esc(t.t) +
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
  const { gen, mods, lib } = addChoices()
  const yours = mods.concat(lib)
  const pool = gen.concat(yours)
  // size comes first and applies to whatever is added: small = one task (no reps), medium, big (reps)
  let w: Size = 'mid'
  let open: number | null = null
  const label = addAt
    ? 'Add at ' + hm(addAt)
    : earlier
      ? 'Add earlier'
      : afterIt
        ? 'Add after ' + title(afterIt)
        : 'Add to ' + dayWord()

  if (!sheet.hidden) closeSheet()

  const root = openPopover(anchor, {
    id: 'add-popover',
    label,
    width: 420,
    maxHeight: 560,
    className: 'addPop',
    html: addSheetHTML(initialTab, w, gen, yours),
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
    q('#aWh', root).textContent = SIZE_HINT[w]
    root.querySelectorAll<HTMLElement>('.tile').forEach(el => {
      const t = pool[+el.dataset.i!],
        off = !sizeAllowsReps(w) && needsReps(t)
      el.classList.toggle('off', off)
      q<HTMLButtonElement>('.ta', el).disabled = off
      q('.tl', el).textContent = off ? 'needs reps: medium or big' : lenAtSize(t, w)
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
