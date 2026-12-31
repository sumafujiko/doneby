// Settings -> Help: short everyday FAQ linking straight to the right place in the app (never repeats ⓘ texts).
import { esc } from '../../core/util'
import { tx } from './lang'

export type HelpTarget = 'edit' | 'play' | 'history' | 'look' | 'day' | 'account' | 'plans' | 'data' | 'tour'

interface FaqItem {
  q: string
  a: string
  linkLabel: string
  target: HelpTarget
}

const FAQ: readonly FaqItem[] = [
  {
    q: 'How do I change my plan?',
    a: 'Open Edit to drag, resize, add, or remove tasks on a draft of today, then press Review and save. While playing, tap the sparkle icon under the timer to update your day with an AI.',
    linkLabel: 'Open Edit',
    target: 'edit',
  },
  {
    q: 'Is my data private?',
    a: 'Yes. Everything starts on this device only. If you sign in with Google, your days stay private to your own account, and you can export or erase them whenever you like.',
    linkLabel: 'Account & sync',
    target: 'account',
  },
  {
    q: 'What do the colours mean?',
    a: 'Colours show priority, not length: Gold is your main thing, Purple is important, Blue is a must-do, and Grey is optional or free time. Only non-grey tasks move your done-by time.',
    linkLabel: 'Open Look',
    target: 'look',
  },
  {
    q: 'How does the done-by time work?',
    a: 'The big clock at the top adds up your unfinished must-do tasks from now (including breaks and rests) so you always know when your real work ends.',
    linkLabel: 'Open Play',
    target: 'play',
  },
  {
    q: 'How do I set wake-up and bedtime?',
    a: 'Tap the wake-up or bedtime marker on the tree for today, or set your usual times once so every new day starts with them.',
    linkLabel: 'Open Day',
    target: 'day',
  },
  {
    q: 'Where can I see past days?',
    a: 'History keeps every day by week, month, or year. Tap any day to inspect its to-scale timeline alongside its Activity tree.',
    linkLabel: 'Open History',
    target: 'history',
  },
  {
    q: 'How do I save a backup or replay the setup?',
    a: 'You can export everything as a file, inspect what is stored, or replay the first-time setup anytime without losing your day.',
    linkLabel: 'Open My data',
    target: 'data',
  },
]

export function helpHTML(): string {
  return (
    '<div class="helpList wide">' +
    FAQ.map(
      item =>
        '<details class="helpCard">' +
        '<summary><span>' +
        esc(tx(item.q)) +
        '</span><i class="helpArr" aria-hidden="true">+</i></summary>' +
        '<div class="helpBody"><p>' +
        esc(tx(item.a)) +
        '</p><button type="button" class="helpGo" data-go="' +
        item.target +
        '">' +
        esc(tx(item.linkLabel)) +
        ' →</button></div>' +
        '</details>',
    ).join('') +
    '<div class="helpFoot"><button type="button" class="helpTourBtn" data-go="tour">' +
    esc(tx('Replay the first setup')) +
    ' →</button></div>' +
    '</div>'
  )
}
