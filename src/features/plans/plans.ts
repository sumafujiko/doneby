// Phase 7: Saved reusable plans & tree groups sheet.
// Lets the user save today as a named day plan, load or append saved plans, and drop or build reusable tree groups.
import type { CardTpl, Day, Item } from '../../core/types'
import {
  STARTER_GROUPS,
  expandGroupTemplates,
  removeById,
  snapshotGroupFromItems,
  snapshotPlanFromDay,
  templateMinutes,
  upsertById,
  type SavedPlan,
  type TreeGroup,
} from '../../core/plans'
import { D, DATE, gap, mkFrom, restDef, title } from '../../core/plan'
import { S } from '../../core/state'
import { clearRest, clearTimer, save, saveSet } from '../../core/store'
import { hmin } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { advance, stopRest, stopTimer } from '../spine/actions'
import { closePopover, togglePopover } from '../sheets/popover'
import { armClick, bindSheetTabs, closeSheet, sheet } from '../sheets/sheet'

const savedPlans = (): SavedPlan[] => S.set.plans || []
const savedGroups = (): TreeGroup[] => S.set.groups || []
const allGroups = (): TreeGroup[] => savedGroups().concat(STARTER_GROUPS)

function insertTemplates(tpls: CardTpl[], afterId?: string) {
  const d = D(),
    used = new Set(d.items.map(i => i.id)),
    made = tpls.map(t => mkFrom(t, used)),
    at = afterId ? d.items.findIndex(i => i.id === afterId) : -1
  if (at >= 0) d.items.splice(at + 1, 0, ...made)
  else d.items.push(...made)
  S.justDone.add('')
  advance()
  save()
}

function replaceTodayWith(plan: SavedPlan) {
  const d = D(),
    keep = { coffee: d.coffee, wrap: d.wrap, brief: d.brief }
  S.day = Object.assign({ date: DATE }, keep) as Day
  if (plan.gap != null) S.day.gap = plan.gap
  const used = new Set<string>()
  S.day.items = plan.items.map(t => mkFrom(t, used))
  stopTimer()
  stopRest()
  clearTimer()
  clearRest()
  S.rowCache.clear()
  $('list').innerHTML = ''
  save()
}

function planCardHTML(p: SavedPlan, gMin: number, rMin: number) {
  const mins = templateMinutes(p.items, p.gap ?? gMin, rMin)
  const preview = p.items
    .slice(0, 5)
    .map(i => (i.ic ? esc(i.ic) + ' ' : '') + esc(i.t))
    .join(' · ')
  return (
    '<div class="pcard" data-id="' +
    esc(p.id) +
    '"><div class="pch"><b>' +
    (p.icon ? esc(p.icon) + ' ' : '') +
    esc(p.name) +
    '</b><span>' +
    p.items.length +
    ' ' +
    (p.items.length === 1 ? 'leaf' : 'leaves') +
    ' · ' +
    hmin(mins) +
    '</span></div><p class="pcp">' +
    preview +
    (p.items.length > 5 ? ' · +' + (p.items.length - 5) + ' more' : '') +
    '</p><div class="pca"><button class="p pload" data-id="' +
    esc(p.id) +
    '">Load</button><button class="papp" data-id="' +
    esc(p.id) +
    '">Append</button><button class="pdel" data-id="' +
    esc(p.id) +
    '" aria-label="Delete ' +
    esc(p.name) +
    '">✕</button></div></div>'
  )
}

function groupCardHTML(g: TreeGroup, gMin: number, rMin: number) {
  const mins = templateMinutes(g.items, gMin, rMin)
  const preview = g.items.map(i => (i.ic ? esc(i.ic) + ' ' : '') + esc(i.t)).join(' · ')
  return (
    '<div class="pcard" data-gid="' +
    esc(g.id) +
    '"><div class="pch"><b>' +
    (g.icon ? esc(g.icon) + ' ' : '') +
    esc(g.name) +
    (g.builtin ? ' <em class="pbi">starter</em>' : '') +
    '</b><span>' +
    g.items.length +
    ' leaves · ' +
    hmin(mins) +
    '</span></div><p class="pcp">' +
    preview +
    '</p><div class="pca"><button class="p gdrop" data-gid="' +
    esc(g.id) +
    '">+ Drop into today</button>' +
    (g.builtin
      ? ''
      : '<button class="gdel" data-gid="' +
        esc(g.id) +
        '" aria-label="Delete group ' +
        esc(g.name) +
        '">✕</button>') +
    '</div></div>'
  )
}

