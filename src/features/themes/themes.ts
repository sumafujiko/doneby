// Collection: everything levels open, in four tabs. Themes (background, header and profile icon in one, each shown as a
// small working preview), Profile (icons and titles), Characters (wake and finish) and Levels (what opens when).
import { AVATARS, avatarSVG, effectiveAvatarId, isAvatarUnlocked } from '../../core/avatars'
import { LOOKS, effectiveLook, isLookUnlocked, lookById, type LookDef } from '../../core/looks'
import {
  effectiveSpriteId,
  isSpriteUnlocked,
  spritesForSlot,
  type SpriteDef,
  type SpriteSlot,
} from '../../core/sprites'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { esc } from '../../core/util'
import { LEVEL_UNLOCKS, RANK_TITLES, isRankTitleUnlocked, nextUnlockAfter } from '../../core/xp'
import { mountSprite, playSprite } from '../../fx/sprite'
import { paintAccountFace } from '../account/account'
import { tx } from '../settings/lang'
import { applyTheme } from '../settings/theme'
import { repositionPopover, resolveAnchor, togglePopover } from '../sheets/popover'
import { bindPressGroup, bindSheetTabs } from '../sheets/sheet'
import { playCapSprite, syncCapSprites } from '../spine/caps'
import { showNote } from '../spine/rowfx'
import { getSpriteArt } from '../spine/sprites'
import { currentXP, isUnlockAll } from '../xp/xp'
import { plateHTML, paintLooks } from './plate'

export type CollectionTab = 'looks' | 'profile' | 'chars' | 'levels'
const TABS: readonly [CollectionTab, string][] = [
  ['looks', 'Themes'],
  ['profile', 'Profile'],
  ['chars', 'Characters'],
  ['levels', 'Levels'],
]
let lastTab: CollectionTab = 'looks'

const lockTag = (req: number, open: boolean) =>
  req > 1
    ? '<span class="ttlock' + (open ? ' open' : '') + '">' + (open ? '' : LOCK) + 'LV ' + req + '</span>'
    : ''
/** A padlock of square pixels. */
const LOCK =
  '<svg class="pxLock" viewBox="0 0 7 8" shape-rendering="crispEdges" aria-hidden="true"><path d="M1 3V1h1V0h3v1h1v2h1v5H0V3zm1 0h3V1H2z"/></svg>'

/** A theme as it really looks: its top bar with your own icon, its background, a few tasks, and its name. */
function lookCardHTML(l: LookDef, active: string, level: number, unlockAll: boolean) {
  const face = effectiveAvatarId(S.set.avatar, level, unlockAll),
    open = isLookUnlocked(l.id, level, unlockAll),
    leaf = (side: string, tier: string, text: string) =>
      '<i class="lcRow ' + side + '" style="--tier:var(--tier-' + tier + ')"><b>' + esc(text) + '</b></i>'
  return (
    '<button type="button" class="lookCard previewLook' +
    (open ? '' : ' locked') +
    '" data-look="' +
    l.id +
    '" aria-pressed="' +
    (l.id === active) +
    '"' +
    (open ? '' : ' aria-disabled="true"') +
    '><span class="lcTop lookHead" aria-hidden="true"><canvas data-art="banner"></canvas><span class="lcIcon">' +
    (face ? avatarSVG(face) : '') +
    '</span><span class="lcTime">18<em>:</em>30</span></span>' +
    '<span class="lcBody" aria-hidden="true"><canvas data-art="back"></canvas><span class="lcTree">' +
    leaf('L', 'steady', tx('Walk')) +
    leaf('R', 'anchor', tx('Deep work')) +
    leaf('L', 'keystone', tx('Reading')) +
    '</span></span>' +
    '<span class="lcName"><b>' +
    esc(tx(l.name)) +
    '</b><small>' +
    esc(tx(l.blurb)) +
    '</small>' +
    (l.id === active ? '<em class="lcOn">' + esc(tx('In use')) + '</em>' : lockTag(l.unlockLevel, open)) +
    '</span></button>'
  )
}

function spriteCardHTML(s: SpriteDef, activeId: string, level: number, unlockAll: boolean) {
  const unlocked = isSpriteUnlocked(s.id, level, unlockAll)
  const req = s.unlockLevel > 1 ? s.unlockLevel : 0
  const badge = req ? '<span class="ttlock' + (unlocked ? ' open' : '') + '">LV ' + req + '</span>' : ''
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
    '" aria-hidden="true"></span><span class="sprMeta">' +
    badge +
    '</span></span><span class="ttn"><b>' +
    esc(tx(s.name)) +
    '</b><small>' +
    esc(tx(s.blurb)) +
    '</small></span></button>'
  )
}

