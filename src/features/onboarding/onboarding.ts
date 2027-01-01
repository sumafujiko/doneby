// The first visit: the landing page, then Play with My day on it (features/myday). Nothing is asked before.
import { dropSetupActivity, pastSetup } from '../../core/onboarding'
import { D, isViewingToday, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import { asLive, save, saveSet } from '../../core/store'
import { guessCity } from '../../core/sun'
import { hasPastHistory } from '../now/beginDay'
import { render } from '../render'
import { markChangesRead } from '../settings/whatsNew'
import { goToToday } from '../spine/scale'
import { inAccount } from '../sync/sync'
import { openLanding } from './landing'
import { tipsFromNow } from './tips'

/** The first visit is over. */
function visitDone() {
  tipsFromNow()
  S.set.onboarded = true
  S.set.quest = 'done'
  saveSet()
}

/** Time zone and nearest city are guessed; both are in Settings. */
function begin() {
  try {
    S.set.tz ||= Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  } catch {}
  if (S.set.city === undefined) {
    const city = guessCity(S.set.tz || '')
    if (city) S.set.city = city.id
  }
  visitDone()
  if (!isViewingToday()) goToToday()
  S.screen = 'play'
  render()
}

/** First visit: the landing page, then the day. */
export function maybeOpenOnboarding() {
  if (pastSetup(S.set.quest, S.set.onboarded)) {
    // a first visit an older version left half way
    if (typeof S.set.quest === 'number' && !S.set.onboarded) {
      if (dropSetupActivity(liveDay().items)) asLive(save)
      visitDone()
    }
    return
  }
  // what's new counts from today on
  markChangesRead()
  if (!S.set.landed) return openLanding(begin)
  begin()
}

/** Anyone who already has a plan counts as past the first visit. */
export function markOldUsersSeen() {
  const d = D()
  const hasAnything =
    !!d.startedAt ||
    d.items.some(i => i.status !== 'dropped') ||
    (S.set.plans && S.set.plans.length > 0) ||
    (S.set.day && S.set.day.length > 0) ||
    (inAccount() && hasPastHistory())
  if (!hasAnything || pastSetup(S.set.quest, S.set.onboarded)) return
  S.set.landed = true
  S.set.quest = 'done'
  S.set.onboarded = true
  saveSet()
}
