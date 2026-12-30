// Magic Edit sheet in Play: describe how your day changed -> copy/share prompt with current plan JSON ->
// paste AI reply -> inspect Added / Moved / Removed / Length diff -> Apply with Undo.
import { buildMagicEditPrompt, diffMagicEdit, type MagicDiff } from '../../core/magicEdit'
import { LIVE_DATE, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import { save, writeTimer } from '../../core/store'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { readClip } from '../io/io'
import { render } from '../render'
import { tx } from '../settings/lang'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { showUndoToast } from '../spine/rowfx'
import { emptyHTML } from '../../fx/empty'

const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function'

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

async function shareText(text: string): Promise<boolean> {
  if (!canShare()) return false
  try {
    await navigator.share({ title: 'done/by · Magic edit', text })
    return true
  } catch {
    return false
  }
}

function renderDiffHtml(diff: MagicDiff): string {
  if (!diff.hasChanges) {
    return emptyHTML('find', tx('No changes found'))
  }
  const rows: string[] = []
  const pushRow = (cls: string, badge: string, name: string, detail?: string) => {
    rows.push(
      '<li class="meRow ' +
        cls +
        '"><span class="meBadge">' +
        esc(badge) +
        '</span><span class="meName">' +
        esc(name) +
        '</span>' +
        (detail ? '<span class="meDet">' + esc(detail) + '</span>' : '') +
        '</li>',
    )
  }
  for (const a of diff.added) {
    pushRow('add', tx('Added'), a.name, (a.start ? a.start + ' · ' : '') + a.minutes + 'm')
  }
  for (const m of diff.moved) {
    const det =
      m.fromStart && m.toStart
        ? m.fromStart + ' → ' + m.toStart
        : m.toStart
          ? '→ ' + m.toStart
          : m.fromStart
            ? m.fromStart + ' → ' + tx('Reordered')
            : tx('Reordered')
    pushRow('mov', tx('Moved'), m.name, det)
  }
  for (const l of diff.length) {
    pushRow('len', tx('Length'), l.name, l.fromMin + 'm → ' + l.toMin + 'm')
  }
  for (const r of diff.removed) {
    pushRow('rem', tx('Removed'), r.name)
  }
  for (const o of diff.other) {
    pushRow('upd', tx('Updated'), o.name)
  }
  return (
    '<ul class="meDiff" aria-label="' +
    esc(tx('Magic edit')) +
    '">' +
    rows.join('') +
    '</ul><p class="meSafe">' +
    esc(tx('Finished tasks and history stay untouched.')) +
    '</p>'
  )
}

/** Open the single calm Magic Edit sheet from Play. */
export function openMagicEdit() {
  let step: 'ask' | 'paste' = 'ask'
  let changeText = ''
  let replyText = ''
  let copiedOk = false
  let lastDiff: MagicDiff | null = null

  const runningId = () => (S.timer && S.timer.date === LIVE_DATE ? S.timer.id.split('#')[0] : undefined)

  const paint = () => {
    if (step === 'ask') {
      box.innerHTML =
        '<div class="meSheet">' +
        '<div class="fmHead"><h4>✦ ' +
        esc(tx('Magic edit')) +
        '</h4><button type="button" class="x" id="meClose" aria-label="' +
        esc(tx('Close')) +
        '">×</button></div>' +
        '<label class="meLbl" for="meAsk">' +
        esc(tx('How has your day changed?')) +
        '</label>' +
        '<textarea class="meTxt" id="meAsk" rows="3" placeholder="' +
        esc(tx('e.g. Move meeting to 15:00, skip Walk, make Reading 40 min')) +
        '">' +
        esc(changeText) +
        '</textarea>' +
        '<p class="meErr" id="meAskErr" hidden></p>' +
        '<div class="meActs">' +
        '<button type="button" class="p" id="meCopy">' +
        esc(tx('Copy prompt')) +
        '</button>' +
        (canShare()
          ? '<button type="button" class="meSec" id="meShare">' + esc(tx('Share to AI')) + '</button>'
          : '') +
        '</div>' +
        '<button type="button" class="meLink" id="meHave">' +
        esc(tx('I have the reply')) +
        ' →</button>' +
        '</div>'

      $('meClose').onclick = closeSheet
      const ta = $('meAsk') as HTMLTextAreaElement
      ta.oninput = () => {
        changeText = ta.value
        const err = document.getElementById('meAskErr')
        if (err) err.hidden = true
      }
      const goWithPrompt = async (share: boolean) => {
        changeText = ta.value.trim()
        if (!changeText) {
          const err = document.getElementById('meAskErr')
          if (err) {
            err.textContent = tx('Type what changed first.')
            err.hidden = false
          }
          ta.focus()
          return
        }
        const prompt = buildMagicEditPrompt(liveDay(), changeText)
        copiedOk = await copyText(prompt)
        step = 'paste'
        paint()
        if (share) void shareText(prompt)
      }
      $('meCopy').onclick = () => void goWithPrompt(false)
      const shareBtn = document.getElementById('meShare')
      if (shareBtn) shareBtn.onclick = () => void goWithPrompt(true)
      $('meHave').onclick = () => {
        changeText = ta.value.trim()
        copiedOk = false
        step = 'paste'
        paint()
      }
      ta.focus()
      return
    }

    box.innerHTML =
      '<div class="meSheet">' +
      '<div class="fmHead"><h4>✦ ' +
      esc(tx('Magic edit')) +
      '</h4><button type="button" class="x" id="meClose" aria-label="' +
      esc(tx('Close')) +
      '">×</button></div>' +
      (copiedOk ? '<p class="meStatus">' + esc(tx('Prompt copied')) + ' ' + PX_CHECK + '</p>' : '') +
      '<div class="mePasteBar">' +
      '<button type="button" class="p" id="mePasteBtn">' +
      esc(tx('Paste reply')) +
      '</button>' +
      '<button type="button" class="meLink" id="meBack">‹ ' +
      esc(tx('Back')) +
      '</button>' +
      '</div>' +
      '<textarea class="meTxt meCode" id="meReply" rows="4" spellcheck="false" placeholder="' +
      esc(tx('Paste the AI’s reply here')) +
      '">' +
      esc(replyText) +
      '</textarea>' +
      '<div class="meOut" id="meOut" aria-live="polite"></div>' +
      '<div class="meActs" id="meApplyRow" hidden>' +
      '<button type="button" class="p" id="meApply">' +
      esc(tx('Apply changes')) +
      '</button>' +
      '</div>' +
      '</div>'

    $('meClose').onclick = closeSheet
    $('meBack').onclick = () => {
      step = 'ask'
      paint()
    }
    const ta = $('meReply') as HTMLTextAreaElement
    const out = $('meOut')
    const applyRow = $('meApplyRow')

    const evaluate = (raw: string) => {
      replyText = raw
      lastDiff = null
      if (!raw.trim()) {
        out.innerHTML = ''
        applyRow.hidden = true
        return
      }
      const res = diffMagicEdit(liveDay(), raw, { running: runningId() })
      if (!res.ok) {
        out.innerHTML = '<p class="meErr">' + esc(tx(res.error)) + '</p>'
        applyRow.hidden = true
        return
      }
      lastDiff = res
      out.innerHTML = renderDiffHtml(res)
      applyRow.hidden = !res.hasChanges
    }

    ta.oninput = () => evaluate(ta.value)
    $('mePasteBtn').onclick = async () => {
      const clip = await readClip()
      if (clip && clip.trim()) {
        ta.value = clip
        evaluate(clip)
      } else {
        ta.focus()
      }
    }
    $('meApply').onclick = () => {
      if (!lastDiff || !lastDiff.hasChanges) return
      const beforeDay = JSON.parse(JSON.stringify(liveDay()))
      const beforeTimer = S.timer ? JSON.parse(JSON.stringify(S.timer)) : null
      const applied = JSON.parse(JSON.stringify(lastDiff.nextDay))
      S.day = applied
      S.days.set(LIVE_DATE, applied)
      S.rowCache.clear()
      save()
      S.pendingRender = true
      closeSheet()
      render()
      showUndoToast(
        tx('Plan updated'),
        () => {
          S.day = beforeDay
          S.days.set(LIVE_DATE, beforeDay)
          S.timer = beforeTimer
          writeTimer()
          S.rowCache.clear()
          save()
          render()
        },
        'magicUndo',
      )
    }

    if (replyText.trim()) evaluate(replyText)
  }

  openSheet()
  paint()
}
