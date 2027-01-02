// The app is called done/by; what it was called before is still read, for good.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const load = <T>(p: string) => import(p) as Promise<T>
const C = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const H = await load<typeof import('../src/core/share')>('../src/core/share.ts')
const { partOfCard } = await load<typeof import('../src/core/talk')>('../src/core/talk.ts')
const R = await load<typeof import('../src/core/reps')>('../src/core/reps.ts')
const { ownNote } = await load<typeof import('../src/core/content')>('../src/core/content.ts')
type Item = import('../src/core/types').Item

const T = '2027-01-01'
test('a card is read under both names, and one is written under the new one', () => {
  const body = ' · 2027-01-01\n- Reading · 2 x 25 min'
  for (const name of ['done/by', 'doneby', '**done/by', '# doneby', 'Done/By']) {
    const plan = C.readCard(name + ' plan' + body, { today: T })!.plan
    assert.deepEqual([plan.items!.length, plan.date, !!plan.change], [1, T, false], name)
  }
  for (const name of ['done/by', 'doneby'])
    assert.equal(C.readCard(name + ' change' + body, { today: T })!.plan.change, true, name)
  for (const name of ['done/by', 'doneby'])
    assert.equal(partOfCard(name + ' plan · 2027-01-01\n- Breakfast · 20 min\n- Film · 9'), 'cut', name)
})
test('a shared thing is read under both names', () => {
  for (const name of ['done/by', 'doneby', '**done/by']) {
    const text = name + ' share\ntracker: Mood\nkind: number'
    assert.ok(H.looksShared(text), name)
    assert.equal(H.readShared(text).things[0]?.name, 'Mood', name)
  }
})
test('a tap adds a round or takes one off, and one is the least', () => {
  const it = { id: 'a', a: 'Reading', w: 'mid', lo: 25, hi: 25, status: 'todo' } as unknown as Item
  const was = R.roundsShown(it)
  R.stepRounds(it, 1)
  assert.equal(R.roundsShown(it), Math.max(1, was) + 1)
  for (let i = 0; i < 9; i++) R.stepRounds(it, -1)
  assert.ok(R.roundsShown(it) <= 1)
})
test('a ready-made line is no note of the person', () => {
  assert.equal(ownNote('Check the fridge first.'), '')
  assert.equal(ownNote('Check the fridge first. · my own words'), 'my own words')
  assert.equal(ownNote(undefined), '')
})
