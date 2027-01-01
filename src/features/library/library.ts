// The library: everything reusable in one place. Made by me, built in, and the optional trackers. Opened from Settings
// and from the shelf for planning another day. Make something by hand or with an AI, share it as a few plain lines, or
// paste what somebody shared (core/share.ts). The full editor of an activity is modules/modules.ts.
import { show } from '../../fx/fold'
import type { Module } from '../../core/format'
import { groupActivities } from '../../core/library'
import { allModules, builtinModules, userModule, userModules } from '../../core/modules'
import { removeById, upsertById, type TreeGroup } from '../../core/plans'
import { answerIn, makePrompt } from '../../core/prompt'
import {
  HEAD,
  keepShared,
  looksShared,
  nameFor,
  readShared,
  shareActivity,
  shareBundle,
  shareTracker,
  type Shared,
} from '../../core/share'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { switchTracker, trackers } from '../../core/trackers'
import { addReady, openCounter, readyOnes } from '../counters/counters'
import type { CardTpl, Tracker } from '../../core/types'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { insideText } from '../details/details'
import { copyText, readClip } from '../io/io'
import { openModule } from '../modules/modules'
import { openPlans } from '../plans/plans'
import { tx } from '../settings/lang'
import { box, closeSheet, openSide } from '../sheets/sheet'
import { slideIn } from '../../fx/slide'
import { showNote } from '../spine/rowfx'
import { openTracker } from '../trackers/trackerSheet'

type Tab = 'mine' | 'built' | 'track'
let tab: Tab = 'mine',
  /** where "Back" goes: the sheet this was opened from */
  from: (() => void) | undefined

/** Another page in the panel: it comes from the right, and going back from the left. */
function page(dir: 1 | -1 = 1) {
  if (!openSide()) return
  box.scrollTop = 0
  for (const e of box.children) if (!e.matches('h4')) slideIn(e as HTMLElement, dir)
}

const SHARE =
  '<svg viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="5" y="1" width="2" height="7"/><rect x="4" y="2" width="4" height="1"/><rect x="3" y="3" width="6" height="1"/><rect x="1" y="6" width="1" height="5"/><rect x="10" y="6" width="1" height="5"/><rect x="1" y="10" width="10" height="1"/></svg>'
const row = (o: { attr: string; icon?: string; name: string; small: string; share?: string; end?: string }) =>
  '<li><button type="button" class="lbRow" ' +
  o.attr +
  '><span class="mi" aria-hidden="true">' +
  esc(o.icon || '·') +
  '</span><span class="mn"><b>' +
  esc(o.name) +
  '</b>' +
  (o.small ? '<small>' + esc(o.small) + '</small>' : '') +
  '</span></button>' +
  (o.end || '') +
  (o.share
    ? '<button type="button" class="lbShare" ' +
      o.share +
      ' aria-label="' +
      esc(tx('Share {name}', { name: o.name })) +
      '">' +
      SHARE +
      '</button>'
    : '') +
  '</li>'
const list = (label: string, rows: string[]) =>
  rows.length ? '<div class="mlab">' + esc(label) + '</div><ul class="lbList">' + rows.join('') + '</ul>' : ''

const bundles = () => (S.set.groups || []).filter(g => g.bundle && g.items.length)
const activityRow = (m: Module) =>
  row({
    attr: 'data-act="' + esc(m.id) + '"',
    icon: m.icon,
    name: m.name,
    small: m.kind === 'open' ? '' : (m.reps ? m.reps + ' × ' : '') + tx('{n} min', { n: m.minutes }),
    share: 'data-share="activity:' + esc(m.id) + '"',
  })
export const howOften = (t: Tracker) =>
  [
    tx(t.type === 'number' ? 'a number' : t.type === 'count' ? 'a count' : 'yes or no'),
    tx(t.per === 'day' ? 'once a day' : 'many times a day'),
    t.unit && tx(t.unit),
  ]
    .filter(Boolean)
    .join(' · ')

