// What the checks in Chrome share (perf.mjs, holes.mjs): dist/ served the way GitHub Pages does it, a headless Chrome
// with one connection to it, and invented days. Another Chrome can be given in CHROME_PATH.
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { gzipSync } from 'node:zlib'

export const sleep = ms => new Promise(r => setTimeout(r, ms))

// ---- the site, packed the way GitHub Pages sends it ----
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}
// each file is read and packed once: the checks load the page hundreds of times
const files = new Map()
const site = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname),
    file = join(process.env.DIST || 'dist', path === '/' ? 'index.html' : path)
  if (!files.has(file)) {
    if (!existsSync(file)) return res.writeHead(404).end()
    const type = TYPES[extname(file)] || 'application/octet-stream',
      pack = /text|json|svg/.test(type),
      body = readFileSync(file)
    files.set(file, [
      { 'content-type': type, ...(pack ? { 'content-encoding': 'gzip' } : {}) },
      pack ? gzipSync(body) : body,
    ])
  }
  const [head, body] = files.get(file)
  res.writeHead(200, head)
  res.end(body)
})
await new Promise(r => site.listen(0, r))
export const URL_ = 'http://localhost:' + site.address().port + '/'

// ---- Chrome ----
const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/opt/pw-browsers/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(p => p && existsSync(p))
if (!CHROME) throw new Error('No Chrome found. Set CHROME_PATH.')
// in a container everything runs as root, where Chrome refuses its sandbox
const ROOT = process.getuid?.() === 0 ? ['--no-sandbox'] : []
const dir = mkdtempSync(join(tmpdir(), 'doneby-chrome-'))
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--remote-debugging-port=0',
    '--user-data-dir=' + dir,
    '--no-first-run',
    // pages that run side by side are all awake
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    ...ROOT,
    // only to look at pages, not to time them: no waiting for the next frame of a screen
    ...(process.env.NO_VSYNC ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
)
const ws = await new Promise((ok, no) => {
  let s = ''
  chrome.stderr.on('data', d => {
    s += d
    const m = s.match(/ws:\/\/\S+/)
    if (m) ok(m[0])
  })
  setTimeout(() => no(new Error('Chrome did not start')), 15000)
})
const sock = new WebSocket(ws)
await new Promise(r => (sock.onopen = r))
let id = 0
const waiting = new Map()
sock.onmessage = e => {
  const m = JSON.parse(e.data)
  if (!m.id) return
  const w = waiting.get(m.id)
  waiting.delete(m.id)
  if (m.error) w.no(new Error(m.error.message))
  else w.ok(m.result)
}
export const send = (method, params = {}, sessionId) =>
  new Promise((ok, no) => {
    waiting.set(++id, { ok, no })
    sock.send(JSON.stringify({ id, method, params, sessionId }))
  })

// ---- invented days: 28 past ones and today at 14:32 ----
export function days() {
  const out = {},
    iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const day = (back, now) => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() - back)
    const at = (h, m = 0) => d.getTime() + (h * 60 + m) * 60000
    let n = 0
    const item = (t, h, m, o = {}) => {
      const done = h !== null && (!now || h < 13)
      const time = h === null ? {} : { startAt: at(h), doneAt: at(h, m) }
      return {
        id: 'i' + back + '-' + n++,
        k: 'c',
        t,
        m,
        w: 'mid',
        ic: '✦',
        prio: 'steady',
        status: done ? 'done' : 'todo',
        ...(done ? time : {}),
        ...o,
      }
    }
    out['dp-' + iso(d)] = {
      date: iso(d),
      coffee: [],
      v3: 1,
      v4: 1,
      wokeAt: at(7, 30),
      startedAt: at(7, 45),
      mode: 'play',
      items: [
        item('Shower', 8, 10, { k: 'shower', ic: '🚿' }),
        item('Breakfast', 9, 20),
        item('Project work', 10, 90, { prio: 'anchor' }),
        item('Lunch', 12, 30),
        item('Reading', back % 3 ? 14 : null, 25, { k: 'read', ic: '📖' }),
        item('Clean the kitchen', back % 2 ? 15 : null, 30),
        item('Call the bank', null, 10),
        item('Walk', back % 4 ? 17 : null, 30, { k: 'walk', ic: '🚶' }),
        item('Dinner', null, 45, { at: at(19) }),
        item('Gaming', null, 60, { prio: 'routine' }),
      ],
    }
  }
  for (let i = 28; i >= 0; i--) day(i, i === 0)
  return out
}
/** Chrome and the site go away again. */
export async function end() {
  await send('Browser.close').catch(() => {})
  site.close()
  await sleep(500)
  // Chrome may still hold its folder for a moment: the numbers count, the folder is only a leftover in the temp folder
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
  } catch {}
}