function plansTabHTML(vis: Item[], plans: SavedPlan[], gMin: number, rMin: number, active: boolean) {
  return (
    '<div class="addpanel" role="tabpanel" id="ppPlans" aria-labelledby="ptPlans"' +
    (active ? '' : ' hidden') +
    '>' +
    '<div class="lab">save today as a reusable plan</div>' +
    (vis.length
      ? '<div class="fld pfld"><input id="plIc" maxlength="4" placeholder="📋" aria-label="Plan icon"><input id="plNm" placeholder="e.g. Workday, Gym day, Weekend" aria-label="Plan name"></div>' +
        '<div class="opts"><button class="p" id="plSave">Save today (' +
        vis.length +
        ' ' +
        (vis.length === 1 ? 'leaf' : 'leaves') +
        ')</button></div>'
      : '<p class="hint">Add activities to today first, then save today as a reusable plan.</p>') +
    '<div class="lab">your saved plans</div>' +
    (plans.length
      ? '<div class="plistC">' + plans.map(p => planCardHTML(p, gMin, rMin)).join('') + '</div>'
      : '<p class="hint">No saved plans yet. Save today above to reuse it any morning.</p>') +
    '</div>'
  )
}

function groupsTabHTML(vis: Item[], groups: TreeGroup[], gMin: number, rMin: number, active: boolean) {
  return (
    '<div class="addpanel" role="tabpanel" id="ppGroups" aria-labelledby="ptGroups"' +
    (active ? '' : ' hidden') +
    '>' +
    '<div class="lab">drop a bundle of leaves into today</div>' +
    '<div class="plistC">' +
    groups.map(g => groupCardHTML(g, gMin, rMin)).join('') +
    '</div>' +
    '<div class="lab">create a tree group from today</div>' +
    (vis.length
      ? '<div class="fld pfld"><input id="grIc" maxlength="4" placeholder="🌿" aria-label="Group icon"><input id="grNm" placeholder="e.g. Morning routine, Study sprint" aria-label="Group name"></div>' +
        '<div class="gpick" id="gPick">' +
        vis
          .map(
            it =>
              '<label class="gchk"><input type="checkbox" value="' +
              esc(it.id) +
              '" checked><span>' +
              (it.ic ? esc(it.ic) + ' ' : '') +
              esc(title(it)) +
              '</span></label>',
          )
          .join('') +
        '</div><div class="opts"><button class="p" id="grSave">Save tree group</button></div>'
      : '<p class="hint">Add activities to today to bundle them into your own tree group.</p>') +
    '</div>'
  )
}

function visibleAnchor(el: HTMLElement | null): HTMLElement | null {
  if (!el || !el.isConnected) return null
  const r = el.getBoundingClientRect()
  if (r.width === 0 || r.height === 0) return null
  if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return null
  return el
}

function plansSheetHTML(
  tab: 'plans' | 'groups',
  vis: Item[],
  plans: SavedPlan[],
  groups: TreeGroup[],
  gMin: number,
  rMin: number,
  hasBack: boolean,
) {
  return (
    '<div class="addtabs" role="tablist" aria-label="Plans and tree groups">' +
    '<button role="tab" id="ptPlans" data-tab="plans" aria-selected="' +
    (tab === 'plans') +
    '" aria-controls="ppPlans" tabindex="' +
    (tab === 'plans' ? 0 : -1) +
    '">Saved plans (' +
    plans.length +
    ')</button>' +
    '<button role="tab" id="ptGroups" data-tab="groups" aria-selected="' +
    (tab === 'groups') +
    '" aria-controls="ppGroups" tabindex="' +
    (tab === 'groups' ? 0 : -1) +
    '">Tree groups (' +
    groups.length +
    ')</button>' +
    '</div>' +
    plansTabHTML(vis, plans, gMin, rMin, tab === 'plans') +
    groupsTabHTML(vis, groups, gMin, rMin, tab === 'groups') +
    '<div class="opts"><button id="cx">' +
    (hasBack ? '‹ Back' : 'Close') +
    '</button></div>'
  )
}

