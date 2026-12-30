// Settings as a fifth tab (game-menu layout):
// Desktop: vertical section rail on the left, content on the right.
// Phone: vertical list of sections that swishes horizontally into each section.
// My data lives directly inside the "My data" section (no full-screen overlay underneath).
import { AVATARS, avatarSVG, effectiveAvatarId } from '../../core/avatars'
import { GAPS, RESTS, STARTER } from '../../core/content'
import { LANGS, type Lang } from '../../core/i18n'
import { moduleIdOf, valueText } from '../../core/modules'
import { D, DATE, fromTpl, gap, isRep, liveDay, project, restDef, title, viewDate } from '../../core/plan'
import { itemToTemplate } from '../../core/plans'
import { S } from '../../core/state'
import { CITIES } from '../../core/sun'
import { save, saveSet, switchViewDate } from '../../core/store'
import { eur, hm } from '../../core/time'
import { AUTO_SIDES, autoSideId, type AutoSide } from '../../core/timeline'
import type { Day, Item, Settings, SoundPack } from '../../core/types'
import { $, esc, q } from '../../core/util'
import { TREE_THEMES, treeThemeId } from '../../core/themes'
import { effectiveRankTitle, isThemeUnlocked } from '../../core/xp'
import { PX_CHECK } from '../../fx/icons'
import { slideIn } from '../../fx/slide'
import { SOUND_PACKS, activeSoundPack, playTaskDoneSound } from '../../fx/sound'
import { clockAttrs } from '../clock'
import { coffeeCSV } from '../coffee/coffee'
import { mountData, unmountData } from '../data/data'
import { copyPlanningPrompt, copyTodayForAI, openImport } from '../io/io'
import { addInside } from '../levels'
import { openModules } from '../modules/modules'
import { notifyLimit, notifyOn, toggleNotify } from '../now/notify'
import { openOnboarding } from '../onboarding/onboarding'
import { openPlans } from '../plans/plans'
import { drawTree, render } from '../render'
import { setScreen } from '../screens/screens'
import { openSetup } from '../setup/setup'
import { closePopover, openPopover, resolveAnchor } from '../sheets/popover'
import { armClick, bindPressGroup, chipRow, swatchRow } from '../sheets/sheet'
import { stopRest, stopTimer } from '../spine/actions'
import { renderCaps, syncCapSprites } from '../spine/caps'
import { bindSyncSection, onSyncChange, syncInfo, syncSectionHTML, warmSignIn } from '../sync/sync'
import { backRow, bindBackRow, isBlack } from '../themes/backdrop'
import { openCollection, openThemes } from '../themes/themes'
import { currentXP, isUnlockAll, setUnlockAll } from '../xp/xp'
import { curLang, t, tx } from './lang'
import { applyTheme } from './theme'

export type SetSection = 'account' | 'look' | 'day' | 'plans' | 'data'

const SECTIONS: readonly [SetSection, string][] = [
  ['account', 'Account & sync'],
  ['look', 'Look'],
  ['day', 'Day'],
  ['plans', 'Plans & AI'],
  ['data', 'My data'],
]

const SET_L: Record<string, [string, string]> = {
  'Set up your AI': ['AIを一度だけ設定する', 'Deine KI einrichten'],
  'one-time guide for ChatGPT, Claude, Gemini or Other': [
    'ChatGPT・Claude・Gemini向けの初期設定ガイド',
    'Einmalige Anleitung für ChatGPT, Claude, Gemini oder andere',
  ],
  Sync: ['同期', 'Sync'],
}
function sl(en: string): string {
  const lang = curLang()
  if (lang === 'ja') return SET_L[en]?.[0] || en
  if (lang === 'de') return SET_L[en]?.[1] || en
  return en
}

let el: HTMLElement | null = null
let activeSection: SetSection = 'look'
/** On phones (<720px), null shows the vertical menu list; a section ID shows that section's detail pane. */
let phoneSection: SetSection | null = null
let pendingDataFocus: 'export' | 'look' = 'look'
let slideDir: -1 | 0 | 1 = 0
let syncBound = false

const byId = <T extends HTMLElement = HTMLElement>(root: ParentNode, id: string) =>
  root.querySelector<T>('#' + id)

const isPhone = () => typeof matchMedia === 'function' && matchMedia('(max-width: 719px)').matches

/** Replace today's live day while preserving coffee, notes, and brief. */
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
  render()
}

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