const lab = (text: string) => '<div class="lab">' + esc(tx(text)) + '</div>'

function looksHTML(level: number, unlockAll: boolean) {
  const active = effectiveLook(S.set.look, level, unlockAll).id
  return (
    '<p class="hint colHint">' +
    esc(tx('A theme changes the background and the header. Your profile icon stays as it is.')) +
    '</p><div class="lookGrid" id="lookGrid">' +
    LOOKS.map(l => lookCardHTML(l, active, level, unlockAll)).join('') +
    '</div>'
  )
}

function profileHTML(level: number, unlockAll: boolean) {
  const avId = effectiveAvatarId(S.set.avatar, level, unlockAll)
  return (
    lab('profile icons · replaces Google photo') +
    '<div class="avGrid" id="avGrid">' +
    '<button type="button" class="avCard" data-av="google" aria-pressed="' +
    !avId +
    '"><span class="avCircle avDef" aria-hidden="true">' +
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="5" y="2" width="6" height="6" fill="currentColor"/><rect x="4" y="9" width="8" height="1" fill="currentColor"/><rect x="2" y="10" width="12" height="4" fill="currentColor"/></svg>' +
    '</span><span class="avName">' +
    esc(tx('Google / default')) +
    '</span></button>' +
    AVATARS.map(a => {
      const unlocked = isAvatarUnlocked(a.id, level, unlockAll)
      return (
        '<button type="button" class="avCard' +
        (unlocked ? '' : ' locked') +
        '" data-av="' +
        a.id +
        '" data-lv="' +
        a.unlockLevel +
        '" aria-pressed="' +
        (avId === a.id) +
        '"' +
        (unlocked ? '' : ' aria-disabled="true"') +
        '><span class="avCircle" aria-hidden="true">' +
        avatarSVG(a.id) +
        '</span><span class="avName">' +
        esc(tx(a.name)) +
        '</span>' +
        lockTag(a.unlockLevel, unlocked) +
        '</button>'
      )
    }).join('') +
    '</div>' +
    lab('rank titles') +
    '<div class="titleGrid" id="titleGrid">' +
    RANK_TITLES.map(rt => {
      const unlocked = isRankTitleUnlocked(rt.id, level, unlockAll)
      const active = S.set.rankTitle === rt.id || (!S.set.rankTitle && rt.id === 'starter' && level < 5)
      return (
        '<button type="button" class="titleBtn' +
        (unlocked ? '' : ' locked') +
        '" data-rt="' +
        rt.id +
        '" data-lv="' +
        rt.unlockLevel +
        '" aria-pressed="' +
        active +
        '"' +
        (unlocked ? '' : ' aria-disabled="true"') +
        '><b>' +
        esc(tx(rt.name)) +
        '</b>' +
        lockTag(rt.unlockLevel, unlocked) +
        '</button>'
      )
    }).join('') +
    '</div>'
  )
}

function charsHTML(level: number, unlockAll: boolean) {
  const grid = (slot: SpriteSlot, id: string, saved?: string) =>
    '<div class="sprGrid" id="' +
    id +
    '">' +
    spritesForSlot(slot)
      .map(s => spriteCardHTML(s, effectiveSpriteId(slot, saved, level, unlockAll), level, unlockAll))
      .join('') +
    '</div>'
  return (
    lab('wake sprites · top of your spine') +
    grid('wake', 'sprWakeGrid', S.set.wakeSprite) +
    lab('finish sprites · bottom of your spine') +
    grid('finish', 'sprFinishGrid', S.set.finishSprite)
  )
}

function levelsHTML(level: number, unlockAll: boolean) {
  const nextU = nextUnlockAfter(level)
  return (
    '<div class="roadList">' +
    LEVEL_UNLOCKS.map(u => {
      const done = unlockAll || level >= u.level
      return (
        '<div class="roadRow' +
        (done ? ' done' : '') +
        (u.milestone ? ' mile' : '') +
        (u === nextU ? ' next' : '') +
        '"><span class="roadLv">LV ' +
        u.level +
        '</span><span class="roadItems">' +
        esc(u.items.map(x => tx(x)).join(' · ')) +
        '</span><span class="roadMark">' +
        (done ? '✓' : LOCK) +
        '</span></div>'
      )
    }).join('') +
    '</div>'
  )
}

