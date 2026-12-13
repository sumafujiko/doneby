// The "Add something" sheet.
import type { Module } from '../../core/format'
import type { CardTpl, Size } from '../../core/types'
import { DEF, EXTRAS, GENERAL } from '../../core/content'
import { D, mkFrom, title } from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { $, esc } from '../../core/util'
import { advance } from '../spine/actions'
import { box, chipRow, closeSheet, openSheet } from './sheet'
import { moduleTemplate, userModule, userModules } from '../../core/modules'
import { openImport } from '../io/io'

/** The Add sheet. With `afterId`, the new leaf goes right after that one instead of at the end. */
export function openAdd(afterId?: string) {
  const afterIt = afterId ? D().items.find(i => i.id === afterId) : undefined
  const have = new Set(
    D()
      .items.filter(i => i.status !== 'dropped')
      .map(i => (i.k !== 'c' && DEF[i.k] ? i.k : 't:' + title(i))),
  )
  const asT = (x: string | CardTpl): CardTpl | null =>
    typeof x === 'string'
      ? userModule(x)
        ? moduleTemplate(userModule(x)!)
        : DEF[x]
          ? { k: x, t: DEF[x].t, m: DEF[x].m, w: DEF[x].w, ic: DEF[x].ic, reps: DEF[x].reps, d: DEF[x].d }
          : null
      : x
  const keyOf = (t: CardTpl) => (t.k && DEF[t.k] ? t.k : 't:' + t.t)
  const gen = GENERAL.map(asT)
    .concat(EXTRAS.map(x => (userModule(x.id) ? moduleTemplate(userModule(x.id)!) : x)))
    .filter((t): t is CardTpl => !!t && !have.has(keyOf(t)))
  const yours = userModules()
    .map(moduleTemplate as (m: Module) => string | CardTpl)
    .concat(S.set.lib || [])
    .map(asT)
    .filter((t): t is CardTpl => !!t && !have.has(keyOf(t)) && !gen.some(g => keyOf(g) === keyOf(t)))
    .filter((t, i, a) => a.findIndex(x => keyOf(x) === keyOf(t)) === i)
  const pool = gen.concat(yours)
  const tile = (x: CardTpl, i: number) =>
    '<button data-i="' +
    i +
    '" class="' +
    (x.w === 'minor' ? 'sm' : '') +
    '"><b>' +
    (x.ic ? esc(x.ic) + ' ' : '') +
    esc(x.t) +
    '</b><span>' +
    (x.reps ? x.reps + '×' : '') +
    x.m +
    ' min</span></button>'
  let w: Size = 'mid'
  box.innerHTML =
    '<h4>' +
    (afterIt ? 'Add after ' + esc(title(afterIt)) : 'Add to today') +
    '</h4><div class="lab">general</div><div class="tiles">' +
    gen.map((x, i) => tile(x, i)).join('') +
    '</div>' +
    '<div class="lab">yours</div>' +
    (yours.length
      ? '<div class="tiles">' + yours.map((x, i) => tile(x, gen.length + i)).join('') + '</div>'
      : '<p class="hint">Anything you add below is kept here for next time.</p>') +
    '<div class="lab">or your own</div><div class="fld"><input id="cT" placeholder="Name" aria-label="Activity name"><input id="cM" type="number" inputmode="numeric" value="30" min="1" step="5" aria-label="Minutes"></div>' +
    chipRow('cW', ['small', 'medium', 'big'], 'medium') +
    '<div class="opts"><button class="p" id="cA">Add</button><button id="cImp">Paste a plan from an AI<small>a .doneby.json file or its text</small></button><button id="cx">Cancel</button></div>'
  openSheet()
  box.querySelectorAll<HTMLElement>('#cW button').forEach(
    b =>
      (b.onclick = () => {
        w = ({ small: 'minor', medium: 'mid', big: 'major' } as Record<string, Size>)[b.dataset.v!]
        box
          .querySelectorAll<HTMLElement>('#cW button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
      }),
  )
  const add = (t: CardTpl) => {
    const d = D(),
      it = mkFrom(t, new Set(d.items.map(i => i.id))),
      at = afterId ? d.items.findIndex(i => i.id === afterId) : -1
    if (at >= 0) d.items.splice(at + 1, 0, it)
    else d.items.push(it)
    S.justDone.add('')
    advance()
    save()
    S.pendingRender = true
    closeSheet()
  }
  box
    .querySelectorAll<HTMLElement>('.tiles button')
    .forEach(b => (b.onclick = () => add(pool[+b.dataset.i!])))
  $('cA').onclick = () => {
    const t = $('cT').value.trim()
    if (!t) {
      $('cT').focus()
      return
    }
    const o: CardTpl = { t, m: Math.max(1, parseInt($('cM').value) || 30), w, ic: '' }
    S.set.lib = (S.set.lib || [])
      .filter(x => typeof x === 'string' || x.t.toLowerCase() !== t.toLowerCase())
      .concat([o])
    saveSet()
    add(Object.assign({ extra: true }, o))
  }
  $('cImp').onclick = () => openImport()
  $('cx').onclick = closeSheet
}
