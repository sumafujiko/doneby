// Two people, one browser. When somebody else signs in, what is here (the other account's days, settings and history)
// is put aside on this device, under that account, and comes back when that account signs in again. It never goes
// into the new account, and nothing is lost that had not reached the cloud yet. Signing out puts it aside the same way
// (putAside), so the app starts empty and the same account finds everything again.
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
import { SYNC_META_KEY, isFreshDevice, ownerHere } from '../../core/sync'
import { classifyKey } from '../../core/syncMerge'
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
async function swapIn(next: Aside | null): Promise<boolean> {
  // from here to the reload the app writes nothing: what it holds in memory is the other person's
  S.onboardingReplay = true
  // what was typed for an AI and not sent
  if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem('doneby.talk')
  withoutStorageNotify(() => {
    // whose it is goes first: the other tabs hear of that and load again before they touch anything (sync.ts)
    for (const k of [SYNC_META_KEY, ...personal()]) browserBackend.remove(k)
    for (const [k, v] of Object.entries(next?.keys || {})) browserBackend.set(k, v)
  })
  rewriteEvents(eventsNow().map(e => e.id))
  if (next) mergeEvents(next.events)
  if (next?.backup) await writeKept(BACKUP_ID, next.backup)
  else await deleteKept(BACKUP_ID)
  // a full disk says nothing: is all of it really there?
  return (
    (await eventsSaved()) && Object.entries(next?.keys || {}).every(([k, v]) => browserBackend.get(k) === v)
  )
}

/**
 * `uid` signs in, on a page that holds the data of `held`. True when the device held somebody else's data: that is aside now, and the page has to load again.
 * Throws when this browser can't keep it (then nothing has changed, and `uid` must not come in).
 */
export const makeRoomFor = (uid: string, held: string): Promise<boolean> => alone(() => makeRoom(uid, held))

/** Two open tabs hear of the same sign-in: only one of them moves things. */
const alone = <T>(fn: () => Promise<T>): Promise<T> =>
  typeof navigator !== 'undefined' && navigator.locks
    ? (navigator.locks.request('doneby-room', fn) as Promise<T>)
    : fn()

/** All of this person that is on the device, written down. Something may be saved meanwhile: then once more. */
async function writeDown(owner: string): Promise<string> {
  const backup = await readKept(BACKUP_ID),
    now = () =>
      JSON.stringify({
        keys: Object.fromEntries(personal().map(k => [k, browserBackend.get(k) || ''])),
        events: [...eventsNow()],
        backup,
      } satisfies Aside)
  let kept = ''
  while (kept !== now()) {
    kept = now()
    await writeKept(slot(owner), kept)
  }
  return kept
}

/**
 * Signing out: what is here is written down for `uid`, then `leave` signs out, and the device is empty. The page has to
 * load again. Throws, with everything as it was and still signed in, when this browser can't keep it.
 */
export const putAside = (uid: string, leave: () => Promise<void>): Promise<void> =>
  alone(async () => {
    await eventsReady
    if (ownerHere(browserBackend) !== uid) throw new Error('not theirs')
    await writeDown(uid)
    // from here on nothing is saved any more
    S.onboardingReplay = true
    try {
      await leave()
      await writeDown(uid)
    } catch (e) {
      S.onboardingReplay = false
      throw e
    }
    await swapIn(null)
  })

/**
 * The account is back and what was done here while nobody was signed in is in its cloud now: what was put aside comes
 * back on top, and the next sync brings both together. `clean` says that nothing was changed since that sync.
 * True when the page has to load again.
 */
export const bringBack = (uid: string, clean: () => boolean): Promise<boolean> =>
  alone(async () => {
    const json = await readKept(slot(uid)).catch(() => null)
    if (!json || ownerHere(browserBackend) !== uid || !clean()) return false
    const aside = JSON.parse(json) as Aside,
      here: Record<string, string> = {}
    // what never leaves a device, such as changes that are not saved yet
    for (const k of personal())
      if (classifyKey(k) === 'local-only' && !k.startsWith('dp-sync-')) here[k] = browserBackend.get(k) || ''
    const now = Object.fromEntries(personal().map(k => [k, browserBackend.get(k) || ''])),
      events = [...eventsNow()],
      backup = await readKept(BACKUP_ID).catch(() => null)
    if (!clean()) return false
    if (!(await swapIn({ ...aside, keys: { ...here, ...aside.keys } }))) {
      // no room: as it was, and it stays aside
      await swapIn({ keys: now, events, backup })
      S.onboardingReplay = false
      return false
    }
    await deleteKept(slot(uid))
    return true
  })

async function makeRoom(uid: string, held: string): Promise<boolean> {
  const owner = ownerHere(browserBackend)
  // another tab was first: what is here now is not what this page has in memory
  if (held && owner !== held) return true
  if (owner === uid) return false
  await eventsReady
  const mine = await readKept(slot(uid)).catch(e => {
    // nobody's data is here: then nothing has to be kept apart
    if (owner) throw e
    return null
  })
  // what nobody signed in has made here joins the account with the first sync, then bringBack() adds the rest
  if (!owner && (!mine || !isFreshDevice(browserBackend, eventsNow() as DayEvent[], null))) return false
  const kept = owner && browserBackend.get(GONE_KEY) !== owner ? await writeDown(owner) : ''
  const next = mine ? (JSON.parse(mine) as Aside) : null
  if (!(await swapIn(next))) {
    // no room for it: everything goes back to how it was, and what is aside stays there
    if (kept) await swapIn(JSON.parse(kept) as Aside)
    else if (!owner) await swapIn(null)
    S.onboardingReplay = false
    throw new Error('no room')
  }
  await deleteKept(slot(uid))
  return true
}

/** Everything of this person leaves the device, for good. What another account has aside here stays. */
export async function clearDevice(uid: string) {
  await eventsReady
  await swapIn(null)
  await deleteKept(slot(uid))
}
