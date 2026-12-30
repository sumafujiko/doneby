// A pasted plan as the real tree, before anything is saved: the same leaves (spine/row.ts), branches, trunk, theme, sizes
// and scale as the plan has once it is used. Only to look at: trimming is done in the list.
import { topLevel } from '../../core/inside'
import { spineOffsetAt, spineSVG } from '../../core/branch'
import type { Change } from '../../core/apply'
import type { Preview, Target } from '../../core/exchange'
import { groupPositions } from '../../core/groups'
import { D, LIVE_DATE, cur, dur, finish, pinIssues, project } from '../../core/plan'
import { leafSpanPx } from '../../core/size'
import { S } from '../../core/state'
import { treeStyleId } from '../../core/themes'
import { hm } from '../../core/time'
import type { Day } from '../../core/types'
import { esc } from '../../core/util'
import { isWide } from '../spine/dom'
import { rowHTML } from '../spine/row'
import { PPM } from '../spine/scaleState'

/** Everything that reads "the day on screen" sees this day while `fn` runs. Nothing is saved, all of it is put back. */
function withDay<T>(day: Day, target: Target, fn: () => T): T {
  const was = { day: S.day, draft: S.draft, drafting: S.drafting, viewDate: S.viewDate },
    date = target === 'draft' ? '' : target,
    kept = date ? S.days.get(date) : undefined
  try {
    const d: Day = { ...structuredClone(day), mode: 'edit' }
    if (date) Object.assign(S, { drafting: false, viewDate: date, day: { ...d, date } })
    else Object.assign(S, { drafting: true, draft: d })
    return fn()
  } finally {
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
export function treeHTML(p: Preview, target: Target): string {
  const guessed = new Map(p.changes.map((c: Change) => [c.item.id, !!c.guessed?.length]))
  const body = document.body.classList,
    hour = body.contains('zoomHour'),
    ppm = hour ? PPM : body.contains('zoomDay') ? 0.6 : 0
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
    let end = 0
    vis.forEach((it, i) => {
      const r = box.children[i] as HTMLElement,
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
    return (
      '<div class="ptree" inert><div id="list">' +
      box.innerHTML +
      '</div><div class="ptEnd"><i></i><b>done<span class="sl">/</span></b><small>' +
      esc(hm(finish(pr).tasks)) +
      '</small></div></div>'
    )
  })
}

/** Once it is on the page: the trunk, as tall as the leaves need, and every branch joined to it. */
export function growTree(root: HTMLElement) {
  const tree = root.querySelector<HTMLElement>('.ptree')
  if (!tree) return
  const top = tree.getBoundingClientRect().top,
    end = tree.querySelector('.ptEnd > i')!.getBoundingClientRect(),
    h = end.top + end.height / 2 - top,
    style = treeStyleId(document.documentElement.dataset.style),
    amp = isWide() ? 6 : 2,
    sp = document.createElement('div')
  sp.className = 'spineTrack'
  sp.innerHTML = spineSVG(h, style, amp, isWide() ? 8 : 6)
  sp.style.setProperty('--ph', h + 'px')
  sp.style.setProperty('--px', end.left + end.width / 2 - tree.getBoundingClientRect().left + 'px')
  tree.prepend(sp)
  tree.querySelectorAll<HTMLElement>('.row').forEach(r => {
    const n = r.querySelector(':scope > .node')!.getBoundingClientRect()
    r.style.setProperty('--sox', spineOffsetAt(n.top + n.height / 2 - top, h, style, amp) + 'px')
  })
}
