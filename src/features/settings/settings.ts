// The settings thinking-box popover, Reset Today confirmation, and the Markdown export of the day.
import type { CardTpl, Day, Item, Settings } from '../../core/types'
import { DEF, GAPS, RESTS, STARTER } from '../../core/content'
import { LANGS, type Lang } from '../../core/i18n'
import { moduleIdOf, valueText } from '../../core/modules'
import { D, DATE, fromTpl, gap, isRep, project, restDef, title } from '../../core/plan'
import { S } from '../../core/state'
import { CITIES } from '../../core/sun'
import { save, saveSet } from '../../core/store'
import { eur, hm } from '../../core/time'
import { AUTO_SIDES, autoSideId, type AutoSide } from '../../core/timeline'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { coffeeCSV } from '../coffee/coffee'
import { copyPlanningPrompt, copyTodayForAI, exportAll, exportToday, openImport } from '../io/io'
import { openModules } from '../modules/modules'
import { openOnboarding } from '../onboarding/onboarding'
import { openPlans } from '../plans/plans'
import { render } from '../render'
import { closePopover, openPopover, repositionPopover, togglePopover } from '../sheets/popover'
import { armClick, bindPressGroup, chipRow, swatchRow } from '../sheets/sheet'
import { stopRest, stopTimer } from '../spine/actions'
import { renderCaps, syncCapSprites } from '../spine/caps'
import { progBar, renderList } from '../spine/tree'
import { openThemes } from '../themes/themes'
import { isUnlockAll, setUnlockAll } from '../xp/xp'
import { curLang, t } from './lang'
import { applyTheme } from './theme'

function resolveAnchor(
  anchor: HTMLElement | Event | null | undefined,
  fallbackId: string,
): HTMLElement | null {
  const el =
    anchor instanceof HTMLElement ? anchor : anchor === null ? null : document.getElementById(fallbackId)
  if (!el || !el.isConnected) return null
  const r = el.getBoundingClientRect()
  return r.width > 0 || r.height > 0 ? el : null
}

/**
 * Put today back to its start: an empty plan (the saved day can be loaded from there),
 * not started, nothing ticked. Coffee and notes stay; past days, the log, modules and saved plans are untouched.
 */
function resetToday() {
  const d = D(),
    keep = { coffee: d.coffee, wrap: d.wrap, brief: d.brief }
  S.day = Object.assign({ date: DATE }, keep) as Day
  stopTimer()
  stopRest()
  D()
  S.rowCache.clear()
  $('list').innerHTML = ''
  save()
  S.pendingRender = true
  closePopover(false)
}

/** Ask first: a reset can't be undone. */
export function openReset(anchor?: HTMLElement | Event | null) {
  const target = resolveAnchor(anchor, 'rstT')
  const pop = openPopover(target, {
    id: 'reset-today',
    label: 'Reset today',
    width: 340,
    html:
      '<h4>Reset today?</h4>' +
      '<p class="hint">Today starts again empty: not started, nothing planned or ticked, your changes to today gone. This can’t be undone.</p>' +
      '<p class="hint">Stays: coffee and notes, past days, the log, modules and your saved plans (your saved day is one click away on the empty plan).</p>' +
      '<div class="opts"><button type="button" class="p" id="rsGo">Reset today</button><button type="button" id="cx">Cancel</button></div>',
  })
  const rsGo = pop.querySelector<HTMLButtonElement>('#rsGo')
  const cx = pop.querySelector<HTMLButtonElement>('#cx')
  if (rsGo) rsGo.onclick = resetToday
  if (cx) {
    cx.onclick = () => closePopover(true)
    cx.focus()
  }
}