function body(): string {
  if (tab === 'built')
    return groupActivities(builtinModules(), m => m.id)
      .map(g =>
        list(
          tx(g.group),
          g.items.map(m => activityRow(userModule(m.id) || m)),
        ),
      )
      .join('')
  if (tab === 'track')
    return (
      '<p class="hint">' +
      esc(tx('Things to keep track of, such as your weight. Turn one on and you find it under Log.')) +
      '</p><ul class="lbList">' +
      trackers()
        .map(t =>
          row({
            attr: 'data-tr="' + esc(t.id) + '"',
            icon: t.icon,
            name: tx(t.name),
            small: t.counter ? tx('counts when you mention it, or from Log') : howOften(t),
            end:
              '<button type="button" class="lbOn" role="switch" data-on="' +
              esc(t.id) +
              '" aria-checked="' +
              !!t.on +
              '" aria-label="' +
              esc(tx(t.name)) +
              '">' +
              esc(tx(t.on ? 'On' : 'Off')) +
              '</button>',
          }),
        )
        .join('') +
      '</ul>' +
      '<div class="mlab">' +
      esc(tx('Counts when I mention it')) +
      '</div><div class="fg cntReady">' +
      readyOnes()
        .map(
          r =>
            '<button type="button" data-ready="' +
            esc(r.id) +
            '"><span aria-hidden="true">' +
            r.icon +
            '</span><b>+ ' +
            esc(tx(r.name)) +
            '</b></button>',
        )
        .join('') +
      '<button type="button" data-ready=""><b>+ ' +
      esc(tx('Your own')) +
      '</b></button></div>'
    )
  const built = new Set(builtinModules().map(m => m.id)),
    mine = userModules()
      .filter(m => !built.has(m.id))
      .sort((a, b) => a.name.localeCompare(b.name)),
    plans = S.set.plans || [],
    own = trackers().filter(t => !t.counter && !['weight', 'drinks'].includes(t.id)),
    all =
      list(tx('Activities'), mine.map(activityRow)) +
      list(
        tx('Bundles'),
        bundles().map(g =>
          row({
            attr: 'data-bun="' + esc(g.id) + '"',
            icon: g.icon || g.items[0].ic,
            name: g.name,
            small: insideText(g.items[0]) || tx('nothing inside'),
            share: 'data-share="bundle:' + esc(g.id) + '"',
          }),
        ),
      ) +
      list(
        tx('Trackers'),
        own.map(t =>
          row({
            attr: 'data-tr="' + esc(t.id) + '"',
            icon: t.icon,
            name: t.name,
            small: howOften(t),
            share: 'data-share="tracker:' + esc(t.id) + '"',
          }),
        ),
      ) +
      list(
        tx('Templates'),
        plans.length
          ? [
              row({
                attr: 'id="lbPlans"',
                icon: '🗂️',
                name: tx('My templates'),
                small: plans.map(p => p.name).join(', '),
              }),
            ]
          : [],
      )
  return (
    all ||
    '<p class="hint lbNone">' +
      esc(tx('Nothing of your own yet. Make something below, or describe it to your AI.')) +
      '</p>'
  )
}

