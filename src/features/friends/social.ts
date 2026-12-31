// What the app knows of my username and card, kept up to date with the cloud. The page is in friends.ts.
import { effectiveAvatarId } from '../../core/avatars'
import { readKey, removeKey, writeKey } from '../../core/backend'
import { cardOf, newLink, otherOf, sameCard, sortLinks, type Card, type Link } from '../../core/friends'
import { effectiveLook } from '../../core/looks'
import { S } from '../../core/state'
import { cloudUid, onSyncChange, syncInfo } from '../sync/sync'
import { trophyCounts } from '../trophies/trophies'
import { currentXP, isUnlockAll } from '../xp/xp'
import {
  blockPerson,
  endLink,
  readBlocked,
  readCard,
  readLinks,
  readMyCard,
  refused,
  renameLinks,
  sayYes,
  takeName,
  unblockPerson,
  whoIs,
  writeAsk,
  writeCard,
} from './cloud'

/** My card as the cloud last had it, so that my username is there offline too. Goes with the account (`dp-sync-*`). */
const KEY = 'dp-sync-card'

export const social = {
  /** `closed`: the cloud still has rules from before usernames */
  state: 'idle' as 'idle' | 'loading' | 'ready' | 'closed' | 'offline',
  uid: '',
  card: null as Card | null,
  links: [] as Link[],
  /** my friends' cards, by account */
  cards: new Map<string, Card>(),
  blocked: [] as [uid: string, name: string][],
}
const empty = () => ({ card: null, links: [], cards: new Map<string, Card>(), blocked: [] })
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
    ...trophyCounts(),
  })
}

async function cardsOf(links: Link[], me: string) {
  const all = await Promise.all(
    sortLinks(links, me).friends.map(async l => [otherOf(l, me), await readCard(otherOf(l, me))] as const),
  )
  return new Map(all.filter((x): x is [string, Card] => !!x[1]))
}

let loading: Promise<void> | null = null
/** Read my card, my links and my friends' cards from the cloud. */
export function loadSocial(): Promise<void> {
  const uid = cloudUid()
  if (!uid) return Promise.resolve()
  return (loading ||= (async () => {
    if (social.uid !== uid) Object.assign(social, { ...empty(), uid, state: 'loading' })
    try {
      const [card, links, blocked] = await Promise.all([readMyCard(uid), readLinks(uid), readBlocked(uid)])
      const cards = await cardsOf(links, uid)
      if (cloudUid() !== uid) return
      keep(card)
      Object.assign(social, { links, blocked, cards })
      social.state = 'ready'
    } catch (e) {
      social.state = refused(e) ? 'closed' : 'offline'
    }
    tell()
  })().finally(() => {
    loading = null
  }))
}

/** Check whether a clean username is free, already yours, or taken by someone else. */
export async function checkName(name: string): Promise<'free' | 'taken' | 'mine'> {
  const owner = await whoIs(name)
  if (!owner) return 'free'
  return owner === social.uid ? 'mine' : 'taken'
}

/** Take this username. False when it is somebody else's. */
export async function claim(name: string): Promise<boolean> {
  const card = myCard(name)
  if (!(await takeName(social.uid, card, social.card?.name || ''))) return false
  keep(card)
  tell()
  await renameLinks(social.uid, social.links, name).catch(() => {})
  return true
}

// ---- friends ----
/** How many people wait for my answer. */
export const requests = () => sortLinks(social.links, social.uid).asking.length

/** After every change the cloud is read again: what it has is what counts. */
const then = async (p: Promise<unknown>) => {
  await p
  await loadSocial()
}
/** Ask somebody by their exact username. Returns what is wrong, in words for `tx`, or ''. */
export async function ask(name: string): Promise<string> {
  const me = social.uid,
    mine = social.card!.name
  if (name === mine) return 'That is your own username.'
  const uid = await whoIs(name)
  if (!uid) return 'Nobody has this username. It has to be exact.'
  if (social.blocked.some(b => b[0] === uid)) return 'You blocked this person. Unblock them first.'
  // they may have asked, or answered, since this page was read
  await loadSocial()
  const there = social.links.find(l => otherOf(l, me) === uid)
  if (there?.state === 'friends') return 'You are friends already.'
  if (there?.from === me) return 'You have asked already.'
  if (there) await then(sayYes(there))
  else
    try {
      await then(writeAsk(newLink(me, uid, mine, name)))
    } catch (e) {
      // blocked, but that is not for this person to know
      if (refused(e)) return 'This person can’t be added.'
      throw e
    }
  return ''
}
export const accept = (l: Link) => then(sayYes(l))
export const end = (l: Link) => then(endLink(l))
export const block = (l: Link) => then(blockPerson(social.uid, l))
export const unblock = (uid: string) => then(unblockPerson(social.uid, uid))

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
      Object.assign(social, { ...empty(), uid: '', state: 'idle' })
      return tell()
    }
    if (phase !== 'synced') return
    if (social.uid !== uid || social.state === 'offline') return void loadSocial()
    clearTimeout(timer)
    timer = window.setTimeout(() => void publish().catch(() => {}), 1500)
  })
}
