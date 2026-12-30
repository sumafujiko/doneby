// doneby start-up: load saved data, wire up buttons and timers, first render.
// The code itself lives in src/core (no DOM), src/ui and src/fx.
import type { Day } from './core/types'
import {
  D,
  LIVE_DATE,
  cur,
  elapsed,
  isPlay,
  isViewingToday,
  liveDay,
  openingDate,
  shownMs,
  tid,
} from './core/plan'
import { countsUp } from './core/kind'
import { spontaneousAfterId } from './core/play'
import { S } from './core/state'
import {
  lastSaved,
  loadAll,
  loadDay,
  mergeRemoteSettings,
  onSaveStatus,
  save,
  saveSet,
  writeDay,
} from './core/store'
import { onEventError } from './core/events'
import { showNote } from './features/spine/rowfx'
import { parseLocalDate } from './core/time'
import { $ } from './core/util'
import { unlockAudio } from './fx/sound'
import { flapIn } from './fx/text'
import { bedTap, playCapSprite, syncCapSprites, wakeTap } from './features/spine/caps'
import { logCup, openCafePick, renderCoffee } from './features/coffee/coffee'
import { bindBrandMenu, renderHead } from './features/head/head'
import { connectDictation, saveNote, tidyTimer, toggleMic } from './features/notes/notes'
import { fmt, renderNow, setTicks, tickRest } from './features/now/now'
import { checkAlertsAndTitle, initAlerts, setAlertRenderHook } from './features/now/alerts'
import { initPomodoro } from './features/pomodoro/pomodoro'
import { bindBackGesture } from './features/backGesture'
import { bindPlistSwipe, closePlist, openPlist, renderPlist, toggleList, wideL } from './features/list/list'
import { render } from './features/render'
import { isPopoverOpen } from './features/sheets/popover'
import { closeSheet, sheet } from './features/sheets/sheet'
import { applyTheme } from './features/settings/theme'
import { openAdd } from './features/sheets/add'
import { bindAccount } from './features/account/account'
import { openReset } from './features/settings/settings'
import { markOldUsersSeen, maybeOpenOnboarding } from './features/onboarding/onboarding'
import { resumeQuest } from './features/onboarding/quest'
import { bindPreview } from './features/now/preview'
import { bindScaleBtn, refreshSky } from './features/spine/scale'
import { startDots } from './fx/dots'
import { openStats } from './features/stats/stats'
import { openCollection } from './features/themes/themes'
import { initImportDrop, openExportDay } from './features/io/io'
import { openApply, openNewPlan } from './features/spine/draft'
import { progBar, renderList, repTick } from './features/spine/tree'
import { bindMode } from './features/spine/mode'
import { startFromNow } from './features/spine/fromNow'
import { shortDay, tx } from './features/settings/lang'

loadAll()
onEventError(() => showNote(tx('Your history can’t be saved on this device. Keep a backup.')))
setAlertRenderHook(renderNow)
initPomodoro()
initAlerts()
onSaveStatus(t => {
  $('saveState').textContent = t.startsWith('saved ') ? tx('saved {t}', { t: t.slice(6) }) : tx(t)
})

