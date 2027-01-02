// Cross-device sync controller: local-first, lazy Firebase, auto-sync on open/change/return/reconnect,
// visible save failures, pre-sync local backup, and the Sync section inside Settings.
import {
  browserBackend,
  dayKey,
  onStorageChange,
  onStorageError,
  readKey,
  withoutStorageNotify,
  writeKey,
} from '../../core/backend'
import { cleanSavedCopy, readMarks } from '../../core/erase'
import { deviceId, listEvents, mergeEvents, onErased, onEvent, rewriteEvents } from '../../core/events'
import { LIVE_DATE, liveDay, viewDate } from '../../core/plan'
import { timerLoaded } from '../../core/record'
import { S } from '../../core/state'
import { reloadAll, saveSet } from '../../core/store'
import { hasPastHistory, todayIsEmpty } from '../now/beginDay'
import {
  SYNC_BASE_KEY,
  SYNC_META_KEY,
  SYNC_PREBACKUP_KEY,
  ownerHere,
  readSyncMeta,
  syncOnce,
  touchLocalKey,
  type CloudDoc,
  type CloudSnapshot,
  type SyncCloud,
  type SyncDevice,
  type SyncOptions,
} from '../../core/sync'
import { DELETED_KEY } from '../../core/deleted'
import { classifyKey, shouldReloadOnStorageEvent } from '../../core/syncMerge'
import { hm } from '../../core/time'
import { esc } from '../../core/util'
import { watchPlan } from '../io/talk'
import { setStep } from '../myday/state'
import { renderCounters } from '../counters/counters'
import { downloadText } from '../io/io'
import { render } from '../render'
import { curLang, tx } from '../settings/lang'
import { infoIcon } from '../infoTip'
import { showNote } from '../spine/rowfx'
import { applyTheme } from '../settings/theme'
import {
  describeFirebaseError,
  getFirestoreCloud,
  loadFirebase,
  signInWithGooglePopup,
  signOutFirebase,
  watchFirebaseAuth,
  deleteSignIn,
  type SyncUser,
} from './firebase'
import { deleteCloud, isGone } from './account'
import { GONE_KEY, bringBack, makeRoomFor, putAside } from './aside'
import { BACKUP_ID, deleteKept, readKept, writeKept } from './kept'

const ENABLED_KEY = 'dp-sync-enabled'

type SyncPhase = 'signed-out' | 'signing-in' | 'syncing' | 'synced' | 'offline' | 'error'

interface SyncUIState {
  phase: SyncPhase
  user: SyncUser | null
  lastSyncAt: number | null
  message: string
  storageError: string | null
  hasPreBackup: boolean
  joinChoiceNeeded: boolean
}

const ui: SyncUIState = {
  phase: 'signed-out',
  user: null,
  lastSyncAt: null,
  message: '',
  storageError: null,
  hasPreBackup: false,
  joinChoiceNeeded: false,
}

const listeners = new Set<() => void>()
let initialized = false
let inFlight: Promise<boolean> | null = null
let pendingAfter = false
let debounceTimer = 0
let dirty = false
let lastAttemptAt = 0
let unwatchAuth: (() => void) | null = null
/** how often in a row a sync broke off: the next try waits longer each time */
let failures = 0
let broughtBack = false
/** whose data this page has in memory */
let held = ''
/** Another tab let somebody else in: what this page has in memory is not theirs, so it starts afresh. */
function movedOut(): boolean {
  const now = ownerHere(browserBackend)
  if (!held || now === held) {
    held = now
    return false
  }
  paused = S.onboardingReplay = true
  location.reload()
  return true
}
/** nothing syncs while an account is being deleted, or while the page is about to load again */
let paused = false

