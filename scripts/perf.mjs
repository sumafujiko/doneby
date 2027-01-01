// npm run perf: how fast the built app is, measured in a headless Chrome at 390x780 with the processor slowed 4x.
// Run `npm run build` first. It serves dist/ itself, fills in invented days and prints one table.
//   npm run perf -- quick       one round instead of three
//   npm run perf -- tabs        only how fast the tabs open, one round: about 20 seconds
//   npm run perf -- save=name   also writes reports/perf-name.json
// Needs Chrome; another path can be given in CHROME_PATH.
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { gzipSync } from 'node:zlib'

const args = process.argv.slice(2),
  onlyTabs = args.includes('tabs'),
  rounds = onlyTabs || args.includes('quick') ? 1 : 3,
  name = args.find(a => a.startsWith('save='))?.slice(5),
  SLOW = 4
const sleep = ms => new Promise(r => setTimeout(r, ms))
const middle = l => l.slice().sort((a, b) => a - b)[Math.floor(l.length / 2)]

// ---- the site, packed the way GitHub Pages sends it ----
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}
const site = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname),
    file = join('dist', path === '/' ? 'index.html' : path)
  if (!existsSync(file)) return res.writeHead(404).end()
  const type = TYPES[extname(file)] || 'application/octet-stream',
    pack = /text|json|svg/.test(type),
    body = readFileSync(file)
  res.writeHead(200, { 'content-type': type, ...(pack ? { 'content-encoding': 'gzip' } : {}) })
  res.end(pack ? gzipSync(body) : body)
})
await new Promise(r => site.listen(0, r))
const URL_ = 'http://localhost:' + site.address().port + '/'

// ---- Chrome ----
const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(p => p && existsSync(p))
if (!CHROME) throw new Error('No Chrome found. Set CHROME_PATH.')
// in a container everything runs as root, where Chrome refuses its sandbox
const ROOT = process.getuid?.() === 0 ? ['--no-sandbox'] : []
const dir = mkdtempSync(join(tmpdir(), 'doneby-perf-'))
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--remote-debugging-port=0',
    '--user-data-dir=' + dir,
    '--no-first-run',
    ...ROOT,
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
const send = (method, params = {}, sessionId) =>
  new Promise((ok, no) => {
    waiting.set(++id, { ok, no })
    sock.send(JSON.stringify({ id, method, params, sessionId }))
  })

