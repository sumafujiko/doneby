// What is known about the beginning of a day, and the two small ways into it. The day itself begins in My day
// (features/myday).
import { eventsNow } from '../../core/events'
import { LIVE_DATE, isViewingToday, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import { editDirty, listDays, save } from '../../core/store'
import { render } from '../render'
import { openAdd } from '../sheets/add'
import { openShell } from '../spine/create'
import { isPhone } from '../spine/dom'
import { setMode } from '../spine/mode'
import { wakeUp } from '../times/times'

/** True when this device holds at least one past day with recorded tasks or events. */
export function hasPastHistory(): boolean {
  if (
    listDays().some(
      d => d.date < LIVE_DATE && (!!d.startedAt || d.items.some(i => !i.draft && i.status !== 'dropped')),
    )
  ) {
    return true
  }
  return eventsNow().some(e => e.date < LIVE_DATE)
}

let old = false
/** Nothing from before today: this is somebody's first day here. */
export const isNewHere = () => !(old ||= hasPastHistory())

/** Edit on the first day, nothing on it yet: the two ways to plan, and nothing else on the page (body.firstDay). */
export const firstEmpty = () =>
  S.screen === 'edit' &&
  isViewingToday() &&
  !S.drafting &&
  !S.preview &&
  todayIsEmpty() &&
  !editDirty() &&
  isNewHere()

/** True when today has no scheduled tasks and has not been started yet. */
export function todayIsEmpty(): boolean {
  const d = liveDay()
  return !d.startedAt && !d.items.some(i => !i.draft && i.status !== 'dropped')
}

/** You are awake: this moment is your wake-up, and the day follows from it. */
export function awakeNow(back?: () => void) {
  wakeUp(Date.now(), back)
  save()
  S.rowCache.clear()
  render()
}

/** One thing after the other: on a phone right here, in one sheet; on a PC in the tree of Edit. */
export function planMyself() {
  if (isPhone()) return openAdd(undefined, null, true)
  setMode('edit')
  requestAnimationFrame(() => openShell())
}
