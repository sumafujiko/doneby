// Phase 5 Theme Editor (edit mode & Settings): app colour, light/dark, tree theme, and rarity on/off,
// with a live pixel-art preview of a small tree.
import { finishRootSVG } from '../../core/branch'
import { THEMES } from '../../core/content'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { RARITIES, TREE_THEMES, treeThemeId, type TreeThemeId } from '../../core/themes'
import { AUTO_SIDES, autoSideId, type AutoSide } from '../../core/timeline'
import type { Settings } from '../../core/types'
import { $, esc } from '../../core/util'
import { render } from '../render'
import { renderList } from '../spine/tree'
import { applyTheme } from '../settings/theme'
import { box, chipRow, closeSheet, openSheet } from '../sheets/sheet'

/** A compact live preview of a small tree using the active theme tokens and rarity setting. */
function previewHTML(tree: TreeThemeId, rarityOn: boolean) {
  return (
    '<div class="tprev' +
    (rarityOn ? ' rarOn' : '') +
    '" id="tPrev" data-tree="' +
    tree +
    '" aria-label="Live preview of the tree theme">' +
    '<div class="tp-sky tp-dawn"><span></span><b>wake up</b></div>' +
    '<div class="tp-trunk"><span class="tp-energy" aria-hidden="true"></span>' +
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
    '<div class="tp-sky tp-dusk"><span></span><b>finish</b>' +
    finishRootSVG('tp-roots') +
    '</div>' +
    '</div>'
  )
}

export function openThemes(onBack?: () => void) {
  const curTree = treeThemeId(S.set.treeTheme)
  const rarOn = !!S.set.rarity
  box.innerHTML =
    '<h4>Theme &amp; tree look</h4>' +
    previewHTML(curTree, rarOn) +
    '<div class="lab">tree theme</div>' +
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
    '<div class="sw" id="tSw">' +
    THEMES.map(
      t =>
        '<button data-t="' +
        t[0] +
        '" aria-pressed="' +
        (t[0] === S.set.theme) +
        '" aria-label="' +
        t[0] +
        '" style="--c:' +
        t[1] +
        '"><i></i>' +
        t[0] +
        '</button>',
    ).join('') +
    '</div>' +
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
    (onBack ? 'Back' : 'Done') +
    '</button></div>'
  openSheet()

  const syncPreview = () => {
    const pv = $('tPrev')
    if (!pv) return
    pv.dataset.tree = treeThemeId(S.set.treeTheme)
    pv.classList.toggle('rarOn', !!S.set.rarity)
  }

  box.querySelectorAll<HTMLElement>('#ttGrid button').forEach(
    b =>
      (b.onclick = () => {
        S.set.treeTheme = treeThemeId(b.dataset.tree)
        box
          .querySelectorAll<HTMLElement>('#ttGrid button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        applyTheme()
        saveSet()
        syncPreview()
      }),
  )

  $('tRar').onclick = () => {
    S.set.rarity = !S.set.rarity
    $('tRar').setAttribute('aria-pressed', String(S.set.rarity))
    applyTheme()
    saveSet()
    syncPreview()
    S.pendingRender = true
  }

  box.querySelectorAll<HTMLElement>('#tSw button').forEach(
    b =>
      (b.onclick = () => {
        S.set.theme = b.dataset.t!
        box
          .querySelectorAll<HTMLElement>('#tSw button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        applyTheme()
        saveSet()
      }),
  )

  box.querySelectorAll<HTMLElement>('#tSc button').forEach(
    b =>
      (b.onclick = () => {
        S.set.scheme = b.dataset.v as Settings['scheme']
        box
          .querySelectorAll<HTMLElement>('#tSc button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        applyTheme()
        saveSet()
      }),
  )

  box.querySelectorAll<HTMLElement>('#tAs button').forEach(
    b =>
      (b.onclick = () => {
        S.set.autoSide = autoSideId(b.dataset.v) as AutoSide
        box
          .querySelectorAll<HTMLElement>('#tAs button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        saveSet()
        S.rowCache.clear()
        S.pendingRender = true
        renderList()
        render()
      }),
  )

  $('tDone').onclick = () => (onBack ? onBack() : closeSheet())
}