const dt = parseLocalDate(LIVE_DATE)
const dateEl = $('date')
dateEl.textContent = shortDay(dt)
dateEl.title = tx('Open calendar & day history')
dateEl.onclick = () => openStats('calendar')
$('lvB').onclick = toggleList
$('plX').onclick = closePlist
bindPlistSwipe()
bindBackGesture()
$('pscrim').onclick = closePlist
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && sheet.hidden && !isPopoverOpen()) closePlist()
})
setTimeout(() => {
  if (S.set.listOpen && wideL()) openPlist()
}, 0)
// a window made wider or narrower across the line between the two
matchMedia('(min-width:1200px)').addEventListener('change', () => {
  if (S.set.onboarded) render()
})
{
  const on = (el: HTMLElement, fn: () => void) => {
    el.onclick = fn
    el.onkeydown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        fn()
      }
    }
  }
  // the wake and finish characters: a short animation when their node is pressed (wake also opens its sheet)
  syncCapSprites()
  on($('capS'), () => {
    playCapSprite('wake')
    wakeTap()
  })
  on($('capE'), () => playCapSprite('finish'))
  bindMode()
  on($('rstT'), openReset)
  on($('fromNow'), startFromNow)
  on($('expT'), openExportDay)
  on($('aplT'), () => openApply())
  on($('newT'), openNewPlan)
  on($('capB'), bedTap)
}
document.addEventListener('pointerdown', unlockAudio, { capture: true })
let progRaf = 0
window.addEventListener('resize', () => {
  if (progRaf) return
  progRaf = requestAnimationFrame(() => {
    progRaf = 0
    progBar()
  })
})
setInterval(() => {
  const ld = liveDay()
  const lc = ld.startedAt ? ld.items.find(i => i.status === 'todo' && !i.draft) || null : null
  if (lc && S.timer && S.timer.date === LIVE_DATE && S.timer.id === tid(lc)) {
    const rem = countsUp(lc) ? lc.m * 60000 : lc.m * 60000 - elapsed()
    if (isViewingToday()) {
      const ck = $('clock')
      if (ck) ck.textContent = fmt(shownMs(lc))
      setTicks(rem)
      const card = ck && ck.closest('.card')
      if (card) card.classList.toggle('over', rem <= 0)
    }
  }
  tickRest()
  checkAlertsAndTitle()
  renderHead()
  progBar()
  repTick()
  renderPlist()
  minuteTurn()
}, 1000)
/** A tab left open overnight moves on to the new day, unless something is open, being typed or not saved. */
function newDay() {
  if (openingDate() === LIVE_DATE || S.db || S.dragging || S.preview || S.onboardingReplay) return
  if (!sheet.hidden || isPopoverOpen() || document.getElementById('landing')) return
  if (document.activeElement?.closest?.('input, textarea, select, [contenteditable]')) return
  if (!loadDay(LIVE_DATE) && liveDay().items.length) return // storage is blocked: a reload would lose the day
  location.reload()
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) newDay()
})
/** The clock minute the tree was last drawn for. */
let treeMin = Math.floor(Date.now() / 60000)
/** Redraws the tree as the clock's minute turns, so leaves, "now" and done/ always agree. Waits while you type in it. */
function minuteTurn() {
  const min = Math.floor(Date.now() / 60000)
  if (min === treeMin || S.dragging) return
  if (document.activeElement?.closest?.('#list :is(input, textarea, select, [contenteditable])')) return
  treeMin = min
  newDay()
  renderList()
  // the day/night sky and the sun/moon at NOW follow real time, not only edits
  refreshSky()
}
const spot = (e: PointerEvent) => {
  const it = (e.target as HTMLElement).closest && (e.target as HTMLElement).closest<HTMLElement>('.it')
  if (!it) return
  const r = it.getBoundingClientRect()
  it.style.setProperty('--mx', e.clientX - r.left + 'px')
  it.style.setProperty('--my', e.clientY - r.top + 'px')
}
document.addEventListener('pointermove', spot, { passive: true })
document.addEventListener('pointerdown', spot, { passive: true })
document.addEventListener(
  'pointerout',
  e => {
    const it = (e.target as HTMLElement).closest && (e.target as HTMLElement).closest<HTMLElement>('.it')
    if (it && !it.contains(e.relatedTarget as Node | null)) {
      it.style.removeProperty('--mx')
      it.style.removeProperty('--my')
    }
  },
  { passive: true },
)
document.addEventListener(
  'pointerdown',
  e => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b || S.RM || b.classList.contains('h')) return
    const r = b.getBoundingClientRect(),
      d = Math.max(r.width, r.height) * 2.2,
      s = document.createElement('span')
    s.className = 'rip'
    s.style.left = e.clientX - r.left + 'px'
    s.style.top = e.clientY - r.top + 'px'
    s.style.setProperty('--r', d + 'px')
    b.appendChild(s)
    setTimeout(() => s.remove(), 600)
  },
  true,
)
sheet.onclick = e => {
  if (e.target === sheet) closeSheet()
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeSheet()
})
$('addBtn').onclick = () => {
  openAdd(isPlay() ? spontaneousAfterId(D().items, cur()?.id) : undefined, $('addBtn'))
}

