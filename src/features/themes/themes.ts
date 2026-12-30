// 3-tab Wardrobe Hub inside the anchored pixel thinking-box:
// Architecture (structural style, accent colour, appearance, card sides, baked-in rarity XP legend),
// Skins (colour palettes with XP level gates), and Collection (unlockable wake & finish pixel sprites).
import { backRow, bindBackRow, isBlack } from './backdrop'
import { AVATARS, avatarSVG, effectiveAvatarId, isAvatarUnlocked } from '../../core/avatars'
import { finishBaseSVG, spineSVG } from '../../core/branch'
import { project } from '../../core/plan'
import {
  effectiveSpriteId,
  isSpriteUnlocked,
  spritesForSlot,
  type SpriteDef,
  type SpriteSlot,
} from '../../core/sprites'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import {
  TREE_STYLES,
  TREE_THEMES,
  treeStyleId,
  treeThemeId,
  type TreeStyleId,
  type TreeThemeId,
} from '../../core/themes'
import { AUTO_SIDES, autoSideId, type AutoSide } from '../../core/timeline'
import type { Settings } from '../../core/types'
import { esc } from '../../core/util'
import {
  LEVEL_UNLOCKS,
  MAX_LEVEL,
  RANK_TITLES,
  effectiveRankTitle,
  isRankTitleUnlocked,
  isStyleUnlocked,
  isThemeUnlocked,
  nextUnlockAfter,
} from '../../core/xp'
import { paintAccountFace } from '../account/account'
import { mountSprite, playSprite } from '../../fx/sprite'
import { drawTree, render } from '../render'
import { tx } from '../settings/lang'
import { applyTheme } from '../settings/theme'
import { closePopover, openPopover, repositionPopover, resolveAnchor, togglePopover } from '../sheets/popover'
import { bindPressGroup, bindSheetTabs, chipRow, swatchRow } from '../sheets/sheet'
import { playCapSprite, renderCaps, syncCapSprites } from '../spine/caps'
import { getSpriteArt } from '../spine/sprites'
import { currentXP, isUnlockAll } from '../xp/xp'
import { rarityLegend } from './rarity'

export type WardrobeTab = 'arch' | 'skins' | 'sprites'
let lastTab: WardrobeTab = 'arch'

const THEME_LABELS: Record<string, string> = {
  terminal: 'Terminal',
  default: 'Destiny',
  organic: 'Organic',
  mechanical: 'Mechanical',
  sakura: 'Sakura',
  biolum: 'Biolum',
  obsidian: 'Obsidian',
}

function effectiveStyle(level: number, unlockAll: boolean): TreeStyleId {
  const saved = treeStyleId(S.set.treeStyle)
  return isStyleUnlocked(saved, level, unlockAll) ? saved : 'default'
}

function effectiveTree(level: number, unlockAll: boolean): TreeThemeId {
  const saved = treeThemeId(S.set.treeTheme)
  return isThemeUnlocked(saved, level, unlockAll) ? saved : 'terminal'
}

