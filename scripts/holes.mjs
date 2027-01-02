// npm run holes: opens every screen and sheet of the built app in Chrome, on phones and PCs (360 to 1920 wide), with few
// things and with many, and reports every row that leaves a hole (what counts as one: scripts/holes-page.js).
// Run `npm run build` first. It finds the sheets by itself: it taps everything that can be tapped, and what opens there,
// and opens each different sheet once. It fails when there is a hole, and also when it didn't get to see everything.
//   npm run holes -- phone | pc | few | many | new     only that part
//   npm run holes -- at=settings                       only what starts on that screen
//   npm run holes -- save=file.json                    the findings as a file
//   npm run holes -- limit=60                          stop each part after so many seconds (that fails too)
import { spawn } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { report } from './holes-report.ts'

const args = process.argv.slice(2),
  opt = k => args.find(a => a.startsWith(k + '='))?.slice(k.length + 1),
  pick = (...l) => l.filter(x => args.includes(x)),
  LOOK = readFileSync(new URL('./holes-page.js', import.meta.url), 'utf8')
/** Pages that work side by side in one Chrome. */
const PAGES = 2
const FORMS = { phone: [360, 390], pc: [768, 1280, 1440, 1920] }
// My day is what Play shows until today has begun
const SCREENS = ['play', 'myday', 'edit', 'inventory', 'stats', 'settings'].filter(
  s => !opt('at') || opt('at') === s,
)

