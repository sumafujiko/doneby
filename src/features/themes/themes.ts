// Theme Editor (edit mode & Settings): Structural architecture (Organic vs Mechanical pipes),
// Color skins (Terminal, Oak, Sakura, Glitch, Cedar, Signal, Nightfall), accent colour, light/dark,
// card sides, and rarity on/off — with a live pixel-art mini-tree preview.
import { finishBaseSVG, spineSVG } from '../../core/branch'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import {
  RARITIES,
  TREE_STYLES,
  TREE_THEMES,
  treeStyleId,
  treeThemeId,
  type TreeStyleId,
  type TreeThemeId,
} from '../../core/themes'
import { AUTO_SIDES, autoSideId, type AutoSide } from '../../core/timeline'
import type { Settings } from '../../core/types'
import { $, esc } from '../../core/util'
import { render } from '../render'
import { renderList, progBar } from '../spine/tree'
import { renderCaps } from '../spine/caps'
import { project } from '../../core/plan'
import { applyTheme } from '../settings/theme'
import { bindPressGroup, box, chipRow, closeSheet, openSheet, swatchRow } from '../sheets/sheet'

/** A compact live preview of a small tree/pipe using the active structural style, color skin, and rarity setting. */
function previewHTML(style: TreeStyleId, tree: TreeThemeId, rarityOn: boolean) {
  return (
    '<div class="tprev' +
    (rarityOn ? ' rarOn' : '') +
    '" id="tPrev" data-style="' +
    style +
    '" data-tree="' +
    tree +
    '" aria-label="Live preview of the tree theme">' +
    '<div class="tp-sky tp-dawn"><span></span><b>wake up</b></div>' +
    '<div class="tp-trunk"><span class="tp-spine" id="tpSpine" aria-hidden="true">' +
    spineSVG(136, style, 4, 8) +
    '</span>' +
    '<div class="tp-row L">' +
    '<div class="tp-leaf sm" data-tier="routine"><span class="tp-crn"></span><span class="tp-stem"></span><b>Breakfast</b><i>15m</i></div>' +
    '<span class="tp-node"></span>' +
    '</div>' +
    '<div class="tp-row R">' +
    '<span class="tp-node"></span>' +
    '<div class="tp-leaf md" data-tier="steady"><span class="tp-crn"></span><span class="tp-stem"></span><b>Walk</b><i>30m</i></div>' +
    '</div>' +
    '<div class="tp-row L">' +
    '<div class="tp-leaf lg" data-tier="keystone"><span class="tp-crn"></span><span class="tp-stem"></span><b>Reading</b><i>3×25m</i></div>' +
    '<span class="tp-node cur"></span>' +
    '</div>' +
    '<div class="tp-row R">' +
    '<span class="tp-node"></span>' +
    '<div class="tp-leaf md" data-tier="anchor"><span class="tp-crn"></span><span class="tp-stem"></span><b>Deep work</b><em>anchor</em></div>' +
    '</div>' +
    '</div>' +
    '<div class="tp-sky tp-dusk"><span></span><b>finish</b><span id="tpBase" aria-hidden="true">' +
    finishBaseSVG(style, 'tp-roots') +
    '</span></div>' +
    '</div>'
  )
}

