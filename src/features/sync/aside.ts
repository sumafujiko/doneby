// Two people, one browser. When somebody else signs in, what is here (the other account's days, settings and history)
// is put aside on this device, under that account, and comes back when that account signs in again. It never goes
// into the new account, and nothing is lost that had not reached the cloud yet.
import { browserBackend, withoutStorageNotify } from '../../core/backend'
import {
  eventsNow,
  eventsReady,
  eventsSaved,
  mergeEvents,
  rewriteEvents,
  type DayEvent,
} from '../../core/events'
import { S } from '../../core/state'
import { SYNC_META_KEY, ownerHere } from '../../core/sync'
import { BACKUP_ID, deleteKept, readKept, writeKept } from './kept'

/** What belongs to the browser and not to a person. */
const STAYS = ['dp-device', 'dp-notify', 'dp-swipe-hint-seen', 'dp-kb-hint-seen', 'dp-sync-enabled']
const personal = () =>
  browserBackend
    .keys()
    .filter(k => k.startsWith('dp-') && !STAYS.includes(k))
    .sort()

interface Aside {
  keys: Record<string, string>
  events: DayEvent[]
  /** the copy made before the first sync */
  backup: string | null
}
/** The account whose data is here was deleted: then nothing of it is put aside for a return that can't come. */
export const GONE_KEY = 'dp-sync-gone'

const slot = (uid: string) => 'aside:' + uid

/** Take everything personal off this device, and put `next` in its place. */
async function swapIn(next: Aside | null) {
  // from here to the reload the app writes nothing: what it holds in memory is the other person's
  S.onboardingReplay = true
  withoutStorageNotify(() => {
    // whose it is goes first: the other tabs hear of that and load again before they touch anything (sync.ts)
    for (const k of [SYNC_META_KEY, ...personal()]) browserBackend.remove(k)
    for (const [k, v] of Object.entries(next?.keys || {})) browserBackend.set(k, v)
  })
  rewriteEvents(eventsNow().map(e => e.id))
  if (next) mergeEvents(next.events)
  await eventsSaved()
  if (next?.backup) await writeKept(BACKUP_ID, next.backup)
  else await deleteKept(BACKUP_ID)
}

/**
 * `uid` signs in. True when the device held somebody else's data: that is aside now, and the page has to load again.
 * Throws when this browser can't keep it (then nothing has changed, and `uid` must not come in).
 */
export async function makeRoomFor(uid: string): Promise<boolean> {
  const owner = ownerHere(browserBackend)
  if (!owner || owner === uid) return false
  await eventsReady
  const mine = await readKept(slot(uid)),
    backup = await readKept(BACKUP_ID)
  const now = () =>
    JSON.stringify({
      keys: Object.fromEntries(personal().map(k => [k, browserBackend.get(k) || ''])),
      events: [...eventsNow()],
      backup,
    } satisfies Aside)
  // something may be saved while it is written down
  let kept = ''
  while (browserBackend.get(GONE_KEY) !== owner && kept !== now()) {
    kept = now()
    await writeKept(slot(owner), kept)
  }
  await swapIn(mine ? (JSON.parse(mine) as Aside) : null)
  await deleteKept(slot(uid))
  return true
}

/** Everything of this person leaves the device, for good. What another account has aside here stays. */
export async function clearDevice(uid: string) {
  await eventsReady
  await swapIn(null)
  await deleteKept(slot(uid))
}
