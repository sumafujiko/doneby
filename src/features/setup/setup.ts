// "Set this up once" AI setup guide: big buttons for ChatGPT, Claude, Gemini and Other,
// one step per screen, using real verified menu names and clean fallbacks, ending "Now say: plan my day".
import { writeKey } from '../../core/backend'
import { esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { tileArt } from '../../fx/tileArt'
import { curLang, tx } from '../settings/lang'
import { closePopover } from '../sheets/popover'
import { SKILL_INSTRUCTIONS, SKILL_VERSION, SKILL_ZIP_URL } from './skillMeta'

export type AiChoice = 'chatgpt' | 'claude' | 'gemini' | 'other'

export const SETUP_DONE_KEY = 'dp-setup-done'
export const SETUP_OFFERED_KEY = 'dp-setup-offered'
export const SKILL_SEEN_KEY = 'dp-skill-seen'

interface StepDef {
  title: string
  body: string
  note?: string
  action?: 'copy' | 'download' | 'both'
  final?: boolean
}

const STEPS: Record<AiChoice, StepDef[]> = {
  chatgpt: [
    {
      title: 'Copy the instructions',
      body: 'Tap the button below to copy the done/by planner instructions. You will paste them into a ChatGPT Project so ChatGPT remembers them.',
      note: 'On eligible Business, Enterprise or Edu plans, you can also download the skill ZIP and upload it under Plugins → Skills.',
      action: 'both',
    },
    {
      title: 'Create a Project in ChatGPT',
      body: 'Open chatgpt.com. In the left sidebar, find Projects and click + (New project). Name it done/by and click Create project.',
      note: 'Fallback: if you do not see Projects, open Settings → Personalization → Custom Instructions (or Settings → Customize ChatGPT on mobile).',
    },
    {
      title: 'Paste the instructions',
      body: 'Open your done/by project, choose Project Instructions, paste the instructions you copied, and save.',
      note: 'Every new chat started inside your done/by project will now know how to plan your day.',
    },
    {
      title: 'Now say: plan my day',
      body: 'Start a new chat inside your done/by project and say "plan my day" followed by your day in your own words. When ChatGPT gives you the plan card, tap Copy on the card and paste it into done/by.',
      final: true,
    },
  ],
  claude: [
    {
      title: 'Download the skill ZIP',
      body: 'Download doneby-planner.zip to your device. Leave it as a .zip file — do not unzip it.',
      note: 'No Skills option on your plan? Tap Copy instructions instead and paste them into a Claude Project or chat.',
      action: 'both',
    },
    {
      title: 'Check Capabilities in Claude',
      body: 'Open claude.ai, open Settings → Capabilities, and make sure Code execution and File creation are turned on.',
      note: 'Claude needs those two toggles on so custom skills can run.',
    },
    {
      title: 'Upload doneby-planner.zip',
      body: 'Go to Customize → Skills, click + (Create skill) → Upload a skill, and pick doneby-planner.zip. Make sure its switch is turned ON.',
      note: 'If you are on the updated sidebar, check Settings or Plugins → Upload skill.',
    },
    {
      title: 'Now say: plan my day',
      body: 'Open a new chat in Claude and say "plan my day" followed by your day in your own words. When Claude gives you the plan card, tap Copy on the card and paste it into done/by.',
      final: true,
    },
  ],
  gemini: [
    {
      title: 'Copy the instructions',
      body: 'Tap Copy instructions below. You will make a Gemini skill by hand by pasting them in once.',
      action: 'copy',
    },
    {
      title: 'Open Skills in Gemini',
      body: 'Open gemini.google.com. In the left sidebar, open Customize → Skills (or Gems → Gem Manager if your account still shows Gems) and click Create (or New Gem).',
      note: 'Google moved Gems into Skills — both work the same way here.',
    },
    {
      title: 'Name it and paste',
      body: 'Name it "done/by planner", paste the instructions you copied into the Instructions box, and click Save.',
      note: 'You can test it right away in the preview panel if you like.',
    },
    {
      title: 'Now say: plan my day',
      body: 'Open a new chat in Gemini (or open your done/by planner skill) and say "plan my day" with your day in your own words. Tap Copy on the plan card and paste it into done/by.',
      final: true,
    },
  ],
  other: [
    {
      title: 'Just copy the instructions each time',
      body: 'Tap Copy instructions below. If your AI has a "Custom instructions" or "System prompt" box, paste them there once — otherwise just paste them at the start of a new chat whenever you plan a day.',
      action: 'copy',
    },
    {
      title: 'Now say: plan my day',
      body: 'Paste the instructions into your AI, then say "plan my day" and describe your day in your own words. Tap Copy on the plan card and paste it into done/by.',
      final: true,
    },
  ],
}

// Local trilingual labels for chrome controls
const T_MAP: Record<string, [string, string]> = {
  'Set up your AI once': ['AIを一度だけ設定する', 'KI einmal einrichten'],
  'Pick the AI you use. One short step per screen, then you only say "plan my day".': [
    '使っているAIを選んでください。1画面1ステップで完了します。あとは「plan my day」と言うだけです。',
    'Wähle deine KI. Ein kurzer Schritt pro Bildschirm — danach sagst du nur noch „plan my day“.',
  ],
  Close: ['閉じる', 'Schließen'],
  Back: ['戻る', 'Zurück'],
  Next: ['次へ', 'Weiter'],
  Done: ['完了', 'Fertig'],
  'Copy instructions': ['指示文をコピー', 'Anleitung kopieren'],
  Copied: ['コピーしました', 'Kopiert'],
  'Download skill ZIP': ['スキルZIPを保存', 'Skill-ZIP laden'],
  'Change AI': ['別のAIを選ぶ', 'KI wechseln'],
  'Just copy the instructions each time': ['毎回コピーして使う', 'Anleitung jedes Mal kopieren'],
}

function lt(en: string): string {
  const lang = curLang()
  if (lang === 'ja') return T_MAP[en]?.[0] || en
  if (lang === 'de') return T_MAP[en]?.[1] || en
  return en
}

let overlay: HTMLElement | null = null
let prevFocus: HTMLElement | null = null
let choice: AiChoice | null = null
let stepIdx = 0

function ensureOverlay(): HTMLElement {
  if (overlay) return overlay
  overlay = document.createElement('section')
  overlay.id = 'aiSetup'
  overlay.className = 'aiSetup'
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.setAttribute('aria-label', lt('Set up your AI once'))
  overlay.hidden = true
  overlay.addEventListener('click', e => {
    if (e.target === overlay) closeSetup()
  })
  overlay.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeSetup()
  })
  document.body.appendChild(overlay)
  return overlay
}

