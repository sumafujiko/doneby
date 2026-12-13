// The legacy coffee log widget (Coffee is now a module with cups/where/spend details; Day.coffee stays readable).
import type { Cafe, Cup, Day } from '../../core/types'
import { DRINKS } from '../../core/content'
import { syncCoffeeLeaf } from '../../core/coffee'
import { moduleIdOf } from '../../core/modules'
import { D, DATE } from '../../core/plan'
import { S } from '../../core/state'
import { listDays, save, saveSet } from '../../core/store'
import { eur, hm } from '../../core/time'
import { $, esc } from '../../core/util'
import { countUp, flipTo } from '../../fx/text'
import { render } from '../render'
import { box, closeSheet, openSheet } from '../sheets/sheet'

/* coffee */
export function renderCoffee(pop?: boolean) {
  const d = D(),
    n = d.coffee.length,
    spent = d.coffee.reduce((a, c) => a + (c.p || 0), 0)
  // Coffee is a module now; keep the legacy widget visible only when enabled in Settings or when today has legacy cups.
  $('cofSec').hidden = (S.set.widgets || {}).coffee !== true && n === 0
  const b = $('cofN')
  if (b.textContent !== String(n)) {
    if (pop && b.textContent.length === String(n).length) flipTo(b, String(n))
    else b.textContent = String(n)
  }
  if (!$('cofE')) $('cofMeta').innerHTML = '<b id="cofE"></b>today'
  const ce = $('cofE')
  if (ce.dataset.v !== String(spent)) {
    if (pop && ce.textContent) countUp(ce, spent)
    else {
      ce.textContent = eur(spent)
      ce.dataset.v = String(spent)
    }
  }
  const lc = S.set.cafes.find(c => c.n === S.set.lastCafe && c.n !== 'Home')
  $('cCafe').innerHTML = 'Café<small>' + (lc ? esc(lc.n) + ' · ' + eur(lc.p) : 'pick a café') + '</small>'
  const sig = JSON.stringify(d.coffee)
  if ($('cups').dataset.sig === sig) return
  $('cups').dataset.sig = sig
  $('cups').innerHTML = d.coffee
    .map(
      (c, i) =>
        '<div class="cup"><span>' +
        hm(c.t) +
        '</span><span class="w">' +
        esc(c.w) +
        (c.dr && c.dr !== 'Cappuccino' && c.w !== 'Home' ? ' · ' + esc(c.dr) : '') +
        '</span><span>' +
        (c.p ? eur(c.p) : 'free') +
        '</span><button data-i="' +
        i +
        '" aria-label="Remove this cup">✕</button></div>',
    )
    .join('')
  $('cups')
    .querySelectorAll<HTMLElement>('button')
    .forEach(
      x =>
        (x.onclick = () => {
          const row = x.closest('.cup'),
            go = () => {
              D().coffee.splice(+x.dataset.i!, 1)
              const synced = syncCoffeeLeaf(D(), true)
              save()
              if (synced) render()
              else renderCoffee(true)
            }
          if (S.RM) go()
          else
            row!.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(30px)' }], {
              duration: 200,
            }).onfinish = go
        }),
    )
}
export function logCup(c: Cup, btn?: HTMLElement) {
  D().coffee.push(c)
  const synced = syncCoffeeLeaf(D(), true)
  save()
  if (synced) render()
  renderCoffee(true)
  if (!S.RM && btn) {
    const f = document.createElement('span')
    f.className = 'plus1'
    f.textContent = '+1'
    const card = btn.closest('.card')!,
      r = btn.getBoundingClientRect(),
      cr = card.getBoundingClientRect()
    f.style.left = r.left - cr.left + r.width / 2 + 'px'
    f.style.top = r.top - cr.top + 'px'
    card.appendChild(f)
    setTimeout(() => f.remove(), 950)
  }
  try {
    navigator.vibrate && navigator.vibrate(10)
  } catch (e) {}
}
export function openCafePick() {
  const cafes = S.set.cafes.filter(c => c.n !== 'Home')
  let sel: Cafe | undefined = cafes.find(c => c.n === S.set.lastCafe) || cafes[0],
    drink = 'Cappuccino'
  box.innerHTML =
    '<h4>Café coffee</h4><div class="cl" id="cl">' +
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
    '<button id="newC" style="background:none;border:1px dashed var(--line);justify-content:center">+ New café</button></div>' +
    '<div class="lab">drink</div><div class="chips" id="dk">' +
    DRINKS.map(
      x => '<button data-v="' + esc(x) + '" aria-pressed="' + (x === drink) + '">' + esc(x) + '</button>',
    ).join('') +
    '</div>' +
    '<div class="lab">price</div><div class="fld" style="grid-template-columns:1fr"><input id="pr" type="number" inputmode="decimal" step="0.05" min="0" value="' +
    (sel ? sel.p.toFixed(2) : '') +
    '" aria-label="Price in euro" style="text-align:center;font:700 20px Space Mono,monospace"></div>' +
    '<div class="opts"><button class="p" id="logC"' +
    (sel ? '' : ' disabled') +
    '>Log coffee</button><button id="cx">Cancel</button></div>'
  box.querySelectorAll<HTMLElement>('#cl button[data-n]').forEach(
    b =>
      (b.onclick = () => {
        sel = cafes.find(c => c.n === b.dataset.n)
        box
          .querySelectorAll<HTMLElement>('#cl button[data-n]')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        $('pr').value = sel!.p.toFixed(2)
        $('logC').disabled = false
      }),
  )
  box.querySelectorAll<HTMLElement>('#dk button').forEach(
    b =>
      (b.onclick = () => {
        drink = b.dataset.v!
        box
          .querySelectorAll<HTMLElement>('#dk button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
      }),
  )
  $('newC').onclick = openNewCafe
  $('logC').onclick = () => {
    if (!sel) return
    const p = Math.max(0, parseFloat($('pr').value) || 0)
    S.set.lastCafe = sel.n
    saveSet()
    closeSheet()
    logCup({ t: Date.now(), w: sel.n, dr: drink, p }, $('cCafe'))
  }
  $('cx').onclick = closeSheet
  openSheet()
}
export function openNewCafe() {
  box.innerHTML =
    '<h4>New café</h4><div class="fld"><input id="kN" placeholder="Name" aria-label="Café name"><input id="kP" type="number" inputmode="decimal" step="0.05" min="0" placeholder="€" aria-label="Cappuccino price in euro"></div>' +
    '<div class="opts"><button class="p" id="kA">Add</button></div>' +
    (S.set.cafes.length > 1
      ? '<div class="lab">remove</div><div class="chips" id="kR">' +
        S.set.cafes
          .filter(c => c.n !== 'Home')
          .map(c => '<button data-n="' + esc(c.n) + '">✕ ' + esc(c.n) + '</button>')
          .join('') +
        '</div>'
      : '') +
    '<div class="opts"><button id="cx">Back</button></div>'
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
    renderCoffee(false)
    openCafePick()
  }
  box.querySelectorAll<HTMLElement>('#kR button').forEach(
    b =>
      (b.onclick = () => {
        S.set.cafes = S.set.cafes.filter(c => c.n !== b.dataset.n)
        saveSet()
        renderCoffee(false)
        openNewCafe()
      }),
  )
  $('cx').onclick = openCafePick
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
  const rows = [['date', 'time', 'cafe', 'drink', 'price_eur']]
  ;[...byDate.values()]
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .forEach(x => {
      const day = x.date === DATE ? D() : x
      if (day.coffee && day.coffee.length) {
        day.coffee.forEach(c =>
          rows.push([day.date, hm(c.t), c.w, c.dr || 'Cappuccino', (c.p || 0).toFixed(2)]),
        )
        return
      }
      // days tracked through the Coffee module (no legacy Day.coffee entries)
      day.items?.forEach(it => {
        if (it.status === 'dropped' || moduleIdOf(it) !== 'coffee') return
        const cups = Number(it.values?.cups || 0)
        if (!cups) return
        const where = String(it.values?.where || 'Coffee module')
        const spend = Number(it.values?.spend || 0)
        const each = cups > 0 && spend > 0 ? spend / cups : 0
        const t = it.doneAt ? hm(it.doneAt) : ''
        for (let i = 0; i < cups; i++) rows.push([day.date, t, where, 'Coffee', each.toFixed(2)])
      })
    })
  return rows
    .map(r =>
      r.map(v => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v)).join(','),
    )
    .join('\n')
}