// Trilingual strings (kept local to features/sync so core/texts.ts stays untouched until job 4)
const L_MAP: Record<string, [string, string]> = {
  'Cloud sync': ['クラウド同期', 'Cloud-Sync'],
  'Keep your phone and PC in sync with Google. Your data stays private and works offline.': [
    'GoogleアカウントでスマホとPCを同期します。データは非公開でオフラインでも使えます。',
    'Halte Handy und PC über Google synchron. Deine Daten bleiben privat und funktionieren offline.',
  ],
  'Sign in with Google': ['Googleでサインイン', 'Mit Google anmelden'],
  'Sync now': ['今すぐ同期', 'Jetzt synchronisieren'],
  'Sign out': ['サインアウト', 'Abmelden'],
  'Download pre-sync backup': ['同期前のバックアップを保存', 'Backup vor erstem Sync laden'],
  'Signed out · saved on this device only': [
    '未サインイン・この端末のみに保存',
    'Abgemeldet · nur lokal gespeichert',
  ],
  'Signing in…': ['サインイン中…', 'Anmelden…'],
  'Syncing…': ['同期中…', 'Synchronisiere…'],
  Synced: ['同期済み', 'Synchronisiert'],
  'Offline · waiting to reconnect': ['オフライン・再接続待ち', 'Offline · warte auf Verbindung'],
  'Sync issue': ['同期エラー', 'Sync-Problem'],
  'Could not save on this device. Storage may be full or blocked. Export a backup.': [
    'この端末に保存できませんでした。空き容量不足か制限の可能性があります。バックアップを保存してください。',
    'Konnte auf diesem Gerät nicht speichern. Speicher voll oder blockiert. Exportiere ein Backup.',
  ],
  Dismiss: ['閉じる', 'Schließen'],
  'Private to your account': ['あなたのアカウント専用', 'Privat für dein Konto'],
  'This account was erased on another device. Keep the data on this device, or clear it to match the cloud?':
    [
      '別の端末でこのアカウントのデータがすべて消去されました。この端末のデータを残しますか？クラウドに合わせて消去しますか？',
      'Dieses Konto wurde auf einem anderen Gerät gelöscht. Daten auf diesem Gerät behalten oder passend zur Cloud löschen?',
    ],
  'This account was deleted. Its data is still on this device: save a copy or erase it in My data. Signing in again starts empty.':
    [
      'このアカウントは削除されました。データはこの端末にまだ残っています。「自分のデータ」でコピーを保存するか、消去してください。もう一度サインインすると空の状態から始まります。',
      'Dieses Konto wurde gelöscht. Seine Daten sind noch auf diesem Gerät: Sichere eine Kopie oder lösche sie unter Meine Daten. Wer sich neu anmeldet, fängt leer an.',
    ],
  'This device holds the data of another account, and this browser can’t keep the two apart. Use another browser or profile.':
    [
      'この端末には別のアカウントのデータがあり、このブラウザでは分けて保存できません。別のブラウザかプロフィールを使ってください。',
      'Auf diesem Gerät liegen Daten eines anderen Kontos, und dieser Browser kann beide nicht trennen. Nimm einen anderen Browser oder ein anderes Profil.',
    ],
  'Your browser blocked the Google sign-in window. Allow pop-ups for this site, then tap Sign in again.': [
    'Googleのサインイン画面がブロックされました。このサイトのポップアップを許可して、もう一度サインインしてください。',
    'Dein Browser hat das Google-Fenster blockiert. Erlaube Pop-ups für diese Seite und melde dich noch einmal an.',
  ],
  'The sign-in window was closed before finishing. Tap Sign in to try again.': [
    'サインインの途中で画面が閉じられました。もう一度サインインしてください。',
    'Das Anmeldefenster wurde vorher geschlossen. Tippe noch einmal auf Anmelden.',
  ],
  'That was another Google account. Choose the one you are signed in with.': [
    '別のGoogleアカウントが選ばれました。今サインインしているアカウントを選んでください。',
    'Das war ein anderes Google-Konto. Wähle das, mit dem du angemeldet bist.',
  ],
  'This web address is not allowed for Google sign-in. Open done/by at its live address.': [
    'このアドレスではGoogleサインインを使えません。done/byの公開アドレスで開いてください。',
    'Diese Adresse ist für die Google-Anmeldung nicht erlaubt. Öffne done/by unter seiner richtigen Adresse.',
  ],
  'The cloud refused this. Your changes stay safe on this device. Sign out and in again; if it stays, tell whoever runs done/by.':
    [
      'クラウドに拒否されました。変更はこの端末に残っています。一度サインアウトしてサインインし直してください。続く場合はdone/byの運営者に知らせてください。',
      'Die Cloud hat das abgelehnt. Deine Änderungen bleiben auf diesem Gerät. Melde dich ab und wieder an; wenn es bleibt, sag es der Person, die done/by betreibt.',
    ],
  'Offline — changes stay safe on this device and will sync when you reconnect.': [
    'オフラインです。変更はこの端末に保存され、接続が戻ると同期されます。',
    'Offline: Änderungen bleiben auf diesem Gerät und werden später synchronisiert.',
  ],
  'Clear this device': ['この端末を消去', 'Dieses Gerät löschen'],
  'Keep this device’s data': ['この端末のデータを残す', 'Daten behalten'],
  'Saved to your account': ['アカウントに保存済み', 'In deinem Konto gespeichert'],
  'Saving to your account…': ['アカウントに保存中…', 'Speichere in deinem Konto…'],
  'Could not save to your account': ['アカウントに保存できませんでした', 'Konnte nicht im Konto speichern'],
  'Tap to sync now': ['タップして今すぐ同期', 'Tippen zum Synchronisieren'],
  'just now': ['たった今', 'gerade eben'],
  '{n} min ago': ['{n}分前', 'vor {n} Min.'],
  '{n}h ago': ['{n}時間前', 'vor {n} Std.'],
}

