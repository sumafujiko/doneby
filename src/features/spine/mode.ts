// Edit mode (arrange the plan) and play mode (live the day), switched beside the plan title.
// Play needs a started day: switching to play before that opens the wake-up sheet (Start now).
// Play also needs a plan: with nothing on it, the play button is off and points to adding the first activity.
import { D, hasPlan, isPlay } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { start } from './tree'
import { $, q } from '../../core/util'
import { render } from '../render'
import { openWake } from './caps'
import { nope } from './actions'
import { t } from '../settings/lang'
import { questSignal } from '../onboarding/quest'

export function renderMode() {
  const d = D(),
    play = isPlay()
  document.body.classList.toggle('play', play)
  if (play && !S.preview) questSignal('play')
  const badge = $('modeBadge')
  if (badge) {
    badge.textContent = play ? t('badgePlay') : t('badgeEdit')
    badge.classList.toggle('live', play)
  }
  const bar = $('playBar')
  if (bar) bar.hidden = !(d.startedAt && !play)
  $('modeSw')
    .querySelectorAll<HTMLElement>('button')
    .forEach(b => b.setAttribute('aria-pressed', String((b.dataset.m === 'play') === play)))
  const pb = q('#modeSw [data-m="play"]'),
    can = hasPlan()
  pb.setAttribute('aria-disabled', String(!can))
  pb.title = can ? '' : 'Add an activity first: play mode needs a plan'
}
export function setMode(m: 'edit' | 'play') {
  const d = D()
  if (m === 'play' && !hasPlan()) {
    // nothing to play: stay in edit mode and point at the way to add the first activity
    nope($('modeSw'))
    const a = q<HTMLButtonElement>('#emptyAdd')
    a?.focus()
    a?.classList.remove('nudge')
    void a?.offsetWidth
    a?.classList.add('nudge')
    return
  }
  // no wake-up tracking: play starts the day straight away
  if (m === 'play' && !d.startedAt) return S.set.wake === false ? start() : openWake()
  if ((m === 'play') === isPlay()) return
  d.mode = m
  save()
  render()
  if (m === 'play') {
    const nr = document.getElementById('nowRoot')
    if (nr && d.items.some(i => i.status === 'done')) {
      nr.scrollIntoView({ block: 'center', behavior: 'auto' })
    }
  }
}
export function bindMode() {
  $('modeSw')
    .querySelectorAll<HTMLElement>('button')
    .forEach(b => (b.onclick = () => setMode(b.dataset.m as 'edit' | 'play')))
  const bp = $('backPlay')
  if (bp) bp.onclick = () => setMode('play')
}
