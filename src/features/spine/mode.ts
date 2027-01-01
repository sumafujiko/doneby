// What the plan's header says and offers in Edit (arrange the plan) and Play (live the day): see features/screens.
import { D, hasPlan, isPlay, isViewingPast, isViewingToday, project, todo } from '../../core/plan'
import { eveningLine } from '../stats/plannedDone'
import { S } from '../../core/state'
import { $ } from '../../core/util'
import { todayHasPlan } from './draft'
import { editDirty } from '../../core/store'
import { paintScreen, setScreen } from '../screens/screens'
import { tx } from '../settings/lang'
import { firstEmpty } from '../now/beginDay'

/** One line that says which day this is and what changing it does. Play has none: it is always today. */
function renderBanner(play: boolean) {
  const past = isViewingPast()
  $('editBanner').hidden = play
  $('editBanner').classList.toggle('past', past)
  if (play) return
  // before the day has begun: the way on to Play. Unsaved changes come first (edit/editBar.ts)
  const go = $('goPlay')
  go.hidden = !isViewingToday() || S.drafting || !!D().startedAt || !todo().length || editDirty()
  go.textContent = tx('Start my day') + ' →'
  go.onclick = () => setMode('play')
  $('ebT').textContent = past
    ? tx('Past day.')
    : S.drafting
      ? tx('A plan without a date.')
      : isViewingToday()
        ? tx('Editing today.')
        : tx('Planning ahead.')
  $('ebS').textContent = past
    ? tx('You can still correct it.')
    : S.drafting
      ? todayHasPlan()
        ? tx('Today stays as it is.')
        : tx('Use it today when it is ready.')
      : isViewingToday()
        ? tx('Nothing changes until you save.')
        : tx('Today stays as it is.')
  const line = past || S.drafting ? '' : eveningLine(D(), project().map)
  $('ebP').textContent = line
  $('ebP').hidden = !line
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
  // the first day, still empty: only how to begin
  document.body.classList.toggle('firstDay', firstEmpty())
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