/** A compact live preview of a small tree/pipe using the active structural style, color skin, and baked-in rarity. */
function previewHTML(style: TreeStyleId, tree: TreeThemeId, hidden = false) {
  return (
    '<div class="tprev rarOn" id="tPrev" data-style="' +
    style +
    '" data-tree="' +
    tree +
    '" aria-label="' +
    tx('Live preview of the tree theme') +
    '"' +
    (hidden ? ' hidden' : '') +
    '>' +
    '<div class="tp-sky tp-dawn"><span></span><b>' +
    tx('wake up') +
    '</b></div>' +
    '<div class="tp-trunk"><span class="tp-spine" id="tpSpine" aria-hidden="true">' +
    spineSVG(136, style, 4, 8) +
    '</span>' +
    '<div class="tp-row L">' +
    '<div class="tp-leaf sm" data-tier="routine"><span class="tp-crn"></span><span class="tp-stem"></span><b>' +
    tx('Breakfast') +
    '</b><i>15m</i></div>' +
    '<span class="tp-node"></span>' +
    '</div>' +
    '<div class="tp-row R">' +
    '<span class="tp-node"></span>' +
    '<div class="tp-leaf md" data-tier="steady"><span class="tp-crn"></span><span class="tp-stem"></span><b>' +
    tx('Walk') +
    '</b><i>30m</i></div>' +
    '</div>' +
    '<div class="tp-row L">' +
    '<div class="tp-leaf lg" data-tier="keystone"><span class="tp-crn"></span><span class="tp-stem"></span><b>' +
    tx('Reading') +
    '</b><i>3×25m</i></div>' +
    '<span class="tp-node cur"></span>' +
    '</div>' +
    '<div class="tp-row R">' +
    '<span class="tp-node"></span>' +
    '<div class="tp-leaf md" data-tier="anchor"><span class="tp-crn"></span><span class="tp-stem"></span><b>' +
    tx('Deep work') +
    '</b><em>' +
    tx('anchor') +
    '</em></div>' +
    '</div>' +
    '</div>' +
    '<div class="tp-sky tp-dusk"><span></span><b>' +
    tx('finish') +
    '</b><span id="tpBase" aria-hidden="true">' +
    finishBaseSVG(style, 'tp-roots') +
    '</span></div>' +
    '</div>'
  )
}

function spriteCardHTML(s: SpriteDef, activeId: string, level: number, unlockAll: boolean) {
  const unlocked = isSpriteUnlocked(s.id, level, unlockAll)
  const req = s.unlockLevel > 1 ? s.unlockLevel : 0
  const badge = req ? '<span class="ttlock' + (unlocked ? ' open' : '') + '">LV ' + req + '</span>' : ''
  const themeTag = tx(THEME_LABELS[s.theme] || s.theme)
  return (
    '<button type="button" class="sprCard' +
    (unlocked ? '' : ' locked') +
    '" data-slot="' +
    s.slot +
    '" data-sprite="' +
    esc(s.id) +
    '" aria-pressed="' +
    (s.id === activeId) +
    '"' +
    (unlocked ? '' : ' disabled aria-disabled="true"') +
    '><span class="sprTop"><span class="sprPrev" data-prev-sprite="' +
    esc(s.id) +
    '" data-prev-slot="' +
    s.slot +
    '" aria-hidden="true"></span><span class="sprMeta"><span class="sprTheme">' +
    esc(themeTag) +
    '</span>' +
    badge +
    '</span></span><span class="ttn"><b>' +
    esc(tx(s.name)) +
    '</b><small>' +
    esc(tx(s.blurb)) +
    '</small></span></button>'
  )
}

