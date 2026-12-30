// doneby service worker: keeps the app working offline.
// The build (scripts/sw-version.mjs) fills in VERSION and SHELL;
// in this source file they are placeholders.
// - index.html: network first, so a new deploy shows up on the next open.
// - hashed files in assets/: cache first (their names change when they change).
// - everything else on this site, and Google Fonts: served from cache, refreshed in the background.
const VERSION = 'dev'
const SHELL = ['./', './manifest.webmanifest']
const CACHE = 'doneby-' + VERSION

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('doneby-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'
  if (url.origin !== location.origin && !fonts) return

  if (req.mode === 'navigate') e.respondWith(networkFirst(req))
  else if (url.pathname.includes('/assets/') || url.hostname === 'fonts.gstatic.com') e.respondWith(cacheFirst(req))
  else e.respondWith(staleWhileRevalidate(req, e))
})

async function networkFirst(req) {
  const cache = await caches.open(CACHE)
  try {
    const res = await fetch(req)
    if (res.ok) cache.put('./', res.clone())
    return res
  } catch {
    return (await cache.match('./')) || Response.error()
  }
}

async function cacheFirst(req) {
  const hit = await caches.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok || res.type === 'opaque') (await caches.open(CACHE)).put(req, res.clone())
  return res
}

async function staleWhileRevalidate(req, e) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(req)
  const fresh = fetch(req).then(res => {
    if (res.ok || res.type === 'opaque') cache.put(req, res.clone())
    return res
  })
  if (hit) {
    e.waitUntil(fresh.catch(() => {}))
    return hit
  }
  return fresh
}

// ---- the one notification: done by, now, next ----
// doneby sends what it says; a tap is written down first (IndexedDB), then an open doneby is told. If none takes it
// within a moment, the notification is brought up to date here, and doneby applies the tap when it is next opened.
const NOTE = 'doneby-now'

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'doneby-note') e.waitUntil(showNote(e.data.state, e.data.alert))
})

const clock = t => {
  const d = new Date(t)
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}

function showNote(state, alert) {
  const now = state && state.tasks[0],
    w = state && state.w,
    lines = []
  if (now) {
    const resting = state.rest > Date.now()
    if (resting) lines.push(w.rest.replace('{t}', clock(state.rest)))
    lines.push((resting ? w.next : w.now) + ': ' + now.t)
    const after = state.tasks[1]
    if (after && !resting) lines.push(w.next + ': ' + after.t + (state.guess ? '' : ' ' + clock(after.at)))
  }
  const by = state && w.by.replace('{t}', (state.guess ? '~' : '') + clock(state.fin))
  if (alert) lines.unshift(...[alert.body, by].filter(Boolean))
  const done = now && { action: 'done', title: w.done },
    more = now && { action: 'more', title: w.more.replace('{n}', now.n) }
  return self.registration.showNotification(alert ? alert.title : by, {
    tag: NOTE,
    body: lines.join('\n'),
    icon: './icons/icon-192.png',
    silent: !alert,
    renotify: !!alert,
    requireInteraction: !!state,
    actions: now ? (state.rest > Date.now() ? [{ action: 'go', title: w.go }, more] : [done, more]) : [],
    data: state,
  })
}

const taps = () =>
  new Promise((ok, no) => {
    const r = indexedDB.open('doneby-taps', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('taps', { autoIncrement: true })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
/** Runs one request on the written-down taps. */
async function onTaps(mode, run) {
  const db = await taps()
  try {
    return await new Promise((ok, no) => {
      const r = run(db.transaction('taps', mode).objectStore('taps'))
      r.onsuccess = () => ok(r.result)
      r.onerror = () => no(r.error)
    })
  } finally {
    db.close()
  }
}

async function tapped(state, action) {
  const now = state.tasks[0],
    at = Date.now()
  const key = await onTaps('readwrite', s => s.add({ a: action, id: now.id, date: state.date, at }))
  const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  for (const c of open) c.postMessage({ type: 'doneby-tap' })
  if (open.length) {
    await new Promise(ok => setTimeout(ok, 1500))
    // taken: the open doneby has already updated the notification
    if (!(await onTaps('readonly', s => s.count(key)))) return
  }
  const next = { ...state, guess: true, rest: 0, tasks: state.tasks.map(t => ({ ...t })) }
  if (action === 'more') next.fin += now.n * now.left * 60000
  if (action === 'done') {
    const t = next.tasks[0]
    if (t.left > 1) {
      t.left--
      t.t = t.name + ' ' + (t.of - t.left + 1) + '/' + t.of
    } else next.tasks.shift()
  }
  if (next.tasks.length) return showNote(next)
  for (const n of await self.registration.getNotifications({ tag: NOTE })) n.close()
}

self.addEventListener('notificationclick', e => {
  const state = e.notification.data
  if (e.action && state) return e.waitUntil(tapped(state, e.action))
  // a tap on the text opens doneby; the quiet one stays
  if (e.notification.tag !== NOTE || !state) e.notification.close()
  e.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(cs => (cs.length ? cs[0].focus() : self.clients.openWindow('./'))),
  )
})
// swiped away: it stays away until the next task
self.addEventListener('notificationclose', e => {
  if (e.notification.tag !== NOTE) return
  e.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(cs => cs.forEach(c => c.postMessage({ type: 'doneby-hush' }))),
  )
})
