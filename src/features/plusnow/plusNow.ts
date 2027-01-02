// "+ Add" in Play: the button under Focus and over the list, and what the Add sheet (sheets/add.ts) does there. A thing
// that was picked or typed starts now, comes next, or comes later. One line says when it ends and what that does to
// "done by"; that line is the review. core/nowInsert.ts does the sums and the change.
import { isPhone } from '../spine/dom'
import { bundleFromItem, upsertById } from '../../core/plans'
import { kindOf } from '../../core/filter'
import { shiftDate } from '../../core/history'
import { D, LIVE_DATE, dayGoesOn, isViewingToday, mkAll, tid, title, todo, doneByAt } from '../../core/plan'
import { beforeClock, mustAsk } from '../now/rounds'
import { foresee, putIn, type Foresight, type NowHow } from '../../core/nowInsert'
import { S } from '../../core/state'
import { clearRest, clearTimer, listDays, save, saveSet, writeRest, writeTimer } from '../../core/store'
import { atDate, hm } from '../../core/time'
import type { CardTpl, Item } from '../../core/types'
import { withUsual } from '../../core/usual'
import { esc } from '../../core/util'
import { openAdd, rememberRecentActivity } from '../sheets/add'
import { render } from '../render'
import { tx } from '../settings/lang'
import { focusMoreHTML, openFocusMore } from '../now/now'
import { showNote, showUndoToast } from '../spine/rowfx'
import { syncAlertSchedule, syncTabTitle } from '../now/alerts'
import { unlockAudio } from '../../fx/sound'

let drawn = ''
/** + Add, and ⋯ after the quick log. They are there in Play for today, also on a day with nothing on it. */
export function renderPlusNow() {
  const host = document.getElementById('plusNow'),
    more = document.getElementById('focusMoreBox')
  if (!host || !more) return
  const today = isViewingToday(),
    // an empty day has "Add it myself" in its card, and one that was only logged "What's next?"
    add =
      today && D().items.length && !dayGoesOn()
        ? '<button type="button" class="pnBtn pnAdd" id="pnBtn" aria-haspopup="dialog">' +
          esc(tx('+ Add')) +
          '</button>'
        : '',
    dots = today ? focusMoreHTML() : ''
  if (add + dots === drawn && !!host.childElementCount === !!add) return
  drawn = add + dots
  host.innerHTML = add
  more.innerHTML = dots
  const b = document.getElementById('pnBtn'),
    m = document.getElementById('focusMore')
  if (b) b.onclick = () => openAdd(undefined, b)
  if (m) m.onclick = openFocusMore
}

/** The days that say what is done often. */
export const recentDays = () => {
  const from = shiftDate(LIVE_DATE, -42)
  return listDays().filter(d => d.date >= from && d.date <= LIVE_DATE)
}

/** "For an hour" is an hour in all, not three sets of one. */
const inOne = ({ reps: _, rest: __, ...t }: CardTpl): CardTpl =>
  t.type === 'sets' ? { ...t, reps: 0, type: 'timer' } : { ...t, reps: 0 }

/** What was picked or typed in the sheet. */
export interface PlayChoice {
  tpl: CardTpl
  at?: string
  /** a length was said or picked: it is one stretch of that long */
  long?: boolean
  /** typed and not one of the activities yet */
  fresh?: boolean
}
/** The tasks it would become. */
export function makeChoice(c: PlayChoice): Item[] {
  const tpl = c.long ? inOne(c.tpl) : withUsual(c.tpl),
    items = mkAll(tpl, new Set(D().items.map(i => i.id)), LIVE_DATE)
  // something that just gets ticked has no clock to end; a length that was said needs one
  if (items[0].type === 'tick' && tpl.kind === 'clock') items[0].type = 'timer'
  if (c.at) items[0].at = atDate(c.at, LIVE_DATE)
  return items
}

const HOW: Record<NowHow, string> = { now: 'Start now', next: 'Next', later: 'Later' }
/** When it can come, and what each does. Next and Later are one button when they are the same place. */
function ways(items: Item[]): [NowHow, Foresight][] {
  if (items[0].at) return [['later', foresee(items, 'later')]]
  const all: NowHow[] = todo().length ? ['now', 'next', 'later'] : ['now', 'later']
  const out = all.map((w): [NowHow, Foresight] => [w, foresee(items, w)])
  const same = out.length === 3 && out[1][1].starts === out[2][1].starts
  return same ? out.slice(0, 2) : out
}

