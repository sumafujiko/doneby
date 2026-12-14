// The plan tree: keyed reconciliation on the spine (renderList + rowCache + morph), empty day view, and starting play.
// Row markup lives in row.ts, visual effects in rowfx.ts, spine progress in prog.ts, drag in drag.ts, events in bind.ts.
import { D, cur, fromTpl, hasPlan, project } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { $, esc, q } from '../../core/util'
import { openPlans } from '../plans/plans'
import { render } from '../render'
import { t } from '../settings/lang'
import { openAdd } from '../sheets/add'
import { openStarter } from '../sheets/starter'
import { bindRows } from './bind'
import { keepShell } from './create'
import { morph } from './morph'
import { keepNowRoot, progBar, repTick } from './prog'
import { GRIP, repSegs, rowHTML } from './row'
import { animateFlipTimes, animateRowSwaps, type SwappedRow } from './rowfx'
import { commit, startDrag } from './drag'

export { GRIP, repSegs, rowHTML, progBar, repTick, bindRows, commit, startDrag }

/** Empty day state inside #list: stay in edit mode with quick paths to start a plan. */
function renderEmpty(list: HTMLElement) {
  const d = D()
  list.innerHTML =
    '<div class="empty"><button class="first scanBtn" id="emptyAdd"><span class="dot">' +
    esc(t('firstTaskQ')) +
    '</span><i aria-hidden="true">+</i></button>' +
    (Array.isArray(S.set.day) && S.set.day.length
      ? '<button class="fromDay" id="emptyDay">or start from your saved day</button>'
      : '') +
    '<button class="loadP" id="emptyPlans">&#9707; ' +
    esc(t('loadPlanOrGroup')) +
    '</button>' +
    '</div>'
  // the first task is made in the tree too: a provisional leaf right under the wake-up node
  // the first gist of the day: how many tasks, what they are and when (sheets/starter.ts)
  $('emptyAdd').onclick = () => openStarter()
  $('emptyPlans').onclick = () => openPlans(S.set.plans?.length ? 'plans' : 'groups')
  const ed0 = document.getElementById('emptyDay')
  if (ed0)
    ed0.onclick = () => {
      d.items = fromTpl(S.set.day!)
      save()
      render()
    }
  S.rowCache.clear()
  keepShell()
}

export function renderList() {
  if (S.dragging) return
  const list = $('list'),
    d = D(),
    p = project(),
    c = cur(),
    vis = d.items.filter(i => i.status !== 'dropped')
  if (!vis.length) return renderEmpty(list)
  const em = q('.empty', list)
  if (em) em.remove()
  const existing = new Map(
      [...list.querySelectorAll<HTMLElement>(':scope>.row')].map(r => [r.dataset.id, r]),
    ),
    hadRows = existing.size > 0 || !!em
  const tops = new Map([...existing].map(([id, r]) => [id, r.getBoundingClientRect().top]))
  const nodes: HTMLElement[] = [],
    swapped: SwappedRow[] = []
  vis.forEach((it, i) => {
    const h = rowHTML(it, p, c, i),
      old = existing.get(it.id)
    existing.delete(it.id)
    if (old && S.rowCache.get(it.id) === h && !S.justDone.has(it.id)) {
      nodes.push(old)
      return
    }
    const tmp = document.createElement('div')
    tmp.innerHTML = h
    const fresh = tmp.firstElementChild as HTMLElement
    S.rowCache.set(it.id, h)
    const was = {
      txt: old
        ? [q('.tm b', old)?.textContent, q('.tm .ln', old)?.textContent, q('.brk b', old)?.textContent]
        : null,
      sets: old ? [...old.querySelectorAll<HTMLElement>('.set')].map(b => b.getBoundingClientRect()) : [],
      card: old && q('.it', old) ? { h: q('.it', old).offsetHeight } : null,
    }
    // an existing row is updated in place (same element), so moving one card never rebuilds the others
    if (old) morph(old, fresh)
    const nr = old || fresh
    nodes.push(nr)
    swapped.push({ id: it.id, nr, old, ...was })
  })
  existing.forEach((r, id) => {
    r.remove()
    S.rowCache.delete(id!)
  })
  let curEl = list.firstElementChild
  nodes.forEach(n => {
    while (curEl && !curEl.classList.contains('row')) curEl = curEl.nextElementSibling
    if (curEl !== n) list.insertBefore(n, curEl || null)
    else curEl = curEl.nextElementSibling
  })
  keepNowRoot(list, vis, p, nodes, c)
  keepShell()
  if (!S.RM) animateRowSwaps(nodes, tops, hadRows, swapped)
  S.justDone.forEach(id => {
    const r = list.querySelector<HTMLElement>('.row[data-id="' + CSS.escape(id) + '"]')
    if (r && !S.RM) {
      r.classList.add('just')
      setTimeout(() => r.classList.remove('just'), 900)
    }
  })
  S.justDone.clear()
  bindRows()
  repTick()
  if (S.scanNext && !S.RM) animateFlipTimes(swapped)
}

export function start() {
  if (!hasPlan()) return openAdd() // nothing to play yet
  const d = D(),
    now = Date.now()
  d.startedAt = now
  d.mode = 'play'
  d.plannedEnd = project().end
  const c = cur()
  if (c) c.startAt = now
  save()
  render()
  scrollTo({ top: 0, behavior: 'smooth' })
}