const lab = (text: string, more = '') =>
  '<div class="lab">' + esc(text) + (more ? ' <small>· ' + esc(more) + '</small>' : '') + '</div>'
const toggle = (id: string, on: boolean, text: string) =>
  '<button type="button" id="' + id + '" aria-pressed="' + on + '">' + esc(text) + '<i></i></button>'
const act = (id: string, text: string, what = '') =>
  '<button type="button" id="' +
  id +
  '">' +
  esc(text) +
  (what ? '<small>' + esc(what) + '</small>' : '') +
  '</button>'

function accountHTML() {
  const { user } = syncInfo()
  const xp = currentXP()
  const rTitle = effectiveRankTitle(S.set.rankTitle, xp.level, isUnlockAll())
  const avId = effectiveAvatarId(S.set.avatar, xp.level, isUnlockAll())
  const avArt = avId
    ? '<span class="setAv avFill">' + avatarSVG(avId) + '</span>'
    : user?.photo
      ? '<span class="setAv avFill"><img src="' +
        esc(user.photo) +
        '" alt="" referrerpolicy="no-referrer"/></span>'
      : '<span class="setAv">' + esc((user?.label || 'D').slice(0, 1).toUpperCase()) + '</span>'
  return (
    '<div class="setProf">' +
    avArt +
    '<div class="setProfInfo"><b>' +
    esc(user ? user.label : tx('Not signed in')) +
    '</b><small>LV ' +
    xp.level +
    ' · ' +
    esc(tx(rTitle)) +
    ' · ' +
    xp.xp +
    ' XP</small></div>' +
    '<button type="button" class="setProfBtn" id="mCol">' +
    esc(tx('Profile & avatar')) +
    '</button></div>' +
    lab(sl('Sync')) +
    syncSectionHTML()
  )
}

/** Each sound drawn as the wave it is, 12 bars, 0 to 10 high. */
const WAVES: Record<SoundPack, number[]> = {
  chime: [10, 8, 9, 6, 7, 5, 5, 3, 4, 2, 2, 1],
  pixel: [4, 4, 4, 7, 7, 7, 10, 10, 10, 4, 4, 4],
  wood: [10, 6, 3, 1, 9, 5, 2, 1, 7, 4, 2, 1],
  mute: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
}
const soundRow = () =>
  '<div class="setSnd" id="snd">' +
  SOUND_PACKS.map(
    ([id, name]) =>
      '<button type="button" data-v="' +
      id +
      '" aria-pressed="' +
      (id === activeSoundPack()) +
      '"><span class="sndWave" aria-hidden="true">' +
      WAVES[id].map(h => '<i style="height:' + h * 10 + '%"></i>').join('') +
      '</span>' +
      esc(tx(name)) +
      '</button>',
  ).join('') +
  '</div>'
/** A way into another place: what is chosen there now, its name, and an arrow. */
const door = (id: string, name: string, art: string) =>
  '<button type="button" id="' +
  id +
  '"><span class="doorArt" aria-hidden="true">' +
  art +
  '</span><b>' +
  esc(name) +
  '</b><span class="doorGo" aria-hidden="true">›</span></button>'