/** The line that says what happens, and the buttons. */
export function playFoot(items: Item[], plan = false): string {
  const all = ways(items),
    // planning the day: nothing has to start, so it goes on the day first of all
    w = plan ? all.filter(([how]) => how !== 'next').reverse() : all
  return (
    '<div class="adSay" aria-live="polite">' +
    sayHTML(title(items[0]), w[0][1], w[0][0]) +
    '</div><div class="adGo">' +
    w
      .map(
        ([how, f], i) =>
          '<button type="button" data-how="' +
          how +
          '"' +
          (i ? '' : ' class="p"') +
          '>' +
          esc(tx(items[0].at ? 'Add to today' : plan && how === 'later' ? 'Add' : HOW[how])) +
          // when the others would start
          (!plan && i && f.starts ? '<small>' + hm(f.starts) + '</small>' : '') +
          '</button>',
      )
      .join('') +
    '</div>'
  )
}

/** What was put on the day while planning, and what it makes of it. */
export const plannedHTML = (names: string[]) =>
  '<div class="adSay"><p><b>' +
  esc(names.join(', ')) +
  '</b> ' +
  esc(tx('done by {t} if you start now', { t: doneByAt() })) +
  '</p></div><div class="adGo"><button type="button" id="cBack">' +
  esc(tx('Undo')) +
  '</button><button type="button" class="p" id="cShow">' +
  esc(tx('That’s my day')) +
  '</button></div>'

/** Put it in and start it. A long task is asked about first, when the sheet it was picked in has closed. */
export function startChoice(c: PlayChoice) {
  const it = makeChoice(c)[0]
  if (mustAsk(it)) setTimeout(() => beforeClock(it, () => void putChoice(c, 'now')))
  else putChoice(c, 'now')
}
/** Put it in and say so, with Undo. `quiet`: the sheet stays open and says it itself. */
export function putChoice(c: PlayChoice, how: NowHow, quiet = false) {
  const items = makeChoice(c),
    it = items[0],
    f = foresee(items, how),
    name = title(it),
    // done before under this name, or a known activity: then it is there to pick already. Not on a phone: there the
    // message would be two rows and lie over + Add, and Add offers what was done lately anyway
    offer = !!c.fresh && !isPhone() && !recentDays().some(d => d.items.some(i => kindOf(i) === kindOf(it)))
  if (how === 'now') unlockAudio()
  const r = putIn(items, how)
  if (!c.fresh) rememberRecentActivity(c.tpl)
  write()
  const undo = () => {
    r.undo()
    write()
  }
  if (quiet) return { name, undo }
  showUndoToast(
    how === 'later'
      ? tx('{name} is on today at {t}', { name, t: hm(f.starts) })
      : f.ends
        ? tx(how === 'now' ? '{name} until {t}' : '{name} comes next, until {t}', { name, t: hm(f.ends) })
        : tx(how === 'now' ? '{name} started' : '{name} comes next', { name }),
    undo,
    'pnUndo',
    8000,
    offer ? { id: 'pnKeep', label: tx('Save this for next time'), go: () => keep(it) } : undefined,
  )
}

/** "Reading ends 16:20 · done by 18:40 → 19:40", and what it gets in the way of. */
function sayHTML(name: string, f: Foresight, how: NowHow): string {
  const by = doneBy(f)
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
    (by ? ' <span>' + esc(by) + '</span>' : '') +
    '</p>' +
    clashHTML(f)
  )
}
const doneBy = (f: Foresight) =>
  f.was === undefined
    ? ''
    : hm(f.was) === hm(f.then)
      ? tx('still done by {t}', { t: f.guess + hm(f.then) })
      : tx('done by {a} → {b}', { a: hm(f.was), b: f.guess + hm(f.then) })
const clashHTML = (f: Foresight) =>
  f.clash
    ? '<p class="adWarn">' +
      esc(
        tx('{name} stays at {t}, but what comes before it takes until {u}.', {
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
