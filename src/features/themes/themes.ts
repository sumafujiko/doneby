// 3-tab Wardrobe Hub inside the anchored pixel thinking-box:
// Architecture (structural style, accent colour, appearance, card sides, baked-in rarity XP legend),
// Skins (colour palettes with XP level gates), and Collection (unlockable wake & finish pixel sprites).
import { isBlack } from './backdrop'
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
import { isStyleUnlocked, isThemeUnlocked } from '../../core/xp'
import { mountSprite, playSprite } from '../../fx/sprite'
import { render } from '../render'
import { tx } from '../settings/lang'
import { applyTheme } from '../settings/theme'
import { closePopover, openPopover, repositionPopover, resolveAnchor, togglePopover } from '../sheets/popover'
import { bindPressGroup, bindSheetTabs, chipRow, swatchRow } from '../sheets/sheet'
import { playCapSprite, renderCaps, syncCapSprites } from '../spine/caps'
import { getSpriteArt } from '../spine/sprites'
import { progBar, renderList } from '../spine/tree'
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
    ' · ' +
    esc(tx(xp.title)) +
    '</span><span class="txp-num">' +
    xp.xp +
    ' XP · ' +
    tx('{n} XP to level {m}', { n: toNext, m: xp.level + 1 }) +
    '</span></div>' +
    '<div class="txp-bar" role="progressbar" aria-valuenow="' +
    xp.pct +
    '" aria-valuemin="0" aria-valuemax="100"><i style="width:' +
    xp.pct +
    '%"></i></div>' +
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
    // ---- Tab 3: Collection (Sprites) ----
    '<div class="addpanel" id="wdSprites"' +
    (tab === 'sprites' ? '' : ' hidden') +
    '>' +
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
      renderList()
      renderCaps(project().end)
      requestAnimationFrame(progBar)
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
    '#tSw button',
    b => {
      S.set.theme = b.dataset.t!
      applyTheme()
      saveSet()
    },
    pop,
  )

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
      renderList()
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
