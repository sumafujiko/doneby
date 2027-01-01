// npm run holes: opens every screen and sheet of the built app in Chrome, on phones and PCs (360 to 1920 wide), with few
// things and with many, and reports every row that leaves a hole (what counts as one: scripts/holes-page.js).
// Run `npm run build` first. It finds the sheets by itself: it taps everything that can be tapped, and what opens there.
//   npm run holes -- phone | pc | few | many | new     only that part
//   npm run holes -- at=settings                       only what starts on that screen
//   npm run holes -- save=file.json                    the findings as a file
import { spawn } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2),
  opt = k => args.find(a => a.startsWith(k + '='))?.slice(k.length + 1),
  pick = (...l) => l.filter(x => args.includes(x)),
  LOOK = readFileSync(new URL('./holes-page.js', import.meta.url), 'utf8')
const FORMS = { phone: [360, 390], pc: [768, 1280, 1440, 1920] }
// My day is what Play shows until today has begun
const SCREENS = ['play', 'myday', 'edit', 'inventory', 'stats', 'settings'].filter(
  s => !opt('at') || opt('at') === s,
)

const PART = opt('part')?.split('-')
// one Chrome draws everything of all its pages one after the other: so each form and amount has a Chrome of its own
const { URL_, days, end, send, sleep } = PART ? await import('./chrome.mjs') : {}

// ---- few things and many, all invented ----
const now = new Date()
now.setHours(14, 32, 0, 0)
const set = {
  cafesV: 1,
  onboarded: true,
  scheme: 'dark',
  motion: 'reduced',
  lang: 'en',
  theme: 'Red',
  lib: [],
  libV: 1,
  widgets: {},
}
const LONG = [
  '読書と感想ノートのまとめ',
  '部屋の片付けと洗濯物たたみ',
  '長い散歩と写真の整理',
  '日本語の音読と単語カード',
]
function seed(how, screen) {
  if (how === 'new') return {}
  if (screen === 'myday') {
    const all = seed(how)
    delete all[
      Object.keys(all)
        .filter(k => /^dp-\d/.test(k))
        .sort()
        .at(-1)
    ]
    return all
  }
  const all = days(),
    keys = Object.keys(all).sort()
  if (how === 'few') {
    const out = {}
    for (const k of keys.slice(-3)) out[k] = { ...all[k], items: all[k].items.slice(1, 4) }
    return {
      ...out,
      'dp-settings': {
        ...set,
        trackers: [{ id: 'weight', name: 'Weight', type: 'number', per: 'day', on: true }],
      },
    }
  }
  const last = all[keys.at(-1)]
  last.items.push(...LONG.map((t, i) => ({ ...last.items[6], id: 'l' + i, t, status: 'todo' })))
  return {
    ...all,
    'dp-settings': {
      ...set,
      lang: 'ja',
      lib: LONG.map((t, i) => ({ id: 'my' + i, k: 'c', t, m: 20 + i * 10, w: 'mid', ic: '✦' })),
      trackers: [
        { id: 'weight', name: 'Weight', type: 'number', per: 'day', on: true },
        { id: 'coffee', name: 'Coffee', type: 'count', per: 'many', on: true },
        ...['水分補給と休憩の記録', 'Sleep', 'ストレッチをしたかどうか', 'Mood', 'Steps'].map((name, i) => ({
          id: 't' + i,
          name,
          type: ['count', 'number', 'yes'][i % 3],
          per: 'day',
          on: true,
        })),
      ],
    },
  }
}

