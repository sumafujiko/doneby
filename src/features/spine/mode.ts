// Edit mode (arrange the plan) and play mode (live the day), switched beside the plan title.
// Play mode can be entered on Today even with 0 tasks (shows the Empty Plan State inside #now).
import { D, hasPlan, isPlay, isViewingPast, isViewingToday } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { start } from './tree'
import { $, q } from '../../core/util'
import { render } from '../render'
import { nope } from './actions'
import { questSignal } from '../onboarding/quest'
import { requestNotificationPermissionOnce } from '../now/alerts'

export function renderMode() {
  const play = isPlay(),
    onToday = isViewingToday()
  document.body.classList.toggle('play', play)
  document.body.classList.toggle('futureDay', !onToday && !isViewingPast())
  // a past day: view-only on the tree (no drag, add, resize or snip); fixes go through the list
  document.body.classList.toggle('pastDay', isViewingPast())
  if (play && !S.preview) questSignal('play')
  $('modeSw')
    .querySelectorAll<HTMLElement>('button')
    .forEach(b => b.setAttribute('aria-pressed', String((b.dataset.m === 'play') === play)))
  const pb = q('#modeSw [data-m="play"]')
  pb.setAttribute('aria-disabled', String(!onToday))
  pb.title = !onToday
    ? isViewingPast()
      ? 'This day is over: fix what happened in the list'
      : 'Play mode is for today — go back to today to play'
    : ''
}
export function setMode(m: 'edit' | 'play') {
  const d = D()
  if (m === 'play' && !isViewingToday()) {
    nope($('modeSw'))
    return
  }
  if ((m === 'play') === isPlay()) return
  if (m === 'play') requestNotificationPermissionOnce()
  // Empty day in Play mode: enter cleanly without stamping startedAt so #now renders the Empty Plan State.
  if (m === 'play' && !hasPlan()) {
    d.mode = 'play'
    save()
    render()
    return
  }
  // Play-first: entering Play Mode on an unstarted today lands cleanly in Play Mode with the NOW ready card
  // (keeping wake-up logging optional and never auto-stamping startedAt).
  if (m === 'play' && !d.startedAt && !S.set.onboarded && S.set.wake !== false) {
    // preserve wake sheet shortcut only if explicitly desired, otherwise enter Play-first ready state
    d.mode = 'play'
    save()
    render()
    const nr = document.getElementById('nowRoot')
    if (nr) nr.scrollIntoView({ block: 'start', behavior: 'auto' })
    return
  }
  if (m === 'play' && !d.startedAt && S.set.wake === false && !S.set.onboarded) return start()
  d.mode = m
  save()
  render()
  if (m === 'play') {
    const nr = document.getElementById('nowRoot')
    if (nr && (d.items.some(i => i.status === 'done') || !d.startedAt)) {
      nr.scrollIntoView({ block: 'center', behavior: 'auto' })
    }
  }
}
export function bindMode() {
  $('modeSw')
    .querySelectorAll<HTMLElement>('button')
    .forEach(b => (b.onclick = () => setMode(b.dataset.m as 'edit' | 'play')))
}
