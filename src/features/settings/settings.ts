// Settings as a fifth tab (game-menu layout):
// Desktop: vertical section rail on the left, content on the right.
// Phone: vertical list of sections that swishes horizontally into each section.
// My data lives directly inside the "My data" section (no full-screen overlay underneath).
import { AVATARS, avatarSVG, effectiveAvatarId } from '../../core/avatars'
import { GAPS, RESTS, STARTER } from '../../core/content'
import { LANGS, type Lang } from '../../core/i18n'
import { moduleIdOf, valueText } from '../../core/modules'
import { D, DATE, fromTpl, gap, isRep, liveDay, restDef, title, viewDate } from '../../core/plan'
import { itemToTemplate } from '../../core/plans'
import { S } from '../../core/state'
import { CITIES } from '../../core/sun'
import { save, saveSet, switchViewDate } from '../../core/store'
import { eur, hm, parseClock } from '../../core/time'
import { AUTO_SIDES, autoSideId, type AutoSide } from '../../core/timeline'
import type { Day, Item, Settings, SoundPack } from '../../core/types'
import { $, esc, q } from '../../core/util'
import { effectiveLook } from '../../core/looks'
import { PX_CHECK } from '../../fx/icons'
import { tileArt, type TileArt } from '../../fx/tileArt'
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
import { armClick, bindPressGroup, box, closeSheet, swatchRow } from '../sheets/sheet'
import {
  buttonSays,
  letterArt,
  minutesArt,
  pickTiles,
  tile,
  tileInfo,
  toggleTile,
  toggleTileInfo,
} from '../sheets/tile'
import { infoIcon } from '../infoTip'
import { stopRest, stopTimer } from '../spine/actions'
import { renderCaps, syncCapSprites } from '../spine/caps'
import { showNote } from '../spine/rowfx'
import { bindSyncSection, onSyncChange, syncInfo, syncSectionHTML, warmSignIn } from '../sync/sync'
import { backRow, bindBackRow, isBlack } from '../themes/backdrop'
import { rarityLegend } from '../themes/rarity'
import { paintLooks, plateHTML } from '../themes/plate'
import { openCollection } from '../themes/themes'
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

const lab = (text: string, tip = '') => '<div class="lab">' + esc(text) + infoIcon(tip) + '</div>'
/** One question and its answer; `wide` takes the whole row. */
const grp = (name: string, more: string, body: string, wide = false) =>
  '<section class="setGrp' +
  (wide ? ' wide' : '') +
  '">' +
  (name ? lab(name, more) : '') +
  body +
  '</section>'
const stack = (...tiles: string[]) => '<div class="setStack">' + tiles.join('') + '</div>'

