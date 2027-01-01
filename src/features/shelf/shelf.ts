// The shelf in Edit, for planning another day (and today while it is empty): drag something onto the tree, or tap it.
// Making a plan with an AI stays first and biggest (io/ways.ts); this is for adjusting, or for doing it by hand.
import { canGoIn } from '../../core/bundle'
import { D, LIVE_DATE, isPlay, isViewingPast, isViewingToday, mkAll, viewDate } from '../../core/plan'
import { putOn, shelfOf, single, type ShelfRow, type ShelfThing } from '../../core/shelf'
import { shiftDate } from '../../core/history'
import { S } from '../../core/state'
import { listDays, save } from '../../core/store'
import { startsNow } from '../../core/today'
import { parseLocalDate } from '../../core/time'
import { esc } from '../../core/util'
import { dragOut } from '../details/dropInto'
import { insideText } from '../details/details'
import { openLibrary } from '../library/library'
import { firstEmpty } from '../now/beginDay'
import { sayPassed } from '../now/passed'
import { render } from '../render'
import { shortDay, tx } from '../settings/lang'
import { closeSheet } from '../sheets/sheet'
import { showUndoToast } from '../spine/rowfx'
import { bindTrackerTiles, trackerLabel, trackerTiles } from '../trackers/logIt'

/** opened or closed by hand; else open while the day is empty */
let open: boolean | null = null,
  drawn = '',
  /** what the rows were made from, so that they are not worked out again at every tick */
  key = '',
  rows: ShelfRow[] = []

const empty = () => !D().items.some(i => i.status !== 'dropped')
const wanted = () =>
  S.screen === 'edit' &&
  !isPlay() &&
  !isViewingPast() &&
  !S.onboardingReplay &&
  !firstEmpty() &&
  (!isViewingToday() || empty())
export const shelfHere = () => wanted()

const dayName = (date: string) =>
  date === LIVE_DATE
    ? tx('Today’s plan')
    : date === shiftDate(LIVE_DATE, -1)
      ? tx('Yesterday’s plan')
      : tx('Plan of {day}', { day: shortDay(parseLocalDate(date)) })
const rowName = (r: ShelfRow) =>
  r.date
    ? dayName(r.date)
    : tx(r.id === 'saved' ? 'My templates' : r.id === 'often' ? 'Things I do often' : 'My bundles')
const nameOf = (x: ShelfThing) =>
  x.name || (x.id === 'usual' ? tx('My usual day') : tx('All of it ({n})', { n: x.tpls.length }))

function read() {
  const set = S.set,
    now = [
      viewDate(),
      S.drafting,
      LIVE_DATE,
      S.set.lang,
      listDays().length,
      JSON.stringify(S.days.get(LIVE_DATE)?.items.map(i => [i.id, i.t, i.m, i.status, i.parent])),
      JSON.stringify([set.plans, set.day, set.groups]).length,
      (set.groups || []).map(g => g.id + g.name).join(),
    ].join('|')
  if (now === key) return
  key = now
  rows = shelfOf({
    days: listDays().slice(-60),
    plans: set.plans,
    usual: set.day,
    groups: set.groups,
    on: viewDate(),
    today: LIVE_DATE,
  })
}

export function renderShelf() {
  const host = document.getElementById('shelf')
  if (!host || S.dragging) return
  if (!wanted()) {
    if (drawn) host.textContent = drawn = ''
    host.hidden = true
    return
  }
  host.hidden = false
  // on an empty day the two ways to make a plan come first, then this
  const list = document.getElementById('list')!,
    after = empty() ? list : document.getElementById('planActs')!
  if (after.nextElementSibling !== host) after.after(host)
  read()
  const on = open ?? empty(),
    html =
      '<button type="button" class="shHead" id="shHead" aria-expanded="' +
      on +
      '" aria-controls="shBody"><b>' +
      esc(tx('Take from the shelf')) +
      '</b><small>' +
      esc(tx('your plans, templates and what you do often')) +
      '</small></button>' +
      (on
        ? '<div class="shBody" id="shBody"><p class="hint shHow">' +
          esc(tx('Tap to add it at the end.')) +
          '</p><p class="hint shHowPc">' +
          esc(tx('Click to add it at the end, or drag it to its place.')) +
          '</p>' +
          rows
            .map(
              r =>
                '<div class="shRow" role="group" aria-label="' +
                esc(rowName(r)) +
                '"><span class="shLab">' +
                esc(rowName(r)) +
                '</span><div class="shThings">' +
                r.things
                  .map(x => {
                    const sub = x.tpls.length === 1 && x.tpls[0].inside?.length ? insideText(x.tpls[0]) : ''
                    return (
                      '<button type="button" class="shT' +
                      (x.tpls.length > 1 ? ' all' : '') +
                      '" data-sh="' +
                      esc(x.id) +
                      '">' +
                      (x.ic ? '<span aria-hidden="true">' + esc(x.ic) + '</span> ' : '') +
                      esc(nameOf(x)) +
                      (sub ? '<small>' + esc(sub) + '</small>' : '') +
                      '</button>'
                    )
                  })
                  .join('') +
                '</div></div>',
            )
            .join('') +
          (S.drafting
            ? ''
            : '<div class="shRow" role="group" aria-label="' +
              esc(trackerLabel()) +
              '"><span class="shLab">' +
              esc(trackerLabel()) +
              '</span>' +
              trackerTiles() +
              '</div>') +
          '<button type="button" class="shLib" id="shLib">' +
          esc(tx('Library')) +
          ' →</button></div>'
        : '')
  if (html === drawn && host.childElementCount) return
  host.innerHTML = drawn = html
  bind(host)
}

function add(x: ShelfThing, at: { before?: string | null; into?: string } = {}) {
  const d = D(),
    date = d.date,
    r = putOn(d, x, at)
  // onto today: a time that went by is no use any more
  sayPassed(startsNow(d, new Set(r.items.map(i => i.id))))
  // it stays open while things are taken from it
  open = true
  S.justDone.add('')
  S.rowCache.clear()
  save()
  render()
  showUndoToast(tx('Added: {name}', { name: nameOf(x) }), () => {
    const now = D()
    if (now.date !== date) return
    r.undo(now)
    S.rowCache.clear()
    save()
    render()
  })
}

function bind(host: HTMLElement) {
  document.getElementById('shHead')!.onclick = () => {
    open = !(open ?? empty())
    renderShelf()
    document.getElementById('shHead')?.focus({ preventScroll: true })
  }
  const lib = document.getElementById('shLib')
  if (lib) lib.onclick = () => openLibrary('mine', closeSheet)
  bindTrackerTiles(host, undefined, renderShelf)
  const all = rows.flatMap(r => r.things)
  host.querySelectorAll<HTMLElement>('[data-sh]').forEach(b => {
    const x = all.find(y => y.id === b.dataset.sh)
    if (!x) return
    b.onclick = () => add(x)
    dragOut(b, {
      host: '',
      list: () => document.getElementById('list'),
      label: nameOf(x),
      alone: true,
      may: h => {
        if (!single(x)) return false
        const d = D(),
          probe = mkAll(x.tpls[0], new Set(d.items.map(i => i.id)), d.date)[0]
        return canGoIn(probe, h, [...d.items, probe])
      },
      drop: at => add(x, at),
    })
  })
}