function lookHTML() {
  const xp = currentXP(),
    saved = treeThemeId(S.set.treeTheme),
    themeId = isThemeUnlocked(saved, xp.level, isUnlockAll()) ? saved : 'terminal',
    theme = TREE_THEMES.find(x => x.id === themeId)!,
    avId = effectiveAvatarId(S.set.avatar, xp.level, isUnlockAll()) || AVATARS[0].id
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
    lab(tx('Sound')) +
    soundRow() +
    lab(t('cardSidesLab')) +
    chipRow(
      'as',
      AUTO_SIDES.map(a => a.id),
      autoSideId(S.set.autoSide),
      v => tx(AUTO_SIDES.find(a => a.id === v)?.label || String(v)),
    ) +
    '<div class="setDoors">' +
    door('mThemes', tx('Themes'), theme.swatches.map(c => '<i style="background:' + c + '"></i>').join('')) +
    door('mColl', tx('Collection'), avatarSVG(avId)) +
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

function dataSectionHTML() {
  return (
    '<div id="setDataHost"></div>' +
    '<div class="opts setExtraActs">' +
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

function sectionBodyHTML(sec: SetSection, d: Day): string {
  if (sec === 'account') return accountHTML()
  if (sec === 'look') return lookHTML()
  if (sec === 'day') return dayHTML()
  if (sec === 'plans') return plansHTML(d)
  return dataSectionHTML()
}

function sectionHint(sec: SetSection): string {
  if (sec === 'account') {
    const { user, status } = syncInfo()
    return user ? user.label + (status ? ' · ' + status : '') : tx('Not signed in')
  }
  if (sec === 'look') return LANGS.find(l => l.id === curLang())?.label || curLang()
  if (sec === 'day') return (S.set.wakeTime || '07:00') + ' → ' + (S.set.bedtime || '23:00')
  if (sec === 'plans') return tx('My activities')
  return tx('My data')
}

function animatePane(pane: HTMLElement | null, dir: -1 | 0 | 1) {
  slideIn(pane, dir)
}

function bindSectionContent(root: HTMLElement, sec: SetSection, d: Day) {
  if (sec === 'account') {
    if (!syncInfo().user) warmSignIn()
    bindSyncSection(root)
    const col = byId(root, 'mCol')
    if (col) col.onclick = () => openCollection(col)
    return
  }

  if (sec === 'look') {
    root.querySelectorAll<HTMLElement>('#ln button').forEach(
      b =>
        (b.onclick = () => {
          S.set.lang = b.dataset.v as Lang
          applyTheme()
          saveSet()
          S.rowCache.clear()
          render()
          draw()
        }),
    )
    bindPressGroup(
      '#sw button',
      b => {
        S.set.theme = b.dataset.t!
        applyTheme()
        saveSet()
      },
      root,
    )
    bindBackRow('bk', root)
    bindPressGroup(
      '#mo button',
      b => {
        S.set.motion = b.dataset.v as Settings['motion']
        applyTheme()
        saveSet()
      },
      root,
    )
    bindPressGroup(
      '#snd button',
      b => {
        const pack = b.dataset.v as SoundPack
        S.set.sound = pack
        saveSet()
        playTaskDoneSound(pack)
      },
      root,
    )
    bindPressGroup(
      '#as button',
      b => {
        S.set.autoSide = autoSideId(b.dataset.v) as AutoSide
        saveSet()
        S.rowCache.clear()
        drawTree()
        render()
      },
      root,
    )
    bindPressGroup(
      '#sc button',
      b => {
        S.set.scheme = b.dataset.v as Settings['scheme']
        if (isBlack() && S.set.scheme !== 'dark') delete S.set.playBg
        applyTheme()
        saveSet()
      },
      root,
    )
    const mt = byId(root, 'mThemes')
    if (mt) mt.onclick = () => openThemes(undefined, mt, 'arch')
    const mc = byId(root, 'mColl')
    if (mc) mc.onclick = () => openCollection(mc)
    return
  }

  if (sec === 'day') {
    const get = <T extends HTMLElement = HTMLElement>(id: string) => byId<T>(root, id)!
    const tg = (id: string, k: 'coffee' | 'links') => {
      const btn = get(id)
      btn.onclick = () => {
        S.set.widgets = Object.assign({ coffee: false, links: true }, S.set.widgets)
        S.set.widgets[k] = !S.set.widgets[k]
        btn.setAttribute('aria-pressed', String(S.set.widgets[k]))
        applyTheme()
        saveSet()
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
        render()
      },
      root,
    )
    bindPressGroup(
      '#gR button',
      b => {
        S.set.rest = +b.dataset.v!
        saveSet()
        S.rowCache.clear()
      },
      root,
    )
    get<HTMLSelectElement>('sCity').onchange = e => {
      const v = (e.target as HTMLSelectElement).value
      if (v) S.set.city = v
      else delete S.set.city
      saveSet()
      S.rowCache.clear()
    }
    const wN = get('wN')
    wN.onclick = () => {
      S.set.sky = S.set.sky === false
      wN.setAttribute('aria-pressed', String(S.set.sky))
      saveSet()
      S.rowCache.clear()
    }
    const sWake = get<HTMLInputElement>('sWake')
    sWake.onchange = () => {
      if (sWake.value) S.set.wakeTime = sWake.value
      else delete S.set.wakeTime
      saveSet()
    }
    const sBed = get<HTMLInputElement>('sBed')
    sBed.onchange = () => {
      if (sBed.value) S.set.bedtime = sBed.value
      else delete S.set.bedtime
      saveSet()
    }
    const wW = get('wW')
    wW.onclick = () => {
      S.set.wake = S.set.wake === false
      wW.setAttribute('aria-pressed', String(S.set.wake))
      saveSet()
    }
    return
  }

  if (sec === 'plans') {
    const bk = byId(root, 'mBack')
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
        render()
        draw()
      }
    const mReset = byId(root, 'mReset')
    if (mReset) armClick(mReset, tx('Tap again to reset today'), resetToday)
    const mSave = byId(root, 'mSave')
    if (mSave)
      mSave.onclick = () => {
        const ld = liveDay()
        S.set.day = ld.items
          .filter(i => i.status !== 'dropped' && !i.draft)
          .map(i => itemToTemplate({ ...i, t: title(i) }, undefined, ld.date))
        saveSet()
        mSave.innerHTML = esc(tx('Saved as my usual day')) + ' ' + PX_CHECK
      }
    const mAsk = byId(root, 'mAsk')
    if (mAsk) mAsk.onclick = () => copyPlanningPrompt(mAsk)
    const mSetup = byId(root, 'mSetup')
    if (mSetup) mSetup.onclick = () => openSetup()
    const mImp = byId(root, 'mImp')
    if (mImp) mImp.onclick = () => openImport()
    const mMods = byId(root, 'mMods')
    if (mMods) mMods.onclick = () => openModules()
    const mPlans = byId(root, 'mPlans')
    if (mPlans) mPlans.onclick = () => openPlans()
    return
  }

  if (sec === 'data') {
    const host = byId(root, 'setDataHost')
    if (host) mountData(host, pendingDataFocus)
    pendingDataFocus = 'look'
    const mAI = byId(root, 'mAI')
    if (mAI) mAI.onclick = () => copyTodayForAI(mAI)
    const mMd = byId(root, 'mMd')
    if (mMd)
      mMd.onclick = async () => {
        try {
          await navigator.clipboard.writeText(md())
          mMd.textContent = tx('Copied')
        } catch {}
      }
    const mCsv = byId(root, 'mCsv')
    if (mCsv)
      mCsv.onclick = async () => {
        const csv = await coffeeCSV()
        if (S.dl) {
          try {
            await S.dl.save({ filename: 'coffee log.csv', data: csv })
            return
          } catch {}
        }
        try {
          await navigator.clipboard.writeText(csv)
          mCsv.textContent = tx('Copied')
        } catch {}
      }
    const mTour = byId(root, 'mTour')
    if (mTour) mTour.onclick = () => openOnboarding({ replay: true })
    const wD = byId(root, 'wD')
    if (wD)
      wD.onclick = () => {
        S.set.dev = !S.set.dev
        wD.setAttribute('aria-pressed', String(S.set.dev))
        saveSet()
        S.rowCache.clear()
      }
    const wU = byId(root, 'wU')
    if (wU)
      wU.onclick = () => {
        const next = !isUnlockAll()
        setUnlockAll(next)
        wU.setAttribute('aria-pressed', String(next))
        applyTheme()
        syncCapSprites()
        S.rowCache.clear()
        renderCaps(project().end)
        drawTree()
      }
    const mStarter = byId(root, 'mStarter')
    if (mStarter)
      armClick(mStarter, tx('Tap again: this replaces today'), () => replaceToday(fromTpl(STARTER)))
  }
}

function draw() {
  if (!el || el.hidden) return
  unmountData()
  const d = D()
  const phone = isPhone()
  const dir = slideDir
  slideDir = 0

  if (phone && phoneSection === null) {
    el.innerHTML =
      '<div class="setWrap setPhoneMenu">' +
      '<header class="setHead"><h2><span class="acc">//</span> ' +
      esc(tx('Settings')) +
      '</h2></header>' +
      '<nav class="setMenuList" aria-label="' +
      esc(tx('Settings')) +
      '">' +
      SECTIONS.map(
        ([id, label]) =>
          '<button type="button" class="setMenuItem" data-sec="' +
          id +
          '"><span><b>' +
          esc(tx(label)) +
          '</b><small>' +
          esc(sectionHint(id)) +
          '</small></span><i aria-hidden="true">›</i></button>',
      ).join('') +
      '</nav></div>'

    el.querySelectorAll<HTMLButtonElement>('[data-sec]').forEach(btn => {
      btn.onclick = () => {
        const sec = btn.dataset.sec as SetSection
        activeSection = sec
        phoneSection = sec
        slideDir = 1
        draw()
        window.scrollTo({ top: 0, behavior: 'auto' })
      }
    })
    animatePane(el.querySelector<HTMLElement>('.setPhoneMenu'), dir)
    return
  }

  const curSec = phone ? phoneSection! : activeSection
  const curLabel = SECTIONS.find(s => s[0] === curSec)?.[1] || 'Settings'

  if (phone) {
    el.innerHTML =
      '<div class="setWrap setPhoneDetail">' +
      '<header class="setDetHead">' +
      '<button type="button" class="setBackBtn" id="setBackBtn">‹ ' +
      esc(tx('Back to Settings')) +
      '</button>' +
      '<h2>' +
      esc(tx(curLabel)) +
      '</h2>' +
      '</header>' +
      '<div class="setPane" id="setPane">' +
      sectionBodyHTML(curSec, d) +
      '</div></div>'

    const back = byId(el, 'setBackBtn')
    if (back)
      back.onclick = () => {
        up()
        window.scrollTo({ top: 0, behavior: 'auto' })
      }
    const pane = byId(el, 'setPane')!
    bindSectionContent(pane, curSec, d)
    animatePane(el.querySelector<HTMLElement>('.setPhoneDetail'), dir)
    return
  }

  // Desktop: game settings menu — vertical rail on the left, content on the right.
  el.innerHTML =
    '<div class="setWrap setDesk">' +
    '<aside class="setRail" aria-label="' +
    esc(tx('Settings')) +
    '">' +
    '<h2><span class="acc">//</span> ' +
    esc(tx('Settings')) +
    '</h2>' +
    '<div class="setNavList" role="tablist" aria-orientation="vertical">' +
    SECTIONS.map(
      ([id, label]) =>
        '<button type="button" role="tab" data-sec="' +
        id +
        '" aria-selected="' +
        (id === curSec) +
        '">' +
        esc(tx(label)) +
        '</button>',
    ).join('') +
    '</div></aside>' +
    '<div class="setStage">' +
    '<header class="setStageHead"><h3>' +
    esc(tx(curLabel)) +
    '</h3></header>' +
    '<div class="setPane" id="setPane">' +
    sectionBodyHTML(curSec, d) +
    '</div></div></div>'

  const order = SECTIONS.map(s => s[0])
  el.querySelectorAll<HTMLButtonElement>('[data-sec]').forEach(btn => {
    btn.onclick = () => {
      const next = btn.dataset.sec as SetSection
      if (next === activeSection) return
      slideDir = order.indexOf(next) > order.indexOf(activeSection) ? 1 : -1
      activeSection = next
      draw()
    }
  })
  const pane = byId(el, 'setPane')!
  bindSectionContent(pane, curSec, d)
  animatePane(pane, dir)
}

/** Phone: from a section back to the list of sections. */
function up() {
  phoneSection = null
  slideDir = -1
  draw()
}
addInside('settings', {
  depth: () => (isPhone() && phoneSection ? 1 : 0),
  up,
  name: () => tx('Settings'),
})

/** Mount & show the Settings screen (called by features/screens when Settings tab is active). */
export function showSettings() {
  if (!el) {
    el = document.createElement('section')
    el.id = 'settingsScreen'
    el.className = 'setScr'
    el.setAttribute('aria-label', t('settingsTitle'))
    q('main').prepend(el)
    let rt = 0
    addEventListener('resize', () => {
      clearTimeout(rt)
      rt = setTimeout(() => el && !el.hidden && draw(), 140)
    })
  }
  if (!syncBound) {
    syncBound = true
    onSyncChange(() => {
      if (
        el &&
        !el.hidden &&
        (isPhone() ? phoneSection === 'account' || phoneSection === null : activeSection === 'account')
      ) {
        draw()
      }
    })
  }
  const wasHidden = el.hidden
  el.hidden = false
  if (wasHidden || !el.innerHTML) draw()
}

export function hideSettings() {
  if (el && !el.hidden) {
    el.hidden = true
    unmountData()
  }
  phoneSection = null
}

/** Jump straight to the Settings tab, optionally focusing a specific section (e.g. avatar tap -> 'account'). */
export function openSettings(
  _anchor?: HTMLElement | Event | null,
  section?: SetSection,
  dataFocus: 'export' | 'look' = 'look',
) {
  closePopover(false)
  if (section) {
    activeSection = section
    phoneSection = section
    slideDir = 1
  } else {
    phoneSection = null
    slideDir = 0
  }
  pendingDataFocus = dataFocus
  if (S.screen === 'settings') {
    draw()
    window.scrollTo({ top: 0, behavior: S.RM ? 'auto' : 'smooth' })
    return
  }
  setScreen('settings')
  if (el && !el.hidden) draw()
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
