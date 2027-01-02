// What a task has with it: people, a place, a coffee. Small icons on the task; the words show when it is opened. "+
// inside" puts any of them in, or something done meanwhile, without having to know which is which.
import { esc } from '../../core/util'
import { S } from '../../core/state'
import { D, editing, isPlay, isViewingPast, title } from '../../core/plan'
import { allDays } from '../../core/exchange'
import { save, saveSet } from '../../core/store'
import { insideOf, topLevel } from '../../core/inside'
import { counterOf, counters, findModule, moduleIdOf } from '../../core/modules'
import {
  PLACE,
  WHO,
  meanwhile,
  peopleOf,
  placeOf,
  readDetail,
  splitName,
  type NameKind,
  type Said,
} from '../../core/details'
import {
  known,
  putSaid,
  refOf,
  rememberNames,
  thingIn,
  thingsOn,
  whereOf,
  whoOf,
} from '../../core/useDetails'
import {
  addInside,
  canGoIn,
  canHold,
  dropName,
  isBundle,
  putInto,
  setLinked,
  setName,
  thingOut,
  type Undo,
} from '../../core/bundle'
import { bundleFromItem, upsertById } from '../../core/plans'
import { asEntry, entryId } from '../../core/tags'
import type { CardTpl, Item } from '../../core/types'
import { openCountedIn } from '../counters/counters'
import { render } from '../render'
import { tx } from '../settings/lang'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { addChoices } from '../sheets/add'
import { templateId } from '../../core/library'
import { showUndoToast } from '../spine/rowfx'
import { dragOut } from './dropInto'

const px = (w: number, h: number, rects: string) =>
  '<svg viewBox="0 0 ' +
  w +
  ' ' +
  h +
  '" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  rects
    .split(' ')
    .map(r => {
      const [x, y, rw, rh] = r.split(',')
      return '<rect x="' + x + '" y="' + y + '" width="' + rw + '" height="' + rh + '"/>'
    })
    .join('') +
  '</svg>'
/** Someone, and a place. */
export const PX_WHO = px(9, 9, '3,0,3,1 2,1,5,2 3,3,3,1 1,5,7,1 0,6,9,3')
export const PX_PLACE = px(9, 9, '2,0,5,1 1,1,2,3 6,1,2,3 3,1,3,1 3,3,3,1 2,4,5,1 3,5,3,1 4,6,1,3')

const iconOf = (id: string) => {
  const m = counterOf(id) || findModule(id)
  return m?.icon ? '<span aria-hidden="true">' + esc(m.icon) + '</span>' : px(9, 9, '1,1,7,7')
}
export type DetailKind = 'who' | 'place' | 'thing'
interface Det {
  k: DetailKind
  id: string
  ic: string
  t: string
  n?: number
}
const detsOf = (it: Item, things = true): Det[] => [
  ...(things
    ? thingsOn(it).map(x => ({ k: 'thing' as const, id: x.m.id, ic: iconOf(x.m.id), t: x.m.name, n: x.n }))
    : []),
  ...whoOf(it).map(r => ({ k: 'who' as const, id: r.id, ic: PX_WHO, t: r.t })),
  ...[whereOf(it)].flatMap(r => (r ? [{ k: 'place' as const, id: r.id, ic: PX_PLACE, t: r.t }] : [])),
]
/** In words, for a hover note and a screen reader. */
const wordsOf = (d: Det) =>
  d.k === 'who'
    ? tx('with {name}', { name: d.t })
    : d.k === 'place'
      ? tx('at: {place}', { place: d.t })
      : (d.n! > 1 ? d.n + ' × ' : '') + d.t

/** Its details as signs with their words. */
export const signsOf = (it: Item, things = true) => detsOf(it, things).map(d => ({ ic: d.ic, t: wordsOf(d) }))

/** The details of a task as small icons, or ''. `things` off where the counted ones have rows of their own. */
export function detsHTML(it: Item, things = true): string {
  return detsOf(it, things)
    .map(
      d =>
        '<button type="button" class="det det-' +
        d.k +
        '" data-dh="' +
        esc(it.id) +
        '" data-dk="' +
        d.k +
        '" data-di="' +
        esc(d.id) +
        '" title="' +
        esc(wordsOf(d)) +
        '" aria-label="' +
        esc(wordsOf(d)) +
        '">' +
        d.ic +
        (d.n && d.n > 1 ? '<i>' + d.n + '</i>' : '') +
        '<b>' +
        esc(d.t) +
        '</b></button>',
    )
    .join('')
}
export const canAddInside = (it: Item) =>
  !isViewingPast() && canHold(it, D().items) && (it.status !== 'done' || isPlay())
