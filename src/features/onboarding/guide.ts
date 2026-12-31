// The first visit on a phone: one question per screen. What do you want to do first, how long, start. A tap answers and
// goes on; Skip is always there. It only asks: what happens with the answer is in onboarding.ts.
import { FIRST_MINUTES, FIRST_PICKS, type FirstPick } from '../../core/firstTask'
import { S } from '../../core/state'
import { hm } from '../../core/time'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'
import { mountMascot } from './mascot'

export interface FirstAnswer {
  name: string
  minutes: number
  pick?: FirstPick
}
const STEPS = 3

/** `done` gets the answer, or null when it was skipped. */
export function openGuide(done: (a: FirstAnswer | null) => void, opts?: { replay?: boolean }) {
  document.getElementById('guide')?.remove()
  let step = 1,
    name = '',
    minutes = 0,
    pick: FirstPick | undefined,
    clock = 0
  const el = document.createElement('section')
  el.id = 'guide'
  // ob-root: something lies over the plan (spine/dayNav.ts)
  el.className = 'ob-root'
  el.setAttribute('role', 'dialog')
  el.setAttribute('aria-modal', 'true')
  el.setAttribute('aria-label', tx('Your first task'))

  const close = (a: FirstAnswer | null) => {
    clearInterval(clock)
    document.removeEventListener('keydown', onKey, true)
    if (!el.isConnected) return
    el.remove()
    done(a)
  }
  const go = (n: number) => {
    step = n
    paint()
    el.scrollTop = 0
    el.querySelector<HTMLElement>('h2')!.focus({ preventScroll: true })
  }
  /** When it ends if you start now. */
  const until = (m: number) => hm(Date.now() + m * 60000)
  const tellTime = () =>
    el.querySelectorAll<HTMLElement>('[data-until]').forEach(b => {
      const at = until(+b.dataset.until!)
      b.textContent = b.classList.contains('gdFin') ? at : tx('until {t}', { t: at })
    })
  const chosen = () =>
    '<p class="gdWhat">' +
    (pick ? '<span aria-hidden="true">' + pick.ic + '</span> ' : '') +
    '<b>' +
    esc(name) +
    '</b></p>'

  const what = () =>
    '<h2 tabindex="-1">' +
    esc(tx('What do you want to do first?')) +
    '</h2><div class="gdGrid">' +
    FIRST_PICKS.map(
      (p, i) =>
        '<button type="button" class="gdTile" data-pick="' +
        i +
        '"><span class="gdIc" aria-hidden="true">' +
        p.ic +
        '</span><b>' +
        esc(tx(p.name)) +
        '</b></button>',
    ).join('') +
    '</div><form class="gdOwn"><input id="gdName" type="text" maxlength="80" autocomplete="off" enterkeyhint="next" value="' +
    esc(pick ? '' : name) +
    '" placeholder="' +
    esc(tx('or write your own')) +
    '" aria-label="' +
    esc(tx('or write your own')) +
    '"><button type="submit" aria-label="' +
    esc(tx('Next')) +
    '">→</button></form>'

  const long = () =>
    chosen() +
    '<h2 tabindex="-1">' +
    esc(tx('How long?')) +
    '</h2><div class="gdGrid">' +
    FIRST_MINUTES.map(
      m =>
        '<button type="button" class="gdTile" data-min="' +
        m +
        '"><span class="gdBar" aria-hidden="true" style="--m:' +
        m +
        '"></span><b>' +
        esc(tx('{n} min', { n: m })) +
        '</b><small data-until="' +
        m +
        '"></small></button>',
    ).join('') +
    '</div>'

  const ready = () =>
    '<div class="gdReady">' +
    chosen() +
    '<h2 tabindex="-1">' +
    esc(tx('{n} min', { n: minutes })) +
    ' · ' +
    esc(tx('done by')) +
    '</h2><div class="gdFin" data-until="' +
    minutes +
    '"></div><button type="button" class="gdGo" id="gdGo">▶ ' +
    esc(tx('Start')) +
    '</button></div>'

  function paint() {
    el.innerHTML =
      '<div class="gdTop">' +
      (step > 1
        ? '<button type="button" id="gdBack" aria-label="' + esc(tx('Back')) + '">‹</button>'
        : '<span></span>') +
      '<div class="gdDots" role="img" aria-label="' +
      esc(tx('Step {n} of {m}', { n: step, m: STEPS })) +
      '">' +
      Array.from({ length: STEPS }, (_, i) => '<i' + (i < step ? ' class="on"' : '') + '></i>').join('') +
      '</div><button type="button" id="gdSkip">' +
      esc(tx(opts?.replay ? 'Close' : 'Skip')) +
      '</button></div><div class="gdIn"><span class="gdPet ob-portSpr" aria-hidden="true"></span>' +
      [what, long, ready][step - 1]() +
      '</div>'
    el.dataset.step = String(step)
    mountMascot(el.querySelector('.gdPet')!, step === STEPS ? 'cheer' : 'talk')
    tellTime()
    el.querySelector<HTMLElement>('#gdSkip')!.onclick = () => close(null)
    const back = el.querySelector<HTMLElement>('#gdBack')
    if (back) back.onclick = () => go(step - 1)
    el.querySelectorAll<HTMLElement>('[data-pick]').forEach(b => {
      b.onclick = () => {
        pick = FIRST_PICKS[+b.dataset.pick!]
        name = tx(pick.name)
        go(2)
      }
    })
    const form = el.querySelector<HTMLFormElement>('.gdOwn'),
      own = el.querySelector<HTMLInputElement>('#gdName')
    if (form && own)
      form.onsubmit = e => {
        e.preventDefault()
        // nothing written yet: the arrow leads to the field
        if (!own.value.trim()) return own.focus()
        pick = undefined
        name = own.value.trim()
        go(2)
      }
    el.querySelectorAll<HTMLElement>('[data-min]').forEach(b => {
      b.onclick = () => {
        minutes = +b.dataset.min!
        go(3)
      }
    })
    const start = el.querySelector<HTMLElement>('#gdGo')
    if (start) start.onclick = () => close({ name, minutes, pick })
  }
  // Escape and the phone's back button: one question back, never out of the app
  function onKey(e: KeyboardEvent) {
    if (!el.isConnected) return document.removeEventListener('keydown', onKey, true)
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (step > 1) go(step - 1)
    else close(null)
  }
  document.addEventListener('keydown', onKey, true)
  paint()
  document.body.append(el)
  if (!S.RM) el.classList.add('in')
  clock = window.setInterval(() => (el.isConnected ? tellTime() : clearInterval(clock)), 5000)
}
