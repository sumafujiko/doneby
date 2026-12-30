// The settings thinking-box popover, Reset Today confirmation, and the Markdown export of the day.
import { backRow, bindBackRow, isBlack } from '../themes/backdrop'
import { notifyLimit, notifyOn, toggleNotify } from '../now/notify'
import { clockAttrs } from '../clock'
import type { Day, Item, Settings } from '../../core/types'
import { GAPS, RESTS, STARTER } from '../../core/content'
import { coffeeCsv, historyCsv } from '../../core/csv'
import { listEvents } from '../../core/events'
import { allDays } from '../../core/exchange'
import { LANGS, type Lang } from '../../core/i18n'
import { moduleIdOf, valueText } from '../../core/modules'
import { D, DATE, fromTpl, gap, isRep, liveDay, project, restDef, title, viewDate } from '../../core/plan'
import { itemToTemplate } from '../../core/plans'
import { S } from '../../core/state'
import { CITIES } from '../../core/sun'
import { save, saveSet, switchViewDate } from '../../core/store'
import { eur, hm } from '../../core/time'
import { AUTO_SIDES, autoSideId, type AutoSide } from '../../core/timeline'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { coffeeCSV } from '../coffee/coffee'
import {
  copyPlanningPrompt,
  copyTodayForAI,
  downloadText,
  exportAll,
  exportToday,
  openImport,
} from '../io/io'
import { openModules } from '../modules/modules'
import { openOnboarding } from '../onboarding/onboarding'
import { openPlans } from '../plans/plans'
import { render } from '../render'
import { openSetup } from '../setup/setup'
import { bindSyncSection, syncSectionHTML } from '../sync/sync'
import { closePopover, openPopover, repositionPopover, resolveAnchor, togglePopover } from '../sheets/popover'
import { armClick, bindPressGroup, bindSheetTabs, chipRow, swatchRow } from '../sheets/sheet'
import { stopRest, stopTimer } from '../spine/actions'
import { renderCaps, syncCapSprites } from '../spine/caps'
import { progBar, renderList } from '../spine/tree'
import { openThemes } from '../themes/themes'
import { isUnlockAll, setUnlockAll } from '../xp/xp'
import { curLang, t, tx } from './lang'
import { applyTheme } from './theme'

const byId = <T extends HTMLElement = HTMLElement>(root: ParentNode, id: string) =>
  root.querySelector<T>('#' + id)

// Local trilingual strings for Sync, CSV exports, and AI setup (keeps core/texts.ts untouched until job 4)
const SET_L: Record<string, [string, string]> = {
  'Set up your AI': ['AIを一度だけ設定する', 'Deine KI einrichten'],
  'one-time guide for ChatGPT, Claude, Gemini or Other': [
    'ChatGPT・Claude・Gemini向けの初期設定ガイド',
    'Einmalige Anleitung für ChatGPT, Claude, Gemini oder andere',
  ],
  Sync: ['同期', 'Sync'],
  'Export history (CSV)': ['履歴をCSVで書き出す', 'Verlauf exportieren (CSV)'],
  'Excel-ready, UTF-8 with Japanese support': [
    'Excel対応・日本語も文字化けしないUTF-8',
    'Excel-fertig, UTF-8 inkl. Japanisch',
  ],
  'Export coffee (CSV)': ['コーヒー記録をCSVで書き出す', 'Kaffee-Log exportieren (CSV)'],
  'all logged cups, cafés and spend': ['記録した杯数・カフェ・金額すべて', 'alle Tassen, Cafés und Ausgaben'],
}
function sl(en: string): string {
  const lang = curLang()
  if (lang === 'ja') return SET_L[en]?.[0] || en
  if (lang === 'de') return SET_L[en]?.[1] || en
  return en
}

