// "+ Now" in Play: one thing on the fly, with a plan or without one. Pick what is done often, or type it the way it is
// said ("read for an hour with music"). One line says when it ends and what that does to "done by"; that line is the
// review. Then it starts, or it comes next. core/nowInsert.ts does the sums and the change.
import { bundleFromItem, expandGroupTemplates, upsertById } from '../../core/plans'
import { oftenDone } from '../../core/handover'
import { kindOf } from '../../core/filter'
import { shiftDate } from '../../core/history'
import { D, LIVE_DATE, isViewingToday, mkAll, title, todo } from '../../core/plan'
import { foresee, putIn, type Foresight, type NowHow } from '../../core/nowInsert'
import { S } from '../../core/state'
import { clearRest, clearTimer, listDays, save, saveSet, writeRest, writeTimer } from '../../core/store'
import { atDate, hm } from '../../core/time'
import type { CardTpl, Item } from '../../core/types'
import { esc, q } from '../../core/util'
import { rememberRecentActivity, typedTask } from '../sheets/add'
import { render } from '../render'
import { tx } from '../settings/lang'
import { box, chipRow, closeSheet, openSheet } from '../sheets/sheet'
import { showNote, showUndoToast } from '../spine/rowfx'
import { bindStateTiles, stateTiles } from '../states/states'
import { syncAlertSchedule, syncTabTitle } from '../now/alerts'
import { unlockAudio } from '../../fx/sound'

let drawn = ''
/** The one button. It is there in Play for today, also on a day with nothing on it. */
export function renderPlusNow() {
  const host = document.getElementById('plusNow')
  if (!host) return
  const html = isViewingToday()
    ? '<button type="button" class="pnBtn" id="pnBtn" aria-haspopup="dialog">+ ' +
      esc(tx('Now')) +
      '</button>'
    : ''
  if (html === drawn && !!host.childElementCount === !!html) return
  host.innerHTML = drawn = html
  const b = document.getElementById('pnBtn')
  if (b) b.onclick = () => openPlusNow()
}

const LENGTHS = [10, 15, 30, 45, 60, 90, 0]
/** The days that say what is done often. */
const recentDays = () => {
  const from = shiftDate(LIVE_DATE, -42)
  return listDays().filter(d => d.date >= from && d.date <= LIVE_DATE)
}

/** "For an hour" is an hour in all, not three sets of one. */
const inOne = ({ reps: _, rest: __, ...t }: CardTpl): CardTpl =>
  t.type === 'sets' ? { ...t, reps: 0, type: 'timer' } : { ...t, reps: 0 }

interface Choice {
  tpl: CardTpl
  at?: string
  /** typed and not one of the activities yet */
  fresh?: boolean
}