// ---- invented days: 28 past ones and today at 14:32 ----
function days() {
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
const now = new Date()
now.setHours(14, 32, 0, 0)
const FLAGS = {
  onboarded: true,
  scheme: 'dark',
  motion: 'smooth',
  lang: 'en',
  theme: 'Red',
  lib: [],
  libV: 1,
  widgets: {},
}

async function open(timer, empty = false) {
  const { browserContextId } = await send('Target.createBrowserContext')
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId })
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  const c = (m, p) => send(m, p, sessionId)
  await Promise.all([c('Page.enable'), c('Runtime.enable'), c('Performance.enable')])
  await c('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 780,
    deviceScaleFactor: 2,
    mobile: true,
  })
  await c('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  const store = empty ? {} : { ...days(), 'dp-settings': FLAGS }
  if (timer) {
    const day = Object.keys(store)
      .filter(k => /^dp-\d/.test(k))
      .sort()
      .at(-1)
    const it = store[day].items[4]
    it.startAt = now.getTime()
    store['dp-timer'] = { date: store[day].date, id: it.id + '#0', acc: 0, run: now.getTime(), rang: false }
  }
  await c('Page.addScriptToEvaluateOnNewDocument', {
    source: `(()=>{const R=Date,off=sessionStorage.off?+sessionStorage.off:${now.getTime()}-R.now();sessionStorage.off=off
      window.Date=class extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}}
      if(!sessionStorage.seed){sessionStorage.seed=1;const s=${JSON.stringify(store)};for(const k in s)localStorage.setItem(k,JSON.stringify(s[k]))}
      window.__seen=0;addEventListener('DOMContentLoaded',()=>{const look=()=>{const e=document.querySelector('#now h2, #now .mt');
        if(e&&e.textContent&&!document.documentElement.classList.contains('boot'))return requestAnimationFrame(()=>setTimeout(()=>{__seen=performance.now()}));requestAnimationFrame(look)};look()})})()`,
  })
  const ev = async x => {
    const r = await c('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description)
    return r.result.value
  }
  await c('Emulation.setCPUThrottlingRate', { rate: SLOW })
  await c('Page.navigate', { url: URL_ })
  let first = 0
  for (let i = 0; i < 100 && !(first = await ev('window.__seen||0').catch(() => 0)); i++) await sleep(60)
  await sleep(2500)
  return { c, ev, first, close: () => send('Target.disposeBrowserContext', { browserContextId }) }
}

/** Tap a tab: when its frame is on the screen, and when the last piece of it is there. */
async function tap(p, sel) {
  const at = await p.ev(`(()=>{const e=document.querySelector('${sel}'),r=e.getBoundingClientRect()
    const was=document.body.dataset.scr;window.__t={t0:0,frame:0,last:0}
    addEventListener('touchend',e=>{__t.t0=e.timeStamp;const see=()=>{if(document.body.dataset.scr!==was)return setTimeout(()=>{__t.frame=performance.now()-__t.t0});requestAnimationFrame(see)};requestAnimationFrame(see)},{once:true,capture:true})
    window.__mo?.disconnect();window.__mo=new MutationObserver(l=>{if(l.some(m=>[...m.addedNodes].some(n=>n.nodeType===1)&&!m.target.closest?.('.top,#snipToast')&&!m.target.closest?.('button')))requestAnimationFrame(()=>setTimeout(()=>{__t.last=performance.now()-__t.t0}))})
    __mo.observe(document.body,{childList:true,subtree:true});return [r.x+r.width/2,r.y+r.height/2]})()`)
  await p.c('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at[0], y: at[1] }] })
  await sleep(30)
  await p.c('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  // less than a second: the clock's own redraw doesn't count
  await sleep(900)
  const t = await p.ev('({...__t})')
  return { frame: Math.round(t.frame), full: Math.round(Math.max(t.frame, t.last)) }
}
/** How busy the page is when nobody touches it. */
async function rest(p, ms = 3000) {
  const read = async () =>
    Object.fromEntries((await p.c('Performance.getMetrics')).metrics.map(m => [m.name, m.value]))
  await sleep(900)
  const a = await read()
  await sleep(ms)
  const b = await read(),
    s = b.Timestamp - a.Timestamp
  return {
    busy: Math.round(((b.TaskDuration - a.TaskDuration) / s) * 1000) / 10,
    styles: Math.round((b.RecalcStyleCount - a.RecalcStyleCount) / s),
  }
}

const TABS = { Edit: 'edit', Play: 'play', History: 'inventory', Stats: 'stats', Settings: 'settings' }
const tab = s => `#scrTabs [data-s=${s}]`
const out = { first: [], tabs: {}, rest: {} }
for (let r = 0; r < rounds; r++) {
  const p = await open(false)
  out.first.push(Math.round(p.first))
  for (const [n, s] of Object.entries(TABS)) {
    if (s === 'play') continue
    const one = await tap(p, tab(s)),
      back = await tap(p, tab('play')),
      two = await tap(p, tab(s))
    await tap(p, tab('play'))
    const t = (out.tabs[n] ||= { first: [], firstFull: [], again: [], againFull: [] })
    t.first.push(one.frame)
    t.firstFull.push(one.full)
    t.again.push(two.frame)
    t.againFull.push(two.full)
    const b = (out.tabs.Play ||= { first: [], firstFull: [], again: [], againFull: [] })
    b.again.push(back.frame)
    b.againFull.push(back.full)
  }
  await p.close()
}
// at rest: one page after the other, so they don't take time from each other
for (const timer of onlyTabs ? [] : [false, true]) {
  const p = await open(timer)
  for (const [n, s] of Object.entries(TABS)) {
    await p.ev(`document.querySelector('${tab(s)}').click()`)
    const r = await rest(p)
    const o = (out.rest[n] ||= {})
    o[timer ? 'timer' : 'still'] = r
  }
  await p.close()
}
if (!onlyTabs) {
  const p = await open(false, true)
  out.visit = await rest(p)
  await p.close()
}
await send('Browser.close').catch(() => {})
site.close()
await sleep(500)
// Chrome may still hold its folder for a moment: the numbers count, the folder is only a leftover in the temp folder
try {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
} catch {}

out.first = middle(out.first)
for (const t of Object.values(out.tabs)) for (const k in t) t[k] = t[k].length ? middle(t[k]) : null
const ms = v => (v === null ? '' : v + ' ms').padStart(9)
console.log(`\nFirst view: ${out.first} ms   (390x780, processor ${SLOW}x slower, middle of ${rounds})\n`)
console.log(
  '| Tab      | First time |  Complete | Next time |  Complete | At rest | With a timer | Styles/s |',
)
console.log(
  '| -------- | ---------- | --------- | --------- | --------- | ------- | ------------ | -------- |',
)
for (const n in TABS) {
  const t = out.tabs[n],
    r = out.rest[n] || { still: { busy: 0, styles: 0 }, timer: { busy: 0 } }
  console.log(
    `| ${n.padEnd(8)} |  ${ms(t.first)} | ${ms(t.firstFull)} | ${ms(t.again)} | ${ms(t.againFull)} | ${(r.still.busy + '%').padStart(7)} | ${(r.timer.busy + '%').padStart(12)} | ${String(r.still.styles).padStart(8)} |`,
  )
}
if (!onlyTabs)
  console.log(`\nFirst visit ever, nobody touches it: ${out.visit.busy}%, ${out.visit.styles} styles/s`)
if (name) writeFileSync(`reports/perf-${name}.json`, JSON.stringify(out, null, 2) + '\n')
process.exit(0)