/** Replace today's live day while preserving coffee, notes, and brief. Another day on screen makes way for today. */
function replaceToday(items?: Item[]) {
  if (S.drafting || viewDate() !== DATE) switchViewDate(DATE)
  const d = D(),
    keep = { coffee: d.coffee, wrap: d.wrap, brief: d.brief }
  S.day = Object.assign({ date: DATE, v3: 1, v4: 1 }, keep) as Day
  if (items) S.day.items = items
  stopTimer()
  stopRest()
  D()
  S.rowCache.clear()
  $('list').innerHTML = ''
  save()
  S.pendingRender = true
  closePopover(false)
}

/**
 * Put today back to its start: an empty plan (the saved day can be loaded from there),
 * not started, nothing ticked. Coffee and notes stay; past days, the log, modules and saved plans are untouched.
 */
function resetToday() {
  replaceToday()
}

/** Ask first: a reset can't be undone. */
export function openReset(anchor?: HTMLElement | Event | null) {
  const target = resolveAnchor(anchor, 'rstT')
  const pop = openPopover(target, {
    id: 'reset-today',
    label: tx('Reset today'),
    width: 340,
    html:
      '<h4>' +
      esc(tx('Reset today?')) +
      '</h4><p class="hint">' +
      esc(tx('Today starts again empty: nothing planned, nothing done. This can’t be undone.')) +
      '</p><p class="hint">' +
      esc(tx('Coffee, notes, other days and your saved plans stay.')) +
      '</p><div class="opts"><button type="button" class="p" id="rsGo">' +
      esc(tx('Reset today')) +
      '</button><button type="button" id="cx">' +
      esc(t('cancelBtn')) +
      '</button></div>',
  })
  const rsGo = pop.querySelector<HTMLButtonElement>('#rsGo')
  const cx = pop.querySelector<HTMLButtonElement>('#cx')
  if (rsGo) rsGo.onclick = resetToday
  if (cx) {
    cx.onclick = () => closePopover(true)
    cx.focus()
  }
}

type SetTab = 'look' | 'day' | 'plans' | 'data'
const TABS: [SetTab, string][] = [
  ['look', 'Look'],
  ['day', 'Day'],
  ['plans', 'Plans'],
  ['data', 'Data & help'],
]
/** The section last looked at: Settings opens on it again. */
let lastTab: SetTab = 'look'

const lab = (text: string, more = '') =>
  '<div class="lab">' + esc(text) + (more ? ' <small>· ' + esc(more) + '</small>' : '') + '</div>'
/** An on/off row. */
const toggle = (id: string, on: boolean, text: string) =>
  '<button type="button" id="' + id + '" aria-pressed="' + on + '">' + esc(text) + '<i></i></button>'
/** A button that does something, with a line under it saying what. */
const act = (id: string, text: string, what = '') =>
  '<button type="button" id="' +
  id +
  '">' +
  esc(text) +
  (what ? '<small>' + esc(what) + '</small>' : '') +
  '</button>'

function lookHTML() {
  return (
    lab(t('languageLab')) +
    chipRow(
      'ln',
      LANGS.map(l => l.id),
      curLang(),
      v => LANGS.find(l => l.id === v)?.label || String(v),
    ) +
    lab(t('colourLab')) +
    swatchRow('sw') +
    lab(tx('background of Play')) +
    backRow('bk') +
    lab(t('appearanceLab')) +
    chipRow('sc', ['system', 'light', 'dark'], S.set.scheme || 'system', v => tx(String(v))) +
    lab(t('animationsLab')) +
    chipRow('mo', ['smooth', 'reduced'], S.set.motion || 'smooth', v => tx(String(v))) +
    lab(t('cardSidesLab')) +
    chipRow(
      'as',
      AUTO_SIDES.map(a => a.id),
      autoSideId(S.set.autoSide),
      v => tx(AUTO_SIDES.find(a => a.id === v)?.label || String(v)),
    ) +
    '<div class="opts">' +
    act('mThemes', tx('Themes and collection'), tx('tree styles, colour skins and little characters')) +
    '</div>'
  )
}

