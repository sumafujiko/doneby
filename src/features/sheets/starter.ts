// The day starter, from the empty day's "What's your first task?": a quick first gist of the tree in two steps.
// 1. How many tasks? A counter (1, 2, 3, or + and − for more).
// 2. For each: what it is (an activity chip, or type your own) and when it starts (24h clock, typed or picked).
// Build my tree adds them all, each pinned to its time, in time order.
import type { CardTpl } from '../../core/types'
import { CATS } from '../../core/content'
import { sizeAllowsReps } from '../../core/reps'
import { save } from '../../core/store'
import { atToday, hm } from '../../core/time'
import { $, esc } from '../../core/util'
import { render } from '../render'
import { addChoices, addTemplate } from './add'
import { box, closeSheet, openSheet, shake } from './sheet'

const MAX = 12
let n = 1

interface Pick {
  tpl: CardTpl | null
  name: string
  at: string
}

/** the activities offered as chips: the everyday ones first */
function offered(): CardTpl[] {
  const { gen } = addChoices()
  const common = CATS.flatMap(c => c[1])
  return gen.sort((a, b) => rank(a) - rank(b)).slice(0, 10)
  function rank(t: CardTpl) {
    const i = common.indexOf(t.k || '')
    return i < 0 ? 99 : i
  }
}

export function openStarter() {
  countStep()
  openSheet()
}

function countStep() {
  box.innerHTML =
    '<h4>How many tasks today?</h4><p class="hint">Just a first gist. You can add, move and change anything after.</p>' +
    '<div class="stN"><button id="stM" aria-label="One fewer">−</button><b id="stV" aria-live="polite">' +
    n +
    '</b><button id="stP" aria-label="One more">+</button></div>' +
    '<div class="chips stQ">' +
    [1, 2, 3, 4, 5].map(v => '<button data-v="' + v + '">' + v + '</button>').join('') +
    '</div><div class="opts"><button class="p" id="stGo">Next ›</button><button id="stX">Cancel</button></div>'
  const paint = () => {
    $('stV').textContent = String(n)
    box
      .querySelectorAll<HTMLElement>('.stQ button')
      .forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v! === n)))
    $('stV').animate([{ scale: '1.3' }, { scale: '1' }], { duration: 160, easing: 'steps(3, end)' })
  }
  const set = (v: number) => {
    n = Math.max(1, Math.min(MAX, v))
    paint()
  }
  $('stM').onclick = () => set(n - 1)
  $('stP').onclick = () => set(n + 1)
  box.querySelectorAll<HTMLButtonElement>('.stQ button').forEach(b => (b.onclick = () => set(+b.dataset.v!)))
  $('stGo').onclick = tasksStep
  $('stX').onclick = closeSheet
  paint()
}

function tasksStep() {
  const chips = offered()
  // starting times: from the next quarter hour, an hour apart
  const t0 = Math.ceil(Date.now() / 9e5) * 9e5
  const picks: Pick[] = Array.from({ length: n }, (_, i) => ({ tpl: null, name: '', at: hm(t0 + i * 36e5) }))
  box.innerHTML =
    '<h4>What are they?</h4><p class="hint">Pick one or type your own, then set when it starts (24h).</p><div class="stL">' +
    picks
      .map(
        (p, i) =>
          '<div class="stT" data-i="' +
          i +
          '"><span class="stI">' +
          (i + 1) +
          '</span><div class="chips">' +
          chips
            .map(
              (c, k) =>
                '<button data-k="' +
                k +
                '" aria-pressed="false">' +
                esc((c.ic ? c.ic + ' ' : '') + c.t) +
                '</button>',
            )
            .join('') +
          '</div><input class="tin stName" placeholder="or type a task" aria-label="Task ' +
          (i + 1) +
          ' name"><label class="stAt">⏱ starts <input class="tin" type="time" value="' +
          p.at +
          '" aria-label="Task ' +
          (i + 1) +
          ' start time"></label></div>',
      )
      .join('') +
    '</div><div class="opts"><button class="p" id="stGo">Build my tree</button><button id="stBk">‹ Back</button></div>'
  box.querySelectorAll<HTMLElement>('.stT').forEach(row => {
    const p = picks[+row.dataset.i!],
      name = row.querySelector<HTMLInputElement>('.stName')!
    row.querySelectorAll<HTMLButtonElement>('.chips button').forEach(
      b =>
        (b.onclick = () => {
          const on = b.getAttribute('aria-pressed') !== 'true'
          row.querySelectorAll('.chips button').forEach(x => x.setAttribute('aria-pressed', 'false'))
          b.setAttribute('aria-pressed', String(on))
          p.tpl = on ? chips[+b.dataset.k!] : null
          if (on) name.value = ''
        }),
    )
    name.oninput = () => {
      p.name = name.value.trim()
      if (p.name) {
        p.tpl = null
        row.querySelectorAll('.chips button').forEach(x => x.setAttribute('aria-pressed', 'false'))
      }
    }
    row.querySelector<HTMLInputElement>('input[type=time]')!.onchange = e =>
      (p.at = (e.target as HTMLInputElement).value)
  })
  $('stBk').onclick = countStep
  $('stGo').onclick = () => {
    const ready = picks.filter(p => p.tpl || p.name)
    if (!ready.length) return shake(box.querySelector('.stT'))
    ready
      .map(p => ({ p, t: p.at ? atToday(p.at) : Infinity }))
      .sort((a, b) => a.t - b.t)
      .forEach(({ p, t }) => {
        const tpl: CardTpl = p.tpl
          ? { ...p.tpl, w: p.tpl.w || 'mid' }
          : { k: 'c', t: p.name[0].toUpperCase() + p.name.slice(1), m: 30, w: 'mid', ic: '' }
        if (!sizeAllowsReps(tpl.w!)) delete tpl.reps
        const it = addTemplate(tpl)
        if (t !== Infinity) it.at = t
      })
    save()
    closeSheet()
    render()
  }
}
