// The colour an activity has when nobody says anything: how big a deal it is for this person. What somebody changes is
// remembered for that activity, apart from gold: the big one belongs to the day. Pure but for the settings.
import { kindOf } from './filter'
import { userModule } from './modules'
import { S } from './state'
import { isRarityId, type RarityId } from './themes'
import type { Item } from './types'

/** Everyday things and bigger ones; whatever isn't here is normal. */
const EVERYDAY = [
    ...[
      'teeth',
      'vitamins',
      'skincare',
      'grooming',
      'dishes',
      'plants',
      'trash',
      'coffee',
      'water',
      'alcohol',
      'snack',
    ],
    ...[
      'plan-day',
      'breathing',
      'stretch',
      'messages',
      'commute',
      'post',
      'nap',
      'rest',
      'fun-reading',
      'music',
    ],
    ...['podcast', 'games', 'tv', 'youtube', 'doomscrolling', 'browsing'],
  ],
  BIGGER = [
    ...['run', 'gym', 'cycling', 'swim', 'therapy', 'language-output', 'study', 'course', 'practice', 'work'],
    ...['project-work', 'job-search', 'deep-work', 'writing', 'drawing', 'music-practice', 'photo', 'craft'],
    'appointment',
  ]
export const COLOUR: Record<string, RarityId> = Object.fromEntries([
  ...EVERYDAY.map(id => [id, 'routine']),
  ...BIGGER.map(id => [id, 'keystone']),
])

/** The colour a new task of this kind starts with. Undefined: nothing says one. */
export function colourOf(key: string): RarityId | undefined {
  const own = S.set.colours?.[key] ?? userModule(key)?.rarity
  return isRarityId(own) && own !== 'anchor' ? own : COLOUR[key]
}
export const ownColour = (it: Item): RarityId => colourOf(kindOf(it)) ?? 'steady'
/** Somebody chose this colour for it: the next one starts with it. */
export function keepColour(it: Item, c: RarityId) {
  if (c === 'anchor' || ownColour(it) === c) return
  S.set.colours = { ...S.set.colours, [kindOf(it)]: c }
}
