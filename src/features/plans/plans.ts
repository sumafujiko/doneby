// Saved reusable plans & tree groups popover.
// Lets the user save/load day plans, create & edit empty reusable tree groups (flat activities only),
// and group consecutive activities on the current day.
import { addAtEnd } from '../../core/addPlace'
import { startsNow } from '../../core/today'
import { sayPassed } from '../now/passed'
import { insideText } from '../details/details'
import type { CardTpl, Day, Item, Size } from '../../core/types'
import { DEF, EXTRAS } from '../../core/content'
import {
  addTemplateToGroup,
  createEmptyGroup,
  groupConsecutiveItems,
  moveTemplateInGroup,
  reconcileGroups,
  removeTemplateFromGroup,
  validateConsecutiveSelection,
} from '../../core/groups'
import {
  STARTER_GROUPS,
  expandGroupTemplates,
  removeById,
  snapshotGroupFromItems,
  snapshotPlanFromDay,
  templateMinutes,
  upsertById,
  type ExpandedGroupTpl,
  type SavedPlan,
  type TreeGroup,
} from '../../core/plans'
import {
  D,
  dayWord,
  editing,
  fromTpl,
  gap,
  hasPlan,
  isViewingToday,
  mkAll,
  putDay,
  restDef,
  title,
  viewDate,
} from '../../core/plan'
import { askFirstStart } from '../sheets/starter'
import { topLevel } from '../../core/inside'
import { S } from '../../core/state'
import { clearRest, clearTimer, save, saveSet } from '../../core/store'
import { hmin } from '../../core/time'
import { userModules, moduleTemplate } from '../../core/modules'
import { coreModules } from '../taskMeta'
import { $, esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { stopRest, stopTimer } from '../spine/actions'
import { closePopover, togglePopover, visibleAnchor } from '../sheets/popover'
import { armClick, bindSheetTabs, closeSheet, sheet } from '../sheets/sheet'
import { tx } from '../settings/lang'
import { emptyHTML } from '../../fx/empty'

const savedPlans = (): SavedPlan[] => S.set.plans || []
const savedGroups = (): TreeGroup[] => S.set.groups || []
const allGroups = (): TreeGroup[] => savedGroups().concat(STARTER_GROUPS)

function libraryTemplates(): CardTpl[] {
  const seen = new Set<string>()
  const out: CardTpl[] = []
  const push = (t: CardTpl) => {
    const key = (t.k || t.t).toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    out.push(t)
  }
  for (const m of coreModules()) push(moduleTemplate(m))
  for (const u of userModules()) push(moduleTemplate(u))
  for (const [k, def] of Object.entries(DEF)) {
    push({ k, t: def.t, m: def.m, w: def.w, ic: def.ic, reps: def.reps })
  }
  for (const ex of EXTRAS) push(ex)
  for (const custom of S.set.lib || []) push(custom)
  return out
}

/** An empty day with no first start yet: once a plan or group lands on it, ask when it starts (once). */
const needsFirstStart = () => !hasPlan() && typeof D().planStart !== 'number'
const askStartSoon = () => setTimeout(askFirstStart, 360)

function insertTemplates(tpls: ExpandedGroupTpl[], afterId?: string) {
  if (!tpls.length) return
  if (needsFirstStart()) askStartSoon()
  const d = D(),
    vd = viewDate(),
    used = new Set(d.items.map(i => i.id)),
    made = tpls.flatMap(t => {
      const its = mkAll(t, used, vd)
      if (t.groupId) its[0].groupId = t.groupId
      return its
    }),
    at = afterId ? d.items.findIndex(i => i.id === afterId) : -1
  if (at >= 0) d.items.splice(at + 1, 0, ...made)
  else addAtEnd(d, made, S.timer?.id.split('#')[0])
  reconcileGroups(d.items)
  sayPassed(startsNow(d, new Set(made.map(i => i.id))))
  S.justDone.add('')
  save()
}

function replaceTodayWith(plan: SavedPlan) {
  // a replaced day is a new plan for the day (its old start goes with it): ask when it starts
  askStartSoon()
  const d = D(),
    vd = viewDate(),
    keep = { coffee: d.coffee, ...(d.taps ? { taps: d.taps } : {}), wrap: d.wrap, brief: d.brief }
  const day = Object.assign({ date: vd }, keep) as Day
  if (plan.gap != null) day.gap = plan.gap
  // Edit changes what is still to come: what is done, and the day's own times, stay
  const done = editing() ? d.items.filter(i => i.status !== 'todo') : []
  if (editing()) Object.assign(day, { ...d, items: undefined, planStart: undefined, gap: day.gap ?? d.gap })
  const used = new Set<string>(done.map(i => i.id))
  day.items = [...done, ...fromTpl(plan.items, vd, used)]
  if (plan.blocks) day.blocks = JSON.parse(JSON.stringify(plan.blocks))
  reconcileGroups(day.items)
  sayPassed(startsNow(day))
  putDay(day)
  if (isViewingToday() && !editing()) {
    stopTimer()
    stopRest()
    clearTimer()
    clearRest()
  }
  S.rowCache.clear()
  $('list').innerHTML = ''
  save()
}

/** "🚶 Walk (Podcast)": a template and what is inside it. */
const tplName = (i: CardTpl) =>
  (i.ic ? esc(i.ic) + ' ' : '') +
  esc(i.t) +
  (i.inside?.length ? ' (' + i.inside.map(k => esc(k.t)).join(', ') + ')' : '')

function planCardHTML(p: SavedPlan, gMin: number, rMin: number) {
  const mins = templateMinutes(p.items, p.gap ?? gMin, rMin)
  const preview = p.items.slice(0, 5).map(tplName).join(' · ')
  return (
    '<div class="pcard" data-id="' +
    esc(p.id) +
    '"><div class="pch"><b>' +
    (p.icon ? esc(p.icon) + ' ' : '') +
    esc(p.name) +
    '</b><span>' +
    tx(p.items.length === 1 ? '{n} task' : '{n} tasks', { n: p.items.length }) +
    ' · ' +
    hmin(mins) +
    '</span></div><p class="pcp">' +
    preview +
    (p.items.length > 5 ? ' · +' + tx('{n} more', { n: p.items.length - 5 }) : '') +
    '</p><div class="pca"><button class="p pload" data-id="' +
    esc(p.id) +
    '">' +
    tx('Load') +
    '</button><button class="papp" data-id="' +
    esc(p.id) +
    '">' +
    tx('Append') +
    '</button><button class="pdel" data-id="' +
    esc(p.id) +
    '" aria-label="' +
    tx('Delete {name}', { name: esc(p.name) }) +
    '">✕</button></div></div>'
  )
}

function groupCardHTML(g: TreeGroup, gMin: number, rMin: number) {
  const mins = templateMinutes(g.items, gMin, rMin)
  const isEmpty = g.items.length === 0
  const preview = isEmpty
    ? tx('Empty group. Edit it to add tasks.')
    : g.bundle
      ? esc(insideText(g.items[0]))
      : g.items.map(tplName).join(' · ')
  const meta = isEmpty
    ? tx('empty')
    : tx(g.items.length === 1 ? '{n} task' : '{n} tasks', { n: g.items.length }) + ' · ' + hmin(mins)
  return (
    '<div class="pcard' +
    (isEmpty ? ' pcardEmpty' : '') +
    '" data-gid="' +
    esc(g.id) +
    '"><div class="pch"><b>' +
    (g.icon ? esc(g.icon) + ' ' : '') +
    esc(g.name) +
    (g.builtin ? ' <em class="pbi">' + tx('starter') + '</em>' : '') +
    (g.bundle ? ' <em class="pbi">' + tx('bundle') + '</em>' : '') +
    '</b><span>' +
    meta +
    '</span></div><p class="pcp' +
    (isEmpty ? ' pcpEmpty' : '') +
    '">' +
    preview +
    '</p><div class="pca">' +
    (isEmpty
      ? ''
      : '<button class="p gdrop" data-gid="' +
        esc(g.id) +
        '">+ ' +
        tx('Add to {day}', { day: tx(dayWord()) }) +
        '</button>') +
    (g.builtin
      ? ''
      : (g.bundle
          ? ''
          : '<button class="' +
            (isEmpty ? 'p ' : '') +
            'gedit" data-gid="' +
            esc(g.id) +
            '">' +
            tx('Edit') +
            '</button>') +
        '<button class="gdel" data-gid="' +
        esc(g.id) +
        '" aria-label="' +
        tx('Delete {name}', { name: esc(g.name) }) +
        '">✕</button>') +
    '</div></div>'
  )
}

function groupEditorHTML(g: TreeGroup, gMin: number, rMin: number) {
  const mins = templateMinutes(g.items, gMin, rMin)
  const lib = libraryTemplates()
  const rows = g.items.length
    ? '<div class="geList" id="geList">' +
      g.items
        .map(
          (t, idx) =>
            '<div class="geRow" data-idx="' +
            idx +
            '"><span class="geIdx">' +
            (idx + 1) +
            '</span><span class="geInfo"><b>' +
            (t.ic ? esc(t.ic) + ' ' : '') +
            esc(t.t) +
            '</b><em>' +
            t.m +
            'm' +
            (t.reps ? ' × ' + t.reps : '') +
            '</em></span><span class="geActs"><button type="button" class="geUp" data-idx="' +
            idx +
            '" aria-label="' +
            tx('Move up') +
            '"' +
            (idx === 0 ? ' disabled' : '') +
            '>↑</button><button type="button" class="geDn" data-idx="' +
            idx +
            '" aria-label="' +
            tx('Move down') +
            '"' +
            (idx === g.items.length - 1 ? ' disabled' : '') +
            '>↓</button><button type="button" class="geRm" data-idx="' +
            idx +
            '" aria-label="' +
            tx('Remove {name}', { name: esc(t.t) }) +
            '">✕</button></span></div>',
        )
        .join('') +
      '</div>'
    : emptyHTML('tree', tx('No activities yet'), true)

  const chips = lib
    .map(
      (t, i) =>
        '<button type="button" class="geChip" data-lib="' +
        i +
        '">' +
        (t.ic ? esc(t.ic) + ' ' : '') +
        esc(t.t) +
        ' <span>' +
        t.m +
        'm</span></button>',
    )
    .join('')

  return (
    '<div class="geHead"><button type="button" id="geBack">' +
    tx('‹ All groups') +
    '</button><span>' +
    g.items.length +
    ' ' +
    (g.items.length === 1 ? 'leaf' : 'leaves') +
    (g.items.length ? ' · ' + hmin(mins) : '') +
    '</span></div>' +
    '<div class="lab">' +
    tx('group details') +
    '</div>' +
    '<div class="fld pfld"><input id="geIc" maxlength="4" value="' +
    esc(g.icon || '') +
    '" placeholder="◈" aria-label="' +
    tx('Group icon') +
    '"><input id="geNm" value="' +
    esc(g.name) +
    '" placeholder="' +
    tx('Group name') +
    '" aria-label="' +
    tx('Group name') +
    '"></div>' +
    '<div class="lab">' +
    tx('activities in this group') +
    ' <small class="geRule">' +
    tx('activities only') +
    '</small></div>' +
    rows +
    '<div class="lab">' +
    tx('quick add activity') +
    '</div>' +
    '<div class="geChips">' +
    chips +
    '</div>' +
    '<div class="lab">' +
    tx('add custom activity') +
    '</div>' +
    '<div class="geAddRow">' +
    '<input id="geAddIc" maxlength="4" placeholder="✦" aria-label="' +
    tx('Activity icon') +
    '">' +
    '<input id="geAddT" placeholder="' +
    tx('Activity name') +
    '" aria-label="' +
    tx('Activity name') +
    '">' +
    '<input id="geAddM" type="number" min="1" max="360" value="20" aria-label="' +
    tx('Minutes') +
    '">' +
    '<select id="geAddW" aria-label="' +
    tx('task size') +
    '"><option value="minor">' +
    tx('small') +
    '</option><option value="mid" selected>' +
    tx('medium') +
    '</option><option value="major">' +
    tx('big') +
    '</option></select>' +
    '<button type="button" class="p" id="geAddBtn">' +
    tx('+ Add') +
    '</button>' +
    '</div>' +
    '<div class="opts">' +
    (g.items.length
      ? '<button type="button" class="p" id="geDrop">+ ' +
        tx('Add to {day}', { day: tx(dayWord()) }) +
        '</button>'
      : '') +
    '<button type="button" id="geDone">' +
    tx('Done editing') +
    '</button></div>'
  )
}

function plansTabHTML(vis: Item[], plans: SavedPlan[], gMin: number, rMin: number, active: boolean) {
  return (
    '<div class="addpanel" role="tabpanel" id="ppPlans" aria-labelledby="ptPlans"' +
    (active ? '' : ' hidden') +
    '>' +
    '<div class="lab">' +
    tx('save today as a reusable plan') +
    '</div>' +
    (vis.length
      ? '<div class="fld pfld"><input id="plIc" maxlength="4" placeholder="📋" aria-label="' +
        tx('Plan icon') +
        '"><input id="plNm" placeholder="' +
        tx('e.g. Workday, Gym day, Weekend') +
        '" aria-label="' +
        tx('Plan name') +
        '"></div>' +
        '<div class="opts"><button class="p" id="plSave">' +
        tx('Save today ({n})', { n: vis.length }) +
        '</button></div>'
      : emptyHTML('tree', tx('Nothing planned today'), true)) +
    '<div class="lab">' +
    tx('your saved plans') +
    '</div>' +
    (plans.length
      ? '<div class="plistC">' + plans.map(p => planCardHTML(p, gMin, rMin)).join('') + '</div>'
      : emptyHTML('box', tx('No saved plans yet'), true)) +
    '</div>'
  )
}

function groupsTabHTML(
  vis: Item[],
  groups: TreeGroup[],
  gMin: number,
  rMin: number,
  active: boolean,
  editGroup: TreeGroup | null,
) {
  if (editGroup) {
    return (
      '<div class="addpanel" role="tabpanel" id="ppGroups" aria-labelledby="ptGroups"' +
      (active ? '' : ' hidden') +
      '>' +
      groupEditorHTML(editGroup, gMin, rMin) +
      '</div>'
    )
  }

  return (
    '<div class="addpanel" role="tabpanel" id="ppGroups" aria-labelledby="ptGroups"' +
    (active ? '' : ' hidden') +
    '>' +
    '<div class="lab">' +
    tx('new empty group') +
    '</div>' +
    '<div class="fld pfld geNewFld"><input id="geNewIc" maxlength="4" placeholder="◈" aria-label="' +
    tx('Empty group icon') +
    '"><input id="geNewNm" placeholder="' +
    tx('e.g. Study sprint, Gym warmup') +
    '" aria-label="' +
    tx('Empty group name') +
    '"><button type="button" id="geNewBtn">' +
    tx('+ Empty') +
    '</button></div>' +
    '<div class="lab">' +
    tx('reusable groups') +
    '</div>' +
    '<div class="plistC">' +
    groups.map(g => groupCardHTML(g, gMin, rMin)).join('') +
    '</div>' +
    '<div class="lab">' +
    tx('group tasks in a row from today') +
    '</div>' +
    (vis.length >= 2
      ? '<div class="fld pfld"><input id="grIc" maxlength="4" placeholder="🌿" aria-label="' +
        tx('Group icon') +
        '"><input id="grNm" placeholder="' +
        tx('e.g. Morning routine, Study sprint') +
        '" aria-label="' +
        tx('Group name') +
        '"></div>' +
        '<div class="gpick" id="gPick">' +
        vis
          .map(
            (it, idx) =>
              '<label class="gchk"><input type="checkbox" value="' +
              esc(it.id) +
              '"' +
              (idx < 2 ? ' checked' : '') +
              '><em class="gix">' +
              (idx + 1) +
              '</em><span>' +
              (it.ic ? esc(it.ic) + ' ' : '') +
              esc(title(it)) +
              '</span></label>',
          )
          .join('') +
        '</div><p class="gpickHint" id="gPickHint" role="status" aria-live="polite"></p>' +
        '<div class="opts"><button class="p" id="grSave">' +
        tx('Group & save') +
        '</button></div>'
      : '<p class="hint">' +
        tx('Add at least 2 activities to today to group tasks in a row on the spine.') +
        '</p>') +
    '</div>'
  )
}

function plansSheetHTML(
  tab: 'plans' | 'groups',
  vis: Item[],
  plans: SavedPlan[],
  groups: TreeGroup[],
  gMin: number,
  rMin: number,
  hasBack: boolean,
  editGroup: TreeGroup | null,
) {
  return (
    '<div class="addtabs" role="tablist" aria-label="' +
    tx('Plans and groups') +
    '">' +
    '<button role="tab" id="ptPlans" data-tab="plans" aria-selected="' +
    (tab === 'plans') +
    '" aria-controls="ppPlans" tabindex="' +
    (tab === 'plans' ? 0 : -1) +
    '">' +
    tx('Saved plans') +
    ' (' +
    plans.length +
    ')</button>' +
    '<button role="tab" id="ptGroups" data-tab="groups" aria-selected="' +
    (tab === 'groups') +
    '" aria-controls="ppGroups" tabindex="' +
    (tab === 'groups' ? 0 : -1) +
    '">' +
    tx('Groups') +
    ' (' +
    groups.length +
    ')</button>' +
    '</div>' +
    plansTabHTML(vis, plans, gMin, rMin, tab === 'plans') +
    groupsTabHTML(vis, groups, gMin, rMin, tab === 'groups', editGroup) +
    '<div class="opts"><button id="cx">' +
    tx(hasBack ? '‹ Back' : 'Close') +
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
      if (b) b.innerHTML = tx('Saved: {name}', { name: esc(entry.name) }) + ' ' + PX_CHECK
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
        b.textContent = tx('Tap again: this replaces today')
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
    armClick(b, tx('Sure?'), () => {
      S.set.plans = removeById(savedPlans(), b.dataset.id!)
      saveSet()
      draw()
    }),
  )
}

function bindGroupEditorControls(
  root: HTMLElement,
  editGroup: TreeGroup,
  afterId: string | undefined,
  onExit: () => void,
  draw: () => void,
) {
  const commitGroup = (next: TreeGroup) => {
    S.set.groups = upsertById(savedGroups(), next)
    saveSet()
    draw()
  }

  const syncDetails = (): TreeGroup => {
    const nmEl = root.querySelector<HTMLInputElement>('#geNm')
    const icEl = root.querySelector<HTMLInputElement>('#geIc')
    const cleanName = nmEl?.value.trim() || editGroup.name
    const cleanIcon = icEl?.value.trim() || undefined
    return {
      ...editGroup,
      name: cleanName,
      icon: cleanIcon,
      items: editGroup.items.map(t => ({ ...t, group: cleanName })),
    }
  }

  const nmEl = root.querySelector<HTMLInputElement>('#geNm')
  const icEl = root.querySelector<HTMLInputElement>('#geIc')
  const saveDetails = () => {
    const next = syncDetails()
    if (next.name !== editGroup.name || next.icon !== editGroup.icon) {
      S.set.groups = upsertById(savedGroups(), next)
      saveSet()
    }
  }
  if (nmEl) nmEl.onchange = saveDetails
  if (icEl) icEl.onchange = saveDetails

  const backBtn = root.querySelector<HTMLButtonElement>('#geBack')
  const doneBtn = root.querySelector<HTMLButtonElement>('#geDone')
  const exit = () => {
    saveDetails()
    onExit()
  }
  if (backBtn) backBtn.onclick = exit
  if (doneBtn) doneBtn.onclick = exit

  root.querySelectorAll<HTMLButtonElement>('.geUp').forEach(b => {
    b.onclick = () => {
      const idx = Number(b.dataset.idx)
      commitGroup(moveTemplateInGroup(syncDetails(), idx, idx - 1))
    }
  })
  root.querySelectorAll<HTMLButtonElement>('.geDn').forEach(b => {
    b.onclick = () => {
      const idx = Number(b.dataset.idx)
      commitGroup(moveTemplateInGroup(syncDetails(), idx, idx + 1))
    }
  })
  root.querySelectorAll<HTMLButtonElement>('.geRm').forEach(b => {
    b.onclick = () => {
      const idx = Number(b.dataset.idx)
      commitGroup(removeTemplateFromGroup(syncDetails(), idx))
    }
  })

  const lib = libraryTemplates()
  root.querySelectorAll<HTMLButtonElement>('.geChip').forEach(b => {
    b.onclick = () => {
      const tpl = lib[Number(b.dataset.lib)]
      if (!tpl) return
      commitGroup(addTemplateToGroup(syncDetails(), tpl))
    }
  })

  const addBtn = root.querySelector<HTMLButtonElement>('#geAddBtn')
  if (addBtn) {
    addBtn.onclick = () => {
      const tEl = q<HTMLInputElement>('#geAddT', root)
      const icAdd = q<HTMLInputElement>('#geAddIc', root)
      const mEl = q<HTMLInputElement>('#geAddM', root)
      const wEl = q<HTMLSelectElement>('#geAddW', root)
      const name = tEl.value.trim()
      if (!name) {
        tEl.focus()
        return
      }
      const mins = Math.max(1, Math.min(360, Math.round(Number(mEl.value) || 20)))
      const w = (wEl.value as Size) || 'mid'
      commitGroup(
        addTemplateToGroup(syncDetails(), {
          k: 'c',
          t: name,
          m: mins,
          w,
          ic: icAdd.value.trim() || undefined,
          extra: true,
        }),
      )
    }
  }

  const dropBtn = root.querySelector<HTMLButtonElement>('#geDrop')
  if (dropBtn) {
    dropBtn.onclick = () => {
      const latest = syncDetails()
      S.set.groups = upsertById(savedGroups(), latest)
      saveSet()
      if (!latest.items.length) return
      const curVis = topLevel(D().items).filter(i => i.status !== 'dropped' && !i.draft)
      const anchor = afterId ? curVis.find(i => i.id === afterId) : curVis[curVis.length - 1]
      insertTemplates(expandGroupTemplates(latest, anchor?.side), afterId)
      S.pendingRender = true
      closePopover()
    }
  }
}

function bindGroupControls(
  root: HTMLElement,
  afterId: string | undefined,
  editGroup: TreeGroup | null,
  setEditing: (id: string | null) => void,
  draw: () => void,
) {
  if (editGroup) {
    bindGroupEditorControls(
      root,
      editGroup,
      afterId,
      () => {
        setEditing(null)
        draw()
      },
      draw,
    )
    return
  }

  const newBtn = root.querySelector<HTMLButtonElement>('#geNewBtn')
  if (newBtn) {
    newBtn.onclick = () => {
      const nmEl = q<HTMLInputElement>('#geNewNm', root)
      const icEl = q<HTMLInputElement>('#geNewIc', root)
      const nm = nmEl.value.trim()
      if (!nm) {
        nmEl.focus()
        return
      }
      const g = createEmptyGroup(nm, allGroups(), icEl.value.trim())
      S.set.groups = upsertById(savedGroups(), g)
      saveSet()
      setEditing(g.id)
      draw()
    }
  }

  root.querySelectorAll<HTMLElement>('.gdrop').forEach(b => {
    b.onclick = () => {
      const g = allGroups().find(x => x.id === b.dataset.gid)
      if (!g || !g.items.length) return
      const curVis = topLevel(D().items).filter(i => i.status !== 'dropped' && !i.draft)
      const anchor = afterId ? curVis.find(i => i.id === afterId) : curVis[curVis.length - 1]
      insertTemplates(expandGroupTemplates(g, anchor?.side), afterId)
      S.pendingRender = true
      closePopover()
    }
  })

  root.querySelectorAll<HTMLElement>('.gedit').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.gid || null
      if (!id) return
      setEditing(id)
      draw()
    }
  })

  root.querySelectorAll<HTMLElement>('.gdel').forEach(b =>
    armClick(b, tx('Sure?'), () => {
      S.set.groups = removeById(savedGroups(), b.dataset.gid!)
      saveSet()
      draw()
    }),
  )

  const pickBox = root.querySelector<HTMLElement>('#gPick')
  const hintEl = root.querySelector<HTMLElement>('#gPickHint')
  const grSave = root.querySelector<HTMLButtonElement>('#grSave')

  const refreshPickValidation = () => {
    if (!pickBox || !hintEl || !grSave) return
    const checkedIds = [...pickBox.querySelectorAll<HTMLInputElement>('input:checked')].map(i => i.value)
    const v = validateConsecutiveSelection(topLevel(D().items), checkedIds)
    hintEl.classList.remove('ok', 'err', 'warn')
    if (v.ok) {
      hintEl.classList.add('ok')
      hintEl.textContent = tx('{n} tasks ready to group.', { n: v.items.length })
      grSave.disabled = false
    } else if (v.reason === 'non-consecutive') {
      hintEl.classList.add('err')
      hintEl.textContent = tx(v.message || 'Grouped tasks must be next to each other.')
      grSave.disabled = true
    } else {
      hintEl.classList.add('warn')
      hintEl.textContent = tx(v.message || 'Pick at least 2 tasks next to each other.')
      grSave.disabled = true
    }
  }

  if (pickBox) {
    pickBox.addEventListener('change', refreshPickValidation)
    refreshPickValidation()
  }

  if (grSave) {
    grSave.onclick = () => {
      const nmEl = q<HTMLInputElement>('#grNm', root)
      const icEl = q<HTMLInputElement>('#grIc', root)
      const nm = nmEl.value.trim()
      if (!nm) {
        nmEl.focus()
        return
      }
      const checkedIds = [...root.querySelectorAll<HTMLInputElement>('#gPick input:checked')].map(
        i => i.value,
      )
      const grouped = groupConsecutiveItems(topLevel(D().items), checkedIds, nm)
      if (!grouped.ok) {
        refreshPickValidation()
        return
      }
      const g = snapshotGroupFromItems(
        grouped.name,
        grouped.items,
        savedGroups(),
        icEl.value.trim(),
        Date.now(),
        D().date,
        D().items,
      )
      S.set.groups = upsertById(savedGroups(), g)
      saveSet()
      save()
      S.pendingRender = true
      closePopover()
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
    anchorOrAfter === undefined || typeof anchorOrAfter === 'string' ? null : visibleAnchor(anchorOrAfter)

  if (!sheet.hidden) closeSheet()

  let tab: 'plans' | 'groups' = initialTab
  let editingGroupId: string | null = null
  const getVis = () => topLevel(D().items).filter(i => i.status !== 'dropped' && !i.draft)
  const gMin = gap()
  const rMin = restDef()
  const currentEditGroup = () =>
    editingGroupId ? savedGroups().find(g => g.id === editingGroupId && !g.builtin) || null : null

  const root = togglePopover(anchor, {
    id: 'plans-popover',
    label: tx('Plans and groups'),
    width: 420,
    maxHeight: 560,
    className: 'plansPop',
    html: plansSheetHTML(tab, getVis(), savedPlans(), allGroups(), gMin, rMin, !!onBack, currentEditGroup()),
  })
  if (!root) return

  const bind = () => {
    bindSheetTabs<'plans' | 'groups'>(next => {
      tab = next
    }, root)
    bindPlanControls(root, afterId, draw)
    bindGroupControls(
      root,
      afterId,
      currentEditGroup(),
      id => {
        editingGroupId = id
      },
      draw,
    )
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
    root.innerHTML = plansSheetHTML(
      tab,
      getVis(),
      savedPlans(),
      allGroups(),
      gMin,
      rMin,
      !!onBack,
      currentEditGroup(),
    )
    bind()
  }

  bind()
}