function bindPlanControls(root: HTMLElement, afterId: string | undefined, draw: () => void) {
  const saveBtn = root.querySelector<HTMLButtonElement>('#plSave')
  if (saveBtn) {
    saveBtn.onclick = () => {
      const nmEl = q<HTMLInputElement>('#plNm', root)
      const icEl = q<HTMLInputElement>('#plIc', root)
      const nm = nmEl.value.trim()
      if (!nm) {
        nmEl.focus()
        return
      }
      const entry = snapshotPlanFromDay(nm, D(), savedPlans(), icEl.value.trim())
      S.set.plans = upsertById(savedPlans(), entry)
      saveSet()
      draw()
      const b = root.querySelector<HTMLButtonElement>('#plSave')
      if (b) b.innerHTML = 'Saved "' + esc(entry.name) + '" ' + PX_CHECK
    }
  }
  root.querySelectorAll<HTMLElement>('.pload').forEach(b => {
    let armed = false
    b.onclick = () => {
      const p = savedPlans().find(x => x.id === b.dataset.id)
      if (!p) return
      const hasToday = D().items.some(i => i.status !== 'dropped' && !i.draft)
      if (hasToday && !armed) {
        armed = true
        b.textContent = 'Tap again · replace today'
        return
      }
      replaceTodayWith(p)
      S.pendingRender = true
      closePopover()
    }
  })
  root.querySelectorAll<HTMLElement>('.papp').forEach(b => {
    b.onclick = () => {
      const p = savedPlans().find(x => x.id === b.dataset.id)
      if (!p) return
      insertTemplates(p.items, afterId)
      S.pendingRender = true
      closePopover()
    }
  })
  root.querySelectorAll<HTMLElement>('.pdel').forEach(b =>
    armClick(b, 'Sure?', () => {
      S.set.plans = removeById(savedPlans(), b.dataset.id!)
      saveSet()
      draw()
    }),
  )
}

function bindGroupControls(root: HTMLElement, vis: Item[], afterId: string | undefined, draw: () => void) {
  root.querySelectorAll<HTMLElement>('.gdrop').forEach(b => {
    b.onclick = () => {
      const g = allGroups().find(x => x.id === b.dataset.gid)
      if (!g) return
      const curVis = D().items.filter(i => i.status !== 'dropped' && !i.draft)
      const anchor = afterId ? curVis.find(i => i.id === afterId) : curVis[curVis.length - 1]
      insertTemplates(expandGroupTemplates(g, anchor?.side), afterId)
      S.pendingRender = true
      closePopover()
    }
  })
  root.querySelectorAll<HTMLElement>('.gdel').forEach(b =>
    armClick(b, 'Sure?', () => {
      S.set.groups = removeById(savedGroups(), b.dataset.gid!)
      saveSet()
      draw()
    }),
  )
  const grSave = root.querySelector<HTMLButtonElement>('#grSave')
  if (grSave) {
    grSave.onclick = () => {
      const nmEl = q<HTMLInputElement>('#grNm', root)
      const icEl = q<HTMLInputElement>('#grIc', root)
      const nm = nmEl.value.trim()
      if (!nm) {
        nmEl.focus()
        return
      }
      const ids = new Set(
        [...root.querySelectorAll<HTMLInputElement>('#gPick input:checked')].map(i => i.value),
      )
      const picked = vis.filter(i => ids.has(i.id))
      if (!picked.length) return
      const g = snapshotGroupFromItems(nm, picked, savedGroups(), icEl.value.trim())
      S.set.groups = upsertById(savedGroups(), g)
      saveSet()
      draw()
    }
  }
}

export function openPlans(
  initialTab: 'plans' | 'groups' = 'plans',
  anchorOrAfter?: HTMLElement | string | null,
  opts?: string | { afterId?: string; onBack?: () => void },
) {
  const afterId =
    typeof anchorOrAfter === 'string' ? anchorOrAfter : typeof opts === 'string' ? opts : opts?.afterId
  const onBack = typeof opts === 'object' && opts ? opts.onBack : undefined
  const anchor =
    anchorOrAfter === undefined || typeof anchorOrAfter === 'string'
      ? visibleAnchor(document.getElementById('plnBtn'))
      : visibleAnchor(anchorOrAfter)

  if (!sheet.hidden) closeSheet()

  let tab: 'plans' | 'groups' = initialTab
  const vis = D().items.filter(i => i.status !== 'dropped' && !i.draft),
    gMin = gap(),
    rMin = restDef()

  const root = togglePopover(anchor, {
    id: 'plans-popover',
    label: 'Plans & tree groups',
    width: 420,
    maxHeight: 560,
    className: 'plansPop',
    html: plansSheetHTML(tab, vis, savedPlans(), allGroups(), gMin, rMin, !!onBack),
  })
  if (!root) return

  const bind = () => {
    bindSheetTabs<'plans' | 'groups'>(next => {
      tab = next
    }, root)
    bindPlanControls(root, afterId, draw)
    bindGroupControls(root, vis, afterId, draw)
    q('#cx', root).onclick = () => {
      if (onBack) {
        closePopover(false)
        onBack()
      } else {
        closePopover()
      }
    }
  }

  const draw = () => {
    root.innerHTML = plansSheetHTML(tab, vis, savedPlans(), allGroups(), gMin, rMin, !!onBack)
    bind()
  }

  bind()
}