function l(en: string): string {
  const lang = curLang()
  if (lang === 'ja') return L_MAP[en]?.[0] || en
  if (lang === 'de') return L_MAP[en]?.[1] || en
  return en
}

function emit() {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
  updateSaveIndicator()
}

function updateSaveIndicator() {
  const el = document.getElementById('saveState')
  if (!el) return
  if (ui.storageError) {
    el.textContent = 'save failed'
    return
  }
  if (!ui.user) return
  if (ui.phase === 'syncing') el.textContent = 'syncing…'
  else if (ui.phase === 'offline') el.textContent = 'offline'
  else if (ui.phase === 'error') el.textContent = 'sync error'
  else if (ui.lastSyncAt) el.textContent = 'synced ' + hm(ui.lastSyncAt)
}

// ---- Pre-sync backup storage (IndexedDB with localStorage fallback) ----
async function savePreBackup(json: string): Promise<void> {
  try {
    await writeKept(BACKUP_ID, json)
    ui.hasPreBackup = true
    return
  } catch {
    /* fall back to localStorage */
  }
  try {
    withoutStorageNotify(() => writeKey(SYNC_PREBACKUP_KEY, json))
    ui.hasPreBackup = true
  } catch {
    /* quota */
  }
}

const readPreBackup = async (): Promise<string | null> =>
  (await readKept(BACKUP_ID).catch(() => null)) || readKey(SYNC_PREBACKUP_KEY)

/** The copy made before the first sync loses what was deleted since; without days and history it goes. */
async function cleanPreBackup() {
  const json = await readPreBackup()
  if (!json) return
  const marks = readMarks()
  if (!marks.all) return savePreBackup(cleanSavedCopy(json, marks))
  withoutStorageNotify(() => browserBackend.remove(SYNC_PREBACKUP_KEY))
  await deleteKept(BACKUP_ID)
  ui.hasPreBackup = false
}

// ---- Visible save-failure banner ----
function showStorageErrorBanner(msg: string) {
  ui.storageError = msg
  emit()
  let bar = document.getElementById('saveErrBar')
  if (!bar) {
    bar = document.createElement('div')
    bar.id = 'saveErrBar'
    bar.className = 'syncErrBar'
    bar.setAttribute('role', 'alert')
    document.body.appendChild(bar)
  }
  bar.innerHTML =
    '<span>' +
    esc(msg) +
    '</span><button type="button" id="saveErrTell">' +
    esc(l('Something’s wrong')) +
    '</button><button type="button" id="saveErrClose">' +
    esc(l('Dismiss')) +
    '</button>'
  bar.querySelector<HTMLButtonElement>('#saveErrTell')!.onclick = () => {
    bar?.remove()
    // loaded only now: it is needed once in a blue moon
    void import('../feedback/feedback').then(m => m.openFeedback('broken'))
  }
  const close = bar.querySelector<HTMLButtonElement>('#saveErrClose')
  if (close) close.onclick = () => bar?.remove()
}

