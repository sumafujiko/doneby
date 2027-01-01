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
  e.waitUntil(
    caches
      .open(CACHE)
      .then(async c => {
        // Always fetch a fresh shell HTML so it matches this build's hashed assets.
        const html = await fetch(new Request('./', { cache: 'reload' }))
        if (html.ok) await c.put('./', html)
        const rest = SHELL.filter(u => u !== './')
        await Promise.allSettled(
          rest.map(async u => {
            const res = await fetch(u)
            if (res.ok) await c.put(u, res)
          }),
        )
      })
      .then(() => self.skipWaiting()),
  )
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
  // another page (privacy.html) is kept as itself: it must never stand in for the app
  const page = /\/[^/]+\.html$/.test(new URL(req.url).pathname) && !req.url.includes('index.html')
  try {
    const res = await fetch(req)
    if (res.ok) {
      await cache.put(page ? req : './', res.clone())
      return res
    }
    if (page) return res
    const cached = (await cache.match('./')) || (await caches.match('./'))
    return cached || res
  } catch {
    if (page) return (await cache.match(req)) || Response.error()
    return (await cache.match('./')) || (await caches.match('./')) || Response.error()
  }
}

async function cacheFirst(req) {
  const hit = await caches.match(req)
  if (hit) return hit
  try {
    const res = await fetch(req)
    if (res.ok || res.type === 'opaque') await (await caches.open(CACHE)).put(req, res.clone())
    return res
  } catch {
    return Response.error()
  }
}

async function staleWhileRevalidate(req, e) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(req)
  const fresh = fetch(req).then(async res => {
    if (res.ok || res.type === 'opaque') await cache.put(req, res.clone())
    return res
  })
  if (hit) {
    e.waitUntil(fresh.catch(() => {}))
    return hit
  }
  return fresh.catch(() => Response.error())
}

// ---- the one notification: done by, now, next ----
// doneby sends what it says; a tap is written down first (IndexedDB), then an open doneby is told. If none takes it
// within a moment, the notification is brought up to date here, and doneby applies the tap when it is next opened.
const NOTE = 'doneby-now'
// how many buttons this system shows; the choices come in the order of importance, and a tap on the text opens the rest
const MAX = (self.Notification && Notification.maxActions) || 2

self.addEventListener('message', e => {
  const d = e.data
  if (d && d.type === 'doneby-note') e.waitUntil(showNote(d.state, d.alert))
  // the Pomodoro timer's question, on a notification of its own
  if (d && d.type === 'doneby-pomo')
    e.waitUntil(
      self.registration.showNotification(d.title, {
        tag: 'doneby-pomo',
        body: d.body,
        icon: './icons/icon-192.png',
        renotify: true,
        requireInteraction: true,
        actions: d.acts.slice(0, MAX),
        data: { pomo: true },
      }),
    )
})

const clock = t => {
  const d = new Date(t)
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}

function showNote(state, alert) {
  const now = state && state.tasks[0],
    w = state && state.w,
    lines = []
  // a break that ended while doneby was closed
  if (state && state.m === 'rest' && state.rest <= Date.now()) state = { ...state, m: 'over' }
  if (now) {
    const resting = state.m === 'rest',
      ahead = resting || ((state.m === 'choose' || state.m === 'over') && !state.acts[state.m].includes('done'))
    if (resting) lines.push(w.rest.replace('{t}', clock(state.rest)))
    if (state.m !== 'run' && !resting && !alert) lines.push(w.what)
    lines.push((ahead ? w.next : w.now) + ': ' + now.t)
    const after = state.tasks[1]
    if (after && !ahead) lines.push(w.next + ': ' + after.t + (state.guess ? '' : ' ' + clock(after.at)))
  }
  const by = state && w.by.replace('{t}', (state.guess || state.soft ? '~' : '') + clock(state.fin))
  if (alert) lines.unshift(...[alert.body, by].filter(Boolean))
  const label = a =>
    a === 'done'
      ? now.dl
      : a === 'more'
        ? w.more.replace('{n}', state.m === 'rest' || state.m === 'over' ? 10 : now.n)
        : a === 'break'
          ? w.brk
          : w.go
  return self.registration.showNotification(alert ? alert.title : by, {
    tag: NOTE,
    body: lines.join('\n'),
    icon: './icons/icon-192.png',
    silent: !alert,
    renotify: !!alert,
    requireInteraction: !!state,
    actions: now ? state.acts[state.m].slice(0, MAX).map(a => ({ action: a, title: label(a) })) : [],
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
  if (state.pomo) {
    await onTaps('readwrite', s => s.add({ a: action, id: '', date: '', at: Date.now() }))
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of all) c.postMessage({ type: 'doneby-tap' })
    return
  }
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
  const next = { ...state, guess: true, w: { ...state.w }, tasks: state.tasks.map(t => ({ ...t })) },
    t = next.tasks[0],
    resting = state.m === 'rest' || state.m === 'over'
  if (action === 'more') {
    if (resting) next.rest = Math.max(state.rest, at) + 600000
    else next.fin += now.n * now.left * 60000
    next.m = resting ? 'rest' : 'run'
  }
  if (action === 'break') {
    next.rest = at + t.brk * 60000
    next.m = 'rest'
  }
  if (action === 'go') next.m = 'run'
  if (action === 'done') {
    // done is done; whether a break or the next one comes now is up to the person
    next.m = 'choose'
    next.acts = { ...state.acts, choose: ['go', 'break'], over: ['go', 'more'] }
    if (t.left > 1) {
      t.left--
      t.t = t.name + ' ' + (t.of - t.left + 1) + '/' + t.of
      t.brk = t.srest || t.brk
      next.w.go = next.w.goSet
    } else {
      next.tasks.shift()
      next.w.go = next.w.goNext
    }
  }
  if (next.m !== 'rest') next.rest = 0
  // one that only came to ask is gone once time runs again
  if (next.tasks.length && !(next.once && (next.m === 'run' || next.m === 'rest'))) return showNote(next)
  for (const n of await self.registration.getNotifications({ tag: NOTE })) n.close()
}

self.addEventListener('notificationclick', e => {
  const state = e.notification.data
  if (e.action && state && state.pomo) e.notification.close()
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
