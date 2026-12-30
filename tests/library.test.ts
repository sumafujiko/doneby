// Activity library tests: groups, rarity defaults, neutral defaults, search, recents, and favourites.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types.ts'

const { CATS, DEF, EXTRAS, FREE_TIME_CATS } =
  (await import('../src/core/content.ts')) as typeof import('../src/core/content')
const { builtinModules, moduleIdOf } =
  (await import('../src/core/modules.ts')) as typeof import('../src/core/modules')
const {
  activityGroup,
  deriveRecent,
  filterActivities,
  groupActivities,
  isFreeTimeActivity,
  recordRecent,
  toggleFavourite,
} = (await import('../src/core/library.ts')) as typeof import('../src/core/library')

test('library covers all 12 required groups and has no ungrouped built-ins', () => {
  const groupNames = CATS.map(([g]) => g)
  for (const req of [
    'Hygiene',
    'Home',
    'Food & cooking',
    'Movement',
    'Mind',
    'Study',
    'Work',
    'Creative',
    'Social',
    'Errands',
    'Rest',
    'Screens',
  ]) {
    assert.ok(groupNames.includes(req), `missing group ${req}`)
  }

  const allIds = [...Object.keys(DEF), ...EXTRAS.map(x => x.id!)]
  assert.ok(allIds.length >= 60, `expected 60+ default activities, got ${allIds.length}`)
  for (const id of allIds) {
    assert.notEqual(activityGroup(id), 'Other', `built-in ${id} is ungrouped`)
  }
  // Specific required defaults
  for (const id of ['nap', 'tv', 'games', 'youtube', 'doomscrolling']) {
    assert.ok(allIds.includes(id), `missing required activity ${id}`)
  }
})

test('free-time built-ins get rarity routine and all other built-ins get rarity steady', () => {
  const mods = builtinModules()
  assert.ok(mods.length >= 60)
  for (const m of mods) {
    const grp = activityGroup(m.id)
    const expected = FREE_TIME_CATS.has(grp) ? 'routine' : 'steady'
    assert.equal(m.rarity, expected, `${m.id} (${grp}) should have rarity ${expected}, got ${m.rarity}`)
    assert.equal(isFreeTimeActivity(m.id), expected === 'routine')
  }
})

test('legacy Free time: games cards still resolve to the games module id', () => {
  const oldCard = {
    id: 'x1',
    k: 'c',
    t: 'Free time: games',
    m: 60,
    w: 'major',
    ic: '🎮',
    status: 'done',
  } as Item
  assert.equal(moduleIdOf(oldCard), 'games')
})

test('search filters by title, group name, and translated names; grouping follows CATS order', () => {
  const mods = builtinModules()
  const byName = filterActivities(
    mods,
    m => m.id,
    m => m.name,
    'doom',
  )
  assert.deepEqual(
    byName.map(m => m.id),
    ['doomscrolling'],
  )

  const byGroup = filterActivities(
    mods,
    m => m.id,
    m => m.name,
    'hygiene',
  )
  assert.ok(byGroup.some(m => m.id === 'shower'))
  assert.ok(byGroup.some(m => m.id === 'teeth'))

  const byJapanese = filterActivities(
    mods,
    m => m.id,
    m => m.name,
    '昼寝',
  )
  assert.deepEqual(
    byJapanese.map(m => m.id),
    ['nap'],
  )

  const grouped = groupActivities(mods, m => m.id)
  assert.deepEqual(
    grouped.map(g => g.group),
    CATS.map(([g]) => g),
  )
})

test('favourites and recent helpers toggle, deduplicate, cap, and derive from saved days', () => {
  let favs = toggleFavourite(undefined, 'read')
  favs = toggleFavourite(favs, 'nap')
  assert.deepEqual(favs, ['nap', 'read'])
  favs = toggleFavourite(favs, 'read')
  assert.deepEqual(favs, ['nap'])

  let rec = recordRecent(undefined, 'walk', 3)
  rec = recordRecent(rec, 'nap', 3)
  rec = recordRecent(rec, 'read', 3)
  rec = recordRecent(rec, 'walk', 3)
  assert.deepEqual(rec, ['walk', 'read', 'nap'])
  rec = recordRecent(rec, 'tv', 3)
  assert.deepEqual(rec, ['tv', 'walk', 'read'])

  const days: Day[] = [
    {
      date: '2026-05-01',
      coffee: [],
      items: [{ id: 'a', k: 'shower', t: 'Shower', m: 10, w: 'minor', ic: '', status: 'done' }],
    },
    {
      date: '2026-05-02',
      coffee: [],
      items: [{ id: 'b', k: 'gym', t: 'Gym', m: 60, w: 'major', ic: '', status: 'todo' }],
    },
  ]
  const derived = deriveRecent(['nap'], days, 4)
  assert.deepEqual(derived, ['nap', 'gym', 'shower'])
})