function settingsPrefsHTML() {
  const w = S.set.widgets || {}
  const unlockAll = isUnlockAll()
  return (
    '<div class="lab">' +
    t('languageLab') +
    '</div>' +
    chipRow(
      'ln',
      LANGS.map(l => l.id),
      curLang(),
      v => LANGS.find(l => l.id === v)?.label || String(v),
    ) +
    '<div class="lab">' +
    t('colourLab') +
    '</div>' +
    swatchRow('sw') +
    '<div class="lab">appearance</div>' +
    chipRow('sc', ['system', 'light', 'dark'], S.set.scheme || 'system') +
    '<div class="lab">animations</div>' +
    chipRow('mo', ['smooth', 'reduced'], S.set.motion || 'smooth') +
    '<div class="lab">' +
    t('cardSidesLab') +
    '</div>' +
    chipRow(
      'as',
      AUTO_SIDES.map(a => a.id),
      autoSideId(S.set.autoSide),
      v => AUTO_SIDES.find(a => a.id === v)?.label || String(v),
    ) +
    '<div class="lab">widgets</div><div class="tg"><button type="button" id="wC" aria-pressed="' +
    (w.coffee === true) +
    '">Legacy coffee counter<i></i></button><button type="button" id="wL" aria-pressed="' +
    (w.links !== false) +
    '">Reading links<i></i></button></div>' +
    '<div class="lab">all breaks</div>' +
    chipRow('gG', GAPS, gap(), g => g + ' min') +
    '<div class="lab">rest between reps <small>· a card can set its own</small></div>' +
    chipRow('gR', RESTS, restDef(), g => g + ' min') +
    '<div class="lab">day &amp; night <small>· sunrise and sunset from your nearest city</small></div>' +
    '<select class="tin" id="sCity" aria-label="Nearest city"><option value="">No city (day and night off)</option>' +
    CITIES.map(
      c =>
        '<option value="' +
        c.id +
        '"' +
        (c.id === S.set.city ? ' selected' : '') +
        '>' +
        esc(c.name) +
        '</option>',
    ).join('') +
    '</select><div class="tg"><button type="button" id="wN" aria-pressed="' +
    (S.set.sky !== false) +
    '">Show leaves after dark as night<i></i></button><button type="button" id="wW" aria-pressed="' +
    (S.set.wake !== false) +
    '">Track my wake-up time<i></i></button></div>' +
    '<label class="lab" for="sWake">usual wake-up</label><input class="tin" id="sWake" type="time" value="' +
    (S.set.wakeTime || '') +
    '" aria-label="Usual wake-up time (24h)">' +
    '<label class="lab" for="sBed">usual bedtime</label><input class="tin" id="sBed" type="time" value="' +
    (S.set.bedtime || '') +
    '" aria-label="Usual bedtime (24h)">' +
    '<div class="lab">developer</div><div class="tg"><button type="button" id="wD" aria-pressed="' +
    !!S.set.dev +
    '">Tick from the plan (testing)<i></i></button><button type="button" id="wU" aria-pressed="' +
    unlockAll +
    '">Unlock all themes, skins &amp; sprites (testing)<i></i></button></div>'
  )
}

function settingsActionsHTML(d: Day) {
  return (
    '<div class="opts">' +
    '<div class="lab">your day</div>' +
    (d.startedAt
      ? '<button type="button" id="mBack">Back to planning<small>keeps ticks</small></button>'
      : '') +
    '<button type="button" id="mReset">Reset today to my day<small>clears ticks and changes · coffee + notes stay</small></button>' +
    '<button type="button" id="mPlans">Saved plans &amp; tree groups<small>save named day templates and reusable activity bundles</small></button>' +
    '<button type="button" id="mSave">Save today as my day<small>order, lengths, sizes and icons become your default</small></button>' +
    '<button type="button" id="mStarter">Try the fresh start<small>what a new person sees: wake up, breakfast, finish</small></button>' +
    '<button type="button" id="mTour">Replay onboarding<small>safe sandbox — intro, 24h clock &amp; preferences (nothing saved)</small></button>' +
    '<div class="lab">modules</div><button type="button" id="mMods">Edit modules<small>your activities: length, reps, size, details to track, links</small></button>' +
    '<div class="lab">wardrobe &amp; rarity</div><button type="button" id="mThemes">Wardrobe &amp; collection<small>architectures, colour skins, pixel sprites &amp; XP</small></button>' +
    '<div class="lab">plan with an AI</div><button type="button" id="mAsk">Copy a planning prompt<small>paste it into Claude or another AI, talk through your day, paste its answer back here</small></button>' +
    '<button type="button" id="mImp">Import a plan<small>paste or open a .doneby.json file · you can also drop one on the page</small></button>' +
    '<div class="lab">your data</div><button type="button" id="mAI">Copy today for an AI<small>summary + the day as a doneby file</small></button>' +
    '<button type="button" id="mDay">Export today (.doneby.json)<small>plan, log and modules</small></button>' +
    '<button type="button" id="mExp">Export everything (.doneby.json)<small>every day, the log, modules, coffee and settings</small></button>' +
    '<button type="button" id="mMd">Copy as Markdown</button><button type="button" id="mCsv">Coffee log (.csv)</button><button type="button" class="p" id="cx">Done</button></div>'
  )
}