export function openPlusNow() {
  const bundles = (S.set.groups || []).filter(g => g.bundle && g.items.length).slice(0, 3),
    often = oftenDone(recentDays(), 8 - bundles.length),
    picks = [
      ...bundles.map(g => ({
        name: g.name,
        ic: g.icon || g.items[0].ic,
        tpl: () => expandGroupTemplates(g)[0],
      })),
      ...often.map(o => ({ name: o.name, ic: o.tpl.ic, tpl: () => ({ ...o.tpl }) })),
    ]
  let picked = -1,
    /** a length picked here; else its own */
    m: number | undefined,
    text = ''
  box.classList.remove('obBox', 'iWide')
  box.innerHTML =
    '<div class="pnBox"><h4>' +
    esc(tx('What now?')) +
    '</h4><form id="pnF" novalidate><input class="tin" id="pnT" type="text" maxlength="120" autocomplete="off" enterkeyhint="done" placeholder="' +
    esc(tx('read for an hour with music')) +
    '" aria-label="' +
    esc(tx('What do you want to do?')) +
    '"></form><div class="pnPick" id="pnP" role="group" aria-label="' +
    esc(tx('Things I do often')) +
    '">' +
    picks
      .map(
        (p, i) =>
          '<button type="button" data-i="' +
          i +
          '" aria-pressed="false">' +
          (p.ic ? '<span aria-hidden="true">' + esc(p.ic) + '</span> ' : '') +
          esc(p.name) +
          '</button>',
      )
      .join('') +
    '</div>' +
    chipRow('pnL', LENGTHS, -1, v => esc(v ? tx('{n} min', { n: v }) : tx('as long as it takes'))) +
    '<div class="pnSay" id="pnS" aria-live="polite"></div><div class="pnGo" id="pnG"></div><details class="pnSt"><summary>' +
    esc(tx('Or note how the day is')) +
    '</summary>' +
    stateTiles() +
    '</details><div class="opts"><button type="button" id="cx">' +
    esc(tx('Cancel')) +
    '</button></div></div>'

  /** What is chosen. `look`: only to show it. */
  const choice = (look: boolean): Choice | null => {
    if (picked >= 0) {
      const tpl = picks[picked].tpl()
      if (m === 0) tpl.kind = 'open'
      else if (m) Object.assign(tpl, { m, kind: 'clock' })
      return { tpl: m === undefined ? tpl : inOne(tpl) }
    }
    const r = typedTask(text, { m, loose: true, look })
    return r && { tpl: r.saidLength ? inOne(r.tpl) : r.tpl, at: r.at, fresh: !r.known }
  }
  const make = (c: Choice): Item[] => {
    const items = mkAll(c.tpl, new Set(D().items.map(i => i.id)), LIVE_DATE)
    // something that just gets ticked has no clock to end; a length that was said needs one
    if (items[0].type === 'tick' && c.tpl.kind === 'clock') items[0].type = 'timer'
    if (c.at) items[0].at = atDate(c.at, LIVE_DATE)
    return items
  }
  const how = (): NowHow[] => (choice(true)?.at ? ['next'] : todo().length ? ['now', 'next'] : ['now'])

  const say = () => {
    const c = choice(true),
      ways = how(),
      items = c && make(c)
    q('#pnG', box).innerHTML = ways
      .map(
        (w, i) =>
          '<button type="button" data-how="' +
          w +
          '"' +
          (i ? '' : ' class="p"') +
          (c ? '' : ' disabled') +
          '>' +
          esc(tx(w === 'now' ? 'Start now' : c?.at ? 'Put it on today' : 'Put it next')) +
          '</button>',
      )
      .join('')
    q('#pnG', box).toggleAttribute('data-one', ways.length === 1)
    box.querySelectorAll<HTMLElement>('#pnL button').forEach(b => {
      const own = items && !items[0].reps ? (items[0].kind === 'open' ? 0 : items[0].m) : null
      b.setAttribute('aria-pressed', String(own !== null && +b.dataset.v! === own))
    })
    box
      .querySelectorAll<HTMLElement>('#pnP button')
      .forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.i! === picked)))
    if (!items) {
      q('#pnS', box).innerHTML =
        '<p class="hint">' +
        esc(tx('Pick something or type it. You see when it ends before you start.')) +
        '</p>'
      return
    }
    const f = foresee(items, ways[0]),
      other = ways[1] && foresee(items, ways[1])
    q('#pnS', box).innerHTML = sayHTML(title(items[0]), f, ways[0]) + (other ? nextHTML(other) : '')
    box.querySelectorAll<HTMLElement>('#pnG button').forEach(b => {
      b.onclick = () => go(b.dataset.how as NowHow)
    })
  }

  const go = (w: NowHow) => {
    const c = choice(false)
    if (!c) return
    const items = make(c),
      it = items[0],
      f = foresee(items, w),
      name = title(it),
      // done before under this name, or a known activity: then it is there to pick already
      offer = !!c.fresh && !recentDays().some(d => d.items.some(i => kindOf(i) === kindOf(it)))
    if (w === 'now') unlockAudio()
    const r = putIn(items, w)
    if (!c.fresh) rememberRecentActivity(c.tpl)
    write()
    closeSheet()
    showUndoToast(
      f.ends
        ? tx(w === 'now' ? '{name} until {t}' : '{name} comes next, until {t}', { name, t: hm(f.ends) })
        : tx(w === 'now' ? '{name} started' : '{name} comes next', { name }),
      () => {
        r.undo()
        write()
      },
      'pnUndo',
      8000,
      offer ? { id: 'pnKeep', label: tx('Save this for next time'), go: () => keep(it) } : undefined,
    )
  }

  box.querySelectorAll<HTMLElement>('#pnP button').forEach(b => {
    b.onclick = () => {
      picked = picked === +b.dataset.i! ? -1 : +b.dataset.i!
      m = undefined
      q<HTMLInputElement>('#pnT', box).value = text = ''
      say()
    }
  })
  box.querySelectorAll<HTMLElement>('#pnL button').forEach(b => {
    b.onclick = () => {
      m = +b.dataset.v!
      say()
    }
  })
  bindStateTiles(box)
  const inp = q<HTMLInputElement>('#pnT', box)
  inp.oninput = () => {
    text = inp.value.trim()
    picked = -1
    m = undefined
    say()
  }
  q<HTMLFormElement>('#pnF', box).onsubmit = e => {
    e.preventDefault()
    // Enter only closes the keyboard: starting is a tap of its own, after the line was read
    inp.blur()
  }
  q('#cx', box).onclick = closeSheet
  say()
  openSheet()
  if (!matchMedia('(pointer: coarse)').matches) inp.focus({ preventScroll: true })
}