// ---- Refresh live UI after remote pull or another tab's write ----
function refreshAppFromStorage(fromOtherTab = false) {
  const answered = watchPlan()
  reloadAll()
  timerLoaded(S.timer)
  // the plan was pasted on another device: here it is looked at now
  if (answered() && !liveDay().startedAt && !todayIsEmpty()) setStep(4)
  if (!fromOtherTab && inAccount() && hasPastHistory() && !S.set.onboarded) {
    S.set.landed = true
    S.set.quest = 'done'
    S.set.onboarded = true
    // knows doneby already, from another device
    delete S.set.tips
    saveSet()
    document.getElementById('landing')?.remove()
    document.body.classList.remove('landing')
    if (todayIsEmpty()) S.screen = 'play'
  }
  applyTheme()
  S.rowCache.clear()
  const listEl = document.getElementById('list')
  if (listEl) listEl.innerHTML = ''
  render()
  renderCounters()
}

function makeDevice(): SyncDevice {
  return {
    deviceId: deviceId(),
    backend: browserBackend,
    listEvents: () => listEvents(),
    mergeEvents: evs => mergeEvents(evs),
    rewriteEvents: (gone, changed) => rewriteEvents(gone, changed),
    savePreSyncBackup: json => savePreBackup(json),
    // at once, not when the sync is over: a tick in between would save the day as it was before
    applied: key => {
      const open = key === dayKey(LIVE_DATE) || key === dayKey(viewDate())
      if (open || classifyKey(key) !== 'day') withoutStorageNotify(() => refreshAppFromStorage(true))
    },
  }
}

/** Localhost-only fake cloud adapter for automated two-browser-profile testing (never active on production hosts). */
function testCloudConfig(): { url: string; uid: string } | null {
  if (typeof location === 'undefined') return null
  if (location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return null
  const p = new URLSearchParams(location.search)
  const url = p.get('testCloud')
  if (!url || !/^http:\/\/(127\.0\.0\.1|localhost):\d+/.test(url)) return null
  return { url: url.replace(/\/$/, ''), uid: p.get('testUid') || 'test-user' }
}

function makeHttpTestCloud(baseUrl: string): SyncCloud {
  const send = async (path: string, body?: unknown) => {
    const r = await fetch(baseUrl + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!r.ok) throw new Error('testCloud ' + r.status)
    return r.json()
  }
  return {
    pullAll: (uid: string) => send('/pull?uid=' + encodeURIComponent(uid)) as Promise<CloudSnapshot>,
    putState: (uid: string, name: string, doc: CloudDoc) =>
      send('/putState', { uid, name, doc }).then(() => {}),
    putDay: (uid: string, date: string, doc: CloudDoc) => send('/putDay', { uid, date, doc }).then(() => {}),
    putEvents: (uid: string, date: string, doc: CloudDoc) =>
      send('/putEvents', { uid, date, doc }).then(() => {}),
  }
}

/** Run a sync cycle right now if signed in. Coalesces concurrent calls cleanly. */
export async function syncNow(
  force = false,
  joinPolicy: SyncOptions['onJoinErased'] = 'ask',
): Promise<boolean> {
  if (!ui.user || paused) return false
  if (movedOut()) return false
  const uid = ui.user.uid
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    ui.phase = 'offline'
    ui.message = l('Offline · waiting to reconnect')
    emit()
    return false
  }
  if (inFlight) {
    pendingAfter = true
    return inFlight
  }
  if (!force && !dirty && Date.now() - lastAttemptAt < 4000) return true

  lastAttemptAt = Date.now()
  dirty = false
  ui.phase = 'syncing'
  ui.message = ''
  ui.joinChoiceNeeded = false
  emit()

  inFlight = (async () => {
    try {
      const tc = testCloudConfig()
      if (!tc && (await isGone(uid))) {
        await leaveGone()
        return false
      }
      const cloud = tc ? makeHttpTestCloud(tc.url) : await getFirestoreCloud()
      let res!: Awaited<ReturnType<typeof syncOnce>>
      const marks = JSON.stringify(readMarks())
      await (async () => {
        // Suppress storage-change notifications while sync applies remote data to localStorage
        res = await withoutStorageNotifyAsync(() =>
          syncOnce(uid, makeDevice(), cloud, { onJoinErased: joinPolicy }),
        )
      })()

      if (!res.ok) {
        if (res.code === 'join-after-erase') {
          ui.phase = 'error'
          ui.joinChoiceNeeded = true
          ui.message = l(
            'This account was erased on another device. Keep the data on this device, or clear it to match the cloud?',
          )
          emit()
          return false
        }
        if (res.code === 'other-account' && movedOut()) return false
        const info = res.code === 'cloud-error' ? describeFirebaseError(res.error) : null
        ui.phase = info?.offline ? 'offline' : 'error'
        ui.message = l(info?.message || res.error || 'Sync issue')
        emit()
        return false
      }
      if (res.backedUp) ui.hasPreBackup = true
      if (JSON.stringify(readMarks()) !== marks) await cleanPreBackup().catch(() => {})
      if (res.changedLocal) refreshAppFromStorage()
      const meta = readSyncMeta(browserBackend)
      held = ownerHere(browserBackend)
      failures = 0
      // what was put aside at the last sign-out, when something else was done here in between
      if (!broughtBack && !dirty) {
        broughtBack = true
        if (await bringBack(uid, () => !dirty && ui.user?.uid === uid)) {
          paused = true
          location.reload()
          return false
        }
        if (dirty) broughtBack = false
      }
      ui.lastSyncAt = meta.lastSyncAt || Date.now()
      if (!ui.user) return true
      ui.phase = 'synced'
      ui.message = ''
      emit()
      return true
    } catch (err) {
      if (!ui.user) return false
      const info = describeFirebaseError(err)
      ui.phase = info.offline ? 'offline' : 'error'
      ui.message = l(info.message)
      emit()
      // the connection went in the middle: what is not in the cloud yet is still to be sent
      dirty = true
      clearTimeout(debounceTimer)
      debounceTimer = window.setTimeout(() => void syncNow(true), Math.min(15 * 60e3, 15e3 * 2 ** failures++))
      return false
    } finally {
      inFlight = null
      if (pendingAfter) {
        pendingAfter = false
        setTimeout(() => void syncNow(true), 200)
      }
    }
  })()

  return inFlight
}