function bindSettingsPrefs(pop: HTMLElement, d: Day, anchor: HTMLElement | null) {
  const byId = <T extends HTMLElement = HTMLElement>(id: string) => pop.querySelector<T>('#' + id)!

  pop.querySelectorAll<HTMLElement>('#ln button').forEach(
    b =>
      (b.onclick = () => {
        S.set.lang = b.dataset.v as Lang
        applyTheme()
        saveSet()
        S.pendingRender = true
        S.rowCache.clear()
        render()
        openSettingsForce(anchor)
      }),
  )
  bindPressGroup(
    '#sw button',
    b => {
      S.set.theme = b.dataset.t!
      applyTheme()
      saveSet()
    },
    pop,
  )
  bindPressGroup(
    '#mo button',
    b => {
      S.set.motion = b.dataset.v as Settings['motion']
      applyTheme()
      saveSet()
    },
    pop,
  )
  bindPressGroup(
    '#as button',
    b => {
      S.set.autoSide = autoSideId(b.dataset.v) as AutoSide
      saveSet()
      S.rowCache.clear()
      S.pendingRender = true
      renderList()
      render()
    },
    pop,
  )
  bindPressGroup(
    '#sc button',
    b => {
      S.set.scheme = b.dataset.v as Settings['scheme']
      applyTheme()
      saveSet()
    },
    pop,
  )
  const tg = (id: string, k: 'coffee' | 'links') => {
    const btn = byId(id)
    btn.onclick = () => {
      S.set.widgets = Object.assign({ coffee: false, links: true }, S.set.widgets)
      S.set.widgets[k] = !S.set.widgets[k]
      btn.setAttribute('aria-pressed', String(S.set.widgets[k]))
      applyTheme()
      saveSet()
      S.pendingRender = true
      $('now').dataset.key = ''
    }
  }
  tg('wC', 'coffee')
  tg('wL', 'links')
  bindPressGroup(
    '#gG button',
    b => {
      d.gap = +b.dataset.v!
      d.items.forEach(i => delete i.gb)
      save()
      S.pendingRender = true
      render()
    },
    pop,
  )
  bindPressGroup(
    '#gR button',
    b => {
      S.set.rest = +b.dataset.v!
      saveSet()
      S.rowCache.clear()
      S.pendingRender = true
    },
    pop,
  )
  byId<HTMLSelectElement>('sCity').onchange = e => {
    const v = (e.target as HTMLSelectElement).value
    if (v) S.set.city = v
    else delete S.set.city
    saveSet()
    S.rowCache.clear()
    S.pendingRender = true
  }
  const wN = byId('wN')
  wN.onclick = () => {
    S.set.sky = S.set.sky === false
    wN.setAttribute('aria-pressed', String(S.set.sky))
    saveSet()
    S.rowCache.clear()
    S.pendingRender = true
  }
  const sWake = byId<HTMLInputElement>('sWake')
  sWake.onchange = () => {
    const v = sWake.value
    if (v) S.set.wakeTime = v
    else delete S.set.wakeTime
    saveSet()
    S.pendingRender = true
  }
  const sBed = byId<HTMLInputElement>('sBed')
  sBed.onchange = () => {
    const v = sBed.value
    if (v) S.set.bedtime = v
    else delete S.set.bedtime
    saveSet()
    S.pendingRender = true
  }
  const wW = byId('wW')
  wW.onclick = () => {
    S.set.wake = S.set.wake === false
    wW.setAttribute('aria-pressed', String(S.set.wake))
    saveSet()
    S.pendingRender = true
  }
  const wD = byId('wD')
  wD.onclick = () => {
    S.set.dev = !S.set.dev
    wD.setAttribute('aria-pressed', String(S.set.dev))
    saveSet()
    S.rowCache.clear()
    S.pendingRender = true
  }
  const wU = byId('wU')
  wU.onclick = () => {
    const next = !isUnlockAll()
    setUnlockAll(next)
    wU.setAttribute('aria-pressed', String(next))
    applyTheme()
    syncCapSprites()
    S.rowCache.clear()
    S.pendingRender = true
    renderList()
    renderCaps(project().end)
    requestAnimationFrame(progBar)
  }
}

