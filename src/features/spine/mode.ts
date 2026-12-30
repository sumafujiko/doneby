// What the plan's header says and offers in Edit (arrange the plan) and Play (live the day): see features/screens.
import {
  D,
  hasPlan,
  isPlay,
  isViewingPast,
  isViewingToday,
  todo,
  tomorrowDate,
  viewDate,
} from '../../core/plan'
import { S } from '../../core/state'
import { parseLocalDate } from '../../core/time'
import { $ } from '../../core/util'
import { todayHasPlan } from './draft'
import { paintScreen, setScreen } from '../screens/screens'
import { shortDay, t, tx } from '../settings/lang'

/** One line that says which day this is and what changing it does. Play has none: it is always today. */
function renderBanner(play: boolean) {
  const past = isViewingPast(),
    td = D().items.filter(i => i.status === 'todo' && !i.draft).length
  $('editBanner').hidden = play
  $('editBanner').classList.toggle('past', past)
  if (play) return
  const vd = viewDate(),
    date = shortDay(parseLocalDate(vd))
  $('ebT').textContent = past
    ? tx('Past day') + ' · ' + date
    : t('editMode') +
      ' · ' +
      (S.drafting
        ? tx('plan without a date')
        : isViewingToday()
          ? tx('today')
          : (vd === tomorrowDate() ? t('tomorrow') + ', ' : '') + date)
  $('ebS').textContent = past
    ? tx('This day is over. History is read-only.')
    : S.drafting
      ? todayHasPlan()
        ? tx('Today does not change until you use this plan.')
        : tx('Today is still empty. Build a plan here, then use it today.')
      : isViewingToday()
        ? td
          ? tx('Changes count straight away.')
          : ''
        : tx('You are planning ahead. Today does not change.')
}

export function renderMode() {
  const play = isPlay(),
    onToday = isViewingToday()
  paintScreen()
  document.body.classList.toggle('drafting', S.drafting)
  $('newT').textContent = tx(S.drafting ? '+ start a blank plan' : '+ plan without a date')
  $('newT').setAttribute(
    'aria-label',
    S.drafting
      ? tx('Start a blank plan (clears the one here, asks first)')
      : tx('Make a plan without a date, to use on any day (today stays as it is)'),
  )
  renderBanner(play)
  $('fromNow').hidden = !onToday || S.drafting || play || !todo().length
  // nothing to reset, export or use yet
  document.body.classList.toggle('noPlan', !hasPlan() && !(isViewingToday() && !!D().startedAt))
  // the plan's own actions, under the banner
  $('newT').textContent = tx(S.drafting ? '+ start a blank plan' : '+ plan without a date')
  $('newT').setAttribute(
    'aria-label',
    S.drafting
      ? tx('Start a blank plan (clears the one here, asks first)')
      : tx('Make a plan without a date, to use on any day (today stays as it is)'),
  )
  $('expT').textContent = '↓ ' + tx(S.drafting ? 'export plan' : 'export day')
  $('expT').setAttribute('aria-label', tx('Export as a file or text'))
  document.body.classList.toggle('futureDay', !onToday && !isViewingPast())
  // a past day: view-only on the tree (no drag, add, resize or snip); fixes go through the list
  document.body.classList.toggle('pastDay', isViewingPast())
}
/** Edit the plan, or live the day. */
export const setMode = (m: 'edit' | 'play') => setScreen(m)