async function withoutStorageNotifyAsync<T>(fn: () => Promise<T>): Promise<T> {
  // Wrap synchronous localStorage writes inside syncOnce; note backend.set is synchronous
  // so keeping suppressNotify active across the await also prevents local sync-meta writes from re-triggering.
  let out!: T
  let caught: unknown
  let failed = false
  await new Promise<void>(resolve => {
    withoutStorageNotify(() => {
      // Wait: withoutStorageNotify decrements in finally synchronously.
      // Instead, mark an internal flag checked by scheduleSyncOnChange.
    })
    isApplyingSync = true
    fn()
      .then(v => {
        out = v
      })
      .catch(e => {
        caught = e
        failed = true
      })
      .finally(() => {
        isApplyingSync = false
        resolve()
      })
  })
  if (failed) throw caught
  return out
}

let isApplyingSync = false

function scheduleChangeSync(key?: string) {
  // a sync adds events itself; a key only changes through the app, also while a sync is on its way
  if (isApplyingSync && !key) return
  if (key && classifyKey(key) === 'local-only') return
  if (key) {
    isApplyingSync = true
    try {
      touchLocalKey(browserBackend, key)
    } finally {
      isApplyingSync = false
    }
  }
  dirty = true
  if (!ui.user) return
  clearTimeout(debounceTimer)
  debounceTimer = window.setTimeout(() => {
    void syncNow(true)
  }, 1500)
}

let entering: Promise<boolean> | null = null
/** Somebody is signed in: their own data comes, and what another account left on this device makes room. */
function enter(u: SyncUser): Promise<boolean> {
  return (entering ||= (async () => {
    if (ui.user?.uid === u.uid) return true
    await inFlight
    let moved: boolean
    try {
      if (movedOut()) return false
      moved = await makeRoomFor(u.uid, held)
    } catch {
      await signOutSync()
      ui.message = l(
        'This device holds the data of another account, and this browser can’t keep the two apart. Use another browser or profile.',
      )
      emit()
      return false
    }
    withoutStorageNotify(() => writeKey(ENABLED_KEY, '1'))
    if (moved) {
      paused = true
      location.reload()
      return false
    }
    ui.user = u
    const meta = readSyncMeta(browserBackend)
    ui.lastSyncAt = meta.lastSyncAt || null
    ui.hasPreBackup = !!meta.backedUpAt
    emit()
    return true
  })().finally(() => {
    entering = null
  }))
}

