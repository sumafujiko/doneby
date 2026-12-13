// The "Add something" sheet.
import type { Module } from '../../core/format'
import type { CardTpl, Size } from '../../core/types'
import { DEF, EXTRAS, GAPS, GENERAL, MINS, RESTS } from '../../core/content'
import { D, gap, mkFrom, restDef, title } from '../../core/plan'
import { sizeAllowsReps } from '../../core/reps'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { esc, q } from '../../core/util'
import { advance } from '../spine/actions'
import { box, chipRow, closeSheet, openSheet, stepper } from './sheet'

const SIZE_LAB: Record<Size, string> = { minor: 'small', mid: 'medium', major: 'big' }
const SIZE_HINT: Record<Size, string> = {
  minor: 'small · one task, no reps',
  mid: 'medium · the usual',
  major: 'big · can be split into reps, with rests between',
}
/** A pixel chevron: open the details. */
const CHEV =
  '<svg viewBox="0 0 7 4" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="0" width="2" height="1"/><rect x="5" y="0" width="2" height="1"/><rect x="1" y="1" width="2" height="1"/><rect x="4" y="1" width="2" height="1"/><rect x="2" y="2" width="3" height="1"/><rect x="3" y="3" width="1" height="1"/></svg>'
import { moduleTemplate, userModule, userModules } from '../../core/modules'
import { openImport } from '../io/io'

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
      .items.filter(i => i.status !== 'dropped')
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

/** Add a leaf from a template, right after afterId (or at the end). It becomes the current card if it is next. */
export function addTemplate(t: CardTpl, afterId?: string) {
  const d = D(),
    it = mkFrom(t, new Set(d.items.map(i => i.id))),
    at = afterId ? d.items.findIndex(i => i.id === afterId) : -1
  if (at >= 0) d.items.splice(at + 1, 0, it)
  else d.items.push(it)
  S.justDone.add('')
  advance()
  save()
  return it
}