function dayHTML() {
  const w = S.set.widgets || {}
  const time = (id: string, text: string, v?: string) =>
    '<label class="setTime">' +
    esc(text) +
    '<input class="tin" id="' +
    id +
    '" ' +
    clockAttrs() +
    ' value="' +
    (v || '') +
    '"></label>'
  return (
    '<div class="setTimes">' +
    time('sWake', tx('usual wake-up'), S.set.wakeTime) +
    time('sBed', tx('usual bedtime'), S.set.bedtime) +
    '</div>' +
    lab(t('allBreaksLab')) +
    chipRow('gG', GAPS, gap(), g => tx('{n} min', { n: g })) +
    lab(t('restBetweenLab'), tx('a task can set its own')) +
    chipRow('gR', RESTS, restDef(), g => tx('{n} min', { n: g })) +
    lab(tx('nearest city'), tx('for sunrise and sunset')) +
    '<select class="tin" id="sCity" aria-label="' +
    esc(tx('nearest city')) +
    '"><option value="">' +
    esc(tx('No city (day and night off)')) +
    '</option>' +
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
    '</select>' +
    lab(tx('notification')) +
    '<div class="tg">' +
    toggle('wNt', notifyOn(), tx('Done by, now and next as a notification')) +
    '</div><p class="hint">' +
    esc(notifyLimit()) +
    '</p>' +
    lab(tx('show')) +
    '<div class="tg">' +
    toggle('wW', S.set.wake !== false, tx('Track my wake-up time')) +
    toggle('wN', S.set.sky !== false, tx('Darken tasks after sunset')) +
    toggle('wL', w.links !== false, tx('Reading links')) +
    toggle('wC', w.coffee === true, tx('Coffee counter')) +
    '</div>'
  )
}

function plansHTML(d: Day) {
  return (
    '<div class="opts">' +
    act('mPlans', tx('Saved plans and groups'), tx('days and bundles of tasks to use again')) +
    act('mMods', tx('My activities'), tx('length, sets, size, details to track, links')) +
    act('mSave', tx('Save today as my usual day'), tx('one tap away on an empty day')) +
    lab(tx('plan with an AI')) +
    act('mSetup', sl('Set up your AI'), sl('one-time guide for ChatGPT, Claude, Gemini or Other')) +
    act(
      'mAsk',
      tx('Copy the instructions'),
      tx('with your activities and the plan so far: paste it into any AI'),
    ) +
    act('mImp', tx('Import a plan'), tx('an AI’s answer, an exported day or a backup')) +
    lab(tx('today')) +
    (d.startedAt ? act('mBack', tx('Back to planning'), tx('stops the clock, keeps what is done')) : '') +
    act('mReset', tx('Reset today'), tx('starts again empty · coffee and notes stay')) +
    '</div>'
  )
}

function dataHTML() {
  return (
    lab(sl('Sync')) +
    syncSectionHTML() +
    '<div class="opts">' +
    act(
      'mExp',
      tx('Export everything'),
      tx('a backup of every day, your activities and settings: import it to get all of it back'),
    ) +
    act('mDay', tx('Export today'), tx('only today, as one file you can import again')) +
    act('mHistCsv', sl('Export history (CSV)'), sl('Excel-ready, UTF-8 with Japanese support')) +
    act('mCofCsv', sl('Export coffee (CSV)'), sl('all logged cups, cafés and spend')) +
    act('mAI', tx('Copy today for an AI'), tx('to talk about how it went')) +
    act('mMd', tx('Copy today as text')) +
    ((S.set.widgets || {}).coffee === true ? act('mCsv', tx('Copy the coffee log')) : '') +
    lab(tx('help')) +
    act('mTour', tx('Replay the first setup'), tx('just to look: nothing is saved')) +
    '</div><details class="setDev"><summary>' +
    esc(tx('For testing')) +
    '</summary><div class="tg">' +
    toggle('wD', !!S.set.dev, tx('Tick tasks from the plan')) +
    toggle('wU', isUnlockAll(), tx('Unlock all themes and characters')) +
    '</div><div class="opts">' +
    act('mStarter', tx('Load the example day'), tx('replaces today')) +
    '</div></details>'
  )
}