export function openLibrary(at?: Tab, back?: () => void) {
  if (at) tab = at
  from = back
  draw()
  page()
  box.scrollTop = 0
}
function draw() {
  const t = (id: Tab, label: string) =>
    '<button type="button" role="tab" data-tab="' +
    id +
    '" aria-selected="' +
    (tab === id) +
    '" tabindex="' +
    (tab === id ? 0 : -1) +
    '">' +
    esc(tx(label)) +
    '</button>'
  box.classList.remove('obBox', 'iWide')
  box.innerHTML =
    '<h4>' +
    esc(tx('Library')) +
    '</h4><div class="lib"><div class="addtabs lbTabs" role="tablist" aria-label="' +
    esc(tx('Library')) +
    '">' +
    t('mine', 'Made by me') +
    t('built', 'Built in') +
    t('track', 'Trackers') +
    '</div><div class="lbBody" id="lbBody" role="tabpanel">' +
    body() +
    '</div><div class="lbNew"><div class="lbHand"><button type="button" id="lbA">+ ' +
    esc(tx('Activity')) +
    '</button><button type="button" id="lbB">+ ' +
    esc(tx('Bundle')) +
    '</button><button type="button" id="lbT">+ ' +
    esc(tx('Tracker')) +
    '</button></div><div class="fg opts"><button type="button" class="p" id="lbAi">' +
    esc(tx('Make one with AI')) +
    '</button><button type="button" id="lbPaste">' +
    esc(tx('Paste something shared')) +
    '</button>' +
    (from ? '<button type="button" id="cx">' + esc(tx('Back')) + '</button>' : '') +
    '</div></div></div>'
  const tabs = [...box.querySelectorAll<HTMLElement>('.lbTabs [role="tab"]')],
    go = (next: HTMLElement) => {
      const order: Tab[] = ['mine', 'built', 'track'],
        was = order.indexOf(tab)
      tab = next.dataset.tab as Tab
      draw()
      slideIn($('lbBody'), Math.sign(order.indexOf(tab) - was) as -1 | 0 | 1)
      box.querySelector<HTMLElement>('.lbTabs [aria-selected="true"]')?.focus({ preventScroll: true })
    }
  tabs.forEach((b, i) => {
    b.onclick = () => go(b)
    b.onkeydown = e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
      e.preventDefault()
      go(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length])
    }
  })
  const again = back
  box.querySelectorAll<HTMLElement>('[data-act]').forEach(b => {
    b.onclick = () => openModule(b.dataset.act!, { onBack: again, onSaved: again })
  })
  box.querySelectorAll<HTMLElement>('[data-bun]').forEach(b => {
    b.onclick = () => openBundle(bundles().find(g => g.id === b.dataset.bun))
  })
  box.querySelectorAll<HTMLElement>('[data-tr]').forEach(b => {
    b.onclick = () => {
      const t = trackers().find(x => x.id === b.dataset.tr)
      // what counts when it is mentioned has its words to change
      if (t?.counter && t.counter !== 'coffee') openCounter(t.counter, again)
      else openTracker(t, again)
    }
  })
  box.querySelectorAll<HTMLElement>('[data-ready]').forEach(b => {
    b.onclick = () => {
      if (!b.dataset.ready) return openCounter(undefined, again)
      addReady(b.dataset.ready)
      draw()
    }
  })
  box.querySelectorAll<HTMLElement>('[data-on]').forEach(b => {
    b.onclick = () => {
      const x = trackers().find(y => y.id === b.dataset.on)
      if (!x) return
      switchTracker(x, !x.on)
      saveSet()
      S.pendingRender = true
      b.setAttribute('aria-checked', String(!x.on))
      b.textContent = tx(x.on ? 'Off' : 'On')
    }
  })
  box.querySelectorAll<HTMLElement>('[data-share]').forEach(b => {
    b.onclick = () => {
      const [kind, id] = [
          b.dataset.share!.split(':')[0],
          b.dataset.share!.slice(b.dataset.share!.indexOf(':') + 1),
        ],
        m = kind === 'activity' && allModules().find(x => x.id === id),
        g = kind === 'bundle' && bundles().find(x => x.id === id),
        r = kind === 'tracker' && trackers().find(x => x.id === id)
      openShare(m ? shareActivity(m) : g ? shareBundle(g) : r ? shareTracker(r) : '', again)
    }
  })
  const plans = document.getElementById('lbPlans')
  if (plans)
    plans.onclick = () => {
      closeSheet()
      openPlans('plans')
    }
  $('lbAi').onclick = () => openMake()
  $('lbA').onclick = () => openModule(undefined, { onBack: again, onSaved: again })
  $('lbB').onclick = () => openBundle()
  $('lbT').onclick = () => openTracker(undefined, again)
  $('lbPaste').onclick = () => void openPaste()
  if (from) $('cx').onclick = from
}
const back = () => {
  draw()
  page(-1)
}

