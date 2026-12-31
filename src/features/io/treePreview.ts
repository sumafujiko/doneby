// A pasted plan as the real tree, before anything is saved: the same leaves (spine/row.ts), branches, trunk, theme, sizes
// and scale as the plan has once it is used. With `hands` it can be changed (features/edit/change.ts), else only looked at.
import { topLevel } from '../../core/inside'
import { spineSVG } from '../../core/branch'
import type { Change } from '../../core/apply'
import type { EditChange } from '../../core/editDraft'
import type { Preview, Target } from '../../core/exchange'
import { groupPositions } from '../../core/groups'
import { D, LIVE_DATE, cur, dur, finish, pinIssues, project } from '../../core/plan'
import { leafSpanPx } from '../../core/size'
import { S } from '../../core/state'
import { hm } from '../../core/time'
import type { Day } from '../../core/types'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'
import { SCISSORS, rowHTML } from '../spine/row'
import { PPM } from '../spine/scaleState'

/** Everything that reads "the day on screen" sees this day while `fn` runs. Nothing is saved, all of it is put back. */
export function withDay<T>(day: Day, target: Target, fn: () => T): T {
  const was = { day: S.day, draft: S.draft, drafting: S.drafting, viewDate: S.viewDate },
    date = target === 'draft' ? '' : target,
    kept = date ? S.days.get(date) : undefined
  S.live++
  try {
    const d: Day = { ...structuredClone(day), mode: 'edit' }
    if (date) Object.assign(S, { drafting: false, viewDate: date, day: { ...d, date } })
    else Object.assign(S, { drafting: true, draft: d })
    return fn()
  } finally {
    S.live--
    Object.assign(S, was)
    if (date)
      if (kept) S.days.set(date, kept)
      else S.days.delete(date)
  }
}

/** What a finger or mouse would change: the picture has none of it. */
const CONTROLS =
  '.kidK:not(span), .lsnip, .bsnip, .rsz, .lfoot, .swz, .cog, .gsep, .tick, .vwz, button.ttag:not(.on)'

/** The tree itself. Its list has the plan tree's own id so that every rule for it counts here too; the page's own list
 *  comes first in the document, so nothing that looks it up finds this one. */
export function treeHTML(
  p: Pick<Preview, 'day' | 'changes'>,
  target: Target,
  edit?: EditMarks,
  hands = false,
): string {
  const guessed = new Map(p.changes.map((c: Change) => [c.item.id, !!c.guessed?.length]))
  const body = document.body.classList,
    hour = body.contains('zoomHour'),
    ppm = hour ? PPM : body.contains('zoomDay') ? 0.6 : 0
  const gone = edit ? goneRows(edit, target) : []
  return withDay(p.day, target, () => {
    const pr = project(),
      c = target === LIVE_DATE ? cur() : null,
      items = D().items,
      groups = groupPositions(topLevel(items)),
      warn = pinIssues(pr),
      vis = topLevel(items).filter(i => i.status !== 'dropped' && !i.draft),
      box = document.createElement('div')
    box.innerHTML = vis.map((it, i) => rowHTML(it, pr, c, i, groups.get(it.id), warn[it.id])).join('')
    box.querySelectorAll(CONTROLS).forEach(e => e.remove())
    // no grip to hold and no box for an icon that isn't there, as in play mode
    box.querySelectorAll('.it > button.h').forEach(e => (e.outerHTML = '<span class="h"></span>'))
    box.querySelectorAll('.icw').forEach(e => e.textContent!.trim() || e.remove())
    const rows = [...box.children] as HTMLElement[]
    let end = 0
    vis.forEach((it, i) => {
      const r = rows[i],
        t0 = pr.map[it.id]
      if (guessed.get(it.id))
        r.querySelector('.it')!.insertAdjacentHTML('beforeend', '<i class="ptGuess">?</i>')
      if (!ppm) return
      if (it.status !== 'todo' || !t0) return void r.classList.add('slim')
      // to scale: from its start to the next one's, the leaf as tall as its own length
      const own = dur(it) * ppm,
        next = vis.slice(i + 1).find(n => pr.map[n.id]),
        room = next ? ((pr.map[next.id] - t0) / 60000) * ppm : own
      r.style.minHeight = Math.round(room) + 'px'
      r.style.setProperty('--dh', leafSpanPx(own, hour ? 'hour' : 'day') + 'px')
      r.classList.toggle('slim', own < 40)
      r.classList.toggle('short', own >= 40 && own < 56)
      r.classList.toggle('tightBrk', !!end && ((t0 - end) / 60000) * ppm < 24)
      end = t0 + dur(it) * 60000
    })
    if (edit) markRows(rows, edit)
    for (const g of gone) {
      const at = vis.findIndex(i => i.id === g.after)
      let to = at < 0 ? null : (rows[at] as Element)
      // one that went after another one that went stands after it
      while ((to ? to.nextElementSibling : box.firstElementChild)?.classList.contains('ev-removed'))
        to = to ? to.nextElementSibling : box.firstElementChild
      if (to) to.after(g.row)
      else box.prepend(g.row)
    }
    if (hands) box.querySelectorAll<HTMLElement>('.row').forEach(giveHands)
    return (
      '<div class="ptree' +
      (hands ? ' ptHands' : '') +
      '"' +
      (hands ? '' : ' inert') +
      '><div id="list">' +
      box.innerHTML +
      '</div><div class="ptEnd"><i></i><b>done<span class="sl">/</span></b><small>' +
      esc(hm(finish(pr).tasks)) +
      '</small></div></div>'
    )
  })
}