/** Settings in four short sections, one on screen at a time. */
function settingsHTML(d: Day) {
  const panel: Record<SetTab, string> = {
    look: lookHTML(),
    day: dayHTML(),
    plans: plansHTML(d),
    data: dataHTML(),
  }
  return (
    '<div class="addtabs tabs4" role="tablist" aria-label="' +
    esc(t('settingsTitle')) +
    '">' +
    TABS.map(
      ([id, name]) =>
        '<button type="button" role="tab" id="st-' +
        id +
        '" data-tab="' +
        id +
        '" aria-controls="sp-' +
        id +
        '" aria-selected="' +
        (id === lastTab) +
        '" tabindex="' +
        (id === lastTab ? 0 : -1) +
        '">' +
        esc(tx(name)) +
        '</button>',
    ).join('') +
    '</div>' +
    TABS.map(
      ([id]) =>
        '<div class="addpanel" role="tabpanel" id="sp-' +
        id +
        '" aria-labelledby="st-' +
        id +
        '"' +
        (id === lastTab ? '' : ' hidden') +
        '>' +
        panel[id] +
        '</div>',
    ).join('')
  )
}

function bindSettingsPrefs(pop: HTMLElement, d: Day, anchor: HTMLElement | null) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) => byId<T>(pop, id)!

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
  bindBackRow('bk', pop)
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
      if (isBlack() && S.set.scheme !== 'dark') delete S.set.playBg
      applyTheme()
      saveSet()
    },
    pop,
  )
  const tg = (id: string, k: 'coffee' | 'links') => {
    const btn = get(id)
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
  get('wNt').dataset.notify = ''
  get('wNt').onclick = () => void toggleNotify()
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
  get<HTMLSelectElement>('sCity').onchange = e => {
    const v = (e.target as HTMLSelectElement).value
    if (v) S.set.city = v
    else delete S.set.city
    saveSet()
    S.rowCache.clear()
    S.pendingRender = true
  }
  const wN = get('wN')
  wN.onclick = () => {
    S.set.sky = S.set.sky === false
    wN.setAttribute('aria-pressed', String(S.set.sky))
    saveSet()
    S.rowCache.clear()
    S.pendingRender = true
  }
  const sWake = get<HTMLInputElement>('sWake')
  sWake.onchange = () => {
    const v = sWake.value
    if (v) S.set.wakeTime = v
    else delete S.set.wakeTime
    saveSet()
    S.pendingRender = true
  }
  const sBed = get<HTMLInputElement>('sBed')
  sBed.onchange = () => {
    const v = sBed.value
    if (v) S.set.bedtime = v
    else delete S.set.bedtime
    saveSet()
    S.pendingRender = true
  }
  const wW = get('wW')
  wW.onclick = () => {
    S.set.wake = S.set.wake === false
    wW.setAttribute('aria-pressed', String(S.set.wake))
    saveSet()
    S.pendingRender = true
  }
  const wD = get('wD')
  wD.onclick = () => {
    S.set.dev = !S.set.dev
    wD.setAttribute('aria-pressed', String(S.set.dev))
    saveSet()
    S.rowCache.clear()
    S.pendingRender = true
  }
  const wU = get('wU')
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
  const d = liveDay()
  S.set.day = d.items
    .filter(i => i.status !== 'dropped' && !i.draft)
    .map(i => itemToTemplate({ ...i, t: title(i) }, undefined, d.date))
  saveSet()
  btn.innerHTML = esc(tx('Saved as my usual day')) + ' ' + PX_CHECK
}

function loadFreshStarter() {
  replaceToday(fromTpl(STARTER))
}

