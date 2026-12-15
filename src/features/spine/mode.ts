// Edit mode (arrange the plan) and play mode (live the day), switched beside the plan title.
// Play needs a started day: switching to play before that opens the wake-up sheet (Start now).
// Play also needs a plan: with nothing on it, the play button is off and points to adding the first activity.
import { D, hasPlan, isPlay, isViewingPast, isViewingToday, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { parseLocalDate } from '../../core/time'
import { start } from './tree'
import { $, q } from '../../core/util'
import { render } from '../render'
import { nope } from './actions'
import { t } from '../settings/lang'
import { questSignal } from '../onboarding/quest'
import { enterDraft, openPlayPick, todayHasPlan } from './draft'

export function renderMode() {
  const d = D(),
    play = isPlay(),
    onToday = isViewingToday()
  document.body.classList.toggle('play', play)
  document.body.classList.toggle('drafting', S.drafting)
  // edit mode banner under the plan header: which day (or the undated plan) is being edited
  const eb = document.getElementById('editBanner')
  if (eb) {
    eb.hidden = play
    if (!play)
      eb.textContent =
        'EDIT MODE · ' +
        (S.drafting
          ? 'Undated Plan'
          : (onToday ? 'Today (' : '') +
            parseLocalDate(viewDate()).toLocaleDateString('en-IE', {
              ...(onToday ? {} : { weekday: 'short' }),
              day: 'numeric',
              month: 'short',
            }) +
            (onToday ? ')' : ''))
  }
  document.body.classList.toggle('noFree', S.set.freeOff === true)
  const ft = document.getElementById('freeT')
  if (ft) ft.setAttribute('aria-pressed', String(S.set.freeOff !== true))
  document.body.classList.toggle('futureDay', !onToday && !isViewingPast())
  // a past day: view-only on the tree (no drag, add, resize or snip); fixes go through the list
  document.body.classList.toggle('pastDay', isViewingPast())
  if (play && !S.preview) questSignal('play')
  $('modeSw')
    .querySelectorAll<HTMLElement>('button')
    .forEach(b => b.setAttribute('aria-pressed', String((b.dataset.m === 'play') === play)))
  const pb = q('#modeSw [data-m="play"]'),
    can = S.drafting ? todayHasPlan() || hasPlan() || (S.set.plans || []).some(p => p.items.length) : onToday && hasPlan()
  pb.setAttribute('aria-disabled', String(!can))
  pb.title = S.drafting
    ? todayHasPlan()
      ? 'Back to today'
      : 'Apply this plan to today to play it'
    : !onToday
    ? isViewingPast()
      ? 'This day is over: fix what happened in the list'
      : 'Play mode is for today — go back to today to play'
    : can
      ? ''
      : 'Add an activity first: play mode needs a plan'
}
export function setMode(m: 'edit' | 'play') {
  // once onboarded, Edit mode is the plan creator: a draft plan, applied to today on request
  if (S.set.onboarded) {
    if (m === 'edit' && !S.drafting) return enterDraft()
    if (m === 'play' && S.drafting) {
      // Play runs a plan on today: pick today's own, the plan being edited, or a saved plan
      if (todayHasPlan() || hasPlan() || (S.set.plans || []).some(p => p.items.length)) return openPlayPick()
      nope($('modeSw'))
      return
    }
    if (m === 'edit') return
  }
  const d = D()
  if (m === 'play' && !isViewingToday()) {
    nope($('modeSw'))
    return
  }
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
  if ((m === 'play') === isPlay()) return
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
  const ft = document.getElementById('freeT')
  if (ft)
    ft.onclick = () => {
      S.set.freeOff = S.set.freeOff !== true
      saveSet()
      renderMode()
    }
  $('modeSw')
    .querySelectorAll<HTMLElement>('button')
    .forEach(b => (b.onclick = () => setMode(b.dataset.m as 'edit' | 'play')))
}
