// What the app knows of my username and card, kept up to date with the cloud. The page is in friends.ts.
import { effectiveAvatarId } from '../../core/avatars'
import { readKey, removeKey, writeKey } from '../../core/backend'
import { cardOf, sameCard, type Card } from '../../core/friends'
import { effectiveLook } from '../../core/looks'
import { S } from '../../core/state'
import { cloudUid, onSyncChange, syncInfo } from '../sync/sync'
import { currentXP, isUnlockAll } from '../xp/xp'
import { readMyCard, refused, takeName, writeCard } from './cloud'

/** My card as the cloud last had it, so that my username is there offline too. Goes with the account (`dp-sync-*`). */
const KEY = 'dp-sync-card'

export const social = {
  /** `closed`: the cloud still has rules from before usernames */
  state: 'idle' as 'idle' | 'loading' | 'ready' | 'closed' | 'offline',
  uid: '',
  card: null as Card | null,
}
const listeners = new Set<() => void>()
export function onSocialChange(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
export const tell = () => {
  for (const fn of listeners) fn()
}

/** My username, or '' (none yet, or signed out). */
export function myName(): string {
  const uid = syncInfo().user?.uid
  if (!uid) return ''
  if (social.uid === uid && social.card) return social.card.name
  try {
    const kept = JSON.parse(readKey(KEY) || 'null') as { uid?: string; name?: string } | null
    return kept?.uid === uid ? kept.name || '' : ''
  } catch {
    return ''
  }
}
function keep(card: Card | null) {
  social.card = card
  if (card) writeKey(KEY, JSON.stringify({ uid: social.uid, name: card.name }))
  else removeKey(KEY)
}

/** What friends would see of me right now. */
export function myCard(name: string): Card {
  const level = currentXP().level,
    all = isUnlockAll()
  return cardOf({
    name,
    icon: effectiveAvatarId(S.set.avatar, level, all) || '',
    theme: effectiveLook(S.set.look, level, all).id,
    level,
  })
}

let loading: Promise<void> | null = null
/** Read my card from the cloud. */
export function loadSocial(): Promise<void> {
  const uid = cloudUid()
  if (!uid) return Promise.resolve()
  return (loading ||= (async () => {
    if (social.uid !== uid) Object.assign(social, { uid, card: null, state: 'loading' })
    try {
      const card = await readMyCard(uid)
      if (cloudUid() !== uid) return
      keep(card)
      social.state = 'ready'
    } catch (e) {
      social.state = refused(e) ? 'closed' : 'offline'
    }
    tell()
  })().finally(() => {
    loading = null
  }))
}

/** Take this username. False when it is somebody else's. */
export async function claim(name: string): Promise<boolean> {
  const card = myCard(name)
  if (!(await takeName(social.uid, card, social.card?.name || ''))) return false
  keep(card)
  tell()
  return true
}

/** Friends see the icon, theme and level of now: written only when something of it changed. */
async function publish() {
  if (social.state !== 'ready' || !social.card || social.uid !== cloudUid()) return
  const card = myCard(social.card.name)
  if (sameCard(card, social.card)) return
  await writeCard(social.uid, card)
  keep(card)
}

let timer = 0
/** Follow the account: read the card once somebody is signed in, and write it again some time after a change. */
export function initSocial() {
  onSyncChange(() => {
    const { phase } = syncInfo(),
      uid = cloudUid()
    if (!uid) {
      if (!social.uid) return
      Object.assign(social, { uid: '', card: null, state: 'idle' })
      return tell()
    }
    if (phase !== 'synced') return
    if (social.uid !== uid || social.state === 'offline') return void loadSocial()
    clearTimeout(timer)
    timer = window.setTimeout(() => void publish().catch(() => {}), 1500)
  })
}