function saveTodayAsDefault(btn: HTMLElement) {
  S.set.day = D()
    .items.filter(i => i.status !== 'dropped' && !i.draft)
    .map(i => {
      const tpl: CardTpl = {
        k: DEF[i.k] ? i.k : undefined,
        t: title(i),
        m: i.shrunk && i.orig ? i.orig.m! : i.m,
        w: i.w,
        ic: i.ic,
        side: i.side,
      }
      if (isRep(i)) tpl.reps = i.reps || 3
      if (i.rest != null) tpl.rest = i.rest
      if (i.values) tpl.values = i.values
      return tpl
    })
  saveSet()
  btn.innerHTML = 'Saved as my day ' + PX_CHECK
}

function loadFreshStarter(d: Day) {
  const keep = { coffee: d.coffee, wrap: d.wrap, brief: d.brief }
  S.day = Object.assign({ date: DATE }, keep) as Day
  S.day.items = fromTpl(STARTER)
  stopTimer()
  stopRest()
  D()
  S.rowCache.clear()
  $('list').innerHTML = ''
  save()
  S.pendingRender = true
  closePopover(false)
}

function bindSettingsActions(pop: HTMLElement, d: Day, anchor: HTMLElement | null) {
  const byId = <T extends HTMLElement = HTMLElement>(id: string) => pop.querySelector<T>('#' + id)

  const bk = byId('mBack')
  if (bk)
    bk.onclick = () => {
      delete d.startedAt
      delete d.plannedEnd
      delete d.mode
      d.items.forEach(i => {
        if (i.status === 'todo') i.startAt = null
      })
      stopTimer()
      save()
      S.pendingRender = true
      closePopover(true)
    }
  armClick(byId('mReset')!, 'Tap again', resetToday)
  const mSave = byId('mSave')!
  mSave.onclick = () => saveTodayAsDefault(mSave)
  armClick(byId('mStarter')!, 'Tap again · replaces today', () => loadFreshStarter(d))
  const mExp = byId('mExp')!
  mExp.onclick = async () => {
    if (await exportAll()) mExp.innerHTML = 'Exported ' + PX_CHECK
  }
  const mDay = byId('mDay')!
  mDay.onclick = async () => {
    if (await exportToday()) mDay.innerHTML = 'Exported ' + PX_CHECK
  }
  const mAI = byId('mAI')!
  mAI.onclick = () => copyTodayForAI(mAI)
  const mAsk = byId('mAsk')!
  mAsk.onclick = () => copyPlanningPrompt(mAsk)
  byId('mImp')!.onclick = () => {
    closePopover(false)
    openImport()
  }
  byId('mMods')!.onclick = () => {
    closePopover(false)
    openModules()
  }
  byId('mPlans')!.onclick = () => {
    closePopover(false)
    openPlans()
  }
  byId('mTour')!.onclick = () => {
    closePopover(false)
    openOnboarding({ replay: true })
  }
  byId('mThemes')!.onclick = () => openThemes(() => openSettingsForce(anchor), anchor)
  const mMd = byId('mMd')!
  mMd.onclick = async () => {
    try {
      await navigator.clipboard.writeText(md())
      mMd.textContent = 'Copied'
    } catch (e) {}
  }
  const mCsv = byId('mCsv')!
  mCsv.onclick = async () => {
    const csv = await coffeeCSV()
    if (S.dl) {
      try {
        await S.dl.save({ filename: 'coffee log.csv', data: csv })
        return
      } catch (e) {}
    }
    try {
      await navigator.clipboard.writeText(csv)
      mCsv.textContent = 'Copied'
    } catch (e) {}
  }
  byId('cx')!.onclick = () => closePopover(true)
}