// ---- sharing ----
export function openShare(text: string, done: () => void) {
  if (!text) return
  box.innerHTML =
    '<h4>' +
    esc(tx('Share it')) +
    '</h4><p class="hint">' +
    esc(
      tx(
        'Send these lines to anybody. They paste them in their library. No people, places, notes or history are in it.',
      ),
    ) +
    '</p><textarea class="itx lbTxt" readonly rows="' +
    Math.min(14, text.split('\n').length + 1) +
    '" aria-label="' +
    esc(tx('What is shared')) +
    '">' +
    esc(text) +
    '</textarea><div class="fg opts"><button type="button" class="p" id="shC">' +
    esc(tx('Copy')) +
    '</button><button type="button" id="cx">' +
    esc(tx('Back')) +
    '</button></div>'
  page()
  $('shC').onclick = async () => {
    if (await copyText(text)) $('shC').innerHTML = esc(tx('Copied')) + ' ' + PX_CHECK
    else {
      const ta = box.querySelector<HTMLTextAreaElement>('.lbTxt')!
      ta.focus()
      ta.select()
      $('shC').textContent = tx('Copy failed')
    }
  }
  $('cx').onclick = done
}

// ---- with an AI, or pasted ----
function openMake() {
  box.innerHTML =
    '<h4>' +
    esc(tx('Make one with AI')) +
    '</h4><p class="hint">' +
    esc(
      tx('Say what you want: something you do, a walk with a podcast in it, or something to keep track of.'),
    ) +
    '</p><textarea class="itx" id="mkT" rows="4" maxlength="1000" placeholder="' +
    esc(tx('e.g. I want to write down my mood every evening')) +
    '" aria-label="' +
    esc(tx('What you want')) +
    '"></textarea><div class="fg opts"><button type="button" class="p" id="mkC">' +
    esc(tx('Copy for my AI')) +
    '<small>' +
    esc(tx('paste it into ChatGPT, Claude, Gemini…')) +
    '</small></button><button type="button" id="mkP">' +
    esc(tx('Paste the answer')) +
    '</button><button type="button" id="cx">' +
    esc(tx('Back')) +
    '</button></div>'
  page()
  $('mkT').focus()
  $('mkC').onclick = async () => {
    const ok = await copyText(makePrompt($('mkT').value))
    $('mkC').innerHTML = ok
      ? esc(tx('Copied: paste it into your AI')) + ' ' + PX_CHECK
      : esc(tx('Copy failed'))
    if (ok) $('mkP').classList.add('p')
  }
  $('mkP').onclick = () => void openPaste()
  $('cx').onclick = back
}

/** What each thing in a pasted text is, in a line or two. */
function aboutHTML(x: Shared): string {
  const name = nameFor(x),
    facts: string[] =
      x.kind === 'activity'
        ? [
            x.module.kind === 'open'
              ? tx('open')
              : (x.module.reps ? x.module.reps + ' × ' : '') + tx('{n} min', { n: x.module.minutes }),
            x.module.goal ? x.module.goal + ' ' + (x.module.unit ? tx(x.module.unit) : '') : '',
            x.counts
              ? tx('What matters') + ': ' + tx(x.counts === 'timed' ? 'The time' : 'A tick is enough')
              : '',
            (x.module.fields || []).map(f => f.label).join(', '),
          ]
        : x.kind === 'bundle'
          ? [x.tpl.t, tx('{n} min', { n: x.tpl.m }), tx('inside') + ': ' + insideText(x.tpl)]
          : [howOften(x.tracker)],
    icon = x.kind === 'activity' ? x.module.icon : x.kind === 'bundle' ? x.icon : x.tracker.icon,
    links = x.kind === 'activity' ? x.module.links || [] : []
  return (
    '<li class="lbSeen"><span class="mi" aria-hidden="true">' +
    esc(icon || '·') +
    '</span><span class="mn"><em>' +
    esc(tx(x.kind === 'activity' ? 'Activity' : x.kind === 'bundle' ? 'Bundle' : 'Tracker')) +
    '</em><b>' +
    esc(name) +
    '</b><small>' +
    esc(facts.filter(Boolean).join(' · ')) +
    '</small>' +
    // where a link really goes is said in full, and it isn't a link yet
    links.map(l => '<small class="lbUrl">' + esc(l.name) + ': ' + esc(l.url) + '</small>').join('') +
    (name !== x.name
      ? '<small>' +
        esc(tx('You have {name} already; this one is added beside it.', { name: x.name })) +
        '</small>'
      : '') +
    '</span></li>'
  )
}