$('cHome').onclick = () => logCup({ t: Date.now(), w: 'Home', dr: tx('Home coffee'), p: 0 }, $('cHome'))
$('cCafe').onclick = () => openCafePick()
$('wrapNote').addEventListener('change', saveNote)
$('tidy').addEventListener('change', () => {
  const d = D()
  d.wrap = Object.assign({}, d.wrap, { tidy: $('tidy').value })
  save()
})
$('wrapNote').addEventListener('input', () => {
  clearTimeout(tidyTimer)
})
$('mic').onclick = toggleMic

applyTheme()
{
  const tb = $('brand').closest<HTMLElement>('.top')!
  const st = () => document.documentElement.style.setProperty('--toph', tb.offsetHeight + 'px')
  st()
  try {
    new ResizeObserver(st).observe(tb)
  } catch (_) {}
}
new IntersectionObserver(
  ([e]) => {
    if (window.innerWidth < 720) return
    const top = $('brand').closest('.top')!,
      was = top.classList.contains('stuck'),
      mt = $('miniT')
    top.classList.toggle('stuck', !e.isIntersecting)
    if (!was && !e.isIntersecting && !mt.hidden) flapIn(mt)
    else if (was && e.isIntersecting) flapIn.stop(mt)
  },
  { rootMargin: '-60px 0px 0px 0px' },
).observe($('hero'))
new IntersectionObserver(([e]) => $('fab').classList.toggle('hide', e.isIntersecting)).observe($('notesSec'))
$('fab').onclick = () => {
  $('notesSec').scrollIntoView({ behavior: S.RM ? 'auto' : 'smooth', block: 'center' })
  setTimeout(() => $('wrapNote').focus({ preventScroll: true }), S.RM ? 0 : 450)
}

/* hero dot field: dots swell and turn red near the pointer */
startDots()
initImportDrop()
$('xpHud').onclick = () => openStats('xp')
$('collectionBtn').onclick = () => openCollection($('collectionBtn'))
bindAccount()

bindBrandMenu()
bindPreview()
bindScaleBtn()
markOldUsersSeen()
render()
maybeOpenOnboarding()
resumeQuest()

;(async () => {
  try {
    S.dl = await claude.use('downloads')
  } catch (e) {}
})()
;(async () => {
  try {
    S.sample = await claude.use('sample')
  } catch (e) {}
})()
connectDictation()

;(async () => {
  try {
    S.db = await claude.use('db')
    if (!S.db) return
    S.db.doc('settings/main').onSnapshot(
      (s: any) => {
        if (s.metadata.fromCache && !s.exists) return
        if (s.exists) {
          if (mergeRemoteSettings(JSON.parse(JSON.stringify(s.data())))) setTimeout(saveSet, 0)
        }
        applyTheme()
        const first = !S.setLoaded
        S.setLoaded = true
        if (first && !s.exists) saveSet()
        renderCoffee(false)
      },
      () => {},
    )
    S.db.doc('days/' + LIVE_DATE).onSnapshot(
      (s: any) => {
        const curLive = liveDay()
        if (s.exists) {
          const r = JSON.parse(JSON.stringify(s.data()))
          if (JSON.stringify(r) === lastSaved || JSON.stringify(r) === JSON.stringify(curLive)) return
          const touched = (x: Day | null) =>
            x && (x.startedAt || x.items?.some(i => i.status !== 'todo') || x.coffee?.length || x.wrap)
          let nextLive = curLive
          if (!touched(curLive) || touched(r)) nextLive = r
          else {
            nextLive.brief = r.brief || nextLive.brief
            if (isViewingToday()) save()
          }
          S.days.set(LIVE_DATE, nextLive)
          if (isViewingToday()) S.day = nextLive
          writeDay(LIVE_DATE, nextLive)
          render()
        } else if (
          !s.metadata.fromCache &&
          curLive &&
          (curLive.startedAt || curLive.items?.some(i => i.status !== 'todo') || curLive.coffee?.length)
        ) {
          if (isViewingToday()) save()
        }
      },
      () => {},
    )
  } catch (e) {}
})()