function mountSettings(pop: HTMLElement, d: Day, anchor: HTMLElement | null) {
  bindSettingsPrefs(pop, d, anchor)
  bindSettingsActions(pop, d, anchor)
  repositionPopover()
}

function openSettingsForce(anchor?: HTMLElement | Event | null) {
  const d = D()
  const target = resolveAnchor(anchor, 'menuBtn')
  const pop = openPopover(target, {
    id: 'settings',
    label: t('settingsTitle'),
    width: 380,
    maxHeight: 620,
    className: 'tpop-settings',
    html: settingsPrefsHTML() + settingsActionsHTML(d),
  })
  mountSettings(pop, d, target)
}

export function openSettings(anchor?: HTMLElement | Event | null) {
  const d = D()
  const target = resolveAnchor(anchor, 'menuBtn')
  const pop = togglePopover(target, {
    id: 'settings',
    label: t('settingsTitle'),
    width: 380,
    maxHeight: 620,
    className: 'tpop-settings',
    html: settingsPrefsHTML() + settingsActionsHTML(d),
  })
  if (!pop) return
  mountSettings(pop, d, target)
}

const vt = (i: Item) => (valueText(i) ? ' [' + valueText(i) + ']' : '')
export function md() {
  const d = D(),
    it = d.items,
    L = [
      '# ' + DATE + ' doneby',
      '',
      d.startedAt ? 'Started ' + hm(d.startedAt) + ' · Planned finish ' + hm(d.plannedEnd) : ' · Not started',
      '',
    ]
  const ex = (i: Item) =>
    isRep(i)
      ? ' (' +
        (i.repsDone || 0) +
        '/' +
        (i.stoppedEarly ? i.orig?.reps || i.reps : i.reps) +
        ' reps of ' +
        i.m +
        ' min' +
        (i.stoppedEarly ? ', stopped early' : '') +
        ')'
      : ''
  const done = it.filter(i => i.status === 'done').sort((a, b) => a.doneAt! - b.doneAt!)
  if (done.length) {
    L.push('## Done')
    done.forEach(i =>
      L.push(
        '- ' +
          (i.early ? '(before start) ' : hm(i.doneAt) + ' ') +
          title(i) +
          vt(i) +
          ex(i) +
          (i.extra ? ' (bonus)' : '') +
          (i.shrunk ? ' (smaller version of ' + (i.orig ? i.orig.t : '') + ')' : '') +
          (isRep(i) ? '' : ' · planned ' + i.m + ' min') +
          (i.startAt && !i.early ? ', took ' + Math.round((i.doneAt! - i.startAt) / 60000) + ' min' : '') +
          (i.reason ? ' · reason: ' + i.reason : ''),
      ),
    )
    L.push('')
  }
  const dr = it.filter(i => i.status === 'dropped')
  if (dr.length) {
    L.push('## Dropped')
    dr.forEach(i => L.push('- ' + title(i) + ex(i) + (i.reason ? ' · ' + i.reason : '')))
    L.push('')
  }
  const lf = it.filter(i => i.status === 'todo')
  if (lf.length) {
    L.push('## Not reached')
    lf.forEach(i =>
      L.push(
        '- ' +
          title(i) +
          ex(i) +
          (i.pushed ? ' (pushed ' + i.pushed + '×)' : '') +
          (i.reason ? ' · ' + i.reason : ''),
      ),
    )
    L.push('')
  }
  if (d.coffee.length) {
    const s = d.coffee.reduce((a, c) => a + (c.p || 0), 0)
    L.push(
      '## Coffee',
      '',
      d.coffee.length +
        ' cups' +
        (s ? ' · ' + eur(s) : '') +
        ': ' +
        d.coffee.map(c => hm(c.t) + ' ' + c.w + (c.dr && c.w !== 'Home' ? ' (' + c.dr + ')' : '')).join(', '),
      '',
    )
  } else {
    const cl = it.find(i => i.status !== 'dropped' && moduleIdOf(i) === 'coffee' && i.values?.cups)
    if (cl) L.push('## Coffee', '', valueText(cl), '')
  }
  if (d.wrap && (d.wrap.tidy || d.wrap.raw)) L.push('## Note', '', (d.wrap.tidy || d.wrap.raw)!, '')
  return L.join('\n')
}