function accountHTML() {
  return (
    grp(
      '',
      '',
      plateHTML() +
        stack(
          tileInfo(
            'mCol',
            'account',
            tx('Profile & avatar'),
            tx('your icon, your title and what your level opens'),
          ),
        ),
    ) + grp('', '', syncSectionHTML())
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
  pickTiles(
    'snd',
    SOUND_PACKS.map(([id, name]) => [
      id,
      tx(name),
      {
        html:
          '<span class="sndWave">' +
          WAVES[id].map(h => '<i style="height:' + h * 10 + '%"></i>').join('') +
          '</span>',
      },
    ]),
    activeSoundPack(),
  )
const LETTER: Record<Lang, string> = { en: 'A', ja: 'あ', de: 'Ä' }

function lookHTML() {
  const xp = currentXP(),
    avId = effectiveAvatarId(S.set.avatar, xp.level, isUnlockAll()) || AVATARS[0].id,
    look = effectiveLook(S.set.look, xp.level, isUnlockAll())
  return (
    grp('', '', tile('mThemes', { html: avatarSVG(look.avatar) }, tx('Themes'), tx(look.name), 'big')) +
    grp(
      '',
      '',
      tileInfo(
        'mColl',
        { html: avatarSVG(avId) },
        tx('Collection'),
        tx('your icon, your title and what your level opens'),
        'big',
      ),
    ) +
    grp(
      t('colourLab'),
      '',
      look.id === 'doneby'
        ? swatchRow('sw')
        : '<p class="hint">' +
            esc(tx('{theme} has its own colours. With done/by you choose one.', { theme: tx(look.name) })) +
            '</p>',
    ) +
    grp(tx('background of Play'), tx('only while you play'), backRow('bk')) +
    grp(
      t('appearanceLab'),
      '',
      pickTiles(
        'sc',
        [
          ['system', tx('system'), 'system'],
          ['light', tx('light'), 'light'],
          ['dark', tx('dark'), 'dark'],
        ],
        S.set.scheme || 'system',
      ),
    ) +
    grp(
      t('animationsLab'),
      '',
      pickTiles(
        'mo',
        [
          ['smooth', tx('smooth'), 'smooth'],
          ['reduced', tx('reduced'), 'still'],
        ],
        S.set.motion || 'smooth',
      ),
    ) +
    grp(tx('Sound'), '', soundRow()) +
    grp(
      t('cardSidesLab'),
      '',
      pickTiles(
        'as',
        AUTO_SIDES.map(a => [
          a.id,
          tx(a.label),
          /left/i.test(a.id) ? 'left' : /right/i.test(a.id) ? 'right' : 'both',
        ]),
        autoSideId(S.set.autoSide),
      ),
    ) +
    grp(
      t('languageLab'),
      '',
      pickTiles(
        'ln',
        LANGS.map(l => [l.id, l.label, letterArt(LETTER[l.id])]),
        curLang(),
      ),
    ) +
    grp(tx('What the colours mean'), '', rarityLegend())
  )
}

function dayHTML() {
  const w = S.set.widgets || {}
  const time = (id: string, art: TileArt, text: string, v?: string) =>
    '<label class="tlBtn setTime"><span class="tlArt" aria-hidden="true">' +
    tileArt(art) +
    '</span><b>' +
    esc(text) +
    '</b><input class="tin" id="' +
    id +
    '" ' +
    clockAttrs() +
    ' value="' +
    (v || '') +
    '"></label>'
  const mins = (id: string, all: readonly number[], on: number) =>
    pickTiles(
      id,
      all.map(n => [n, tx('{n} min', { n }), minutesArt(n)]),
      on,
    )
  return (
    grp(
      tx('your usual day'),
      '',
      '<div class="setTimes">' +
        time('sWake', 'wake', tx('usual wake-up'), S.set.wakeTime) +
        time('sBed', 'dark', tx('usual bedtime'), S.set.bedtime) +
        '</div>',
    ) +
    grp(
      tx('nearest city'),
      tx('for sunrise and sunset'),
      '<label class="tlBtn setCity"><span class="tlArt" aria-hidden="true">' +
        tileArt('city') +
        '</span><select class="tin" id="sCity" aria-label="' +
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
        '</select></label>',
    ) +
    grp(t('allBreaksLab'), '', mins('gG', GAPS, gap())) +
    grp(t('restBetweenLab'), tx('a task can set its own'), mins('gR', RESTS, restDef())) +
    grp(
      tx('switch on or off'),
      '',
      '<div class="setTwo">' +
        toggleTileInfo(
          'wNt',
          'bell',
          notifyOn(),
          tx('Done by, now and next as a notification'),
          notifyLimit(),
        ) +
        toggleTile('wW', 'wake', S.set.wake !== false, tx('Track my wake-up time')) +
        toggleTile('wN', 'dusk', S.set.sky !== false, tx('Darken tasks after sunset')) +
        toggleTile('wL', 'link', w.links !== false, tx('Reading links')) +
        toggleTile('wC', 'coffee', w.coffee === true, tx('Coffee counter')) +
        '</div>',
      true,
    )
  )
}

function plansHTML(d: Day) {
  return (
    grp(
      tx('plan with an AI'),
      '',
      stack(
        tileInfo(
          'mSetup',
          'robot',
          sl('Set up your AI'),
          sl('one-time guide for ChatGPT, Claude, Gemini or Other'),
        ),
        tileInfo(
          'mAsk',
          'copy',
          tx('Copy the instructions'),
          tx('with your activities and the plan so far: paste it into any AI'),
        ),
        tileInfo('mImp', 'bring', tx('Import a plan'), tx('an AI’s answer, an exported day or a backup')),
      ),
    ) +
    grp(
      tx('use again'),
      '',
      stack(
        tileInfo(
          'mPlans',
          'saved',
          tx('Saved plans and groups'),
          tx('days and bundles of tasks to use again'),
        ),
        tileInfo('mMods', 'acts', tx('My activities'), tx('length, sets, size, details to track, links')),
        tileInfo('mSave', 'usual', tx('Save today as my usual day'), tx('one tap away on an empty day')),
      ),
    ) +
    grp(
      tx('today'),
      '',
      '<div class="setTwo">' +
        (d.startedAt
          ? tileInfo('mBack', 'back', tx('Back to planning'), tx('stops the clock, keeps what is done'))
          : '') +
        tile('mReset', 'reset', tx('Reset today'), tx('starts again empty · coffee and notes stay')) +
        '</div>',
      true,
    )
  )
}

function dataSectionHTML() {
  return (
    '<div id="setDataHost" class="wide"></div>' +
    grp(
      tx('copy today'),
      '',
      stack(
        tileInfo('mAI', 'robot', tx('Copy today for an AI'), tx('to talk about how it went')),
        tileInfo('mMd', 'text', tx('Copy today as text'), tx('to paste into a note or a message')),
        (S.set.widgets || {}).coffee === true ? tile('mCsv', 'coffee', tx('Copy the coffee log')) : '',
      ),
    ) +
    grp(
      tx('help'),
      '',
      stack(tileInfo('mTour', 'play', tx('Replay the first setup'), tx('just to look: nothing is saved'))) +
        '<details class="setDev"><summary>' +
        esc(tx('For testing')) +
        '</summary>' +
        stack(
          toggleTile('wD', 'tick', !!S.set.dev, tx('Tick tasks from the plan')),
          toggleTile('wU', 'key', isUnlockAll(), tx('Unlock all themes and characters')),
          tile('mStarter', 'sample', tx('Load the example day'), tx('replaces today')),
        ) +
        '</details>',
    )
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
  if (sec === 'day') return (S.set.wakeTime || '07:00') + ' → ' + (S.set.bedtime || '23:00')
  return ''
}

/** A way into a section: the same in the rail of a wide screen and in the list of a phone. */
const secTile = (id: SetSection, label: string, attrs: string) =>
  tile('', id, tx(label), sectionHint(id), 'setSec', ' data-sec="' + id + '"' + attrs)

function animatePane(pane: HTMLElement | null, dir: -1 | 0 | 1) {
  slideIn(pane, dir)
}

function bindSectionContent(root: HTMLElement, sec: SetSection, d: Day) {
  if (sec === 'account') {
    if (!syncInfo().user) warmSignIn()
    requestAnimationFrame(() => paintLooks(root))
    bindSyncSection(root)
    const col = byId(root, 'mCol')
    if (col) col.onclick = () => openCollection(col, 'profile')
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
    if (mt) mt.onclick = () => openCollection(mt, 'looks')
    const mc = byId(root, 'mColl')
    if (mc) mc.onclick = () => openCollection(mc, 'profile')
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
      if (sWake.validity?.badInput) {
        sWake.value = S.set.wakeTime || ''
        return showNote(tx('Use a 24h time like 07:30'))
      }
      const raw = sWake.value.trim()
      if (!raw) delete S.set.wakeTime
      else {
        const parsed = parseClock(raw)
        if (!parsed) {
          sWake.value = S.set.wakeTime || ''
          return showNote(tx('Use a 24h time like 07:30'))
        }
        sWake.value = sWake.defaultValue = S.set.wakeTime = parsed
      }
      saveSet()
    }
    const sBed = get<HTMLInputElement>('sBed')
    sBed.onchange = () => {
      if (sBed.validity?.badInput) {
        sBed.value = S.set.bedtime || ''
        return showNote(tx('Use a 24h time like 07:30'))
      }
      const raw = sBed.value.trim()
      if (!raw) delete S.set.bedtime
      else {
        const parsed = parseClock(raw)
        if (!parsed) {
          sBed.value = S.set.bedtime || ''
          return showNote(tx('Use a 24h time like 07:30'))
        }
        sBed.value = sBed.defaultValue = S.set.bedtime = parsed
      }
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
        buttonSays(mSave, esc(tx('Saved as my usual day')) + ' ' + PX_CHECK)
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
          buttonSays(mMd, esc(tx('Copied')) + ' ' + PX_CHECK)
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
          buttonSays(mCsv, esc(tx('Copied')) + ' ' + PX_CHECK)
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
        renderCaps()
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
      plateHTML() +
      '<nav class="setMenuList" aria-label="' +
      esc(tx('Settings')) +
      '">' +
      SECTIONS.map(([id, label]) => secTile(id, label, '')).join('') +
      '</nav></div>'

    el.querySelectorAll<HTMLButtonElement>('[data-sec]').forEach(btn => {
      btn.onclick = () => {
        if (!box.classList.contains('obBox')) closeSheet()
        const sec = btn.dataset.sec as SetSection
        activeSection = sec
        phoneSection = sec
        slideDir = 1
        draw()
        window.scrollTo({ top: 0, behavior: 'auto' })
      }
    })
    requestAnimationFrame(() => el && paintLooks(el))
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
      '<div class="setPane sec-' +
      curSec +
      '" id="setPane">' +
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
    SECTIONS.map(([id, label]) =>
      secTile(id, label, ' role="tab" aria-controls="setPane" aria-selected="' + (id === curSec) + '"'),
    ).join('') +
    '</div></aside>' +
    '<div class="setStage">' +
    '<header class="setStageHead"><h3>' +
    esc(tx(curLabel)) +
    '</h3></header>' +
    '<div class="setPane sec-' +
    curSec +
    '" id="setPane">' +
    sectionBodyHTML(curSec, d) +
    '</div></div></div>'

  const order = SECTIONS.map(s => s[0])
  el.querySelectorAll<HTMLButtonElement>('[data-sec]').forEach(btn => {
    btn.onclick = () => {
      const next = btn.dataset.sec as SetSection
      if (next === activeSection) return
      if (!box.classList.contains('obBox')) closeSheet()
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
  if (!box.classList.contains('obBox')) closeSheet()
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