export function closeSetup() {
  if (!overlay) return
  overlay.hidden = true
  document.documentElement.classList.remove('setupOn')
  prevFocus?.focus()
}

export function openSetup(initial?: AiChoice) {
  closePopover(false)
  prevFocus = document.activeElement as HTMLElement | null
  choice = initial ?? null
  stepIdx = 0
  const root = ensureOverlay()
  root.hidden = false
  document.documentElement.classList.add('setupOn')
  draw()
  const focusable = root.querySelector<HTMLElement>('button')
  focusable?.focus()
}

const ART = '<span class="tlArt" aria-hidden="true">' + tileArt('robot') + '</span>'
function chooserHTML(): string {
  return (
    '<div class="suBox">' +
    '<header class="suHead"><h2><span class="acc">//</span> ' +
    esc(lt('Set up your AI once')) +
    '</h2><button type="button" class="suX" id="suX" aria-label="' +
    esc(lt('Close')) +
    '">×</button></header>' +
    '<p class="suLead">' +
    esc(lt('Pick the AI you use. One short step per screen, then you only say "plan my day".')) +
    '</p>' +
    '<div class="suGrid">' +
    '<button type="button" class="suBig" data-ai="chatgpt">' +
    ART +
    '<b>ChatGPT</b><small>Projects · Custom instructions</small></button>' +
    '<button type="button" class="suBig" data-ai="claude">' +
    ART +
    '<b>Claude</b><small>Upload doneby-planner.zip</small></button>' +
    '<button type="button" class="suBig" data-ai="gemini">' +
    ART +
    '<b>Gemini</b><small>Create a Skill / Gem</small></button>' +
    '<button type="button" class="suBig" data-ai="other">' +
    ART +
    '<b>Other</b><small>' +
    esc(lt('Just copy the instructions each time')) +
    '</small></button>' +
    '</div>' +
    '<footer class="suFoot"><small class="suVer">done/by planner v' +
    esc(SKILL_VERSION) +
    '</small></footer>' +
    '</div>'
  )
}