function bindSettingsActions(pop: HTMLElement, d: Day, anchor: HTMLElement | null) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) => byId<T>(pop, id)

  const bk = get('mBack')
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
  armClick(get('mReset')!, tx('Tap again to reset today'), resetToday)
  const mSave = get('mSave')!
  mSave.onclick = () => saveTodayAsDefault(mSave)
  armClick(get('mStarter')!, tx('Tap again: this replaces today'), loadFreshStarter)
  const mExp = get('mExp')!
  mExp.onclick = async () => {
    if (await exportAll()) mExp.innerHTML = esc(tx('Exported')) + ' ' + PX_CHECK
  }
  const mDay = get('mDay')!
  mDay.onclick = async () => {
    if (await exportToday()) mDay.innerHTML = esc(tx('Exported')) + ' ' + PX_CHECK
  }
  const mAI = get('mAI')!
  mAI.onclick = () => copyTodayForAI(mAI)
  const mAsk = get('mAsk')!
  mAsk.onclick = () => copyPlanningPrompt(mAsk)
  const mSetup = get('mSetup')
  if (mSetup)
    mSetup.onclick = () => {
      closePopover(false)
      openSetup()
    }
  const mHistCsv = get('mHistCsv')
  if (mHistCsv)
    mHistCsv.onclick = async () => {
      const evs = await listEvents()
      if (
        await downloadText(
          'doneby-history-' + DATE + '.csv',
          historyCsv(allDays(), evs),
          'text/csv;charset=utf-8',
        )
      )
        mHistCsv.innerHTML = esc(tx('Exported')) + ' ' + PX_CHECK
    }
  const mCofCsv = get('mCofCsv')
  if (mCofCsv)
    mCofCsv.onclick = async () => {
      const evs = await listEvents()
      if (
        await downloadText(
          'doneby-coffee-' + DATE + '.csv',
          coffeeCsv(allDays(), evs),
          'text/csv;charset=utf-8',
        )
      )
        mCofCsv.innerHTML = esc(tx('Exported')) + ' ' + PX_CHECK
    }
  bindSyncSection(pop)
  get('mImp')!.onclick = () => {
    closePopover(false)
    openImport()
  }
  get('mMods')!.onclick = () => {
    closePopover(false)
    openModules()
  }
  get('mPlans')!.onclick = () => {
    closePopover(false)
    openPlans()
  }
  get('mTour')!.onclick = () => {
    closePopover(false)
    openOnboarding({ replay: true })
  }
  get('mThemes')!.onclick = () => openThemes(() => openSettingsForce(anchor), anchor)
  const mMd = get('mMd')!
  mMd.onclick = async () => {
    try {
      await navigator.clipboard.writeText(md())
      mMd.textContent = tx('Copied')
    } catch (e) {}
  }
  const mCsv = get('mCsv')
  if (mCsv)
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
        mCsv.textContent = tx('Copied')
      } catch (e) {}
    }
}

function settingsPopoverOpts(d: Day) {
  return {
    id: 'settings',
    label: t('settingsTitle'),
    width: 380,
    maxHeight: 620,
    className: 'tpop-settings',
    html: settingsHTML(d),
  }
}

function mountSettings(pop: HTMLElement, d: Day, anchor: HTMLElement | null) {
  bindSettingsPrefs(pop, d, anchor)
  bindSettingsActions(pop, d, anchor)
  bindSheetTabs<SetTab>(tab => {
    lastTab = tab
    pop.scrollTop = 0
  }, pop)
  repositionPopover()
}

function openSettingsForce(anchor?: HTMLElement | Event | null) {
  const d = D()
  const target = resolveAnchor(anchor, 'menuBtn')
  mountSettings(openPopover(target, settingsPopoverOpts(d)), d, target)
}

/** Open Settings, on the section last looked at unless `tab` names one. */
export function openSettings(anchor?: HTMLElement | Event | null, tab?: SetTab) {
  if (tab) lastTab = tab
  const d = D()
  const target = resolveAnchor(anchor, 'menuBtn')
  const pop = togglePopover(target, settingsPopoverOpts(d))
  if (!pop) return
  mountSettings(pop, d, target)
}

const vt = (i: Item) => (valueText(i) ? ' [' + valueText(i) + ']' : '')
export function md(d: Day = liveDay()) {
  const it = d.items,
    L = [
      '# ' + d.date + ' doneby',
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