export function bindDets(root: ParentNode, after: () => void = () => {}) {
  root.querySelectorAll<HTMLElement>('[data-dk]').forEach(b => {
    b.onclick = e => {
      e.stopPropagation()
      const it = D().items.find(i => i.id === b.dataset.dh)
      if (it) openDet(it, b.dataset.dk as DetailKind, b.dataset.di!, after)
    }
  })
  // in Edit they can be dragged out, or over to another task
  if (editing() && root instanceof Element && root.closest('#list, #plo'))
    root.querySelectorAll<HTMLElement>('[data-dk]').forEach(b => {
      const it = D().items.find(i => i.id === b.dataset.dh),
        k = b.dataset.dk as DetailKind,
        id = b.dataset.di!,
        d = it && detsOf(it).find(x => x.k === k && x.id === id)
      if (!it || !d) return
      dragOut(b, {
        host: it.id,
        label: d.t,
        alone: k === 'thing',
        drop: at => {
          const day = D(),
            to = at.into && day.items.find(i => i.id === at.into)
          if (at.off) return takeOffDetail(it, k, id)
          if (!to) {
            const undo = thingOut(day, it, id, at.before)
            changed()
            if (undo) saidUndo(tx('{name} has its own time now', { name: d.t }), undo)
            return
          }
          const kind = k === 'who' ? WHO : PLACE,
            thing = thingsOn(it).find(x => x.m.id === id),
            off = k === 'thing' ? setLinked(day, it, id, 0) : dropName(day, it, kind, id),
            on =
              k === 'thing'
                ? setLinked(day, to, id, thing?.n || 1, thing?.values)
                : setName(day, to, kind, d.t)
          changed()
          saidUndo(tx('{what} is inside {name}', { what: d.t, name: title(to) }), now => {
            on?.(now)
            off?.(now)
          })
        },
      })
    })
  root.querySelectorAll<HTMLElement>('[data-addin]').forEach(b => {
    b.onclick = e => {
      e.stopPropagation()
      const it = D().items.find(i => i.id === b.dataset.addin)
      if (it) openAddInside(it, after)
    }
  })
}
export const addInButton = (it: Item, cls = '') =>
  '<button type="button" class="addIn' +
  (cls ? ' ' + cls : '') +
  '" data-addin="' +
  esc(it.id) +
  '" aria-label="' +
  esc(tx('Put something inside {name}', { name: title(it) })) +
  '"><i aria-hidden="true">+</i><span>' +
  esc(tx('inside')) +
  '</span></button>'

const changed = () => {
  save()
  S.pendingRender = true
  render()
}
/** Say it, with a way back. */
export function saidUndo(msg: string, undo: Undo) {
  showUndoToast(msg, () => {
    undo(D())
    S.rowCache.clear()
    save()
    render()
  })
}
const row = (id: string, text: string, p = false) =>
  '<button' + (p ? ' class="p"' : '') + ' id="' + id + '">' + esc(text) + '</button>'

/** Take a detail off a task. Shared with dragging one out. */
export function takeOffDetail(it: Item, k: DetailKind, id: string) {
  const d = detsOf(it).find(x => x.k === k && x.id === id),
    undo = k === 'thing' ? setLinked(D(), it, id, 0) : dropName(D(), it, k === 'who' ? WHO : PLACE, id)
  if (!undo) return
  changed()
  saidUndo(tx('{what} is no longer with {name}', { what: d?.t || '', name: title(it) }), undo)
}
/** A detail in words, and what can be done with it. */
function openDet(it: Item, k: DetailKind, id: string, back: () => void) {
  const d = detsOf(it).find(x => x.k === k && x.id === id)
  if (!d) return
  const past = isViewingPast()
  box.innerHTML =
    '<h4><span class="detBig">' +
    d.ic +
    '</span> ' +
    esc(wordsOf(d)) +
    '</h4><p class="hint">' +
    esc(tx('Belongs to {name}', { name: title(it) })) +
    '</p><div class="fg opts">' +
    (past ? '' : k === 'thing' ? row('dtC', tx('How many and which')) : '') +
    (past ? '' : row('dtX', tx('Take it out'))) +
    (!past && k === 'thing' && editing() ? row('dtO', tx('Do it at its own time')) : '') +
    row('cx', tx('Close')) +
    '</div>'
  openSheet()
  const on = (sel: string, fn: () => void) => {
    const b = document.getElementById(sel)
    if (b) b.onclick = fn
  }
  on('dtC', () => openCountedIn(it, counterOf(id)!, () => closeSheet()))
  on('dtX', () => {
    takeOffDetail(it, k, id)
    closeSheet()
    if (back.length) back()
  })
  on('dtO', () => {
    const undo = thingOut(D(), it, id)
    changed()
    closeSheet()
    if (undo) saidUndo(tx('{name} has its own time now', { name: d.t }), undo)
  })
  on('cx', closeSheet)
}

