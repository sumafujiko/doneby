// Cross-device sync controller: local-first, lazy Firebase, auto-sync on open/change/return/reconnect,
// visible save failures, pre-sync local backup, and the Sync section inside Settings.
import {
  browserBackend,
  onStorageChange,
  onStorageError,
  readKey,
  withoutStorageNotify,
  writeKey,
} from '../../core/backend'
import { cleanSavedCopy, readMarks } from '../../core/erase'
import { deviceId, listEvents, mergeEvents, onErased, onEvent, rewriteEvents } from '../../core/events'
import { LIVE_DATE, setViewedDay, viewDate } from '../../core/plan'
import { timerLoaded } from '../../core/record'
import { S } from '../../core/state'
import { loadAll, loadDay, loadDraft, loadPomo, saveSet } from '../../core/store'
import { hasPastHistory, todayIsEmpty } from '../now/beginDay'
import {
  SYNC_BASE_KEY,
  SYNC_META_KEY,
  SYNC_PREBACKUP_KEY,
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
import { renderCoffee } from '../coffee/coffee'
import { downloadText } from '../io/io'
import { render } from '../render'
import { curLang } from '../settings/lang'
import { applyTheme } from '../settings/theme'
import {
  describeFirebaseError,
  getFirestoreCloud,
  loadFirebase,
  signInWithGooglePopup,
  signOutFirebase,
  watchFirebaseAuth,
  type SyncUser,
} from './firebase'

const ENABLED_KEY = 'dp-sync-enabled'
const BACKUP_DB = 'doneby-sync-backup'
const BACKUP_STORE = 'backups'
const BACKUP_ID = 'pre-sync'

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
  'Clear this device': ['この端末を消去', 'Dieses Gerät löschen'],
  'Keep this device’s data': ['この端末のデータを残す', 'Daten behalten'],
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
function openBackupDb(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(BACKUP_DB, 1)
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(BACKUP_STORE)) r.result.createObjectStore(BACKUP_STORE)
    }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}

async function savePreBackup(json: string): Promise<void> {
  if (typeof indexedDB !== 'undefined') {
    try {
      const db = await openBackupDb()
      await new Promise<void>((ok, no) => {
        const tx = db.transaction(BACKUP_STORE, 'readwrite')
        tx.objectStore(BACKUP_STORE).put(json, BACKUP_ID)
        tx.oncomplete = () => ok()
        tx.onerror = tx.onabort = () => no(tx.error)
      })
      ui.hasPreBackup = true
      return
    } catch {
      /* fall back to localStorage */
    }
  }
  try {
    withoutStorageNotify(() => writeKey(SYNC_PREBACKUP_KEY, json))
    ui.hasPreBackup = true
  } catch {
    /* quota */
  }
}

async function readPreBackup(): Promise<string | null> {
  if (typeof indexedDB !== 'undefined') {
    try {
      const db = await openBackupDb()
      const res = await new Promise<string | null>((ok, no) => {
        const r = db.transaction(BACKUP_STORE).objectStore(BACKUP_STORE).get(BACKUP_ID)
        r.onsuccess = () => ok((r.result as string) || null)
        r.onerror = () => no(r.error)
      })
      if (res) return res
    } catch {
      /* fall back */
    }
  }
  return readKey(SYNC_PREBACKUP_KEY)
}

/** The copy made before the first sync loses what was deleted since; without days and history it goes. */
async function cleanPreBackup() {
  const json = await readPreBackup()
  if (!json) return
  const marks = readMarks()
  if (!marks.all) return savePreBackup(cleanSavedCopy(json, marks))
  withoutStorageNotify(() => browserBackend.remove(SYNC_PREBACKUP_KEY))
  if (typeof indexedDB !== 'undefined') {
    const db = await openBackupDb()
    await new Promise<void>((ok, no) => {
      const tx = db.transaction(BACKUP_STORE, 'readwrite')
      tx.objectStore(BACKUP_STORE).delete(BACKUP_ID)
      tx.oncomplete = () => ok()
      tx.onerror = tx.onabort = () => no(tx.error)
    })
  }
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
    '<span>' + esc(msg) + '</span><button type="button" id="saveErrClose">' + esc(l('Dismiss')) + '</button>'
  const close = bar.querySelector<HTMLButtonElement>('#saveErrClose')
  if (close) close.onclick = () => bar?.remove()
}

