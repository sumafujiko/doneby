// npm run perf: how fast the built app is, measured in a headless Chrome at 390x780 with the processor slowed 4x.
// Run `npm run build` first. It serves dist/ itself, fills in invented days and prints one table.
//   npm run perf -- quick       one round instead of three
//   npm run perf -- tabs        only how fast the tabs open, one round: about 20 seconds
//   npm run perf -- save=name   also writes reports/perf-name.json
// Needs Chrome; another path can be given in CHROME_PATH.
import { writeFileSync } from 'node:fs'
import { URL_, days, end, send, sleep } from './chrome.mjs'

const args = process.argv.slice(2),
  onlyTabs = args.includes('tabs'),
  rounds = onlyTabs || args.includes('quick') ? 1 : 3,
  name = args.find(a => a.startsWith('save='))?.slice(5),
  SLOW = 4
const middle = l => l.slice().sort((a, b) => a - b)[Math.floor(l.length / 2)]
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
    __mo.observe(document.body,{childList:true,subtree:true})
    // Edit shows its frame first and hides its rows until they are right (body.coming): that is the last piece too
    window.__mc?.disconnect();let hid=false;window.__mc=new MutationObserver(()=>{const c=document.body.classList.contains('coming');if(hid&&!c)requestAnimationFrame(()=>setTimeout(()=>{__t.last=performance.now()-__t.t0}));hid=c})
    __mc.observe(document.body,{attributes:true,attributeFilter:['class']});return [r.x+r.width/2,r.y+r.height/2]})()`)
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
await end()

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
