// Settings -> Help: short everyday FAQ linking straight to the right place in the app (never repeats ⓘ texts).
import { esc } from '../../core/util'
import { tx } from './lang'

export type HelpTarget =
  'edit' | 'play' | 'history' | 'look' | 'day' | 'account' | 'plans' | 'data' | 'tour' | 'tips' | 'think'

interface FaqItem {
  q: string
  a: string
  linkLabel: string
  target: HelpTarget
}

const FAQ: readonly FaqItem[] = [
  {
    q: 'How do I change my plan?',
    a: 'Open Edit to drag, resize, add, or remove tasks on a draft of today, then press Save. In Play, + Add puts something on today at once, and ⋯ has Update my day, for telling an AI what changed.',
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
    a: 'It adds up what is left to do, breaks included, from now on. Optional (grey) tasks don’t count.',
    linkLabel: 'Open Play',
    target: 'play',
  },
  {
    q: 'How do I set wake-up and bedtime?',
    a: 'Tap wake up or bedtime in Edit for today, or set your usual times once so every new day starts with them.',
    linkLabel: 'Open Day',
    target: 'day',
  },
  {
    q: 'Where can I see past days?',
    a: 'History keeps every day by week, month, or year. Tap a day to see what you did and when.',
    linkLabel: 'Open History',
    target: 'history',
  },
  {
    q: 'How do I save a backup?',
    a: 'You can save everything as a file, or see what is stored. The first setup is at the end of this page.',
    linkLabel: 'Open My data',
    target: 'data',
  },
]

export function helpHTML(): string {
  return (
    '<div class="helpList cols wide">' +
    FAQ.map(
      item =>
        '<details class="helpCard">' +
        '<summary><span>' +
        esc(tx(item.q)) +
        '</span><i class="helpArr" aria-hidden="true">▸</i></summary>' +
        '<div class="helpBody"><p>' +
        esc(tx(item.a)) +
        '</p><button type="button" class="helpGo" data-go="' +
        item.target +
        '">' +
        esc(tx(item.linkLabel)) +
        ' →</button></div>' +
        '</details>',
    ).join('') +
    '<div class="helpFoot fg wide"><button type="button" class="helpTourBtn" data-go="think">' +
    esc(tx('Tell us what you think')) +
    '</button><button type="button" class="helpTourBtn" data-go="tips">' +
    esc(tx('Show tips again')) +
    '</button><button type="button" class="helpTourBtn" data-go="tour">' +
    esc(tx('Replay the first setup')) +
    ' →</button></div>' +
    '</div>'
  )
}