/** One leaf that can be tapped, held and cut; nothing else on it answers. */
function giveHands(r: HTMLElement) {
  const it = r.querySelector<HTMLElement>(':scope > .it, :scope > .freeW'),
    name = r.querySelector('.tn')?.textContent || it?.textContent || ''
  if (!it) return
  for (const x of r.children) if (x !== it) x.setAttribute('inert', '')
  for (const x of it.children) x.setAttribute('inert', '')
  it.classList.add('ptLeaf')
  it.tabIndex = 0
  it.setAttribute('role', 'button')
  it.setAttribute('aria-label', tx('Change {name}', { name }))
  if (!r.classList.contains('ev-removed'))
    it.insertAdjacentHTML(
      'beforeend',
      '<button type="button" class="ptCut" aria-label="' +
        esc(tx('Remove {name}', { name })) +
        '">' +
        SCISSORS +
        '</button>',
    )
}

/** What the review of Edit's changes marks in the tree: the day before them, and what is different. */
export interface EditMarks {
  was: Day
  changes: EditChange[]
}
export const EDIT_SIGN = { added: '+', removed: '−', changed: '~', moved: '↕' } as const
const sign = (row: HTMLElement, kind: EditChange['kind']) => {
  row.classList.add('ev-' + kind)
  row.querySelector('.it')?.insertAdjacentHTML('beforeend', '<i class="evSign">' + EDIT_SIGN[kind] + '</i>')
}
function markRows(rows: HTMLElement[], e: EditMarks) {
  for (const c of e.changes) {
    const r = c.kind !== 'removed' && rows.find(x => x.dataset.id === c.item.id)
    if (r) sign(r, c.kind)
  }
}
/** What was taken off, as it looked on the day before, and the task it stood after. */
function goneRows(e: EditMarks, target: Target) {
  const gone = new Set(e.changes.filter(c => c.kind === 'removed' && !c.item.parent).map(c => c.item.id))
  if (!gone.size) return []
  return withDay(e.was, target, () => {
    const pr = project(),
      vis = topLevel(D().items).filter(i => i.status !== 'dropped' && !i.draft)
    let after = ''
    return vis.flatMap((it, i) => {
      if (!gone.has(it.id)) return ((after = it.id), [])
      const tmp = document.createElement('div')
      tmp.innerHTML = rowHTML(it, pr, null, i)
      tmp.querySelectorAll(CONTROLS + ', .brk').forEach(x => x.remove())
      tmp.querySelectorAll('.it > button.h').forEach(x => (x.outerHTML = '<span class="h"></span>'))
      tmp.querySelectorAll('.icw').forEach(x => x.textContent!.trim() || x.remove())
      const row = tmp.firstElementChild as HTMLElement
      sign(row, 'removed')
      return [{ after, row }]
    })
  })
}

/** Once it is on the page: the trunk, as tall as the leaves need, and every branch joined to it. */
export function growTree(root: HTMLElement) {
  const tree = root.querySelector<HTMLElement>('.ptree')
  if (!tree) return
  const top = tree.getBoundingClientRect().top,
    end = tree.querySelector('.ptEnd > i')!.getBoundingClientRect(),
    h = end.top + end.height / 2 - top,
    sp = document.createElement('div')
  sp.className = 'spineTrack'
  sp.innerHTML = spineSVG(h)
  sp.style.setProperty('--ph', h + 'px')
  sp.style.setProperty('--px', end.left + end.width / 2 - tree.getBoundingClientRect().left + 'px')
  tree.prepend(sp)
}