const PART = opt('part')?.split('-')
// one Chrome draws everything of all its pages one after the other: so each form and amount has a Chrome of its own
if (PART) process.env.NO_VSYNC = '1'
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
  // the welcome covers everything: it is looked at on Play, and on the other screens somebody has just left it
  if (how === 'new') return screen === 'play' ? {} : { 'dp-settings': set }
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
      const s=${JSON.stringify(seed(how, screen))},snap=sessionStorage.getItem('__snap')
      localStorage.clear()
      if(snap){const o=JSON.parse(snap);for(const k in o)localStorage.setItem(k,o[k])}
      else for(const k in s)localStorage.setItem(k,JSON.stringify(s[k]))
      window.__ready=()=>document.readyState==='complete'&&!document.documentElement.classList.contains('boot')&&!!document.body.dataset.scr})();${LOOK}`,
  })
  const ev = async x => {
    const r = await c('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'page error')
    return r.result.value
  }
  const frame = () => ev('new Promise(r=>requestAnimationFrame(()=>setTimeout(r)))')
  /** The page with the days it starts with, or with what was saved at another moment. */
  const load = async (snap = '') => {
    await ev(
      snap
        ? `sessionStorage.setItem('__snap',${JSON.stringify(snap)})`
        : "sessionStorage.removeItem('__snap')",
    ).catch(() => {})
    await c('Page.navigate', { url: URL_ })
    for (let i = 0; i < 200; i++)
      if (await ev('window.__ready?.()').catch(() => 0)) break
      else await sleep(8)
    await frame()
  }
  /** What a tap does is over: the page is there (a tap may have loaded it again) and nothing on it changes any more. */
  const ready = async () => {
    for (let i = 0; i < 200; i++) {
      if (await ev('window.__ready?.()&&__calm()').catch(() => 0)) return
      await sleep(10)
    }
    throw new Error('the page did not come back')
  }
  return {
    ev,
    load,
    ready,
    frame,
    size,
    quit: () => send('Target.disposeBrowserContext', { browserContextId }),
  }
}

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
/** What was found but never looked at, with the reason. Anything in here makes the check fail. */
const unseen = []

/**
 * One form and one amount of things. Every kind of thing that can be tapped goes on one list, whatever screen or sheet it
 * was found on, and is tapped once: so each different sheet is opened once, not once for every way that leads to it. The
 * walk goes on from where it stands, as a person would, and the list is worked off to its end.
 */
async function walk(form, how) {
  const tag = form + '/' + how,
    known = new Set(),
    shown = new Set(),
    /** key → what is still to be tapped, and how to get there */
    todo = new Map(SCREENS.map(screen => ['screen ' + screen, { screen, path: [], did: [] }])),
    limit = Date.now() + 1000 * (+opt('limit') || 900)
  let busy = 0
  const name = j =>
    (j.from?.scr ?? j.screen) +
    [...(j.since ?? j.path), ...(j.t === undefined ? [] : [j])].map(s => ' › ' + s.t).join('')

  /**
   * One page. `path` leads to what is open; `last` is what was saved when no sheet was open, and `since.slice(low)` the taps
   * after that; `from` the same for when its days or its screen last changed, and `since`; `did` is everything that was done since it was loaded.
   */
  const pageFor = async screen => {
    const p = { ...(await open(form, how, screen)), screen }
    const see = () =>
      p.ev(
        `(()=>{const up=!!__up();return{sig:__sig(),up,days:__days(),scr:document.body.dataset.scr,store:up?'':JSON.stringify(localStorage)}})()`,
      )
    const mark = () => {
      if (p.now.up) return
      p.last = { store: p.now.store, scr: p.now.scr }
      if (p.from?.days === p.now.days && p.from.scr === p.now.scr) return
      p.from = { store: p.now.store, days: p.now.days, scr: p.now.scr }
      p.since = []
      p.low = 0
    }
    const start = async (to, snap) => {
      await p.load(snap)
      await p.ev(`document.querySelector('#scrTabs [data-s=${to === 'myday' ? 'play' : to}]')?.click()`)
      if (to === 'stats') await sleep(120)
      await p.ready()
      Object.assign(p, { screen: to, path: [], did: [], base: 0, now: await see() })
      const { store, days, scr } = p.now
      Object.assign(p, {
        at0: { to, snap },
        from: { store, days, scr },
        last: { store, scr },
        since: [],
        low: 0,
      })
    }
    /** Taps it, and keeps how one gets to what is there then. */
    p.tap = async s => {
      if (!(await p.ev(`__tap(${JSON.stringify(s.key)})`))) return false
      await p.ready()
      const was = p.now
      p.now = await see()
      p.did = [...p.did, s]
      // closed again: back where the sheet was opened
      if (was.up && !p.now.up) back()
      if (p.now.sig !== was.sig) {
        p.path = [...p.path, s]
        p.since = [...p.since, s]
      }
      mark()
      if (!p.now.up) {
        p.base = p.path.length
        p.low = p.since.length
      }
      return true
    }
    const back = () => {
      p.path = p.path.slice(0, p.base)
      p.since = p.since.slice(0, p.low)
    }
    p.close = async () => {
      await p.ev('__close()')
      await p.ready()
      p.did = [...p.did, null]
      p.now = await see()
      back()
      mark()
    }
    /** To where `j` is: from here if it can be tapped here, else from what was saved then, else by doing it all again. */
    p.go = async j => {
      p.lost = ''
      if (j.key && p.now && (await p.ev(`__can(${JSON.stringify(j.key)})`))) return true
      const ways = j.from
        ? [
            [j.last.scr, j.last.store, j.since.slice(j.low)],
            [j.from.scr, j.from.store, j.since],
            [j.load.to, j.load.snap, j.path],
            [j.load.to, j.load.snap, j.did],
          ]
        : [[j.screen, '', []]]
      for (const [to, snap, way] of ways) {
        await start(to, snap)
        let ok = true
        for (const s of way) {
          if (s) ok = await p.tap(s)
          else await p.close()
          if (!ok) {
            p.lost = s.t
            break
          }
        }
        if (ok && (!j.key || (await p.ev(`__wait(${JSON.stringify(j.key)}).then(Boolean)`)))) return true
      }
      return false
    }
    return p
  }
  /** Looks at what is there now if it wasn't seen yet, and puts what can be tapped there on the list. */
  const look = async p => {
    if (!shown.has(p.now.sig)) {
      shown.add(p.now.sig)
      states++
      for (const w of FORMS[form]) {
        await p.size(w)
        note(
          await p.ev('new Promise(r=>requestAnimationFrame(()=>setTimeout(()=>r(findHoles()))))'),
          name(p),
          w,
          tag,
        )
      }
      await p.size(FORMS[form][0])
    }
    const taps = await p.ev('__taps().map(({key,t})=>({key,t}))')
    for (const s of taps)
      if (!known.has(s.key)) {
        known.add(s.key)
        todo.set(s.key, {
          ...s,
          screen: p.screen,
          path: p.path,
          did: p.did,
          from: p.from,
          since: p.since,
          last: p.last,
          low: p.low,
          load: p.at0,
        })
      }
    return taps
  }
  const worker = async () => {
    const pages = new Map()
    while ((todo.size || busy) && Date.now() < limit) {
      const [key, j] = todo.entries().next().value ?? []
      // another page may still find something
      if (!j) {
        await sleep(20)
        continue
      }
      todo.delete(key)
      busy++
      // My day and the welcome have saved days of their own; all other screens start from the same ones
      const k = j.screen === 'myday' ? 'myday' : how === 'new' && j.screen === 'play' ? 'welcome' : ''
      let now = j
      try {
        if (!pages.has(k)) pages.set(k, await pageFor(j.screen))
        const p = pages.get(k)
        if (!(await p.go(j)) || (j.key && !(await p.tap(j))))
          throw new Error(
            'it was there once and not again' + (p.lost ? ', nor was “' + p.lost + '” on the way' : ''),
          )
        if (!j.key && p.now.scr !== (j.screen === 'myday' ? 'play' : j.screen))
          throw new Error('it did not open')
        // and on from here, as long as there is something new
        while (Date.now() < limit) {
          const taps = await look(p)
          const next = taps.find(s => todo.has(s.key))
          if (next) {
            now = todo.get(next.key)
            todo.delete(next.key)
            await p.tap(next)
          } else if (p.now.up) {
            const was = p.now.sig
            await p.close()
            // the welcome has its own way out, which is on the list like everything else
            if (p.now.sig === was) break
          } else break
        }
      } catch (e) {
        unseen.push({ place: name(now), in: tag, why: e.message.split('\n')[0] })
        await pages.get(k)?.quit()
        pages.delete(k)
      }
      busy--
    }
    for (const p of pages.values()) await p.quit()
  }
  await Promise.all(Array.from({ length: PAGES }, worker))
  for (const j of todo.values()) unseen.push({ place: name(j), in: tag, why: 'no time left' })
}
const t1 = Date.now()
if (PART) {
  await walk(...PART)
  await end()
  const list = [...found.values()].map(f => ({ ...f, w: [...f.w], in: [...f.in] }))
  writeFileSync(opt('to'), JSON.stringify({ list, states, unseen }))
  process.exit(0)
}
const or = (l, all) => (l.length ? l : all),
  parts = or(pick('phone', 'pc'), ['phone', 'pc']).flatMap(f =>
    or(pick('few', 'many', 'new'), ['many', 'few', 'new']).map(h => f + '-' + h),
  )
// every page draws on a core of its own; more of them at once only wait for each other
const todo = parts.slice()
const run = part =>
  new Promise((ok, no) => {
    const to = join(tmpdir(), 'doneby-holes-' + process.pid + '-' + part + '.json')
    spawn(process.execPath, [fileURLToPath(import.meta.url), ...args, 'part=' + part, 'to=' + to], {
      stdio: 'inherit',
    }).on('exit', code => {
      if (code) return no(new Error(part + ' ended with ' + code))
      const r = JSON.parse(readFileSync(to, 'utf8'))
      rmSync(to)
      states += r.states
      unseen.push(...r.unseen)
      for (const f of r.list) for (const w of f.w) note([f], f.place, w, f.in[0])
      ok()
    })
  })
await Promise.all(
  Array.from({ length: Math.max(1, Math.floor(availableParallelism() / PAGES)) }, async () => {
    for (let p; (p = todo.shift());) await run(p)
  }),
)

const list = [...found.values()].sort((a, b) => a.place.localeCompare(b.place)),
  { text, code } = report(list, unseen, states)
console.log(text)
console.log(
  `Each at ${FORMS.phone.length} or ${FORMS.pc.length} widths, in ${Math.round((Date.now() - t1) / 1000)} s`,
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
process.exit(code)