async function open(form, how, screen) {
  const { browserContextId } = await send('Target.createBrowserContext'),
    { targetId } = await send('Target.createTarget', {
      url: 'about:blank',
      browserContextId,
      newWindow: true,
    }),
    { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }),
    c = (m, p) => send(m, p, sessionId),
    size = width =>
      c('Emulation.setDeviceMetricsOverride', {
        width,
        height: form === 'phone' ? 780 : 900,
        deviceScaleFactor: 1,
        mobile: form === 'phone',
      })
  await Promise.all([c('Page.enable'), c('Runtime.enable')])
  await c('Emulation.setFocusEmulationEnabled', { enabled: true })
  await size(FORMS[form][0])
  await c('Emulation.setTouchEmulationEnabled', { enabled: form === 'phone', maxTouchPoints: 5 })
  await c('Page.addScriptToEvaluateOnNewDocument', {
    source: `(()=>{const R=Date,off=${now.getTime()}-R.now()
      window.Date=class extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}}
      window.open=()=>null;window.print=()=>{};HTMLAnchorElement.prototype.click=()=>{};HTMLInputElement.prototype.showPicker=()=>{}
      const s=${JSON.stringify(seed(how, screen))};window.__seed=()=>{localStorage.clear();for(const k in s)localStorage.setItem(k,JSON.stringify(s[k]))}
      __seed()
      window.__up=()=>[...document.querySelectorAll('#landing,#guide,.tpop,#sheet:not([hidden]) .box')].pop()
      window.__ready=()=>document.readyState==='complete'&&!document.documentElement.classList.contains('boot')&&!!document.body.dataset.scr})();${LOOK}`,
  })
  const ev = async x => {
    const r = await c('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'page error')
    return r.result.value
  }
  const frame = () => ev('new Promise(r=>requestAnimationFrame(()=>setTimeout(r)))')
  const load = async () => {
    await c('Page.navigate', { url: URL_ })
    for (let i = 0; i < 200; i++)
      if (await ev('window.__ready?.()').catch(() => 0)) break
      else await sleep(8)
    await frame()
  }
  return { ev, load, frame, size, close: () => send('Target.disposeBrowserContext', { browserContextId }) }
}

/** What can be tapped here: of things that are many of a kind only the first ones. In the page. */
const TAPS = `(()=>{const root=__up()||document.body,n={},out=[]
  for(const e of root.querySelectorAll('button,summary,[role=button],[role=tab],li[data-id],.it')){
    if(!e.checkVisibility({checkVisibilityCSS:true})||e.disabled||e.closest('.top,[aria-disabled=true],#landing~*'))continue
    if(e.closest('#backdrop,.rstBtn')||/^(mark|cx)$/.test(e.id)||/shX|tpop-x/.test(e.className))continue
    const data=Object.keys(e.dataset).sort().join(),kind=e.id||e.tagName+'.'+[...e.classList].filter(c=>!/^(on|p|locked)$/.test(c)).join('.')+'['+data+']'+(e.closest('[id]')?.id||'')
    n[kind]=(n[kind]||0)+1
    const max=e.id?1:e.getAttribute('role')==='tab'||/^(tab|sec|view|cat|mode)$/.test(data)?9:/li|DIV/i.test(e.tagName)?1:2
    if(n[kind]>max)continue
    const all=[...document.querySelectorAll(e.id?'#'+CSS.escape(e.id):e.tagName)]
    out.push({key:kind+'#'+n[kind],sel:e.id?'#'+CSS.escape(e.id):e.tagName,i:all.indexOf(e),t:(e.textContent||e.getAttribute('aria-label')||'').trim().slice(0,24)})}
  return out})()`
const found = new Map(),
  note = (l, place, w, tag) => {
    for (const f of l) {
      const k = f.kind + ' | ' + f.at,
        had = found.get(k)
      if (!had) found.set(k, { ...f, place, w: new Set([w]), in: new Set([tag]) })
      else {
        had.w.add(w)
        had.in.add(tag)
        if (f.px > had.px) Object.assign(had, { px: f.px, what: f.what, place })
      }
    }
  }
