// After a task that ran well past its length: one line asks what happened. It never holds anything up; ignored, the
// time stays "unsure" and out of the averages. Also the small things done along the way (brushing teeth in the shower).
import { goalMs } from './alerts'
import { keepClear } from '../../fx/place'
import { addEvent, eventsNow } from '../../core/events'
import { moduleIdOf } from '../../core/modules'
import { D, title, viewDate } from '../../core/plan'
import { RAN_OVER, measured } from '../../core/record'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { hmin } from '../../core/time'
import type { Item } from '../../core/types'
import { $, esc, uid } from '../../core/util'
import { render } from '../render'
import { tx } from '../settings/lang'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { countsUp } from '../../core/kind'

/** What a finished task really took, when that is well past its length; else null. */
export function overrunOf(it: Item) {
  if (countsUp(it)) return null
  const m = measured(viewDate(), it.id)
  return m && m.plan > 0 && RAN_OVER(m.real, m.plan) ? m : null
}
const correct = (it: Item, data: Record<string, unknown>) =>
  addEvent({
    type: 'corrected',
    date: viewDate(),
    itemId: it.id,
    activity: moduleIdOf(it),
    name: it.t,
    data,
  })

/** Its clock ran on with nobody there: it took as long as planned. */
export const tookAsPlanned = (it: Item) =>
  correct(it, { minutes: Math.round((goalMs(it) ?? 0) / 60_000) || it.m, trust: 'sure' })

let timer = 0
export function askOverrun(it: Item, m: { real: number; plan: number }, undo: () => void) {
  document.getElementById('snipToast')?.remove()
  clearTimeout(timer)
  const el = document.createElement('div')
  el.id = 'snipToast'
  el.className = 'snipToast overAsk'
  el.setAttribute('role', 'group')
  const button = (id: string, text: string, cls = '') =>
    '<button type="button" id="' +
    id +
    '"' +
    (cls ? ' class="' + cls + '"' : '') +
    '>' +
    esc(text) +
    '</button>'
  el.innerHTML =
    '<span>' +
    esc(tx('{name}: {t}, planned {p}', { name: title(it), t: hmin(Math.round(m.real)), p: hmin(m.plan) })) +
    '</span><div class="oaB">' +
    button('oaStop', tx('Forgot to stop')) +
    button('oaReal', tx('Really took that long')) +
    button('oaMore', tx('Did other things too')) +
    button('doneUndo', tx('Undo'), 'oaU') +
    '</div>'
  document.body.appendChild(el)
  keepClear(el)
  const close = () => {
    clearTimeout(timer)
    el.remove()
  }
  const stay = (ms: number) => {
    clearTimeout(timer)
    timer = window.setTimeout(close, ms)
  }
  stay(20000)
  const on = (id: string, fn: () => void) => {
    el.querySelector<HTMLButtonElement>('#' + id)!.onclick = fn
  }
  on('doneUndo', () => {
    close()
    undo()
  })
  on('oaReal', () => {
    correct(it, { trust: 'sure' })
    close()
  })
  on('oaMore', () => {
    close()
    openExtras(it)
  })
  on('oaStop', () => {
    let min = m.plan
    correct(it, { minutes: min, trust: 'sure' })
    el.innerHTML =
      '<span id="oaT"></span><div class="oaB">' +
      button('oaL', '−5') +
      button('oaP', '+5') +
      button('oaOk', tx('OK')) +
      '</div>'
    const show = () => ($('oaT').textContent = tx('Counted as {t}', { t: hmin(min) }))
    const step = (n: number) => {
      min = Math.max(1, Math.min(m.real, min + n))
      correct(it, { minutes: min, trust: 'sure' })
      show()
      stay(8000)
    }
    show()
    on('oaL', () => step(-5))
    on('oaP', () => step(5))
    on('oaOk', close)
    stay(8000)
  })
}

const IDEAS: Record<string, string[]> = {
  shower: ['Brush teeth', 'Shave'],
  brk: ['Wash up'],
  meal: ['Wash up', 'Tidy up'],
  dinner: ['Wash up', 'Tidy up'],
  cooking: ['Wash up', 'Tidy up'],
}
/** What was done inside this activity before, most often first, then a few ideas. */
function suggestions(it: Item): string[] {
  const act = moduleIdOf(it),
    all = eventsNow(),
    of = new Map(all.filter(e => e.itemId && e.activity).map(e => [e.date + '|' + e.itemId, e.activity])),
    n = new Map<string, number>()
  for (const e of all)
    if (e.type === 'planned' && e.data?.parent && e.name && of.get(e.date + '|' + e.data.parent) === act)
      n.set(e.name, (n.get(e.name) || 0) + 1)
  const had = [...n].sort((a, b) => b[1] - a[1]).map(([name]) => name)
  const ideas = (IDEAS[act] || []).map(x => tx(x))
  return [...new Set([...had, ...ideas])].slice(0, 8)
}
/** Add small things done inside a task: real activities of their own, without a made-up time. */
export function openExtras(it: Item) {
  const kids = () => D().items.filter(i => i.parent === it.id)
  const add = (name: string) => {
    const t = name.trim()
    if (!t) return
    const had = kids().find(k => title(k).toLowerCase() === t.toLowerCase())
    if (had) D().items = D().items.filter(i => i !== had)
    else {
      const now = Date.now()
      D().items.push({
        id: uid(),
        k: 'c',
        t,
        m: 1,
        w: 'minor',
        ic: '',
        status: 'done',
        doneAt: it.doneAt ?? now,
        early: true,
        logged: true,
        kind: 'open',
        parent: it.id,
        ...(it.block ? { block: it.block } : {}),
      })
    }
    correct(it, { extras: kids().length > 0, trust: 'sure' })
    save()
    S.pendingRender = true
    draw()
  }
  const draw = () => {
    const on = kids().map(k => title(k)),
      names = [...new Set([...on, ...suggestions(it)])]
    box.innerHTML =
      '<h4>' +
      tx('What else did you do?') +
      '</h4><p class="hint">' +
      tx('This was during {name}, so it doesn’t count as its usual length.', {
        name: esc(title(it)),
      }) +
      '</p><div class="fg chips" id="exS">' +
      names
        .map(n => '<button type="button" aria-pressed="' + on.includes(n) + '">' + esc(n) + '</button>')
        .join('') +
      '</div><form id="exF" class="exF"><input class="tin" id="exN" maxlength="80" placeholder="' +
      tx('something else') +
      '" aria-label="' +
      tx('something else') +
      '"><button>' +
      tx('Add') +
      '</button></form><div class="fg opts"><button class="p" id="cx">' +
      tx('OK') +
      '</button></div>'
    box.querySelectorAll<HTMLElement>('#exS button').forEach(b => (b.onclick = () => add(b.textContent!)))
    ;($('exF') as unknown as HTMLFormElement).onsubmit = e => {
      e.preventDefault()
      add($('exN').value)
    }
    $('cx').onclick = () => {
      closeSheet()
      render()
    }
  }
  draw()
  openSheet()
}