/** What was often done during something else, newest first. */
function oftenInside(): { t: string; k?: string; ic?: string }[] {
  const seen = new Map<string, { t: string; k?: string; ic?: string; n: number }>()
  for (const d of allDays())
    for (const i of d.items) {
      if (!i.parent || i.status === 'dropped') continue
      const key = i.k && i.k !== 'c' ? moduleIdOf(i) : title(i).toLowerCase(),
        was = seen.get(key)
      if (was) was.n++
      else seen.set(key, { t: title(i), k: i.k, ic: i.ic, n: 1 })
    }
  for (const id of ['podcast', 'music']) {
    const m = findModule(id)
    if (m && !seen.has(id)) seen.set(id, { t: m.name, k: id, ic: m.icon, n: 0 })
  }
  return [...seen.values()].sort((a, b) => b.n - a.n).slice(0, 8)
}
const same = (k: Item, x: { t: string; k?: string }) =>
  title(k).toLowerCase() === x.t.toLowerCase() || (!!x.k && x.k !== 'c' && moduleIdOf(k) === x.k)
const names = (kind: NameKind) =>
  (S.set.tags?.[kind] || []).slice(0, 10).map(e => ({ id: entryId(kind, e), t: asEntry(e).t }))

/** Everything that can go inside, in one sheet. Tapping something puts it in, tapping it again takes it out. */
export function openAddInside(it: Item, back?: () => void) {
  mountInside(box, it, { back })
  openSheet()
}
/** The same in place, without a head and buttons of its own, in My day's timeline. */
export function mountInside(host: HTMLElement, it: Item, sheet?: { back?: () => void }) {
  let ask = '',
    saved = ''
  const add = (fn: () => Undo | null) => {
    if (fn()) {
      ask = ''
      saved = ''
      changed()
    }
    draw(true)
  }
  /** What was typed: a coffee, "with Sam", a podcast, or a word nobody knows yet. */
  const typed = (raw: string) => {
    const s = raw.trim()
    if (!s) return
    const parts = s.split(/\s*[,、]\s*/).filter(Boolean)
    for (const p of parts) {
      const w = known(),
        d = readDetail(p, w),
        thing = d?.things || (thingIn(p) ? { [thingIn(p)!.id]: thingIn(p)! } : undefined),
        act = addChoices()
      if (thing)
        for (const [id, x] of Object.entries(thing)) {
          const had = thingsOn(it).find(t => t.m.id === id)
          setLinked(D(), it, id, (had?.n || 0) + x.n, x.values)
        }
      else if (d?.with?.length) d.with.forEach(n => setName(D(), it, WHO, n))
      else if (d?.place) setName(D(), it, PLACE, d.place)
      else if (w.who?.(p)) setName(D(), it, WHO, p)
      else if (w.place?.(p)) setName(D(), it, PLACE, p)
      else {
        const t = act.gen.concat(act.mods, act.lib).find(x => x.t.toLowerCase() === p.toLowerCase())
        if (d?.inside || meanwhile(p) || t)
          addInside(D(), it, d?.inside?.[0] || t?.t || p, t && { k: t.k || templateId(t), ic: t.ic })
        else {
          ask = p
          continue
        }
      }
    }
    saved = ''
    changed()
    draw(!ask)
  }
  const draw = (focus = false) => {
    const y = host.scrollTop,
      kids = insideOf(it, D().items),
      who = new Set(whoOf(it).map(r => r.id)),
      at = whereOf(it)?.id,
      things = new Map(thingsOn(it).map(x => [x.m.id, x.n])),
      own = moduleIdOf(it),
      mean = oftenInside().filter(x => x.t.toLowerCase() !== title(it).toLowerCase()),
      open = sheet && editing() ? topLevel(D().items).filter(i => canGoIn(i, it, D().items)) : []
    const chip = (kind: string, id: string, label: string, ic: string, on: boolean) =>
        '<button type="button" data-ik="' +
        kind +
        '" data-iv="' +
        esc(id) +
        '" aria-pressed="' +
        on +
        '">' +
        ic +
        ' ' +
        esc(label) +
        '</button>',
      em = (ic?: string) => (ic ? '<span aria-hidden="true">' + esc(ic) + '</span>' : ''),
      part = (lab: string, chips: string[]) =>
        chips.length
          ? '<div class="lab">' +
            esc(lab) +
            '</div><div class="fg chips inChips">' +
            chips.join('') +
            '</div>'
          : ''
    const extra = kids.filter(k => !mean.some(x => same(k, x)))
    host.innerHTML =
      (sheet
        ? '<h4>' +
          esc(tx('Inside {name}', { name: title(it) })) +
          '</h4><p class="hint">' +
          esc(tx('What goes on during it, or belongs to it. It takes no extra time.')) +
          '</p>'
        : '') +
      '<form class="inF" novalidate><input id="inQ" type="text" autocomplete="off" enterkeyhint="done" maxlength="120" placeholder="' +
      esc(tx('e.g. a podcast, coffee, with a friend')) +
      '" aria-label="' +
      esc(tx('Put something inside {name}', { name: title(it) })) +
      '"><button type="submit" class="p">' +
      esc(tx('Add')) +
      '</button></form>' +
      (ask
        ? '<div class="inAsk" role="group" aria-label="' +
          esc(ask) +
          '"><p>' +
          esc(tx('What is “{word}”?', { word: ask })) +
          '</p><div class="fg chips"><button type="button" data-ask="who">' +
          PX_WHO +
          ' ' +
          esc(tx('Someone')) +
          '</button><button type="button" data-ask="place">' +
          PX_PLACE +
          ' ' +
          esc(tx('A place')) +
          '</button><button type="button" data-ask="kid">' +
          esc(tx('Something I do meanwhile')) +
          '</button></div></div>'
        : '') +
      part(tx('Meanwhile'), [
        ...extra.map(k => chip('kid', title(k), title(k), em(k.ic), true)),
        ...mean.map(x =>
          chip(
            'kid',
            x.t,
            x.t,
            em(x.ic),
            kids.some(k => same(k, x)),
          ),
        ),
      ]) +
      part(
        tx('With it'),
        counters()
          .filter(m => m.id !== own)
          .map(m =>
            chip(
              'thing',
              m.id,
              ((things.get(m.id) || 0) > 1 ? things.get(m.id) + ' × ' : '') + m.name,
              em(m.icon),
              things.has(m.id),
            ),
          ),
      ) +
      part(
        tx('People'),
        unionBy(whoOf(it), names(WHO)).map(r => chip('who', r.t, r.t, PX_WHO, who.has(r.id))),
      ) +
      part(
        tx('Places'),
        unionBy(whereOf(it) ? [whereOf(it)!] : [], names(PLACE)).map(r =>
          chip('place', r.t, r.t, PX_PLACE, r.id === at),
        ),
      ) +
      part(
        tx('From the plan'),
        open.map(i => chip('plan', i.id, title(i), em(i.ic), false)),
      ) +
      (sheet
        ? '<div class="fg opts"><button class="p" id="inOk">' +
          esc(tx('OK')) +
          '</button>' +
          (isBundle(it, D().items)
            ? '<button id="inSave"' +
              (saved ? ' disabled' : '') +
              '>' +
              esc(saved || tx('Save as a bundle')) +
              (saved ? '' : '<small>' + esc(tx('to add again with one tap')) + '</small>') +
              '</button>'
            : '') +
          '</div>'
        : '')
    if (focus) host.scrollTop = y
    const inp = host.querySelector<HTMLInputElement>('#inQ')!
    host.querySelector<HTMLFormElement>('.inF')!.onsubmit = e => {
      e.preventDefault()
      if (!inp.value.trim()) return inp.focus()
      typed(inp.value)
    }
    host.querySelectorAll<HTMLElement>('[data-ask]').forEach(b => {
      b.onclick = () => {
        const w = ask
        add(() =>
          b.dataset.ask === 'kid'
            ? addInside(D(), it, w)
            : setName(D(), it, b.dataset.ask === 'who' ? WHO : PLACE, w),
        )
      }
    })
    host.querySelectorAll<HTMLElement>('[data-ik]').forEach(b => {
      b.onclick = () => {
        const on = b.getAttribute('aria-pressed') === 'true',
          v = b.dataset.iv!,
          d = D()
        add(() => {
          switch (b.dataset.ik) {
            case 'kid': {
              const x = mean.find(m => m.t === v),
                kid = kids.find(k => same(k, x || { t: v }))
              if (!on) {
                return addInside(d, it, v, { k: x?.k, ic: x?.ic })
              }
              if (!kid || kid.status === 'done') return null
              // something already done stays on the record: it is taken out by hand
              d.items = d.items.filter(i => i !== kid)
              return () => {}
            }
            case 'thing':
              return setLinked(d, it, v, on ? 0 : 1)
            case 'who':
            case 'place': {
              const kind = b.dataset.ik === 'who' ? WHO : PLACE
              return on ? dropName(d, it, kind, refOf(kind, v).id) : setName(d, it, kind, v)
            }
            default:
              return putInto(d, v, it.id)
          }
        })
      }
    })
    const sv = host.querySelector<HTMLElement>('#inSave')
    if (sv)
      sv.onclick = () => {
        saveBundle(it)
        saved = tx('Saved')
        draw(true)
      }
    const ok = host.querySelector<HTMLElement>('#inOk')
    if (ok)
      ok.onclick = () => {
        closeSheet()
        sheet?.back?.()
      }
    if (sheet && !matchMedia('(pointer: coarse)').matches) inp.focus({ preventScroll: true })
  }
  draw()
}
const unionBy = (a: { id: string; t: string }[], b: { id: string; t: string }[]) => [
  ...a,
  ...b.filter(x => !a.some(y => y.id === x.id)),
]