let states = 0
/** One form and one amount of things: from each screen, everything that opens, two taps deep. */
async function walk(form, how, screen) {
  const p = await open(form, how, screen),
    tag = form + '/' + how,
    done = new Set()
  const SIG = `(()=>{const u=__up();return (u?'up ':'')+document.body.dataset.scr+' '+[...(u||document.body).querySelectorAll('*')].filter(e=>e.checkVisibility()).map(e=>e.className&&e.className.baseVal===undefined?e.className:'').filter((c,i,l)=>c&&l.indexOf(c)===i).sort().join()})()`
  /** What is saved and what is on the screen: the same as at the start means that nothing has to be loaded again. */
  const START = `(()=>{for(let i=0;i<3&&__up();i++)document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return __up()?'':JSON.stringify(localStorage)+${SIG}})()`
  const was = new Map(),
    id = path => path.map(s => s.key + s.i).join('>')
  const go = async path => {
    const now = await p.ev(START).catch(() => ''),
      from = now && path.length && was.get(id(path.slice(0, -1))) === now ? path.length - 1 : 0
    if (!now || (!from && was.get('') !== now)) {
      await p.load()
      await p.ev(
        `document.querySelector('#scrTabs [data-s=${screen === 'myday' ? 'play' : screen}]')?.click()`,
      )
      if (screen === 'stats') await sleep(120)
      else await p.frame()
      if (!was.has('')) was.set('', await p.ev(START))
    }
    for (const s of path.slice(from)) {
      if (
        !(await p.ev(
          `(()=>{const e=document.querySelectorAll('${s.sel}')[${s.i}];if(!e)return 0;e.click();return 1})()`,
        ))
      )
        return false
      await p.frame()
      await sleep(20)
    }
    return true
  }
  const look = async place => {
    states++
    for (const w of FORMS[form]) {
      await p.size(w)
      note(
        await p.ev('new Promise(r=>requestAnimationFrame(()=>setTimeout(()=>r(findHoles()))))'),
        place,
        w,
        tag,
      )
    }
    await p.size(FORMS[form][0])
  }
  const queue = [[]]
  const limit = Date.now() + 1000 * (+opt('limit') || 75)
  while (queue.length && Date.now() < limit) {
    const path = queue.shift()
    try {
      if (!(await go(path))) continue
      const sig = await p.ev(SIG)
      if (!sig.startsWith('up ') && path.length) was.set(id(path), await p.ev(START))
      if (done.has(sig)) continue
      done.add(sig)
      await look(screen + path.map(s => ' › ' + s.t).join(''))
      if (path.length < 2 || (sig.startsWith('up ') && path.length < 3))
        for (const s of await p.ev(TAPS)) {
          if (done.has('tap ' + s.key)) continue
          done.add('tap ' + s.key)
          queue.push([...path, s])
        }
    } catch (e) {
      if (!/Inspected target|navigat|context/i.test(e.message))
        console.log('  ' + screen + path.map(s => ' › ' + s.t).join('') + ': ' + e.message.split('\n')[0])
    }
  }
  if (queue.length) console.log('  ' + tag + ' ' + screen + ': stopped with ' + queue.length + ' left')
  await p.close()
}
const t1 = Date.now()
if (PART) {
  const jobs = SCREENS.slice()
  await Promise.all(
    Array.from({ length: 2 }, async () => {
      for (let j; (j = jobs.shift());) await walk(...PART, j)
    }),
  )
  await end()
  const list = [...found.values()].map(f => ({ ...f, w: [...f.w], in: [...f.in] }))
  writeFileSync(opt('to'), JSON.stringify({ list, states }))
  process.exit(0)
}
const or = (l, all) => (l.length ? l : all),
  parts = or(pick('phone', 'pc'), ['phone', 'pc']).flatMap(f =>
    or(pick('few', 'many', 'new'), ['many', 'few', 'new']).map(h => f + '-' + h),
  )
await Promise.all(
  parts.map(
    part =>
      new Promise((ok, no) => {
        const to = join(tmpdir(), 'doneby-holes-' + process.pid + '-' + part + '.json')
        spawn(process.execPath, [fileURLToPath(import.meta.url), ...args, 'part=' + part, 'to=' + to], {
          stdio: 'inherit',
        }).on('exit', code => {
          if (code) return no(new Error(part + ' ended with ' + code))
          const r = JSON.parse(readFileSync(to, 'utf8'))
          rmSync(to)
          states += r.states
          for (const f of r.list) for (const w of f.w) note([f], f.place, w, f.in[0])
          ok()
        })
      }),
  ),
)

const list = [...found.values()].sort((a, b) => a.place.localeCompare(b.place))
for (const f of list)
  console.log(
    `${f.kind.padEnd(18)} ${String(f.px).padStart(4)}px  ${[...f.w]
      .sort((a, b) => a - b)
      .join(',')
      .padEnd(24)} ${f.place}\n${' '.repeat(26)}${f.at}  "${f.what}"  (${[...f.in].join(' ')})`,
  )
console.log(
  `\n${list.length ? list.length + ' holes' : 'No holes'}: ${states} screens and sheets, each at ${FORMS.phone.length} or ${FORMS.pc.length} widths, in ${Math.round((Date.now() - t1) / 1000)} s`,
)
if (opt('save'))
  writeFileSync(
    opt('save'),
    JSON.stringify(
      list.map(f => ({ ...f, w: [...f.w], in: [...f.in] })),
      null,
      1,
    ),
  )
process.exit(list.length ? 1 : 0)