function stepHTML(ai: AiChoice, idx: number): string {
  const list = STEPS[ai]
  const s = list[idx]
  const aiName =
    ai === 'chatgpt' ? 'ChatGPT' : ai === 'claude' ? 'Claude' : ai === 'gemini' ? 'Gemini' : 'Other'

  let actionBlock = ''
  if (s.action === 'copy') {
    actionBlock =
      '<div class="suActs"><button type="button" class="p" id="suCopy">' +
      esc(lt('Copy instructions')) +
      '</button></div>'
  } else if (s.action === 'download') {
    actionBlock =
      '<div class="suActs"><a class="suBtn p" id="suDl" href="' +
      esc(SKILL_ZIP_URL) +
      '" download="doneby-planner.zip">' +
      esc(lt('Download skill ZIP')) +
      '</a></div>'
  } else if (s.action === 'both') {
    const zipFirst = ai === 'claude'
    const dl =
      '<a class="suBtn' +
      (zipFirst ? ' p' : '') +
      '" id="suDl" href="' +
      esc(SKILL_ZIP_URL) +
      '" download="doneby-planner.zip">' +
      esc(lt('Download skill ZIP')) +
      '</a>'
    const cp =
      '<button type="button" class="' +
      (zipFirst ? '' : 'p') +
      '" id="suCopy">' +
      esc(lt('Copy instructions')) +
      '</button>'
    actionBlock = '<div class="suActs">' + (zipFirst ? dl + cp : cp + dl) + '</div>'
  }

  return (
    '<div class="suBox">' +
    '<header class="suHead"><h2><span class="acc">//</span> ' +
    esc(aiName) +
    ' <small class="suCount">' +
    (idx + 1) +
    ' / ' +
    list.length +
    '</small></h2><button type="button" class="suX" id="suX" aria-label="' +
    esc(lt('Close')) +
    '">×</button></header>' +
    '<div class="suDots" aria-hidden="true">' +
    list.map((_, i) => '<i class="' + (i <= idx ? 'on' : '') + '"></i>').join('') +
    '</div>' +
    '<div class="suBody">' +
    '<h3 class="' +
    (s.final ? 'suFinal' : '') +
    '">' +
    esc(s.title) +
    '</h3>' +
    '<p>' +
    esc(s.body) +
    '</p>' +
    actionBlock +
    (s.final
      ? '<div class="suPhrase"><code>plan my day</code><button type="button" id="suCopyPhrase">' +
        esc(tx('Copy phrase')) +
        '</button></div>'
      : '') +
    (s.note ? '<p class="suNote">' + esc(s.note) + '</p>' : '') +
    '</div>' +
    '<footer class="suNav">' +
    '<button type="button" id="suBack">' +
    esc(idx === 0 ? lt('Change AI') : lt('Back')) +
    '</button>' +
    (idx < list.length - 1
      ? '<button type="button" class="p" id="suNext">' + esc(lt('Next')) + '</button>'
      : '<button type="button" class="p" id="suDone">' + esc(lt('Done')) + '</button>') +
    '</footer>' +
    '</div>'
  )
}

function draw() {
  if (!overlay) return
  overlay.innerHTML = choice ? stepHTML(choice, stepIdx) : chooserHTML()

  overlay.querySelector<HTMLButtonElement>('#suX')!.onclick = closeSetup

  if (!choice) {
    overlay.querySelectorAll<HTMLButtonElement>('.suBig').forEach(btn => {
      btn.onclick = () => {
        choice = btn.dataset.ai as AiChoice
        stepIdx = 0
        draw()
      }
    })
    return
  }

  const cpBtn = overlay.querySelector<HTMLButtonElement>('#suCopy')
  if (cpBtn) {
    cpBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(SKILL_INSTRUCTIONS)
        cpBtn.innerHTML = esc(lt('Copied')) + ' ' + PX_CHECK
      } catch {
        // Fallback for non-secure contexts
        const ta = document.createElement('textarea')
        ta.value = SKILL_INSTRUCTIONS
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        ta.remove()
        cpBtn.innerHTML = esc(lt('Copied')) + ' ' + PX_CHECK
      }
    }
  }

  const phraseBtn = overlay.querySelector<HTMLButtonElement>('#suCopyPhrase')
  if (phraseBtn) {
    phraseBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText('plan my day')
        phraseBtn.innerHTML = esc(lt('Copied')) + ' ' + PX_CHECK
      } catch {
        /* ignore */
      }
    }
  }

  const backBtn = overlay.querySelector<HTMLButtonElement>('#suBack')
  if (backBtn) {
    backBtn.onclick = () => {
      if (stepIdx > 0) stepIdx--
      else choice = null
      draw()
    }
  }

  const nextBtn = overlay.querySelector<HTMLButtonElement>('#suNext')
  if (nextBtn) {
    nextBtn.onclick = () => {
      stepIdx++
      draw()
    }
  }

  const doneBtn = overlay.querySelector<HTMLButtonElement>('#suDone')
  if (doneBtn) {
    doneBtn.onclick = () => {
      writeKey(SETUP_DONE_KEY, '1')
      writeKey(SETUP_OFFERED_KEY, '1')
      writeKey(SKILL_SEEN_KEY, SKILL_VERSION)
      closeSetup()
    }
  }
}
