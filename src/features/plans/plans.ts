// Phase 7: Saved reusable plans & tree groups sheet.
// Lets the user save today as a named day plan, load or append saved plans, and drop or build reusable tree groups.
import type { CardTpl, Day } from '../../core/types'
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
import { box, closeSheet, openSheet } from '../sheets/sheet'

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

export function openPlans(initialTab: 'plans' | 'groups' = 'plans', afterId?: string) {
  let tab: 'plans' | 'groups' = initialTab
  const d = D(),
    vis = d.items.filter(i => i.status !== 'dropped'),
    gMin = gap(),
    rMin = restDef()

  const planCard = (p: SavedPlan) => {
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

  const groupCard = (g: TreeGroup) => {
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

  const draw = () => {
    const plans = savedPlans(),
      groups = allGroups()
    box.innerHTML =
      '<h4>Plans &amp; tree groups</h4>' +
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
      '<div class="addpanel" role="tabpanel" id="ppPlans" aria-labelledby="ptPlans"' +
      (tab === 'plans' ? '' : ' hidden') +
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
        ? '<div class="plistC">' + plans.map(planCard).join('') + '</div>'
        : '<p class="hint">No saved plans yet. Save today above to reuse it any morning.</p>') +
      '</div>' +
      '<div class="addpanel" role="tabpanel" id="ppGroups" aria-labelledby="ptGroups"' +
      (tab === 'groups' ? '' : ' hidden') +
      '>' +
      '<div class="lab">drop a bundle of leaves into today</div>' +
      '<div class="plistC">' +
      groups.map(groupCard).join('') +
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
      '</div>' +
      '<div class="opts"><button id="cx">Close</button></div>'

    // tabs
    const tabs = [...box.querySelectorAll<HTMLElement>('.addtabs [role="tab"]')]
    const pick = (next: 'plans' | 'groups', focusTab = false) => {
      tab = next
      tabs.forEach(t => {
        const on = t.dataset.tab === next
        t.setAttribute('aria-selected', String(on))
        t.tabIndex = on ? 0 : -1
        q('#' + t.getAttribute('aria-controls')!, box).hidden = !on
        if (on && focusTab) t.focus()
      })
    }
    tabs.forEach(t => {
      t.onclick = () => pick(t.dataset.tab as 'plans' | 'groups')
      t.onkeydown = e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        e.preventDefault()
        pick(tab === 'plans' ? 'groups' : 'plans', true)
      }
    })

    // save today as named plan
    if ($('plSave')) {
      $('plSave').onclick = () => {
        const nm = $('plNm').value.trim()
        if (!nm) {
          $('plNm').focus()
          return
        }
        const entry = snapshotPlanFromDay(nm, D(), savedPlans(), $('plIc').value.trim())
        S.set.plans = upsertById(savedPlans(), entry)
        saveSet()
        draw()
        const b = $('plSave')
        if (b) b.innerHTML = 'Saved "' + esc(entry.name) + '" ' + PX_CHECK
      }
    }

    // load / append / delete saved plan
    box.querySelectorAll<HTMLElement>('.pload').forEach(b => {
      let armed = false
      b.onclick = () => {
        const p = savedPlans().find(x => x.id === b.dataset.id)
        if (!p) return
        const hasToday = D().items.some(i => i.status !== 'dropped')
        if (hasToday && !armed) {
          armed = true
          b.textContent = 'Tap again · replace today'
          return
        }
        replaceTodayWith(p)
        S.pendingRender = true
        closeSheet()
      }
    })
    box.querySelectorAll<HTMLElement>('.papp').forEach(b => {
      b.onclick = () => {
        const p = savedPlans().find(x => x.id === b.dataset.id)
        if (!p) return
        insertTemplates(p.items, afterId)
        S.pendingRender = true
        closeSheet()
      }
    })
    box.querySelectorAll<HTMLElement>('.pdel').forEach(b => {
      let armed = false
      b.onclick = () => {
        if (!armed) {
          armed = true
          b.textContent = 'Sure?'
          b.classList.add('p')
          return
        }
        S.set.plans = removeById(savedPlans(), b.dataset.id!)
        saveSet()
        draw()
      }
    })

    // drop group into today / delete user group
    box.querySelectorAll<HTMLElement>('.gdrop').forEach(b => {
      b.onclick = () => {
        const g = allGroups().find(x => x.id === b.dataset.gid)
        if (!g) return
        const curVis = D().items.filter(i => i.status !== 'dropped')
        const anchor = afterId ? curVis.find(i => i.id === afterId) : curVis[curVis.length - 1]
        insertTemplates(expandGroupTemplates(g, anchor?.side), afterId)
        S.pendingRender = true
        closeSheet()
      }
    })
    box.querySelectorAll<HTMLElement>('.gdel').forEach(b => {
      let armed = false
      b.onclick = () => {
        if (!armed) {
          armed = true
          b.textContent = 'Sure?'
          b.classList.add('p')
          return
        }
        S.set.groups = removeById(savedGroups(), b.dataset.gid!)
        saveSet()
        draw()
      }
    })

    // create user tree group from today's leaves
    if ($('grSave')) {
      $('grSave').onclick = () => {
        const nm = $('grNm').value.trim()
        if (!nm) {
          $('grNm').focus()
          return
        }
        const ids = new Set(
          [...box.querySelectorAll<HTMLInputElement>('#gPick input:checked')].map(i => i.value),
        )
        const picked = vis.filter(i => ids.has(i.id))
        if (!picked.length) return
        const g = snapshotGroupFromItems(nm, picked, savedGroups(), $('grIc').value.trim())
        S.set.groups = upsertById(savedGroups(), g)
        saveSet()
        draw()
      }
    }

    $('cx').onclick = closeSheet
  }

  draw()
  openSheet()
}