export async function openPaste(text?: string) {
  let given = text ?? ''
  if (text === undefined) {
    const clip = await readClip()
    if (clip && looksShared(answerIn(clip).text)) given = clip
  }
  box.classList.remove('obBox', 'iWide')
  box.innerHTML =
    '<h4>' +
    esc(tx('Paste something shared')) +
    '</h4><p class="hint">' +
    esc(tx('An AI’s answer, or what somebody sent you. You see what is in it before anything is saved.')) +
    '</p><textarea class="itx" id="paT" rows="5" spellcheck="false" placeholder="' +
    esc(tx('Paste here')) +
    '" aria-label="' +
    esc(tx('Paste something shared')) +
    '"></textarea><div id="paO" aria-live="polite"></div><div class="fg opts"><button type="button" class="p" id="paS" disabled>' +
    esc(tx('Add to my library')) +
    '</button><button type="button" id="cx">' +
    esc(tx('Back')) +
    '</button></div>'
  page()
  let things: Shared[] = []
  const ta = $('paT') as unknown as HTMLTextAreaElement,
    show = () => {
      // the instructions were copied back, maybe with the answer after them
      const { text: t, prompt: own } = answerIn(ta.value),
        r = readShared(t)
      things = r.things
      $('paS').disabled = !things.length
      $('paO').innerHTML = !ta.value.trim()
        ? ''
        : things.length
          ? '<ul class="lbList">' +
            things.map(aboutHTML).join('') +
            '</ul>' +
            (r.bad
              ? '<p class="hint">' +
                esc(tx('{n} more could not be read and is left out.', { n: r.bad })) +
                '</p>'
              : '')
          : '<p class="iErr">' +
            esc(
              own
                ? tx('That is the text for your AI, not its answer. Paste it into your AI first.')
                : tx('Nothing to add in this text. It should begin with “{head}”.', { head: HEAD }),
            ) +
            '</p>'
    }
  ta.value = given
  ta.oninput = show
  show()
  if (!given) ta.focus()
  $('paS').onclick = () => {
    const kept = things.filter(keepShared)
    if (kept.length) {
      saveSet()
      S.pendingRender = true
    }
    tab = 'mine'
    back()
    showNote(
      kept.length < things.length
        ? tx('There is no room for more trackers.')
        : kept.length === 1
          ? tx('{name} is in your library.', { name: nameOf(kept[0]) })
          : tx('{n} things are in your library.', { n: kept.length }),
    )
  }
  $('cx').onclick = back
}
const nameOf = (x: Shared) => x.name

