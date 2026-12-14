// The landing page: shown on a first visit until Get started is pressed (Settings.landed), then the app opens
// straight away. The done/by slash is the main icon. Get started leads into the intro and quick questions.
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { openOnboarding } from './onboarding'

/** The done/by slash as square pixels (the same mark as the tab icon). */
export const SLASH_SVG =
  '<svg class="slash" viewBox="0 0 8 8" aria-hidden="true" shape-rendering="crispEdges">' +
  [
    [5.25, 1],
    [4.5, 2],
    [3.75, 3],
    [3, 4],
    [2.25, 5],
    [1.5, 6],
  ]
    .map(([x, y]) => '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>')
    .join('') +
  '</svg>'

export function openLanding(onStart: () => void, opts?: { revisit?: boolean }) {
  if (document.getElementById('landing')) return
  const revisit = !!opts?.revisit
  const el = document.createElement('section')
  el.id = 'landing'
  el.setAttribute('aria-label', 'Welcome to doneby')
  el.innerHTML =
    '<div class="ld-in">' +
    '<div class="ld-l">' +
    SLASH_SVG +
    '<h1 class="ld-logo"><span>done</span><span class="sl">/</span><span>by</span></h1>' +
    '<p class="ld-q">What time will you be done if you do everything you want to do today?</p>' +
    '<p class="ld-b">Plan your day as a tree of tasks. doneby adds up every task, rep and break and shows ' +
    'one number: the time you’ll be done. It updates as the day goes.</p>' +
    '<div class="ld-acts" style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:6px">' +
    '<button class="ld-go" id="ldGo" style="margin-top:0">' +
    (revisit ? 'Back to my day' : 'Get started') +
    ' <span aria-hidden="true">→</span></button>' +
    (revisit
      ? '<button type="button" class="ld-sec" id="ldReplay" style="min-height:46px;padding:0 18px;border:1px solid var(--line);background:var(--sf);color:var(--ink);font:700 13px/1 \'Space Mono\',monospace;letter-spacing:0.3px">Replay intro</button>'
      : '') +
    '</div>' +
    '<small class="ld-f">Free · works offline · your plans stay on this device</small>' +
    '</div>' +
    '<div class="ld-r" aria-hidden="true">' +
    '<span class="ld-k">done by</span><b class="ld-t">18:45</b>' +
    '<ol class="ld-tree"><li class="R">Breakfast <i>15m</i></li><li class="L">Gym <i>3×20m</i></li>' +
    '<li class="R">Reading <i>45m</i></li><li class="L">Work <i>4h</i></li></ol>' +
    '</div></div>'
  document.body.appendChild(el)
  document.body.classList.add('landing')
  const go = el.querySelector<HTMLButtonElement>('#ldGo')!
  const replay = el.querySelector<HTMLButtonElement>('#ldReplay')
  const dismiss = (after: () => void) => {
    document.removeEventListener('keydown', onKey, true)
    document.body.classList.remove('landing')
    el.classList.add('out')
    setTimeout(() => el.remove(), S.RM ? 0 : 380)
    after()
  }
  const onKey = (e: KeyboardEvent) => {
    if (!revisit || e.key !== 'Escape') return
    e.preventDefault()
    e.stopImmediatePropagation()
    dismiss(onStart)
  }
  if (revisit) document.addEventListener('keydown', onKey, true)
  go.focus()
  go.onclick = () => {
    if (!revisit) {
      S.set.landed = true
      saveSet()
    }
    dismiss(onStart)
  }
  if (replay) {
    replay.onclick = () => {
      dismiss(() => openOnboarding())
    }
  }
}
