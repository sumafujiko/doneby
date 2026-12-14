// The settings sheet, and the Markdown export of the day.
// Reset today also lives here (Settings, and the reset button in the plan header in edit mode).
import type { CardTpl, Day, Item, Settings } from '../../core/types'
import { DEF, GAPS, RESTS, STARTER, THEMES } from '../../core/content'
import { LANGS, type Lang } from '../../core/i18n'
import { AUTO_SIDES, autoSideId, type AutoSide } from '../../core/timeline'
import { D, DATE, fromTpl, gap, isRep, restDef, title } from '../../core/plan'
import { S } from '../../core/state'
import { CITIES } from '../../core/sun'
import { save, saveSet } from '../../core/store'
import { eur, hm } from '../../core/time'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { stopRest, stopTimer } from '../spine/actions'
import { coffeeCSV } from '../coffee/coffee'
import { render } from '../render'
import { renderList } from '../spine/tree'
import { box, chipRow, closeSheet, openSheet } from '../sheets/sheet'
import { applyTheme } from './theme'
import { curLang, t } from './lang'
import { moduleIdOf, valueText } from '../../core/modules'
import { openModules } from '../modules/modules'
import { openThemes } from '../themes/themes'
import { openPlans } from '../plans/plans'
import { openOnboarding } from '../onboarding/onboarding'
import { copyPlanningPrompt, copyTodayForAI, exportAll, exportToday, openImport } from '../io/io'

/**
 * Put today back to its start: an empty plan (the saved day can be loaded from there),
 * not started, nothing ticked. Coffee and notes stay; past days, the log, modules and saved plans are untouched.
 */
