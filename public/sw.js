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

// a tapped notification brings doneby to the front
self.addEventListener('notificationclick', e => {
  e.notification.close()
  e.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(cs => (cs.length ? cs[0].focus() : self.clients.openWindow('./'))),
  )
})