async function attachAuthWatcher() {
  if (unwatchAuth) return
  try {
    unwatchAuth = await watchFirebaseAuth(u => {
      if (paused) return
      if (u) {
        void enter(u).then(ok => ok && syncNow(true))
      } else {
        ui.user = null
        ui.phase = 'signed-out'
        emit()
      }
    })
  } catch (err) {
    const info = describeFirebaseError(err)
    ui.phase = info.offline ? 'offline' : 'error'
    ui.message = l(info.message)
    emit()
  }
}

export async function signInSync(): Promise<void> {
  ui.phase = 'signing-in'
  ui.message = ''
  emit()
  try {
    if (!(await enter(await signInWithGooglePopup()))) return
    await attachAuthWatcher()
    await syncNow(true)
  } catch (err) {
    const info = describeFirebaseError(err)
    ui.phase = ui.user ? (info.offline ? 'offline' : 'error') : 'signed-out'
    ui.message = l(info.message)
    emit()
  }
}

/** This account was deleted, here or on another device: finish what may be left of it, and sign out. */
async function leaveGone() {
  const uid = ui.user!.uid
  await deleteCloud(uid)
    .then(deleteSignIn)
    .catch(() => {})
  withoutStorageNotify(() => writeKey(GONE_KEY, uid))
  await signOutSync()
  ui.message = l(
    'This account was deleted. Its data is still on this device: save a copy or erase it in My data. Signing in again starts empty.',
  )
  emit()
}

/** Before signing out: everything goes to the account. False when it didn't get there; it gives up after a while. */
export async function syncLast(): Promise<boolean> {
  clearTimeout(debounceTimer)
  const all = async () => {
    for (let i = 0; i < 4; i++) {
      await inFlight
      if (!(await syncNow(true))) return false
      // something was changed while it ran
      if (!dirty && !inFlight) return true
    }
    return false
  }
  return Promise.race([all(), new Promise<boolean>(ok => setTimeout(ok, 25e3, false))])
}

/** Signs out and puts everything of this person aside (aside.ts); the page loads again, empty. False: it could not. */
export async function leaveDevice(): Promise<boolean> {
  const uid = ui.user?.uid
  if (!uid) return false
  clearTimeout(debounceTimer)
  paused = true
  const test = testCloudConfig()
  try {
    await putAside(uid, test ? async () => {} : signOutFirebase)
  } catch {
    paused = false
    return false
  }
  withoutStorageNotify(() => browserBackend.remove(ENABLED_KEY))
  if (test) location.href = location.pathname
  else location.reload()
  return true
}

/** Is there something of the person's own here that a sign-in would take along? */
export const hasOwnData = () => !ownerHere(browserBackend) && (hasPastHistory() || !todayIsEmpty())

/** Signed out, with the data left where it is: for an account that is gone or can't come in. */
export async function signOutSync(): Promise<void> {
  try {
    await signOutFirebase()
  } catch {
    /* ignore */
  }
  withoutStorageNotify(() => browserBackend.remove(ENABLED_KEY))
  ui.user = null
  ui.phase = 'signed-out'
  ui.message = ''
  emit()
}

/** Initialise local-first sync listeners. Loads Firebase lazily ONLY if sync was previously enabled. */
export function initSync(): void {
  if (initialized) return
  initialized = true

  // 1. Always surface storage save failures visibly (even when signed out)
  onStorageError(() => {
    showStorageErrorBanner(
      l('Could not save on this device. Storage may be full or blocked. Export a backup.'),
    )
  })

  // 2. Watch local changes (days, settings, draft, timer, rest, pomo, events)
  onStorageChange(key => scheduleChangeSync(key))
  onEvent(() => scheduleChangeSync())
  onErased(elsewhere => {
    if (elsewhere) setTimeout(() => refreshAppFromStorage(true), 50)
  })
  // 2b. Keep multiple open tabs in the same browser in sync so a stale tab never overwrites a newer tab's edits.
  // Use a microtask (never throttled to 1s in background tabs like setTimeout) so returning to another tab is already fresh.
  held = ownerHere(browserBackend)
  let storageReloadQueued = false
  const reloadFromOtherTab = () => {
    if (storageReloadQueued) return
    storageReloadQueued = true
    queueMicrotask(() => {
      storageReloadQueued = false
      if (S.dragging) {
        window.setTimeout(reloadFromOtherTab, 100)
        return
      }
      withoutStorageNotify(() => refreshAppFromStorage(true))
    })
  }
  window.addEventListener('storage', e => {
    // another tab changed whose data is here: this one holds the other person's, so it starts afresh
    if (e.key === SYNC_META_KEY && movedOut()) return
    if (shouldReloadOnStorageEvent(e.key)) reloadFromOtherTab()
  })

  // 3. Sync on returning to the app and on reconnect
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ui.user) void syncNow(false)
  })
  window.addEventListener('focus', () => {
    if (ui.user) void syncNow(false)
  })
  window.addEventListener('online', () => {
    if (ui.user) void syncNow(true)
  })
  let told = false
  window.addEventListener('offline', () => {
    if (!told) showNote(tx('You are offline. done/by works as usual.'))
    told = true
    if (ui.user) {
      ui.phase = 'offline'
      ui.message = l('Offline · waiting to reconnect')
      emit()
    }
  })

  // 4. Restore metadata and lazily boot Firebase only if this browser enabled sync before
  const meta = readSyncMeta(browserBackend)
  ui.lastSyncAt = meta.lastSyncAt || null
  ui.hasPreBackup = !!meta.backedUpAt
  const tc = testCloudConfig()
  if (tc) {
    void enter({ uid: tc.uid, label: 'Test User' }).then(ok => ok && syncNow(true))
    return
  }
  if (readKey(ENABLED_KEY) === '1') {
    void attachAuthWatcher()
  }
}

