// Edit mode (arrange the plan) and play mode (live the day), switched beside the plan title.
// Play mode can be entered on Today even with 0 tasks (shows the Empty Plan State inside #now).
import { D, hasPlan, isPlay, isViewingPast, isViewingToday, tomorrowDate, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { parseLocalDate } from '../../core/time'
import { start } from './tree'
import { $, q } from '../../core/util'
import { render } from '../render'
import { nope } from './actions'
import { questSignal } from '../onboarding/quest'
import { requestNotificationPermissionOnce } from '../now/alerts'
import { enterDraft, exitDraft, openPlayPick, todayHasPlan } from './draft'

/** One line that says which day this is and what changing it does. Play has none: it is always today. */
function renderBanner(play: boolean) {
  const past = isViewingPast(),
    td = D().items.filter(i => i.status === 'todo' && !i.draft).length
  $('editBanner').hidden = play
  $('editBanner').classList.toggle('past', past)
  if (play) return
  const vd = viewDate(),
    date = parseLocalDate(vd).toLocaleDateString('en-IE', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })
  $('ebT').textContent = past
    ? 'Past day · ' + date
    : 'Edit mode · ' +
      (S.drafting
        ? 'plan without a date'
        : isViewingToday()
          ? 'today'
          : (vd === tomorrowDate() ? 'tomorrow, ' : '') + date)
  $('ebS').textContent = past
    ? 'This day is over. To correct it, open ≡\u00a0list.'
    : S.drafting
      ? todayHasPlan()
        ? 'Today does not change until you use this plan.'
        : 'Today is still empty. Build a plan here, then use it today.'
      : isViewingToday()
        ? td
          ? 'Changes count straight away.'
          : ''
        : 'You are planning ahead. Today does not change.'
}

export function renderMode() {
  const play = isPlay(),
    onToday = isViewingToday()
  document.body.classList.toggle('play', play)
  document.body.classList.toggle('drafting', S.drafting)
  $('newT').textContent = S.drafting ? '+ start a blank plan' : '+ plan without a date'
  $('newT').setAttribute(
    'aria-label',
    S.drafting
      ? 'Start a blank plan (clears the one here, asks first)'
      : 'Make a plan without a date, to use on any day (today stays as it is)',
  )
  renderBanner(play)
  // nothing to reset, export or use yet
  document.body.classList.toggle('noPlan', !hasPlan() && !(isViewingToday() && !!D().startedAt))
  // the plan's own actions, under the banner
  $('newT').textContent = S.drafting ? '+ start a blank plan' : '+ plan without a date'
  $('newT').setAttribute(
    'aria-label',
    S.drafting
      ? 'Start a blank plan (clears the one here, asks first)'
      : 'Make a plan without a date, to use on any day (today stays as it is)',
  )
  $('expT').textContent = '↓ export ' + (S.drafting ? 'plan' : 'day')
  $('expT').setAttribute(
    'aria-label',
    'Export this ' + (S.drafting ? 'plan' : 'day’s plan') + ' as a file or text',
  )
  document.body.classList.toggle('futureDay', !onToday && !isViewingPast())
  // a past day: view-only on the tree (no drag, add, resize or snip); fixes go through the list
  document.body.classList.toggle('pastDay', isViewingPast())
  if (play && !S.preview) questSignal('play')
  $('modeSw')
    .querySelectorAll<HTMLElement>('button')
    .forEach(b =>
      b.setAttribute('aria-pressed', String(!isViewingPast() && (b.dataset.m === 'play') === play)),
    )
  q('#modeSw [data-m="edit"]').setAttribute('aria-disabled', String(isViewingPast()))
  const pb = q('#modeSw [data-m="play"]')
  pb.setAttribute('aria-disabled', String(!S.drafting && !onToday))
  pb.title = S.drafting
    ? todayHasPlan()
      ? 'Back to today'
      : hasPlan()
        ? 'Apply this plan to today to play it'
        : ''
    : !onToday
      ? isViewingPast()
        ? 'This day is over: fix what happened in the list'
        : 'Play mode is for today — go back to today to play'
      : ''
}
export function setMode(m: 'edit' | 'play') {
  // Edit mode changes the day on screen. Once onboarded, a today with nothing on it opens the plan creator instead:
  // a draft without a date, put on today on request (also reached from "+ plan without a date")
  if (S.set.onboarded) {
    if (m === 'edit' && !S.drafting && !hasPlan()) return enterDraft()
    if (m === 'play' && S.drafting) {
      // Play runs a plan on today: pick today's own, the plan being edited, or a saved plan
      if (todayHasPlan() || hasPlan() || (S.set.plans || []).some(p => p.items.length)) return openPlayPick()
      // nothing to play anywhere: Play still opens, with its "no plan yet" card
      exitDraft()
      D().mode = 'play'
      save()
      render()
      return
    }
    if (S.drafting) return
  }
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