function wardrobeHTML(tab: WardrobeTab, hasBack: boolean) {
  const xp = currentXP()
  const unlockAll = isUnlockAll()
  const curStyle = effectiveStyle(xp.level, unlockAll)
  const curTree = effectiveTree(xp.level, unlockAll)
  const wakeId = effectiveSpriteId('wake', S.set.wakeSprite, xp.level, unlockAll)
  const finishId = effectiveSpriteId('finish', S.set.finishSprite, xp.level, unlockAll)
  const avId = effectiveAvatarId(S.set.avatar, xp.level, unlockAll)
  const curTitle = effectiveRankTitle(S.set.rankTitle, xp.level, unlockAll)
  const nextU = nextUnlockAfter(xp.level)
  const toNext = Math.max(0, xp.nextLevelXp - xp.xp)

  const tabBtn = (id: WardrobeTab, panelId: string, label: string) =>
    '<button type="button" role="tab" data-tab="' +
    id +
    '" aria-selected="' +
    (tab === id) +
    '" aria-controls="' +
    panelId +
    '" tabindex="' +
    (tab === id ? 0 : -1) +
    '">' +
    label +
    '</button>'

  return (
    '<div class="txp" aria-label="' +
    tx('Level {n}', { n: xp.level }) +
    ' ' +
    esc(tx(xp.title)) +
    ', ' +
    xp.xp +
    ' XP">' +
    '<div class="txp-row"><span class="txp-lv">LV ' +
    xp.level +
    '/' +
    MAX_LEVEL +
    ' · ' +
    esc(tx(curTitle)) +
    '</span><span class="txp-num">' +
    xp.xp +
    ' XP · ' +
    (xp.level >= MAX_LEVEL
      ? esc(tx('MAX LEVEL'))
      : tx('{n} XP to level {m}', { n: toNext, m: xp.level + 1 })) +
    '</span></div>' +
    '<div class="txp-bar" role="progressbar" aria-valuenow="' +
    xp.pct +
    '" aria-valuemin="0" aria-valuemax="100"><i style="width:' +
    xp.pct +
    '%"></i></div>' +
    (nextU
      ? '<div class="txp-next">' +
        (nextU.milestone ? '★ ' : '') +
        tx('Next at LV {n}', { n: nextU.level }) +
        ': <b>' +
        esc(nextU.items.map(x => tx(x)).join(' · ')) +
        '</b></div>'
      : '') +
    '</div>' +
    '<div class="addtabs tabs3" role="tablist" aria-label="' +
    tx('Wardrobe sections') +
    '">' +
    tabBtn('arch', 'wdArch', tx('Tree style')) +
    tabBtn('skins', 'wdSkins', tx('Colours')) +
    tabBtn('sprites', 'wdSprites', tx('Collection')) +
    '</div>' +
    previewHTML(curStyle, curTree, tab === 'sprites') +
    // ---- Tab 1: Architecture ----
    '<div class="addpanel" id="wdArch"' +
    (tab === 'arch' ? '' : ' hidden') +
    '>' +
    '<div class="lab">' +
    tx('architecture · spine, branches, nodes & base') +
    '</div>' +
    '<div class="ttgrid" id="tsGrid">' +
    TREE_STYLES.map(s => {
      const unlocked = isStyleUnlocked(s.id, xp.level, unlockAll)
      const req = s.unlockLevel > 1 ? s.unlockLevel : 0
      const badge = req ? '<span class="ttlock' + (unlocked ? ' open' : '') + '">LV ' + req + '</span>' : ''
      return (
        '<button type="button" class="ttcard' +
        (unlocked ? '' : ' locked') +
        '" data-style="' +
        s.id +
        '" aria-pressed="' +
        (s.id === curStyle) +
        '"' +
        (unlocked ? '' : ' disabled aria-disabled="true"') +
        '><span class="ttn"><span class="tth"><b>' +
        esc(tx(s.name)) +
        '</b>' +
        badge +
        '</span><small>' +
        esc(tx(s.blurb)) +
        '</small></span></button>'
      )
    }).join('') +
    '</div>' +
    '<div class="lab">' +
    tx('app accent colour') +
    '</div>' +
    swatchRow('tSw') +
    '<div class="lab">' +
    tx('background of Play') +
    '</div>' +
    backRow('tBk') +
    '<div class="lab">' +
    tx('appearance') +
    '</div>' +
    chipRow('tSc', ['system', 'light', 'dark'], S.set.scheme || 'system', v => tx(String(v))) +
    '<div class="lab">' +
    tx('card sides · auto-organize done vs open tasks') +
    '</div>' +
    chipRow(
      'tAs',
      AUTO_SIDES.map(a => a.id),
      autoSideId(S.set.autoSide),
      v => tx(AUTO_SIDES.find(a => a.id === v)?.label || String(v)),
    ) +
    '<div class="lab">' +
    esc(tx('What the colours mean')) +
    '</div>' +
    rarityLegend() +
    '</div>' +
    // ---- Tab 2: Skins ----
    '<div class="addpanel" id="wdSkins"' +
    (tab === 'skins' ? '' : ' hidden') +
    '>' +
    '<div class="lab">' +
    tx('colour skin · applies to any architecture') +
    '</div>' +
    '<div class="ttgrid" id="ttGrid">' +
    TREE_THEMES.map(t => {
      const unlocked = isThemeUnlocked(t.id, xp.level, unlockAll)
      const req = t.unlockLevel > 1 ? t.unlockLevel : 0
      const badge = req ? '<span class="ttlock' + (unlocked ? ' open' : '') + '">LV ' + req + '</span>' : ''
      return (
        '<button type="button" class="ttcard' +
        (unlocked ? '' : ' locked') +
        '" data-tree="' +
        t.id +
        '" aria-pressed="' +
        (t.id === curTree) +
        '"' +
        (unlocked ? '' : ' disabled aria-disabled="true"') +
        '><span class="ttsw" aria-hidden="true">' +
        t.swatches.map(c => '<i style="background:' + c + '"></i>').join('') +
        '</span><span class="ttn"><span class="tth"><b>' +
        esc(tx(t.name)) +
        '</b>' +
        badge +
        '</span><small>' +
        esc(tx(t.blurb)) +
        '</small></span></button>'
      )
    }).join('') +
    '</div>' +
    '</div>' +
    // ---- Tab 3: Collection (Avatars, Titles, Sprites, Levels 1-50) ----
    '<div class="addpanel" id="wdSprites"' +
    (tab === 'sprites' ? '' : ' hidden') +
    '>' +
    '<div class="lab">' +
    tx('profile icons · replaces Google photo') +
    '</div>' +
    '<div class="avGrid" id="avGrid">' +
    '<button type="button" class="avCard" data-av="google" aria-pressed="' +
    !avId +
    '"><span class="avCircle avDef" aria-hidden="true">' +
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="5" y="2" width="6" height="6" fill="currentColor"/><rect x="4" y="9" width="8" height="1" fill="currentColor"/><rect x="2" y="10" width="12" height="4" fill="currentColor"/></svg>' +
    '</span><span class="avName">' +
    esc(tx('Google / default')) +
    '</span></button>' +
    AVATARS.map(a => {
      const unlocked = isAvatarUnlocked(a.id, xp.level, unlockAll)
      const req = a.unlockLevel > 1 ? a.unlockLevel : 0
      return (
        '<button type="button" class="avCard' +
        (unlocked ? '' : ' locked') +
        '" data-av="' +
        a.id +
        '" aria-pressed="' +
        (avId === a.id) +
        '"' +
        (unlocked ? '' : ' disabled aria-disabled="true"') +
        '><span class="avCircle" aria-hidden="true">' +
        avatarSVG(a.id) +
        '</span><span class="avName">' +
        esc(tx(a.name)) +
        '</span>' +
        (req ? '<span class="ttlock' + (unlocked ? ' open' : '') + '">LV ' + req + '</span>' : '') +
        '</button>'
      )
    }).join('') +
    '</div>' +
    '<div class="lab">' +
    tx('rank titles') +
    '</div>' +
    '<div class="titleGrid" id="titleGrid">' +
    RANK_TITLES.map(rt => {
      const unlocked = isRankTitleUnlocked(rt.id, xp.level, unlockAll)
      const active = S.set.rankTitle === rt.id || (!S.set.rankTitle && rt.id === 'starter' && xp.level < 5)
      return (
        '<button type="button" class="titleBtn' +
        (unlocked ? '' : ' locked') +
        '" data-rt="' +
        rt.id +
        '" aria-pressed="' +
        active +
        '"' +
        (unlocked ? '' : ' disabled aria-disabled="true"') +
        '><b>' +
        esc(tx(rt.name)) +
        '</b>' +
        (rt.unlockLevel > 1
          ? '<span class="ttlock' + (unlocked ? ' open' : '') + '">LV ' + rt.unlockLevel + '</span>'
          : '') +
        '</button>'
      )
    }).join('') +
    '</div>' +
    '<div class="lab">' +
    tx('wake sprites · top of your spine') +
    '</div>' +
    '<div class="sprGrid" id="sprWakeGrid">' +
    spritesForSlot('wake')
      .map(s => spriteCardHTML(s, wakeId, xp.level, unlockAll))
      .join('') +
    '</div>' +
    '<div class="lab">' +
    tx('finish sprites · bottom of your spine') +
    '</div>' +
    '<div class="sprGrid" id="sprFinishGrid">' +
    spritesForSlot('finish')
      .map(s => spriteCardHTML(s, finishId, xp.level, unlockAll))
      .join('') +
    '</div>' +
    '<details class="roadDetails"><summary>' +
    esc(tx('Levels 1–50 unlocks')) +
    ' (' +
    xp.level +
    '/' +
    MAX_LEVEL +
    ')</summary><div class="roadList">' +
    LEVEL_UNLOCKS.map(u => {
      const done = unlockAll || xp.level >= u.level
      return (
        '<div class="roadRow' +
        (done ? ' done' : '') +
        (u.milestone ? ' mile' : '') +
        '"><span class="roadLv">' +
        (u.milestone ? '★ ' : '') +
        'LV ' +
        u.level +
        '</span><span class="roadItems">' +
        esc(u.items.map(x => tx(x)).join(' · ')) +
        '</span><span class="roadMark">' +
        (done ? '✓' : '·') +
        '</span></div>'
      )
    }).join('') +
    '</div></details>' +
    '</div>' +
    '<div class="opts"><button type="button" class="p" id="tDone">' +
    tx(hasBack ? 'Back' : 'Done') +
    '</button></div>'
  )
}

