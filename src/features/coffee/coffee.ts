// Logging a coffee by hand: at home or at one of the cafés, which have their prices. What is counted, and where it shows,
// is features/counters.
import { feel } from '../../fx/feel'
import type { Cafe, Cup, Day } from '../../core/types'
import { DRINKS } from '../../core/content'
import { syncCoffeeLeaf } from '../../core/coffee'
import { coffeeCsv } from '../../core/csv'
import { eventsNow } from '../../core/events'
import { D, DATE } from '../../core/plan'
import { S } from '../../core/state'
import { changeToday, listDays, save, saveSet } from '../../core/store'
import { eur } from '../../core/time'
import { $, esc } from '../../core/util'
import { renderCounters } from '../counters/counters'
import { render } from '../render'
import { bindPressGroup, box, closeSheet, openSheet } from '../sheets/sheet'
import { tx } from '../settings/lang'

/** Take a cup off the log again. */
export function dropCup(at: number) {
  D().coffee.splice(at, 1)
  const synced = syncCoffeeLeaf(D(), true)
  save()
  if (synced) render()
}
/** Today's last cup, whatever day is on screen. Returns what puts it back. */
export function dropLastCup(): () => void {
  const change = (fn: (d: Day) => void) => {
    changeToday(d => {
      fn(d)
      syncCoffeeLeaf(d, true)
    })
    render()
  }
  let cup: Cup | undefined
  change(d => void (cup = d.coffee.pop()))
  return () => {
    if (cup) change(d => void d.coffee.push(cup!))
  }
}
export function logCup(c: Cup) {
  changeToday(d => {
    d.coffee.push(c)
    syncCoffeeLeaf(d, true)
  })
  render()
  renderCounters(true)
  const btn = document.querySelector<HTMLElement>('.cnt[data-id=coffee] .cntP')
  if (!S.RM && btn) {
    const f = document.createElement('span')
    f.className = 'plus1'
    f.textContent = '+1'
    btn.append(f)
    setTimeout(() => f.remove(), 950)
  }
  feel('saved')
}
export function openCafePick() {
  const cafes = S.set.cafes.filter(c => c.n !== 'Home')
  let sel: Cafe | undefined = cafes.find(c => c.n === S.set.lastCafe) || cafes[0],
    drink = 'Cappuccino'
  box.innerHTML =
    '<h4>' +
    tx('Coffee') +
    '</h4><button type="button" class="cofHome" id="cHome">' +
    tx('Home coffee') +
    '<small>' +
    tx('free') +
    '</small></button><div class="lab">' +
    tx('or at a café') +
    '</div><div class="cl" id="cl">' +
    cafes
      .map(
        c =>
          '<button data-n="' +
          esc(c.n) +
          '" aria-pressed="' +
          (!!sel && c.n === sel.n) +
          '">' +
          esc(c.n) +
          '<span>' +
          eur(c.p) +
          '</span></button>',
      )
      .join('') +
    '<button id="newC" style="background:none;border:1px dashed var(--line);justify-content:center">+ ' +
    tx('New café') +
    '</button></div>' +
    '<div class="lab">' +
    tx('drink') +
    '</div><div class="fg chips" id="dk">' +
    DRINKS.map(
      x => '<button data-v="' + esc(x) + '" aria-pressed="' + (x === drink) + '">' + esc(tx(x)) + '</button>',
    ).join('') +
    '</div>' +
    '<div class="lab">' +
    tx('price') +
    '</div><div class="fld" style="grid-template-columns:1fr"><input id="pr" type="number" inputmode="decimal" step="0.05" min="0" value="' +
    (sel ? sel.p.toFixed(2) : '') +
    '" aria-label="' +
    tx('Price in euro') +
    '" style="text-align:center;font:700 20px Space Mono,monospace"></div>' +
    '<div class="fg opts"><button class="p" id="logC"' +
    (sel ? '' : ' disabled') +
    '>' +
    tx('Log coffee') +
    '</button><button id="cx">' +
    tx('Cancel') +
    '</button></div>'
  bindPressGroup('#cl button[data-n]', b => {
    sel = cafes.find(c => c.n === b.dataset.n)
    $('pr').value = sel!.p.toFixed(2)
    $('logC').disabled = false
  })
  bindPressGroup('#dk button', b => {
    drink = b.dataset.v!
  })
  $('cHome').onclick = () => {
    closeSheet()
    logCup({ t: Date.now(), w: 'Home', dr: tx('Home coffee'), p: 0 })
  }
  $('newC').onclick = () => openNewCafe()
  $('logC').onclick = () => {
    if (!sel) return
    const p = Math.max(0, parseFloat($('pr').value) || 0)
    S.set.lastCafe = sel.n
    saveSet()
    closeSheet()
    logCup({ t: Date.now(), w: sel.n, dr: drink, p })
  }
  $('cx').onclick = closeSheet
  openSheet()
}
/** Add a café, or take one off the list. */
export function openNewCafe(back: () => void = openCafePick) {
  box.innerHTML =
    '<h4>' +
    tx('New café') +
    '</h4><div class="fld"><input id="kN" placeholder="' +
    tx('Name') +
    '" aria-label="' +
    tx('Café name') +
    '"><input id="kP" type="number" inputmode="decimal" step="0.05" min="0" placeholder="€" aria-label="' +
    tx('Cappuccino price in euro') +
    '"></div>' +
    '<div class="fg opts"><button class="p" id="kA">' +
    tx('Add') +
    '</button></div>' +
    (S.set.cafes.length > 1
      ? '<div class="lab">' +
        tx('remove') +
        '</div><div class="fg chips" id="kR">' +
        S.set.cafes
          .filter(c => c.n !== 'Home')
          .map(c => '<button data-n="' + esc(c.n) + '">✕ ' + esc(c.n) + '</button>')
          .join('') +
        '</div>'
      : '') +
    '<div class="fg opts"><button id="cx">' +
    tx('Back') +
    '</button></div>'
  $('kN').focus()
  $('kA').onclick = () => {
    const n = $('kN').value.trim()
    if (!n) {
      $('kN').focus()
      return
    }
    const p = Math.max(0, parseFloat($('kP').value) || 0),
      ex = S.set.cafes.find(c => c.n.toLowerCase() === n.toLowerCase())
    if (ex) ex.p = p
    else S.set.cafes.push({ n, p })
    S.set.lastCafe = ex ? ex.n : n
    saveSet()
    back()
  }
  box.querySelectorAll<HTMLElement>('#kR button').forEach(
    b =>
      (b.onclick = () => {
        S.set.cafes = S.set.cafes.filter(c => c.n !== b.dataset.n)
        saveSet()
        openNewCafe(back)
      }),
  )
  $('cx').onclick = back
}
export async function coffeeCSV() {
  const byDate = new Map<string, Day>(listDays().map(x => [x.date, x]))
  byDate.set(DATE, D())
  if (S.db) {
    try {
      const q = await S.db.collection('days').get()
      q.docs.forEach((x: any) => {
        const d = x.data() as Day
        if (d && d.date && d.date !== DATE) byDate.set(d.date, d)
      })
    } catch (e) {}
  }
  return coffeeCsv([...byDate.values()], eventsNow()).replace(/^\uFEFF/, '')
}