/** "Reading ends 16:20 · done by 18:40 → 19:40", and what it gets in the way of. */
function sayHTML(name: string, f: Foresight, how: NowHow): string {
  return (
    '<p><b>' +
    esc(
      f.ends
        ? how === 'now'
          ? tx('{name} ends {t}', { name, t: hm(f.ends) })
          : tx('{name}: {a} to {b}', { name, a: hm(f.starts), b: hm(f.ends) })
        : tx('{name}, as long as it takes', { name }),
    ) +
    '</b>' +
    esc(doneBy(f)) +
    '</p>' +
    clashHTML(f)
  )
}
const nextHTML = (f: Foresight) =>
  '<p class="hint">' +
  esc(tx('Put next, it starts {t}', { t: hm(f.starts) }) + (f.was === undefined ? '' : ' · ' + doneBy(f))) +
  '</p>' +
  (f.clash ? clashHTML(f) : '')
const doneBy = (f: Foresight) =>
  f.was === undefined
    ? ''
    : hm(f.was) === hm(f.then)
      ? tx('still done by {t}', { t: hm(f.then) })
      : tx('done by {a} → {b}', { a: hm(f.was), b: hm(f.then) })
const clashHTML = (f: Foresight) =>
  f.clash
    ? '<p class="pnWarn">' +
      esc(
        tx('{name} is fixed at {t} and stays there, but what comes before it runs until {u}.', {
          name: title(f.clash.it),
          t: hm(f.clash.at),
          u: hm(f.clash.until),
        }),
      ) +
      '</p>'
    : ''

function write() {
  S.pendingRender = false
  save()
  if (S.timer) writeTimer()
  else clearTimer()
  if (S.rest) writeRest()
  else clearRest()
  S.rowCache.clear()
  syncAlertSchedule()
  syncTabTitle()
  render()
}

/** It is there to pick from now on: with things inside as a bundle, else among my own activities. */
function keep(it: Item) {
  const name = title(it)
  if (it.linked || D().items.some(i => i.parent === it.id)) {
    const all = S.set.groups || [],
      g = bundleFromItem(it, D().items, name, all)
    S.set.groups = upsertById(all, g)
  } else
    S.set.lib = (S.set.lib || [])
      .filter(x => typeof x === 'string' || x.t.toLowerCase() !== name.toLowerCase())
      .concat([{ t: name, m: it.m, w: it.w, ic: it.ic || '', ...(it.kind ? { kind: it.kind } : {}) }])
  saveSet()
  showNote(tx('{name} is saved for next time.', { name }))
}