function themesHTML(curStyle: TreeStyleId, curTree: TreeThemeId, rarOn: boolean, hasBack: boolean) {
  return (
    '<h4>Theme &amp; architecture</h4>' +
    previewHTML(curStyle, curTree, rarOn) +
    '<div class="lab">architecture · spine, branches, nodes &amp; base</div>' +
    '<div class="ttgrid" id="tsGrid">' +
    TREE_STYLES.map(
      s =>
        '<button class="ttcard" data-style="' +
        s.id +
        '" aria-pressed="' +
        (s.id === curStyle) +
        '"><span class="ttn"><b>' +
        esc(s.name) +
        '</b><small>' +
        esc(s.blurb) +
        '</small></span></button>',
    ).join('') +
    '</div>' +
    '<div class="lab">colour skin · applies to any architecture</div>' +
    '<div class="ttgrid" id="ttGrid">' +
    TREE_THEMES.map(
      t =>
        '<button class="ttcard" data-tree="' +
        t.id +
        '" aria-pressed="' +
        (t.id === curTree) +
        '"><span class="ttsw" aria-hidden="true">' +
        t.swatches.map(c => '<i style="background:' + c + '"></i>').join('') +
        '</span><span class="ttn"><b>' +
        esc(t.name) +
        '</b><small>' +
        esc(t.blurb) +
        '</small></span></button>',
    ).join('') +
    '</div>' +
    '<div class="lab">rarity tiers · default by leaf size, or override per module</div>' +
    '<div class="tg"><button id="tRar" aria-pressed="' +
    rarOn +
    '">Show rarity frames on the tree<i></i></button></div>' +
    '<div class="rleg" aria-label="Rarity tiers">' +
    RARITIES.map(
      r =>
        '<div class="rli" style="--tier:' +
        r.color +
        '"><span class="rlp" aria-hidden="true">' +
        '<b></b>'.repeat(r.pips) +
        '</span><b>' +
        esc(r.name) +
        '</b><small>' +
        esc(r.hint) +
        '</small></div>',
    ).join('') +
    '</div>' +
    '<div class="lab">app accent colour</div>' +
    swatchRow('tSw') +
    '<div class="lab">appearance</div>' +
    chipRow('tSc', ['system', 'light', 'dark'], S.set.scheme || 'system') +
    '<div class="lab">card sides · auto-organize done vs open leaves</div>' +
    chipRow(
      'tAs',
      AUTO_SIDES.map(a => a.id),
      autoSideId(S.set.autoSide),
      v => AUTO_SIDES.find(a => a.id === v)?.label || String(v),
    ) +
    '<div class="opts"><button class="p" id="tDone">' +
    (hasBack ? 'Back' : 'Done') +
    '</button></div>'
  )
}

function syncPreview() {
  const pv = $('tPrev')
  if (!pv) return
  const st = treeStyleId(S.set.treeStyle)
  pv.dataset.style = st
  pv.dataset.tree = treeThemeId(S.set.treeTheme)
  pv.classList.toggle('rarOn', !!S.set.rarity)
  const sp = document.getElementById('tpSpine')
  if (sp) sp.innerHTML = spineSVG(136, st, 4, 8)
  const bs = document.getElementById('tpBase')
  if (bs) bs.innerHTML = finishBaseSVG(st, 'tp-roots')
}

function bindThemesControls(onBack?: () => void) {
  bindPressGroup('#tsGrid button', b => {
    S.set.treeStyle = treeStyleId(b.dataset.style)
    applyTheme()
    saveSet()
    syncPreview()
    S.rowCache.clear()
    S.pendingRender = true
    renderList()
    renderCaps(project().end)
    requestAnimationFrame(progBar)
  })
  bindPressGroup('#ttGrid button', b => {
    S.set.treeTheme = treeThemeId(b.dataset.tree)
    applyTheme()
    saveSet()
    syncPreview()
  })
  $('tRar').onclick = () => {
    S.set.rarity = !S.set.rarity
    $('tRar').setAttribute('aria-pressed', String(S.set.rarity))
    applyTheme()
    saveSet()
    syncPreview()
    S.pendingRender = true
  }
  bindPressGroup('#tSw button', b => {
    S.set.theme = b.dataset.t!
    applyTheme()
    saveSet()
  })
  bindPressGroup('#tSc button', b => {
    S.set.scheme = b.dataset.v as Settings['scheme']
    applyTheme()
    saveSet()
  })
  bindPressGroup('#tAs button', b => {
    S.set.autoSide = autoSideId(b.dataset.v) as AutoSide
    saveSet()
    S.rowCache.clear()
    S.pendingRender = true
    renderList()
    render()
  })
  $('tDone').onclick = () => (onBack ? onBack() : closeSheet())
}

export function openThemes(onBack?: () => void) {
  const curStyle = treeStyleId(S.set.treeStyle)
  const curTree = treeThemeId(S.set.treeTheme)
  const rarOn = !!S.set.rarity
  box.innerHTML = themesHTML(curStyle, curTree, rarOn, !!onBack)
  openSheet()
  bindThemesControls(onBack)
}