// ---- a bundle by hand ----
function openBundle(g?: TreeGroup) {
  const t: CardTpl | undefined = g?.items[0],
    names = allModules().map(m => m.name)
  const insideNow = t
    ? [
        ...(t.inside || []).map(k => k.t),
        ...Object.entries(t.linked || {}).map(
          ([id, x]) => (x.n > 1 ? x.n + ' x ' : '') + (allModules().find(m => m.id === id)?.name || id),
        ),
      ].join(', ')
    : ''
  box.innerHTML =
    '<h4>' +
    esc(g ? g.name : tx('New bundle')) +
    '</h4><p class="hint">' +
    esc(tx('One activity with things inside it. Only the outer one takes time.')) +
    '</p><form id="buF" class="lbForm"><label>' +
    esc(tx('activity')) +
    '<input class="tin" id="buA" list="buL" maxlength="80" required value="' +
    esc(t?.t || '') +
    '" placeholder="' +
    esc(tx('Walk')) +
    '"></label><datalist id="buL">' +
    names.map(n => '<option value="' + esc(n) + '">').join('') +
    '</datalist><label>' +
    esc(tx('inside')) +
    '<input class="tin" id="buI" maxlength="300" value="' +
    esc(insideNow) +
    '" placeholder="' +
    esc(tx('podcast, coffee')) +
    '"></label><label>' +
    esc(tx('minutes')) +
    '<input class="tin" id="buM" type="number" inputmode="numeric" min="1" max="720" value="' +
    (t?.m || 30) +
    '"></label><label>' +
    esc(tx('name of the bundle')) +
    '<input class="tin" id="buN" maxlength="80" value="' +
    esc(g?.name || '') +
    '" placeholder="' +
    esc(tx('the same as the activity')) +
    '"></label><p class="iErr" id="buE" hidden></p><div class="fg opts"><button class="p" type="submit">' +
    esc(tx('Save')) +
    '</button>' +
    (g
      ? '<button type="button" id="buS">' +
        esc(tx('Share')) +
        '</button><button type="button" id="buD">' +
        esc(tx('Delete')) +
        '</button>'
      : '') +
    '<button type="button" id="cx">' +
    esc(tx('Back')) +
    '</button></div></form>'
  page()
  if (!g) $('buA').focus()
  ;($('buF') as unknown as HTMLFormElement).onsubmit = e => {
    e.preventDefault()
    const v = (id: string) =>
        $(id)
          .value.replace(/[\r\n]+/g, ' ')
          .trim(),
      // the same check a shared one goes through
      made = readShared(
        [
          HEAD,
          'bundle: ' + (v('buN') || v('buA')),
          'activity: ' + v('buA'),
          'minutes: ' + v('buM'),
          'inside: ' + v('buI'),
        ].join('\n'),
      ).things[0]
    if (made?.kind !== 'bundle') {
      show($('buE'), true)
      $('buE').textContent = tx('Say what is inside it, such as a podcast or a coffee.')
      return $('buI').focus()
    }
    if (g && t) {
      const was = new Map((t.inside || []).map(k => [k.t.toLowerCase(), k])),
        // what only the old one knows stays: who comes along, where, its size and looks
        next: CardTpl = {
          ...t,
          ...made.tpl,
          ic: made.tpl.ic || t.ic,
          inside: made.tpl.inside?.map(k => was.get(k.t.toLowerCase()) || k),
          linked: made.tpl.linked,
        }
      for (const [id, x] of Object.entries(next.linked || {}))
        if (t.linked?.[id]?.values) next.linked![id] = { ...x, values: t.linked[id].values }
      if (!next.inside) delete next.inside
      if (!next.linked) delete next.linked
      S.set.groups = upsertById(S.set.groups || [], { ...g, name: made.name, items: [next] })
    } else keepShared(made)
    saveSet()
    S.pendingRender = true
    tab = 'mine'
    back()
  }
  if (g) {
    $('buS').onclick = () => openShare(shareBundle(g), () => openBundle(g))
    let sure = false
    $('buD').onclick = () => {
      if (!sure) {
        sure = true
        $('buD').textContent = tx('Tap again to delete')
        return
      }
      S.set.groups = removeById(S.set.groups || [], g.id)
      saveSet()
      back()
    }
  }
  $('cx').onclick = back
}