// ---- for My data ----
/** Is this device part of an account? Then the cloud follows what happens here, now or when it is online again. */
export const inAccount = () => !!ui.user || readKey(ENABLED_KEY) === '1'
/** Signed out for now: this device still follows its last account at the next sign-in. */
export const hadAccount = () => !!readSyncMeta(browserBackend).uid
/** Is somebody signed in whose account the cloud really holds? (Not in the tests' fake cloud.) */
export const cloudUid = () => (ui.user && !testCloudConfig() ? ui.user.uid : '')
/** Before the account is deleted: the sync that is on its way ends, and no other one starts. */
export async function pauseSync(on: boolean) {
  paused = on
  if (on) {
    clearTimeout(debounceTimer)
    await inFlight
  }
}
/** Something was deleted or put back: show it, and take it to the cloud. */
export function dataChanged(): Promise<boolean> {
  refreshAppFromStorage()
  void cleanPreBackup().catch(() => {})
  dirty = true
  return syncNow(true)
}
/** Everything here is deleted while signed out: the account isn't touched, and is met again as a new device. */
export function forgetAccount() {
  withoutStorageNotify(() => {
    browserBackend.remove(SYNC_BASE_KEY)
    browserBackend.remove(SYNC_META_KEY)
    browserBackend.remove(DELETED_KEY)
  })
  held = ''
  ui.lastSyncAt = null
  ui.joinChoiceNeeded = false
}