/** "coffee · podcast · Sam": what a saved bundle has inside, in words. */
export const insideText = (t: CardTpl) =>
  [
    ...(t.inside || []).map(k => k.t),
    ...Object.entries(t.linked || {}).map(
      ([id, x]) => (x.n > 1 ? x.n + ' × ' : '') + (counterOf(id)?.name || findModule(id)?.name || id),
    ),
    ...peopleOf(S.set.tags, t).map(r => r.t),
    ...[placeOf(S.set.tags, t)].flatMap(r => (r ? [r.t] : [])),
  ].join(' · ')

/** Keep a task with what is inside it, to add again with one tap. The same name again replaces it. */
export function saveBundle(it: Item, name = title(it)) {
  const all = S.set.groups || []
  S.set.groups = upsertById(all, bundleFromItem(it, D().items, name, all))
  saveSet()
}

/** What was typed along with a name, as part of a template. */
export function saidTpl(tpl: CardTpl, said: Said): CardTpl {
  const it = { ...tpl, id: '', k: tpl.k || 'c' } as unknown as Item,
    kids = putSaid(it, said, D())
  rememberNames(WHO, it.with || [])
  rememberNames(PLACE, it.place ? [it.place] : [])
  return {
    ...tpl,
    ...(it.with ? { with: it.with } : {}),
    ...(it.place ? { place: it.place } : {}),
    ...(it.linked ? { linked: it.linked } : {}),
    ...(kids.length
      ? { inside: kids.map(k => ({ k: k.k, t: k.t || title(k), m: k.m, w: k.w, ic: k.ic, extra: true })) }
      : {}),
  }
}
/** Put what was typed along with a name on the new task; what goes on meanwhile lands inside it. */
export function putTyped(it: Item, said: Said) {
  const d = D(),
    kids = putSaid(it, said, d)
  d.items.splice(d.items.indexOf(it) + 1, 0, ...kids)
  rememberNames(WHO, it.with || [])
  rememberNames(PLACE, it.place ? [it.place] : [])
}
/** "Walk with Sam, coffee" typed as a task: the name, and what goes with it. */
export const splitTyped = (text: string) => splitName(text, known())