function nextHTML() {
  const xp = currentXP(),
    nextU = nextUnlockAfter(xp.level)
  if (!nextU) return ''
  return (
    '<p class="colNext">' +
    tx('Next at LV {n}', { n: nextU.level }) +
    ': <b>' +
    esc(nextU.items.map(x => tx(x)).join(' · ')) +
    '</b> <span>' +
    tx('{n} XP to level {m}', { n: Math.max(0, xp.nextLevelXp - xp.xp), m: xp.level + 1 }) +
    '</span></p>'
  )
}

function collectionHTML(tab: CollectionTab) {
  const { level } = currentXP(),
    all = isUnlockAll(),
    body = { looks: looksHTML, profile: profileHTML, chars: charsHTML, levels: levelsHTML }
  return (
    plateHTML() +
    nextHTML() +
    '<div class="addtabs colTabs" role="tablist" aria-label="' +
    tx('Collection') +
    '">' +
    TABS.map(
      ([id, label]) =>
        '<button type="button" role="tab" data-tab="' +
        id +
        '" aria-selected="' +
        (tab === id) +
        '" aria-controls="col-' +
        id +
        '" tabindex="' +
        (tab === id ? 0 : -1) +
        '">' +
        esc(tx(label)) +
        '</button>',
    ).join('') +
    '</div>' +
    TABS.map(
      ([id]) =>
        '<div class="addpanel" id="col-' +
        id +
        '"' +
        (tab === id ? '' : ' hidden') +
        '>' +
        body[id](level, all) +
        '</div>',
    ).join('')
  )
}

function mountSpritePreviews(pop: HTMLElement) {
  pop.querySelectorAll<HTMLElement>('.sprPrev[data-prev-sprite]').forEach(el => {
    const id = el.dataset.prevSprite!
    const slot = (el.dataset.prevSlot === 'finish' ? 'finish' : 'wake') as SpriteSlot
    mountSprite(el, getSpriteArt(id, slot))
  })
}

/** What is closed says when it opens. */
const closed = (b: HTMLElement, req?: number) => {
  if (!b.classList.contains('locked')) return false
  showNote(tx('Opens at level {n}', { n: req ?? b.dataset.lv ?? '' }))
  return true
}

function bindCollection(pop: HTMLElement) {
  bindSheetTabs<CollectionTab>(next => {
    lastTab = next
    requestAnimationFrame(() => {
      paintLooks(pop)
      pop.scrollTop = 0
      repositionPopover()
    })
  }, pop)
  mountSpritePreviews(pop)
  requestAnimationFrame(() => paintLooks(pop))

  bindPressGroup(
    '#lookGrid button',
    b => {
      const l = lookById(b.dataset.look)!
      if (closed(b, l.unlockLevel)) return false
      pickLook(l)
      redraw(pop)
      return false
    },
    pop,
  )

  const bindSpriteSlot = (sel: string, slot: SpriteSlot) => {
    bindPressGroup(
      sel,
      b => {
        if (closed(b)) return false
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
      if (closed(b)) return false
      const id = b.dataset.av!
      if (id === 'google') delete S.set.avatar
      else S.set.avatar = id
      saveSet()
      paintAccountFace()
      redrawPlate(pop)
    },
    pop,
  )

  bindPressGroup(
    '#titleGrid button',
    b => {
      if (closed(b)) return false
      S.set.rankTitle = b.dataset.rt!
      saveSet()
      redrawPlate(pop)
    },
    pop,
  )
}

/** Put a theme on: background and header. The profile icon is the person's own choice and stays. A background of Play picked before gives way to it. */
function pickLook(l: LookDef) {
  S.set.look = l.id
  delete S.set.playBg
  applyTheme()
  saveSet()
}

function redraw(pop: HTMLElement) {
  const top = pop.scrollTop
  pop.innerHTML = collectionHTML(lastTab)
  bindCollection(pop)
  pop.scrollTop = top
  pop.querySelector<HTMLElement>('.lookCard[aria-pressed="true"]')?.focus({ preventScroll: true })
}
function redrawPlate(pop: HTMLElement) {
  const old = pop.querySelector('.plate')
  if (!old) return
  old.outerHTML = plateHTML()
  paintLooks(pop)
}

/** Open Collection on one of its tabs. */
export function openCollection(anchor?: HTMLElement | null, tab: CollectionTab = lastTab) {
  lastTab = tab
  const pop = togglePopover(resolveAnchor(anchor, 'collectionBtn'), {
    id: 'collection',
    label: tx('Collection'),
    width: 760,
    maxHeight: 820,
    className: 'tpop-collection',
    html: collectionHTML(tab),
  })
  if (!pop) return
  bindCollection(pop)
  repositionPopover()
}