/** The Add sheet. With `afterId`, the new leaf goes right after that one instead of at the end. */
export function openAdd(afterId?: string) {
  const root: HTMLElement = box
  const afterIt = afterId ? D().items.find(i => i.id === afterId) : undefined
  const { gen, mods, lib } = addChoices()
  const yours = mods.concat(lib)
  const pool = gen.concat(yours)
  // size comes first and applies to whatever is added: small = one task (no reps), medium, big (reps)
  let w: Size = 'mid'
  const needsReps = (t: CardTpl) => t.k === 'read' // Reading is reps by nature
  const repsAt = (t: CardTpl) => (sizeAllowsReps(w) ? t.reps : undefined)
  const lenOf = (t: CardTpl) => (repsAt(t) ? repsAt(t) + '×' : '') + t.m + ' min'
  const tile = (x: CardTpl, i: number) =>
    '<div class="tile" data-i="' +
    i +
    '"><button class="ta" data-i="' +
    i +
    '"><b>' +
    (x.ic ? esc(x.ic) + ' ' : '') +
    esc(x.t) +
    '</b><span class="tl">' +
    lenOf(x) +
    '</span></button><button class="tx" data-i="' +
    i +
    '" aria-expanded="false" aria-label="Details for ' +
    esc(x.t) +
    '">' +
    CHEV +
    '</button></div>'
  root.innerHTML =
    '<h4>' +
    (afterIt ? 'Add after ' + esc(title(afterIt)) : 'Add to today') +
    '</h4>' +
    '<div class="lab">1 · size</div>' +
    chipRow('aW', ['minor', 'mid', 'major'], w, v => SIZE_LAB[v as Size]) +
    '<p class="hint" id="aWh">' +
    SIZE_HINT.mid +
    '</p><div class="lab">2 · general</div><div class="tiles">' +
    gen.map((x, i) => tile(x, i)).join('') +
    '</div>' +
    '<div class="lab">yours</div>' +
    (yours.length
      ? '<div class="tiles">' + yours.map((x, i) => tile(x, gen.length + i)).join('') + '</div>'
      : '<p class="hint">Anything you add below is kept here for next time.</p>') +
    '<div class="lab">or your own</div><div class="fld"><input id="cT" placeholder="Name" aria-label="Activity name"><input id="cM" type="number" inputmode="numeric" value="30" min="1" step="5" aria-label="Minutes"></div>' +
    '<div class="opts"><button class="p" id="cA">Add</button><button id="cImp">Paste a plan from an AI<small>a .doneby.json file or its text</small></button>' +
    '<button id="cx">Cancel</button>' +
    '</div>'
  openSheet()
  /** Tiles follow the chosen size: reps only where the size has them; Reading needs medium or big. */
  const paint = () => {
    q('#aWh', root).textContent = SIZE_HINT[w]
    root.querySelectorAll<HTMLElement>('.tile').forEach(el => {
      const t = pool[+el.dataset.i!],
        off = !sizeAllowsReps(w) && needsReps(t)
      el.classList.toggle('off', off)
      q<HTMLButtonElement>('.ta', el).disabled = off
      q('.tl', el).textContent = off ? 'needs reps: medium or big' : lenOf(t)
    })
    if (open != null) details(open)
  }
  root.querySelectorAll<HTMLElement>('#aW button').forEach(
    b =>
      (b.onclick = () => {
        w = b.dataset.v as Size
        root
          .querySelectorAll<HTMLElement>('#aW button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        paint()
      }),
  )
  const add = (t: CardTpl) => {
    addTemplate(t, afterId)
    S.pendingRender = true
    closeSheet()
  }
  /** A template at the chosen size: small drops the reps (it is one task). */
  const sized = (t: CardTpl): CardTpl => {
    const o: CardTpl = Object.assign({}, t, { w })
    if (!sizeAllowsReps(w) || !o.reps) {
      delete o.reps
      delete o.rest
    }
    return o
  }
  root
    .querySelectorAll<HTMLElement>('.tiles .ta')
    .forEach(b => (b.onclick = () => add(sized(pool[+b.dataset.i!]))))
  // details: the same settings the edit sheet has (length, reps, rest, break before), only when asked for
  let open: number | null = null
  const details = (i: number) => {
    root.querySelector('.tdet')?.remove()
    root.querySelectorAll('.tx').forEach(x => x.setAttribute('aria-expanded', 'false'))
    open = i
    const t = pool[i],
      el = q('.tile[data-i="' + i + '"]', root)
    if (!el || el.classList.contains('off')) return
    const cfg = sized(t)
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
    det.querySelectorAll<HTMLElement>('#tdR button').forEach(
      b =>
        (b.onclick = () => {
          cfg.reps = +b.dataset.v! || undefined
          det
            .querySelectorAll<HTMLElement>('#tdR button')
            .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
          q('#tdS', det).hidden = !cfg.reps
        }),
    )
    q('#tdA', det).onclick = () => add(cfg)
    det.scrollIntoView({ block: 'nearest', behavior: S.RM ? 'auto' : 'smooth' })
  }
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
        details(i)
      }),
  )
  q('#cA', root).onclick = () => {
    const t = q<HTMLInputElement>('#cT', root).value.trim()
    if (!t) {
      q('#cT', root).focus()
      return
    }
    const o: CardTpl = {
      t,
      m: Math.max(1, parseInt(q<HTMLInputElement>('#cM', root).value) || 30),
      w,
      ic: '',
    }
    S.set.lib = (S.set.lib || [])
      .filter(x => typeof x === 'string' || x.t.toLowerCase() !== t.toLowerCase())
      .concat([o])
    saveSet()
    add(Object.assign({ extra: true }, o))
  }
  q('#cImp', root).onclick = () => openImport()
  q('#cx', root).onclick = closeSheet
}