export function resetToday() {
  const d = D(),
    keep = { coffee: d.coffee, wrap: d.wrap, brief: d.brief }
  S.day = Object.assign({ date: DATE }, keep) as Day
  stopTimer()
  stopRest()
  D()
  S.rowCache.clear()
  $('list').innerHTML = ''
  save()
  closeSheet()
  render()
}
/** Ask first: a reset can't be undone. */
export function openReset() {
  box.innerHTML =
    '<h4>Reset today?</h4>' +
    '<p class="hint">Today starts again empty: not started, nothing planned or ticked, your changes to today gone. This can’t be undone.</p>' +
    '<p class="hint">Stays: coffee and notes, past days, the log, modules and your saved plans (your saved day is one click away on the empty plan).</p>' +
    '<div class="opts"><button class="p" id="rsGo">Reset today</button><button id="cx">Cancel</button></div>'
  openSheet()
  $('rsGo').onclick = resetToday
  $('cx').onclick = closeSheet
  $('cx').focus()
}
export function openSettings() {
  const d = D()
  let armed = false
  const w = S.set.widgets || {}
  box.innerHTML =
    '<h4>' +
    t('settingsTitle') +
    '</h4><div class="lab">' +
    t('languageLab') +
    '</div>' +
    chipRow(
      'ln',
      LANGS.map(l => l.id),
      curLang(),
      v => LANGS.find(l => l.id === v)?.label || String(v),
    ) +
    '<div class="lab">' +
    t('colourLab') +
    '</div><div class="sw" id="sw">' +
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
    chipRow('sc', ['system', 'light', 'dark'], S.set.scheme || 'system') +
    '<div class="lab">animations</div>' +
    chipRow('mo', ['smooth', 'reduced'], S.set.motion || 'smooth') +
    '<div class="lab">' +
    t('cardSidesLab') +
    '</div>' +
    chipRow(
      'as',
      AUTO_SIDES.map(a => a.id),
      autoSideId(S.set.autoSide),
      v => AUTO_SIDES.find(a => a.id === v)?.label || String(v),
    ) +
    '<div class="lab">widgets</div><div class="tg"><button id="wC" aria-pressed="' +
    (w.coffee === true) +
    '">Legacy coffee counter<i></i></button><button id="wL" aria-pressed="' +
    (w.links !== false) +
    '">Reading links<i></i></button></div>' +
    '<div class="lab">all breaks</div><div class="chips" id="gG">' +
    GAPS.map(
      g => '<button data-v="' + g + '" aria-pressed="' + (g === gap()) + '">' + g + ' min</button>',
    ).join('') +
    '</div>' +
    '<div class="lab">rest between reps <small>· a card can set its own</small></div><div class="chips" id="gR">' +
    RESTS.map(
      g => '<button data-v="' + g + '" aria-pressed="' + (g === restDef()) + '">' + g + ' min</button>',
    ).join('') +
    '</div>' +
    '<div class="lab">day &amp; night <small>· sunrise and sunset from your nearest city</small></div>' +
    '<select class="tin" id="sCity" aria-label="Nearest city"><option value="">No city (day and night off)</option>' +
    CITIES.map(
      c =>
        '<option value="' +
        c.id +
        '"' +
        (c.id === S.set.city ? ' selected' : '') +
        '>' +
        esc(c.name) +
        '</option>',
    ).join('') +
    '</select><div class="tg"><button id="wN" aria-pressed="' +
    (S.set.sky !== false) +
    '">Show leaves after dark as night<i></i></button><button id="wW" aria-pressed="' +
    (S.set.wake !== false) +
    '">Track my wake-up time<i></i></button></div>' +
    '<label class="lab" for="sBed">usual bedtime</label><input class="tin" id="sBed" type="time" value="' +
    (S.set.bedtime || '') +
    '" aria-label="Usual bedtime (24h)">' +
    '<div class="lab">developer</div><div class="tg"><button id="wD" aria-pressed="' +
    !!S.set.dev +
    '">Tick from the plan (testing)<i></i></button></div>' +
    '<div class="opts">' +
    '<div class="lab">your day</div>' +
    (d.startedAt ? '<button id="mBack">Back to planning<small>keeps ticks</small></button>' : '') +
    '<button id="mReset">Reset today to my day<small>clears ticks and changes · coffee + notes stay</small></button>' +
    '<button id="mPlans">Saved plans &amp; tree groups<small>save named day templates and reusable activity bundles</small></button>' +
    '<button id="mSave">Save today as my day<small>order, lengths, sizes and icons become your default</small></button>' +
    '<button id="mStarter">Try the fresh start<small>what a new person sees: wake up, breakfast, finish</small></button>' +
    '<button id="mTour">Quick tour<small>the intro and quick questions again</small></button>' +
    '<div class="lab">modules</div><button id="mMods">Edit modules<small>your activities: length, reps, size, details to track, links</small></button>' +
    '<div class="lab">tree &amp; rarity</div><button id="mThemes">Theme &amp; tree editor<small>tree themes, rarity tiers &amp; live mini-tree preview</small></button>' +
    '<div class="lab">plan with an AI</div><button id="mAsk">Copy a planning prompt<small>paste it into Claude or another AI, talk through your day, paste its answer back here</small></button>' +
    '<button id="mImp">Import a plan<small>paste or open a .doneby.json file · you can also drop one on the page</small></button>' +
    '<div class="lab">your data</div><button id="mAI">Copy today for an AI<small>summary + the day as a doneby file</small></button>' +
    '<button id="mDay">Export today (.doneby.json)<small>plan, log and modules</small></button>' +
    '<button id="mExp">Export everything (.doneby.json)<small>every day, the log, modules, coffee and settings</small></button>' +
    '<button id="mMd">Copy as Markdown</button><button id="mCsv">Coffee log (.csv)</button><button class="p" id="cx">Done</button></div>'
  openSheet()
  box.querySelectorAll<HTMLElement>('#ln button').forEach(
    b =>
      (b.onclick = () => {
        S.set.lang = b.dataset.v as Lang
        applyTheme()
        saveSet()
        S.pendingRender = true
        S.rowCache.clear()
        render()
        openSettings()
      }),
  )
  box.querySelectorAll<HTMLElement>('#sw button').forEach(
    b =>
      (b.onclick = () => {
        S.set.theme = b.dataset.t!
        box
          .querySelectorAll<HTMLElement>('#sw button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        applyTheme()
        saveSet()
      }),
  )
  box.querySelectorAll<HTMLElement>('#mo button').forEach(
    b =>
      (b.onclick = () => {
        S.set.motion = b.dataset.v as Settings['motion']
        box
          .querySelectorAll<HTMLElement>('#mo button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        applyTheme()
        saveSet()
      }),
  )
  box.querySelectorAll<HTMLElement>('#as button').forEach(
    b =>
      (b.onclick = () => {
        S.set.autoSide = autoSideId(b.dataset.v) as AutoSide
        box
          .querySelectorAll<HTMLElement>('#as button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        saveSet()
        S.rowCache.clear()
        S.pendingRender = true
        renderList()
        render()
      }),
  )
  box.querySelectorAll<HTMLElement>('#sc button').forEach(
    b =>
      (b.onclick = () => {
        S.set.scheme = b.dataset.v as Settings['scheme']
        box
          .querySelectorAll<HTMLElement>('#sc button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        applyTheme()
        saveSet()
      }),
  )
  const tg = (id: string, k: 'coffee' | 'links') => {
    $(id).onclick = () => {
      S.set.widgets = Object.assign({ coffee: false, links: true }, S.set.widgets)
      S.set.widgets[k] = !S.set.widgets[k]
      $(id).setAttribute('aria-pressed', String(S.set.widgets[k]))
      applyTheme()
      saveSet()
      S.pendingRender = true
      $('now').dataset.key = ''
    }
  }
  tg('wC', 'coffee')
  tg('wL', 'links')
  box.querySelectorAll<HTMLElement>('#gG button').forEach(
    b =>
      (b.onclick = () => {
        d.gap = +b.dataset.v!
        d.items.forEach(i => delete i.gb)
        box
          .querySelectorAll<HTMLElement>('#gG button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        save()
        render()
      }),
  )
  box.querySelectorAll<HTMLElement>('#gR button').forEach(
    b =>
      (b.onclick = () => {
        S.set.rest = +b.dataset.v!
        box
          .querySelectorAll<HTMLElement>('#gR button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        saveSet()
        S.rowCache.clear()
        S.pendingRender = true
      }),
  )
  ;($('sCity') as HTMLSelectElement).onchange = e => {
    const v = (e.target as HTMLSelectElement).value
    if (v) S.set.city = v
    else delete S.set.city
    saveSet()
    S.rowCache.clear()
    S.pendingRender = true
  }
  $('wN').onclick = () => {
    S.set.sky = S.set.sky === false
    $('wN').setAttribute('aria-pressed', String(S.set.sky))
    saveSet()
    S.rowCache.clear()
    S.pendingRender = true
  }
  $('sBed').onchange = () => {
    const v = ($('sBed') as HTMLInputElement).value
    if (v) S.set.bedtime = v
    else delete S.set.bedtime
    saveSet()
    S.pendingRender = true
  }
  $('wW').onclick = () => {
    S.set.wake = S.set.wake === false
    $('wW').setAttribute('aria-pressed', String(S.set.wake))
    saveSet()
    S.pendingRender = true
  }
  $('wD').onclick = () => {
    S.set.dev = !S.set.dev
    $('wD').setAttribute('aria-pressed', String(S.set.dev))
    saveSet()
    S.rowCache.clear()
    S.pendingRender = true
  }
  const bk = $('mBack')
  if (bk)
    bk.onclick = () => {
      delete d.startedAt
      delete d.plannedEnd
      delete d.mode
      d.items.forEach(i => {
        if (i.status === 'todo') i.startAt = null
      })
      stopTimer()
      save()
      closeSheet()
      render()
    }
  $('mReset').onclick = () => {
    if (!armed) {
      armed = true
      $('mReset').innerHTML = 'Tap again'
      $('mReset').classList.add('p')
      return
    }
    resetToday()
  }
  $('mSave').onclick = () => {
    S.set.day = D()
      .items.filter(i => i.status !== 'dropped')
      .map(i => {
        const t: CardTpl = {
          k: DEF[i.k] ? i.k : undefined,
          t: title(i),
          m: i.shrunk && i.orig ? i.orig.m! : i.m,
          w: i.w,
          ic: i.ic,
          side: i.side,
        }
        if (isRep(i)) t.reps = i.reps || 3
        if (i.rest != null) t.rest = i.rest
        if (i.values) t.values = i.values
        return t
      })
    saveSet()
    $('mSave').innerHTML = 'Saved as my day ' + PX_CHECK
  }
  let armS = false
  $('mStarter').onclick = () => {
    if (!armS) {
      armS = true
      $('mStarter').innerHTML = 'Tap again · replaces today'
      $('mStarter').classList.add('p')
      return
    }
    const keep = { coffee: d.coffee, wrap: d.wrap, brief: d.brief }
    S.day = Object.assign({ date: DATE }, keep) as Day
    S.day.items = fromTpl(STARTER)
    stopTimer()
    D()
    S.rowCache.clear()
    $('list').innerHTML = ''
    save()
    closeSheet()
    render()
  }
  $('mExp').onclick = async () => {
    if (await exportAll()) $('mExp').innerHTML = 'Exported ' + PX_CHECK
  }
  $('mDay').onclick = async () => {
    if (await exportToday()) $('mDay').innerHTML = 'Exported ' + PX_CHECK
  }
  $('mAI').onclick = () => copyTodayForAI($('mAI'))
  $('mAsk').onclick = () => copyPlanningPrompt($('mAsk'))
  $('mImp').onclick = () => openImport()
  $('mMods').onclick = () => openModules()
  $('mPlans').onclick = () => openPlans()
  $('mTour').onclick = () => openOnboarding()
  $('mThemes').onclick = () => openThemes(openSettings)
  $('mMd').onclick = async () => {
    try {
      await navigator.clipboard.writeText(md())
      $('mMd').textContent = 'Copied'
    } catch (e) {}
  }
  $('mCsv').onclick = async () => {
    const csv = await coffeeCSV()
    if (S.dl) {
      try {
        await S.dl.save({ filename: 'coffee log.csv', data: csv })
        return
      } catch (e) {}
    }
    try {
      await navigator.clipboard.writeText(csv)
      $('mCsv').textContent = 'Copied'
    } catch (e) {}
  }
  $('cx').onclick = closeSheet
}

const vt = (i: Item) => (valueText(i) ? ' [' + valueText(i) + ']' : '')
export function md() {
  const d = D(),
    it = d.items,
    L = [
      '# ' + DATE + ' doneby',
      '',
      d.startedAt ? 'Started ' + hm(d.startedAt) + ' · Planned finish ' + hm(d.plannedEnd) : ' · Not started',
      '',
    ]
  const ex = (i: Item) =>
    isRep(i)
      ? ' (' +
        (i.repsDone || 0) +
        '/' +
        (i.stoppedEarly ? i.orig?.reps || i.reps : i.reps) +
        ' reps of ' +
        i.m +
        ' min' +
        (i.stoppedEarly ? ', stopped early' : '') +
        ')'
      : ''
  const done = it.filter(i => i.status === 'done').sort((a, b) => a.doneAt! - b.doneAt!)
  if (done.length) {
    L.push('## Done')
    done.forEach(i =>
      L.push(
        '- ' +
          (i.early ? '(before start) ' : hm(i.doneAt) + ' ') +
          title(i) +
          vt(i) +
          ex(i) +
          (i.extra ? ' (bonus)' : '') +
          (i.shrunk ? ' (smaller version of ' + (i.orig ? i.orig.t : '') + ')' : '') +
          (isRep(i) ? '' : ' · planned ' + i.m + ' min') +
          (i.startAt && !i.early ? ', took ' + Math.round((i.doneAt! - i.startAt) / 60000) + ' min' : '') +
          (i.reason ? ' · reason: ' + i.reason : ''),
      ),
    )
    L.push('')
  }
  const dr = it.filter(i => i.status === 'dropped')
  if (dr.length) {
    L.push('## Dropped')
    dr.forEach(i => L.push('- ' + title(i) + ex(i) + (i.reason ? ' · ' + i.reason : '')))
    L.push('')
  }
  const lf = it.filter(i => i.status === 'todo')
  if (lf.length) {
    L.push('## Not reached')
    lf.forEach(i =>
      L.push(
        '- ' +
          title(i) +
          ex(i) +
          (i.pushed ? ' (pushed ' + i.pushed + '×)' : '') +
          (i.reason ? ' · ' + i.reason : ''),
      ),
    )
    L.push('')
  }
  if (d.coffee.length) {
    const s = d.coffee.reduce((a, c) => a + (c.p || 0), 0)
    L.push(
      '## Coffee',
      '',
      d.coffee.length +
        ' cups' +
        (s ? ' · ' + eur(s) : '') +
        ': ' +
        d.coffee.map(c => hm(c.t) + ' ' + c.w + (c.dr && c.w !== 'Home' ? ' (' + c.dr + ')' : '')).join(', '),
      '',
    )
  } else {
    const cl = it.find(i => i.status !== 'dropped' && moduleIdOf(i) === 'coffee' && i.values?.cups)
    if (cl) L.push('## Coffee', '', valueText(cl), '')
  }
  if (d.wrap && (d.wrap.tidy || d.wrap.raw)) L.push('## Note', '', (d.wrap.tidy || d.wrap.raw)!, '')
  return L.join('\n')
}