function syncPreview(pop: HTMLElement) {
  const pv = pop.querySelector<HTMLElement>('#tPrev')
  if (!pv) return
  const xp = currentXP()
  const unlockAll = isUnlockAll()
  const st = effectiveStyle(xp.level, unlockAll)
  pv.dataset.style = st
  pv.dataset.tree = effectiveTree(xp.level, unlockAll)
  pv.classList.add('rarOn')
  const sp = pop.querySelector<HTMLElement>('#tpSpine')
  if (sp) sp.innerHTML = spineSVG(136, st, 4, 8)
  const bs = pop.querySelector<HTMLElement>('#tpBase')
  if (bs) bs.innerHTML = finishBaseSVG(st, 'tp-roots')
}

function mountSpritePreviews(pop: HTMLElement) {
  pop.querySelectorAll<HTMLElement>('.sprPrev[data-prev-sprite]').forEach(el => {
    const id = el.dataset.prevSprite!
    const slot = (el.dataset.prevSlot === 'finish' ? 'finish' : 'wake') as SpriteSlot
    mountSprite(el, getSpriteArt(id, slot))
  })
}

function bindWardrobe(pop: HTMLElement, onBack?: () => void) {
  bindSheetTabs<WardrobeTab>(next => {
    lastTab = next
    const pv = pop.querySelector<HTMLElement>('#tPrev')
    if (pv) pv.hidden = next === 'sprites'
    requestAnimationFrame(repositionPopover)
  }, pop)

  mountSpritePreviews(pop)

  bindPressGroup(
    '#tsGrid button',
    b => {
      if (b.hasAttribute('disabled') || b.classList.contains('locked')) return false
      S.set.treeStyle = treeStyleId(b.dataset.style)
      applyTheme()
      saveSet()
      syncPreview(pop)
      S.rowCache.clear()
      S.pendingRender = true
      renderCaps(project().end)
      drawTree()
    },
    pop,
  )

  bindPressGroup(
    '#ttGrid button',
    b => {
      if (b.hasAttribute('disabled') || b.classList.contains('locked')) return false
      S.set.treeTheme = treeThemeId(b.dataset.tree)
      applyTheme()
      saveSet()
      syncPreview(pop)
    },
    pop,
  )

  const bindSpriteSlot = (sel: string, slot: SpriteSlot) => {
    bindPressGroup(
      sel,
      b => {
        if (b.hasAttribute('disabled') || b.classList.contains('locked')) return false
        const id = b.dataset.sprite!
        if (slot === 'wake') S.set.wakeSprite = id
        else S.set.finishSprite = id
        saveSet()
        syncCapSprites()
        playCapSprite(slot)
        const prev = b.querySelector<HTMLElement>('.sprPrev')
        if (prev) playSprite(prev, getSpriteArt(id, slot))
      },
      pop,
    )
  }
  bindSpriteSlot('#sprWakeGrid button', 'wake')
  bindSpriteSlot('#sprFinishGrid button', 'finish')

  bindPressGroup(
    '#avGrid button',
    b => {
      if (b.hasAttribute('disabled') || b.classList.contains('locked')) return false
      const id = b.dataset.av!
      if (id === 'google') delete S.set.avatar
      else S.set.avatar = id
      saveSet()
      paintAccountFace()
    },
    pop,
  )

  bindPressGroup(
    '#titleGrid button',
    b => {
      if (b.hasAttribute('disabled') || b.classList.contains('locked')) return false
      S.set.rankTitle = b.dataset.rt!
      saveSet()
      const lvEl = pop.querySelector<HTMLElement>('.txp-lv')
      if (lvEl) {
        const xp = currentXP()
        lvEl.textContent =
          'LV ' +
          xp.level +
          '/' +
          MAX_LEVEL +
          ' · ' +
          tx(effectiveRankTitle(S.set.rankTitle, xp.level, isUnlockAll()))
      }
    },
    pop,
  )

  bindPressGroup(
    '#tSw button',
    b => {
      if (b.hasAttribute('disabled') || b.classList.contains('locked')) return false
      S.set.theme = b.dataset.t!
      applyTheme()
      saveSet()
    },
    pop,
  )

  bindBackRow('tBk', pop)

  bindPressGroup(
    '#tSc button',
    b => {
      S.set.scheme = b.dataset.v as Settings['scheme']
      if (isBlack() && S.set.scheme !== 'dark') delete S.set.playBg
      applyTheme()
      saveSet()
    },
    pop,
  )

  bindPressGroup(
    '#tAs button',
    b => {
      S.set.autoSide = autoSideId(b.dataset.v) as AutoSide
      saveSet()
      S.rowCache.clear()
      S.pendingRender = true
      drawTree()
      render()
    },
    pop,
  )

  const done = pop.querySelector<HTMLButtonElement>('#tDone')
  if (done) done.onclick = () => (onBack ? onBack() : closePopover(true))
}

export function openThemes(onBack?: () => void, anchor?: HTMLElement | null, initialTab?: WardrobeTab) {
  if (initialTab) lastTab = initialTab
  const target = resolveAnchor(anchor, 'menuBtn')
  const isCollectionLaunch = initialTab === 'sprites' && !onBack
  const opts = {
    id: 'wardrobe',
    label: tx(isCollectionLaunch ? 'Collection' : 'Themes'),
    width: 420,
    maxHeight: 620,
    className: 'tpop-wardrobe',
    html: wardrobeHTML(lastTab, !!onBack),
  }
  const pop = onBack ? openPopover(target, opts) : togglePopover(target, opts)
  if (!pop) return
  bindWardrobe(pop, onBack)
  repositionPopover()
}

/** Open the Wardrobe popover directly on the Collection tab (skins, themes & sprites). */
export function openCollection(anchor?: HTMLElement | null) {
  openThemes(undefined, anchor ?? document.getElementById('collectionBtn'), 'sprites')
}