// ---- for the account menu ----
/** Who is signed in, and how syncing stands. */
export const syncInfo = () => ({
  user: ui.user,
  phase: ui.phase,
  message: ui.message,
  hasError: ui.phase === 'error' || !!ui.storageError,
  status: ui.user ? statusSummary() : '',
})
/** Hear about every change of it. */
export function onSyncChange(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
/** One of this file's sentences (what went wrong) in the app's language. */
export const syncWords = l
/** Fetch Google's sign-in code ahead of the tap that needs it. */
export const warmSignIn = () => void loadFirebase().catch(() => {})

// ---- Settings → Sync UI section ----
function relativeAgo(ts: number): string {
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (sec < 60) return l('just now')
  const min = Math.floor(sec / 60)
  if (min < 60) return l('{n} min ago').replace('{n}', String(min))
  const hr = Math.floor(min / 60)
  if (hr < 24) return l('{n}h ago').replace('{n}', String(hr))
  return hm(ts)
}

function statusSummary(): string {
  if (ui.phase === 'signing-in') return l('Signing in…')
  if (ui.phase === 'syncing') return l('Saving to your account…')
  if (ui.phase === 'offline') return l('Offline · waiting to reconnect')
  if (ui.phase === 'error') return l('Could not save to your account')
  if (ui.user) {
    const when = ui.lastSyncAt ? ' · ' + relativeAgo(ui.lastSyncAt) : ''
    return l('Saved to your account') + when
  }
  return l('Signed out · saved on this device only')
}

export function syncSectionHTML(): string {
  const dotCls =
    ui.phase === 'error' || ui.storageError
      ? 'err'
      : ui.phase === 'offline'
        ? 'warn'
        : ui.phase === 'syncing' || ui.phase === 'signing-in'
          ? 'busy'
          : ui.user
            ? 'ok'
            : 'off'

  const statusLine = ui.user
    ? '<button type="button" class="syncLine" id="syNow"' +
      (ui.phase === 'syncing' ? ' disabled' : '') +
      ' title="' +
      esc(l('Tap to sync now')) +
      '" aria-label="' +
      esc(statusSummary() + ' — ' + l('Tap to sync now')) +
      '"><span class="syncDot ' +
      dotCls +
      '" aria-hidden="true"></span><span class="syncStat">' +
      esc(statusSummary()) +
      '</span></button>'
    : '<div class="syncHead"><span class="syncDot ' +
      dotCls +
      '" aria-hidden="true"></span><span class="syncStat">' +
      esc(statusSummary()) +
      '</span>' +
      infoIcon(l('Keep your phone and PC in sync with Google. Your data stays private and works offline.')) +
      '</div>'

  return (
    '<div class="syncBox" id="syncBox">' +
    statusLine +
    (ui.storageError ? '<p class="syncMsg err" role="alert">' + esc(ui.storageError) + '</p>' : '') +
    (ui.message
      ? '<p class="syncMsg ' +
        (ui.phase === 'offline' ? 'warn' : 'err') +
        '" role="alert">' +
        esc(ui.message) +
        '</p>'
      : '') +
    (ui.joinChoiceNeeded
      ? '<div class="syncRow syncJoin"><button type="button" class="p" id="syJoinClear">' +
        esc(l('Clear this device')) +
        '</button><button type="button" id="syJoinKeep">' +
        esc(l('Keep this device’s data')) +
        '</button></div>'
      : '') +
    (!ui.user
      ? '<div class="fg opts"><button type="button" id="syIn"' +
        (ui.phase === 'signing-in' ? ' class="p working" disabled' : ' class="p"') +
        '>' +
        esc(l('Sign in with Google')) +
        '</button></div>'
      : '') +
    (ui.hasPreBackup
      ? '<button type="button" class="syncBak" id="syBak">' + esc(l('Download pre-sync backup')) + '</button>'
      : '') +
    (ui.user
      ? '<div class="syncFoot"><button type="button" class="syncOutLink" id="syOut">' +
        esc(l('Sign out')) +
        '</button></div>'
      : '') +
    '</div>'
  )
}

/** `openIn` and `openOut`: the sheets of signDialog.ts, which needs this file itself. */
export function bindSyncSection(pop: HTMLElement, openIn: () => void, openOut: () => void): () => void {
  const wire = () => {
    const box = pop.querySelector<HTMLElement>('#syncBox')
    if (!box) return
    const inBtn = box.querySelector<HTMLButtonElement>('#syIn')
    if (inBtn) inBtn.onclick = openIn
    const nowBtn = box.querySelector<HTMLButtonElement>('#syNow')
    if (nowBtn) nowBtn.onclick = () => void syncNow(true)
    const outBtn = box.querySelector<HTMLButtonElement>('#syOut')
    if (outBtn) outBtn.onclick = openOut
    const jcBtn = box.querySelector<HTMLButtonElement>('#syJoinClear')
    if (jcBtn) jcBtn.onclick = () => void syncNow(true, 'clear')
    const jkBtn = box.querySelector<HTMLButtonElement>('#syJoinKeep')
    if (jkBtn) jkBtn.onclick = () => void syncNow(true, 'keep')
    const bakBtn = box.querySelector<HTMLButtonElement>('#syBak')
    if (bakBtn)
      bakBtn.onclick = async () => {
        const json = await readPreBackup()
        if (json) await downloadText('doneby-pre-sync-backup.json', json)
      }
  }

  const refresh = () => {
    if (!pop.isConnected) {
      listeners.delete(refresh)
      return
    }
    const old = pop.querySelector<HTMLElement>('#syncBox')
    if (!old) return
    const tmp = document.createElement('div')
    tmp.innerHTML = syncSectionHTML()
    const next = tmp.firstElementChild as HTMLElement
    old.replaceWith(next)
    wire()
  }

  wire()
  listeners.add(refresh)
  return () => {
    listeners.delete(refresh)
  }
}