// ---- Refresh live UI after remote pull or another tab's write ----
function refreshAppFromStorage(fromOtherTab = false) {
  const prevView = viewDate()
  const wasDrafting = S.drafting
  loadAll()
  loadDraft()
  loadPomo()
  timerLoaded(S.timer)
  if (wasDrafting && S.draft) {
    S.drafting = true
  } else if (prevView && prevView !== LIVE_DATE) {
    setViewedDay(prevView, loadDay(prevView))
  }
  if (!fromOtherTab && inAccount() && hasPastHistory() && !S.set.onboarded) {
    S.set.landed = true
    S.set.quest = 'done'
    S.set.onboarded = true
    saveSet()
    document.getElementById('landing')?.remove()
    if (todayIsEmpty()) {
      S.screen = 'play'
      S.playTab = 'focus'
    }
  }
  applyTheme()
  S.rowCache.clear()
  const listEl = document.getElementById('list')
  if (listEl) listEl.innerHTML = ''
  render()
  renderCoffee(false)
}

function makeDevice(): SyncDevice {
  return {
    deviceId: deviceId(),
    backend: browserBackend,
    listEvents: () => listEvents(),
    mergeEvents: evs => mergeEvents(evs),
    rewriteEvents: (gone, changed) => rewriteEvents(gone, changed),
    savePreSyncBackup: json => savePreBackup(json),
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
  if (!ui.user) return false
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
      const cloud = tc ? makeHttpTestCloud(tc.url) : await getFirestoreCloud()
      let res!: Awaited<ReturnType<typeof syncOnce>>
      const marks = JSON.stringify(readMarks())
      await (async () => {
        // Suppress storage-change notifications while sync applies remote data to localStorage
        res = await withoutStorageNotifyAsync(() =>
          syncOnce(ui.user!.uid, makeDevice(), cloud, { onJoinErased: joinPolicy }),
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
        ui.phase = 'error'
        ui.message = res.error || l('Sync issue')
        emit()
        return false
      }
      if (res.backedUp) ui.hasPreBackup = true
      if (JSON.stringify(readMarks()) !== marks) await cleanPreBackup().catch(() => {})
      if (res.changedLocal) refreshAppFromStorage()
      const meta = readSyncMeta(browserBackend)
      ui.lastSyncAt = meta.lastSyncAt || Date.now()
      ui.phase = 'synced'
      ui.message = ''
      emit()
      return true
    } catch (err) {
      const info = describeFirebaseError(err)
      ui.phase = info.offline ? 'offline' : 'error'
      ui.message = info.message
      emit()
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

async function attachAuthWatcher() {
  if (unwatchAuth) return
  try {
    unwatchAuth = await watchFirebaseAuth(u => {
      ui.user = u
      if (u) {
        writeKey(ENABLED_KEY, '1')
        const meta = readSyncMeta(browserBackend)
        ui.lastSyncAt = meta.lastSyncAt || null
        ui.hasPreBackup = !!meta.backedUpAt
        emit()
        void syncNow(true)
      } else {
        ui.phase = 'signed-out'
        ui.message = ''
        emit()
      }
    })
  } catch (err) {
    const info = describeFirebaseError(err)
    ui.phase = info.offline ? 'offline' : 'error'
    ui.message = info.message
    emit()
  }
}

export async function signInSync(): Promise<void> {
  ui.phase = 'signing-in'
  ui.message = ''
  emit()
  try {
    const user = await signInWithGooglePopup()
    ui.user = user
    withoutStorageNotify(() => writeKey(ENABLED_KEY, '1'))
    await attachAuthWatcher()
    emit()
    await syncNow(true)
  } catch (err) {
    const info = describeFirebaseError(err)
    ui.phase = ui.user ? (info.offline ? 'offline' : 'error') : 'signed-out'
    ui.message = info.message
    emit()
  }
}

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
  window.addEventListener('offline', () => {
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
    ui.user = { uid: tc.uid, label: 'Test User' }
    withoutStorageNotify(() => writeKey(ENABLED_KEY, '1'))
    emit()
    void syncNow(true)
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
  ui.lastSyncAt = null
  ui.joinChoiceNeeded = false
}

// ---- for the account menu ----
/** Who is signed in, and how syncing stands. */
export const syncInfo = () => ({
  user: ui.user,
  phase: ui.phase,
  message: ui.message,
  status: ui.user ? statusSummary() : '',
})
/** Hear about every change of it. */
export function onSyncChange(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
/** Fetch Google's sign-in code ahead of the tap that needs it. */
export const warmSignIn = () => void loadFirebase().catch(() => {})

// ---- Settings → Sync UI section ----
function statusSummary(): string {
  if (ui.phase === 'signing-in') return l('Signing in…')
  if (ui.phase === 'syncing') return l('Syncing…')
  if (ui.phase === 'offline') return l('Offline · waiting to reconnect')
  if (ui.phase === 'error') return l('Sync issue')
  if (ui.user) {
    const when = ui.lastSyncAt ? ' · ' + hm(ui.lastSyncAt) : ''
    return l('Synced') + when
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

  return (
    '<div class="syncBox" id="syncBox">' +
    '<div class="syncHead"><span class="syncDot ' +
    dotCls +
    '" aria-hidden="true"></span><span class="syncStat">' +
    esc(statusSummary()) +
    '</span></div>' +
    (ui.storageError ? '<p class="syncMsg err">' + esc(ui.storageError) + '</p>' : '') +
    (ui.message
      ? '<p class="syncMsg ' + (ui.phase === 'offline' ? 'warn' : 'err') + '">' + esc(ui.message) + '</p>'
      : '') +
    (ui.joinChoiceNeeded
      ? '<div class="syncRow"><button type="button" class="p" id="syJoinClear">' +
        esc(l('Clear this device')) +
        '</button><button type="button" id="syJoinKeep">' +
        esc(l('Keep this device’s data')) +
        '</button></div>'
      : '') +
    (!ui.user
      ? '<p class="syncSub">' +
        esc(l('Keep your phone and PC in sync with Google. Your data stays private and works offline.')) +
        '</p><div class="opts"><button type="button" class="p" id="syIn"' +
        (ui.phase === 'signing-in' ? ' disabled' : '') +
        '>' +
        esc(l('Sign in with Google')) +
        '</button></div>'
      : '<p class="syncSub">' +
        esc(l('Private to your account')) +
        '</p><div class="syncRow"><button type="button" class="p" id="syNow"' +
        (ui.phase === 'syncing' ? ' disabled' : '') +
        '>' +
        esc(l('Sync now')) +
        '</button><button type="button" id="syOut">' +
        esc(l('Sign out')) +
        '</button></div>') +
    (ui.hasPreBackup
      ? '<button type="button" class="syncBak" id="syBak">' + esc(l('Download pre-sync backup')) + '</button>'
      : '') +
    '</div>'
  )
}

export function bindSyncSection(pop: HTMLElement): () => void {
  const wire = () => {
    const box = pop.querySelector<HTMLElement>('#syncBox')
    if (!box) return
    const inBtn = box.querySelector<HTMLButtonElement>('#syIn')
    if (inBtn) inBtn.onclick = () => void signInSync()
    const nowBtn = box.querySelector<HTMLButtonElement>('#syNow')
    if (nowBtn) nowBtn.onclick = () => void syncNow(true)
    const outBtn = box.querySelector<HTMLButtonElement>('#syOut')
    if (outBtn) outBtn.onclick = () => void signOutSync()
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
